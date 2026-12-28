import type {
  AsyncAudioInterface,
  AudioData,
} from "@sarvam/voice-agents-sdk/react-native";
import type {
  AudioBufferSourceNode,
  AudioContext,
  AudioRecorder,
  GainNode,
} from "react-native-audio-api";

type AudioApiModule = typeof import("react-native-audio-api");

function getAudioApi(): AudioApiModule {
  // Lazy require so Expo Go never crashes on boot when native module isn't bundled
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("react-native-audio-api") as AudioApiModule;
}

function resampleToTargetRate(
  input: Float32Array,
  numFrames: number,
  srcRate: number,
  dstRate: number,
): Float32Array {
  const len = Math.min(input.length, Math.max(0, numFrames));
  if (len === 0) return new Float32Array(0);
  if (!srcRate || srcRate === dstRate) {
    return len === input.length ? input : input.subarray(0, len);
  }
  const ratio = srcRate / dstRate;
  const outLen = Math.max(1, Math.floor(len / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const srcIdx = i * ratio;
    const i0 = Math.floor(srcIdx);
    const i1 = Math.min(len - 1, i0 + 1);
    const frac = srcIdx - i0;
    out[i] = input[i0] + (input[i1] - input[i0]) * frac;
  }
  return out;
}

/**
 * Clean native audio interface built directly against react-native-audio-api v1.0+.
 * - Uses AudioManager (playAndRecord + voiceChat) for real hardware earpiece <-> speaker
 * - Uses Apple iosVoiceProcessing + Android voiceCommunication for hardware AEC/NS/AGC
 * - Resamples actual hardware mic buffer sampleRate (e.g. 48kHz on iPhone) -> 16kHz PCM
 * - Uses device hardware AudioContext rate so iOS playback resume() never fails
 */
export class SaathCallNativeAudioInterface implements AsyncAudioInterface {
  private audioContext: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private recorder: AudioRecorder | null = null;
  private inputCallback:
    | ((audioData: AudioData, frameCount: number) => Promise<void>)
    | null = null;
  private isRunning = false;
  private isSpeaker = false;
  private isHeld = false;
  private nextPlaybackTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private sampleRate: number;
  private micFrameCount = 0;

  constructor(sampleRate = 16000, initialSpeaker = false) {
    this.sampleRate = sampleRate;
    this.isSpeaker = initialSpeaker;
  }

  private applyAudioSessionOptions(speaker: boolean): void {
    try {
      const { AudioManager } = getAudioApi();
      AudioManager.setSystemOptions({
        ios: {
          category: "playAndRecord",
          mode: "voiceChat",
          options: speaker
            ? ["defaultToSpeaker", "allowBluetoothHFP", "allowBluetoothA2DP"]
            : ["allowBluetoothHFP"],
          allowHaptics: true,
        },
        android: {
          mode: "inCommunication",
          communicationDevice: speaker ? "speaker" : "earpiece",
        },
      });
    } catch {
      // ignore if unsupported in simulator
    }
  }

  setSpeaker(speaker: boolean): void {
    this.isSpeaker = speaker;
    if (!this.isRunning) return;
    this.applyAudioSessionOptions(speaker);
    const { AudioManager } = getAudioApi();
    void AudioManager.setAudioSessionActivity(true).catch(() => {});
  }

  setHeld(held: boolean): void {
    this.isHeld = held;
    if (this.gainNode) {
      this.gainNode.gain.value = held ? 0 : 1.0;
    }
  }

  async start(
    inputCallback: (audioData: AudioData, frameCount: number) => Promise<void>,
  ): Promise<void> {
    this.inputCallback = inputCallback;
    this.isRunning = true;
    this.nextPlaybackTime = 0;
    this.micFrameCount = 0;

    // 1. Request mic permission & activate iOS/Android voice-chat audio session cleanly
    const {
      AudioContext: RNAContext,
      AudioManager,
      AudioRecorder: RNARecorder,
    } = getAudioApi();

    const perm = await AudioManager.requestRecordingPermissions().catch(
      () => "Undetermined",
    );
    console.log("[NativeAudio] mic permission:", perm);

    this.applyAudioSessionOptions(this.isSpeaker);
    await AudioManager.setAudioSessionActivity(true);

    // 2. Create AudioContext at device hardware sample rate (prevents iOS resume() error!)
    const ctx = new RNAContext();
    const gain = ctx.createGain();
    gain.gain.value = this.isHeld ? 0 : 1.0;
    gain.connect(ctx.destination);
    this.audioContext = ctx;
    this.gainNode = gain;

    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    console.log("[NativeAudio] playback AudioContext ready:", ctx.sampleRate, ctx.state);

    // 3. Start mic capture with hardware AEC/NS/AGC + automatic resampling to 16kHz mono PCM
    const rec = new RNARecorder({
      iosVoiceProcessing: true,
      androidInputPreset: "voiceCommunication",
    });

    rec.onError((err) => {
      console.warn("[NativeAudio] recorder error:", err.message);
    });

    const reg = rec.onAudioReady(
      {
        sampleRate: this.sampleRate,
        bufferLength: 1024,
        channelCount: 1,
      },
      (event) => {
        if (!this.isRunning || !this.inputCallback) return;
        try {
          const srcRate = event.buffer.sampleRate || this.sampleRate;
          const rawChannel = event.buffer.getChannelData(0);
          const numFrames = event.numFrames || rawChannel.length;
          const samples16k = resampleToTargetRate(
            rawChannel,
            numFrames,
            srcRate,
            this.sampleRate,
          );
          if (samples16k.length === 0) return;

          const int16 = new Int16Array(samples16k.length);
          let sumSq = 0;
          for (let i = 0; i < samples16k.length; i += 1) {
            const s = Math.max(-1, Math.min(1, samples16k[i]));
            sumSq += s * s;
            int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
          }

          this.micFrameCount += 1;
          if (this.micFrameCount === 1 || this.micFrameCount % 50 === 0) {
            const rms = Math.sqrt(sumSq / samples16k.length);
            console.log(
              `[NativeAudio] mic frame #${this.micFrameCount}: srcRate=${srcRate} -> ${this.sampleRate}Hz, frames=${samples16k.length}, rms=${rms.toFixed(4)}`,
            );
          }

          void this.inputCallback(
            new Uint8Array(int16.buffer),
            samples16k.length,
          );
        } catch (err) {
          console.warn("[NativeAudio] mic frame error:", err);
        }
      },
    );

    if (reg.status !== "success") {
      throw new Error("Failed to register native AudioRecorder callback");
    }

    const started = await rec.start();
    console.log("[NativeAudio] recorder.start() result:", started);
    if (started.status !== "success") {
      throw new Error("Failed to start native AudioRecorder");
    }
    this.recorder = rec;
  }

  async output(audio: AudioData, sampleRate = 16000): Promise<void> {
    if (!this.isRunning || !this.audioContext || !this.gainNode) return;

    if (this.audioContext.state === "suspended") {
      await this.audioContext.resume().catch(() => {});
    }

    const float32 = this.decodeInt16PCM(audio);
    if (float32.length === 0) return;

    const buffer = this.audioContext.createBuffer(
      1,
      float32.length,
      sampleRate || this.sampleRate,
    );
    buffer.copyToChannel(float32, 0);

    const source = this.audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(this.gainNode);

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
    };

    const now = this.audioContext.currentTime;
    if (this.nextPlaybackTime < now) {
      this.nextPlaybackTime = now;
    }
    source.start(this.nextPlaybackTime);
    this.nextPlaybackTime += buffer.duration;
  }

  async interrupt(): Promise<void> {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    this.activeSources.clear();
    this.nextPlaybackTime = 0;
  }

  async stop(): Promise<void> {
    this.isRunning = false;
    this.inputCallback = null;

    if (this.recorder) {
      try {
        this.recorder.clearOnAudioReady();
        this.recorder.clearOnError();
        await this.recorder.stop();
      } catch {
        // ignore
      }
      this.recorder = null;
    }

    await this.interrupt();

    if (this.audioContext) {
      try {
        await this.audioContext.close();
      } catch {
        // ignore
      }
      this.audioContext = null;
      this.gainNode = null;
    }

    try {
      const { AudioManager } = getAudioApi();
      await AudioManager.setAudioSessionActivity(false);
    } catch {
      // ignore
    }
  }

  private decodeInt16PCM(audio: AudioData): Float32Array<ArrayBuffer> {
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
    const samples = data.length / 2;
    const out = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i += 1) {
      let val = data[i * 2] | (data[i * 2 + 1] << 8);
      if (val >= 0x8000) val -= 0x10000;
      out[i] = val / 32768;
    }
    return out;
  }
}
