"use client";

import type { AsyncAudioInterface, AudioData } from "@sarvam/voice-agents-sdk/browser";
import {
  consumePrimedMicStream,
  consumePrimedPlaybackContext,
} from "@/lib/voiceAgentPreload";

/**
 * Low-latency browser audio interface for Sarvam Voice Agents.
 * Fixes 2 major Android Chrome startup bottlenecks in the stock BrowserAudioInterface:
 * 1) Reuses an AudioContext already unlocked inside the Accept/Call Now tap gesture so
 *    the agent's opening "Hello" is NEVER dropped or stuck in suspended state.
 * 2) Reuses the MediaStream started in parallel during handshake (and skips the failing
 *    sampleRate: 16000 Android constraint retry) so audioQueue.start() runs in ~10ms.
 */
export class FastBrowserAudioInterface implements AsyncAudioInterface {
  private audioContext?: AudioContext;
  private mediaStream?: MediaStream;
  private inputWorklet?: AudioWorkletNode;
  private sourceNode?: MediaStreamAudioSourceNode;
  private inputCallback?: (audioData: AudioData, frameCount: number) => Promise<void>;
  private sampleRate: number;
  private isRecording = false;
  private inputGainNode?: GainNode;

  private inputResampleIdx = 0;
  private inputResamplePrev = 0;
  private readonly inputChunkMs = 30;
  private inputChunkBytes = 0;
  private inputByteRing?: Uint8Array;
  private inputByteRingSize = 0;
  private inputByteWrite = 0;
  private inputByteRead = 0;
  private inputByteCount = 0;

  private playbackContext?: AudioContext;
  private nextPlayTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private outputLevelCallback?: (level: { rms: number; peak: number; db: number }) => void;
  private outputGainNode?: GainNode;
  private outputGain: number;
  private removeUnlockListeners?: () => void;

  constructor(
    sampleRate = 16000,
    options: {
      outputLevelCallback?: (level: { rms: number; peak: number; db: number }) => void;
      outputGain?: number;
    } = {},
  ) {
    this.sampleRate = sampleRate;
    this.outputLevelCallback = options.outputLevelCallback;
    this.outputGain = options.outputGain ?? 0.25;
  }

  setOutputLevelCallback(
    callback: (level: { rms: number; peak: number; db: number }) => void,
  ): void {
    this.outputLevelCallback = callback;
  }

  setOutputGain(gain: number): void {
    this.outputGain = gain;
    if (this.outputGainNode) {
      this.outputGainNode.gain.value = gain;
    }
  }

  getOutputGain(): number {
    return this.outputGain;
  }

  async start(
    inputCallback: (audioData: AudioData, frameCount: number) => Promise<void>,
  ): Promise<void> {
    this.inputCallback = inputCallback;

    // Reuse the gesture-unlocked playback context if available so opening "Hello" plays instantly!
    const primedPlayback = consumePrimedPlaybackContext();
    this.playbackContext = primedPlayback ?? new AudioContext();
    this.outputGainNode = this.playbackContext.createGain();
    this.outputGainNode.gain.value = this.outputGain;
    this.outputGainNode.connect(this.playbackContext.destination);

    this.audioContext = new AudioContext();
    this.armUnlockListeners();
    void this.tryResumeContext(this.playbackContext);
    void this.tryResumeContext(this.audioContext);

    this.inputChunkBytes =
      Math.floor((this.sampleRate * this.inputChunkMs) / 1000) * 2;
    this.inputByteRingSize = Math.max(
      this.inputChunkBytes * 50,
      this.inputChunkBytes * 2,
    );
    this.inputByteRing = new Uint8Array(this.inputByteRingSize);
    this.inputByteWrite = 0;
    this.inputByteRead = 0;
    this.inputByteCount = 0;
    this.inputResampleIdx = 0;
    this.inputResamplePrev = 0;
    this.nextPlayTime = 0;

    // Reuse mic stream started in parallel on Accept / Call Now tap
    const primedMic = await consumePrimedMicStream();
    this.mediaStream = primedMic ?? (await this.getFastMicStream());
    this.sourceNode = this.audioContext.createMediaStreamSource(this.mediaStream);
    await this.setupInputWorklet();
    this.isRecording = true;
  }

  async stop(): Promise<void> {
    this.isRecording = false;
    this.removeUnlockListeners?.();
    this.removeUnlockListeners = undefined;
    this.mediaStream?.getTracks().forEach((t) => t.stop());
    this.mediaStream = undefined;
    this.inputWorklet?.disconnect();
    this.inputWorklet = undefined;
    this.inputGainNode?.disconnect();
    this.inputGainNode = undefined;
    this.sourceNode?.disconnect();
    this.sourceNode = undefined;
    this.interrupt();
    this.outputGainNode?.disconnect();
    this.outputGainNode = undefined;
    if (this.audioContext) {
      await this.audioContext.close().catch(() => {});
      this.audioContext = undefined;
    }
    if (this.playbackContext) {
      await this.playbackContext.close().catch(() => {});
      this.playbackContext = undefined;
    }
    this.inputByteRing = undefined;
    this.inputByteRingSize = 0;
    this.inputByteWrite = 0;
    this.inputByteRead = 0;
    this.inputByteCount = 0;
  }

  async output(audio: AudioData, sampleRate = 16000): Promise<void> {
    if (!this.playbackContext) return;
    if (this.playbackContext.state === "suspended") {
      await this.tryResumeContext(this.playbackContext);
    }

    const float32 = this.decodeInt16PCM(audio);
    if (float32.length === 0) return;

    const outRate = this.playbackContext.sampleRate;
    const samples =
      sampleRate === outRate
        ? float32
        : this.resampleForOutput(float32, sampleRate, outRate);

    const buffer = this.playbackContext.createBuffer(1, samples.length, outRate);
    buffer.getChannelData(0).set(samples);

    const source = this.playbackContext.createBufferSource();
    source.buffer = buffer;
    if (this.outputGainNode) {
      source.connect(this.outputGainNode);
    } else {
      source.connect(this.playbackContext.destination);
    }

    this.activeSources.add(source);
    source.onended = () => this.activeSources.delete(source);

    const now = this.playbackContext.currentTime;
    if (this.nextPlayTime <= now) {
      this.nextPlayTime = now;
    }
    source.start(this.nextPlayTime);
    this.nextPlayTime += buffer.duration;

    if (this.outputLevelCallback) {
      let sumSquares = 0;
      let peak = 0;
      for (let i = 0; i < samples.length; i += 1) {
        const absVal = Math.abs(samples[i]);
        if (absVal > peak) peak = absVal;
        sumSquares += samples[i] * samples[i];
      }
      const rms = Math.sqrt(sumSquares / samples.length);
      const db = 20 * Math.log10(Math.max(rms, 1e-8));
      this.outputLevelCallback({ rms, peak, db });
    }
  }

  interrupt(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    this.activeSources.clear();
    this.nextPlayTime = 0;
  }

  private async setupInputWorklet(): Promise<void> {
    if (!this.audioContext || !this.sourceNode) return;
    const code = `
      class Capture extends AudioWorkletProcessor {
        process(inputs) {
          const ch = inputs[0]?.[0];
          if (ch) this.port.postMessage(ch.slice(0));
          return true;
        }
      }
      registerProcessor('capture', Capture);
    `;
    const blob = new Blob([code], { type: "application/javascript" });
    const blobUrl = URL.createObjectURL(blob);
    try {
      await this.audioContext.audioWorklet.addModule(blobUrl);
    } finally {
      URL.revokeObjectURL(blobUrl);
    }

    this.inputWorklet = new AudioWorkletNode(this.audioContext, "capture");
    this.inputWorklet.port.onmessage = (e: MessageEvent<Float32Array>) => {
      if (!this.isRecording || !this.inputCallback) return;
      void this.handleCapturedSamples(e.data).catch(() => {});
    };

    this.sourceNode.connect(this.inputWorklet);
    this.inputGainNode = this.audioContext.createGain();
    this.inputGainNode.gain.value = 0;
    this.inputWorklet.connect(this.inputGainNode);
    this.inputGainNode.connect(this.audioContext.destination);
  }

  private async getFastMicStream(): Promise<MediaStream> {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      return navigator.mediaDevices.getUserMedia({ audio: true });
    }
  }

  private async handleCapturedSamples(samples: Float32Array): Promise<void> {
    if (this.audioContext && this.audioContext.state === "suspended") {
      await this.tryResumeContext(this.audioContext);
    }
    const srcRate = this.audioContext?.sampleRate || this.sampleRate;
    const float32 =
      srcRate === this.sampleRate
        ? samples
        : this.resampleFloat32(samples, srcRate, this.sampleRate);
    this.enqueuePcmBytes(float32);
    await this.flushInputChunks();
  }

  private enqueuePcmBytes(float32: Float32Array): void {
    if (!this.inputByteRing || this.inputByteRingSize <= 0) return;
    for (let i = 0; i < float32.length; i += 1) {
      const s = Math.max(-1, Math.min(1, float32[i]));
      const val = Math.round(s < 0 ? s * 32768 : s * 32767);
      this.writeInputByte(val & 0xff);
      this.writeInputByte((val >> 8) & 0xff);
    }
  }

  private writeInputByte(b: number): void {
    if (!this.inputByteRing) return;
    this.inputByteRing[this.inputByteWrite] = b;
    this.inputByteWrite = (this.inputByteWrite + 1) % this.inputByteRingSize;
    if (this.inputByteCount < this.inputByteRingSize) {
      this.inputByteCount += 1;
    } else {
      this.inputByteRead = (this.inputByteRead + 1) % this.inputByteRingSize;
    }
  }

  private async flushInputChunks(): Promise<void> {
    if (!this.inputCallback || !this.inputByteRing || this.inputChunkBytes <= 0) {
      return;
    }
    while (this.inputByteCount >= this.inputChunkBytes) {
      const out = new Uint8Array(this.inputChunkBytes);
      for (let i = 0; i < out.length; i += 1) {
        out[i] = this.inputByteRing[this.inputByteRead];
        this.inputByteRead = (this.inputByteRead + 1) % this.inputByteRingSize;
      }
      this.inputByteCount -= this.inputChunkBytes;
      await this.inputCallback(out, out.length / 2);
    }
  }

  private resampleForOutput(
    input: Float32Array,
    srcRate: number,
    dstRate: number,
  ): Float32Array {
    if (input.length === 0 || srcRate === dstRate) return input;
    const ratio = srcRate / dstRate;
    const outLen = Math.ceil(input.length / ratio);
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i += 1) {
      const srcIdx = i * ratio;
      const idx = Math.floor(srcIdx);
      const frac = srcIdx - idx;
      const s0 = input[Math.min(idx, input.length - 1)];
      const s1 = input[Math.min(idx + 1, input.length - 1)];
      out[i] = s0 + (s1 - s0) * frac;
    }
    return out;
  }

  private resampleFloat32(
    input: Float32Array,
    srcRate: number,
    dstRate: number,
  ): Float32Array {
    if (input.length === 0 || srcRate === dstRate) return input;
    const step = srcRate / dstRate;
    const est = Math.max(
      0,
      Math.floor((input.length - this.inputResampleIdx) / step) + 2,
    );
    const out = new Float32Array(est);
    let outLen = 0;
    let idx = this.inputResampleIdx;
    while (idx < input.length) {
      const i0 = Math.floor(idx);
      const frac = idx - i0;
      const s0 = i0 === 0 ? this.inputResamplePrev : input[i0 - 1];
      const s1 = input[i0];
      out[outLen++] = s0 + (s1 - s0) * frac;
      idx += step;
    }
    this.inputResampleIdx = idx - input.length;
    this.inputResamplePrev = input[input.length - 1];
    return out.subarray(0, outLen);
  }

  private armUnlockListeners(): void {
    if (typeof document === "undefined" || this.removeUnlockListeners) return;
    const handler = () => {
      void this.tryResumeContext(this.audioContext);
      void this.tryResumeContext(this.playbackContext);
      const inReady = !this.audioContext || this.audioContext.state === "running";
      const outReady = !this.playbackContext || this.playbackContext.state === "running";
      if (inReady && outReady) {
        this.removeUnlockListeners?.();
        this.removeUnlockListeners = undefined;
      }
    };
    const opts = { capture: true, passive: true };
    document.addEventListener("pointerdown", handler, opts);
    document.addEventListener("touchstart", handler, opts);
    this.removeUnlockListeners = () => {
      document.removeEventListener("pointerdown", handler, opts);
      document.removeEventListener("touchstart", handler, opts);
    };
  }

  private async tryResumeContext(ctx?: AudioContext): Promise<void> {
    if (!ctx || ctx.state === "running") return;
    try {
      await ctx.resume();
    } catch {
      // Gesture listener retries if needed
    }
  }

  private decodeInt16PCM(audio: AudioData): Float32Array {
    let data = audio;
    if (
      audio.length >= 44 &&
      audio[0] === 0x52 &&
      audio[1] === 0x49 &&
      audio[2] === 0x46 &&
      audio[3] === 0x46
    ) {
      let i = 12;
      while (i + 8 <= audio.length) {
        const id = String.fromCharCode(
          audio[i],
          audio[i + 1],
          audio[i + 2],
          audio[i + 3],
        );
        const size =
          audio[i + 4] |
          (audio[i + 5] << 8) |
          (audio[i + 6] << 16) |
          (audio[i + 7] << 24);
        if (id === "data") {
          data = audio.slice(i + 8, Math.min(i + 8 + size, audio.length));
          break;
        }
        i += 8 + size + (size % 2);
      }
    }
    if (data.length % 2 !== 0) {
      data = data.slice(0, -1);
    }
    const numSamples = data.length / 2;
    const float32 = new Float32Array(numSamples);
    for (let i = 0; i < numSamples; i += 1) {
      const lo = data[i * 2];
      const hi = data[i * 2 + 1];
      let val = lo | (hi << 8);
      if (val >= 0x8000) val -= 0x10000;
      float32[i] = val / 32768;
    }
    return float32;
  }
}
