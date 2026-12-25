"use client";

import { useCallback, useEffect, useRef } from "react";
import type {
  ChatTurn,
  PersonaConfig,
  PrismScore,
  SupportedLanguage,
} from "@/lib/types";

export const MAX_LIVE_TURNS = 8;
const SILENCE_MS = 1500;
const MAX_CLIP_MS = 8000;
const MIN_SPEECH_MS = 600;
const MIN_RMS_FLOOR = 0.028;

interface VoiceCallEngineProps {
  riderName: string;
  persona: PersonaConfig;
  catchphrases: string[];
  language: SupportedLanguage;
  mockMode: boolean;
  isMuted: boolean;
  isSpeaker: boolean;
  isHeld: boolean;
  isManualRecording?: boolean;
  covertSosEscalated: boolean;
  /** Incrementing this counter flushes current recording (Live) or runs next mock turn (Mock) */
  manualSendSeq: number;
  /** Incrementing this counter forces a simulated Prism catchphrase turn in Mock Mode */
  simulatePrismSeq: number;
  onSpeakingChange: (speaking: boolean) => void;
  onStatusChange?: (status: string) => void;
  onTurnAnalyzed: (payload: {
    transcript: string;
    reply: string;
    prism: PrismScore;
    triggered: boolean;
    matchedReason: string | null;
  }) => void;
}

/**
 * Encodes an AudioBuffer into 16kHz mono 16-bit PCM WAV,
 * strictly hard-capped to the last 8 seconds so Saaras v4 NEVER sees >30s audio.
 */
function encodeMonoWav16k(buffer: AudioBuffer, maxSeconds = 8): Blob {
  const targetRate = 16000;
  const fullInput = buffer.getChannelData(0);
  const maxInputSamples = Math.floor(buffer.sampleRate * maxSeconds);
  const startOffset =
    fullInput.length > maxInputSamples ? fullInput.length - maxInputSamples : 0;
  const input = fullInput.subarray(startOffset);
  const ratio = buffer.sampleRate / targetRate;
  const outLength = Math.max(1, Math.floor(input.length / ratio));
  const pcm = new Int16Array(outLength);

  for (let i = 0; i < outLength; i += 1) {
    const idx = Math.min(input.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, input[idx]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }

  const wavBuffer = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(wavBuffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, pcm.length * 2, true);

  let offset = 44;
  for (let i = 0; i < pcm.length; i += 1) {
    view.setInt16(offset, pcm[i], true);
    offset += 2;
  }

  return new Blob([wavBuffer], { type: "audio/wav" });
}

async function convertBlobToCleanUpload(
  rawBlob: Blob,
  audioCtx: AudioContext | null,
): Promise<{ blob: Blob; filename: string }> {
  if (audioCtx) {
    try {
      const arrayBuf = await rawBlob.arrayBuffer();
      const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
      const wav = encodeMonoWav16k(decoded);
      return { blob: wav, filename: "turn.wav" };
    } catch {
      // Fallback to clean MIME without ;codecs=...
    }
  }
  const baseMime = (rawBlob.type || "audio/webm").split(";")[0].trim() || "audio/webm";
  const ext = baseMime.includes("mp4")
    ? "mp4"
    : baseMime.includes("ogg")
      ? "ogg"
      : "webm";
  const bytes = await rawBlob.arrayBuffer();
  return { blob: new Blob([bytes], { type: baseMime }), filename: `turn.${ext}` };
}

function speakBrowserTts(
  text: string,
  lang: SupportedLanguage,
  volume: number,
  onStart: () => void,
  onEnd: () => void,
): () => void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onStart();
    const t = setTimeout(onEnd, 2200);
    return () => clearTimeout(t);
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang || "hi-IN";
    utter.rate = 0.98;
    utter.volume = Math.max(0.05, Math.min(1, volume));
    let doneFlag = false;
    const done = () => {
      if (doneFlag) return;
      doneFlag = true;
      clearTimeout(safety);
      onEnd();
    };
    const safety = setTimeout(done, 12_000);
    utter.onstart = onStart;
    utter.onend = done;
    utter.onerror = done;
    window.speechSynthesis.speak(utter);
    return () => {
      clearTimeout(safety);
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    };
  } catch {
    onEnd();
    return () => {};
  }
}

export default function VoiceCallEngine({
  riderName,
  persona,
  catchphrases,
  language,
  mockMode,
  isMuted,
  isSpeaker,
  isHeld,
  isManualRecording = false,
  covertSosEscalated,
  manualSendSeq,
  simulatePrismSeq,
  onSpeakingChange,
  onStatusChange,
  onTurnAnalyzed,
}: VoiceCallEngineProps) {
  const isBusyRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const turnCountRef = useRef(0);
  const mockStepRef = useRef(0);
  const turnsRef = useRef<ChatTurn[]>([]);
  const mountedRef = useRef(true);
  const stopAudioRef = useRef<(() => void) | null>(null);

  // Single persistent HTMLAudioElement reused across ALL turns (prevents Android autoplay blocks!)
  const persistentAudioRef = useRef<HTMLAudioElement | null>(null);

  // Live MediaRecorder + VAD refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const hasSpeechRef = useRef(false);
  const noiseFloorRef = useRef(0.012);
  const recStartedAtRef = useRef(0);
  const clipStartedAtRef = useRef(0);
  const lastLoudAtRef = useRef(0);
  const forceSubmitRef = useRef(false);

  const propsRef = useRef({
    riderName,
    persona,
    catchphrases,
    language,
    mockMode,
    isMuted,
    isSpeaker,
    isHeld,
    isManualRecording,
    covertSosEscalated,
    onSpeakingChange,
    onStatusChange,
    onTurnAnalyzed,
  });
  propsRef.current = {
    riderName,
    persona,
    catchphrases,
    language,
    mockMode,
    isMuted,
    isSpeaker,
    isHeld,
    isManualRecording,
    covertSosEscalated,
    onSpeakingChange,
    onStatusChange,
    onTurnAnalyzed,
  };

  // Initialize one persistent HTMLAudioElement and unlock audio/VAD on any touch
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!persistentAudioRef.current) {
      persistentAudioRef.current = new Audio();
      persistentAudioRef.current.preload = "auto";
    }

    const unlockOnGesture = () => {
      if (audioCtxRef.current?.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }
    };
    window.addEventListener("pointerdown", unlockOnGesture, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlockOnGesture);
      const el = persistentAudioRef.current;
      if (el) {
        try {
          el.pause();
          el.src = "";
        } catch {
          // ignore
        }
      }
    };
  }, []);

  // Live-adjust volume immediately whenever user toggles Speaker ON/OFF
  useEffect(() => {
    if (persistentAudioRef.current) {
      persistentAudioRef.current.volume = isSpeaker ? 1.0 : 0.22;
    }
  }, [isSpeaker]);

  const playOnPersistentAudio = useCallback(
    (
      base64: string,
      mimeType: string,
      volume: number,
      onStart: () => void,
      onEnd: () => void,
    ): (() => void) => {
      const audio = persistentAudioRef.current || new Audio();
      persistentAudioRef.current = audio;

      let ended = false;
      let objectUrl: string | null = null;
      const done = () => {
        if (ended) return;
        ended = true;
        clearTimeout(safetyTimer);
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
          objectUrl = null;
        }
        onEnd();
      };
      const safetyTimer = setTimeout(done, 15_000);

      try {
        // Use Blob URL (more reliable than huge data: URIs on mobile Chrome)
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: mimeType || "audio/mpeg" });
        objectUrl = URL.createObjectURL(blob);

        audio.pause();
        audio.src = objectUrl;
        audio.volume = Math.max(0.05, Math.min(1, volume));
        audio.onplay = onStart;
        audio.onended = done;
        audio.onerror = done;

        onStart();
        const playPromise = audio.play();
        if (playPromise) {
          playPromise.catch(() => {
            done();
          });
        }
      } catch {
        done();
      }

      return () => {
        clearTimeout(safetyTimer);
        try {
          audio.pause();
        } catch {
          // ignore
        }
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
          objectUrl = null;
        }
        ended = true;
      };
    },
    [],
  );

  const speakLine = useCallback(
    async (text: string) => {
      if (!mountedRef.current || !text.trim()) return;
      stopAudioRef.current?.();
      const {
        mockMode: isMock,
        persona: p,
        language: lang,
        isSpeaker: spkOn,
        onSpeakingChange: setSpk,
      } = propsRef.current;
      const targetVolume = spkOn ? 1.0 : 0.22;

      const finish = () => {
        isSpeakingRef.current = false;
        if (mountedRef.current) setSpk(false);
        // Reset recorder to a brand-new clean clip right after AI finishes speaking
        const rec = mediaRecorderRef.current;
        if (rec && rec.state === "recording") {
          hasSpeechRef.current = false;
          forceSubmitRef.current = false;
          try {
            rec.stop();
          } catch {
            // ignore
          }
        }
      };
      const start = () => {
        isSpeakingRef.current = true;
        if (mountedRef.current) setSpk(true);
      };

      if (!isMock) {
        try {
          const res = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text,
              languageCode: p.language || lang,
              voiceGender: p.voiceGender || "female",
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              audioBase64?: string;
              mimeType?: string;
            };
            if (data.audioBase64 && mountedRef.current) {
              stopAudioRef.current = playOnPersistentAudio(
                data.audioBase64,
                data.mimeType || "audio/mpeg",
                targetVolume,
                start,
                finish,
              );
              return;
            }
          }
        } catch {
          // Fallback smoothly to browser speechSynthesis
        }
      }

      stopAudioRef.current = speakBrowserTts(
        text,
        p.language || lang,
        targetVolume,
        start,
        finish,
      );
    },
    [playOnPersistentAudio],
  );

  const runMockTurn = useCallback(
    async (forceCatchphrase: boolean) => {
      if (isBusyRef.current || !mountedRef.current) return;
      isBusyRef.current = true;

      try {
        const {
          riderName: name,
          persona: p,
          catchphrases: phrases,
          covertSosEscalated: alreadyEscalated,
          onTurnAnalyzed: reportTurn,
        } = propsRef.current;

        const step = mockStepRef.current;
        mockStepRef.current += 1;

        const triggerNow = forceCatchphrase || (!alreadyEscalated && step >= 1);
        const primaryPhrase = phrases[0] || "blue file bag mein hai";
        const now = new Date().toISOString();

        let transcript: string;
        let reply: string;
        let prism: PrismScore;
        let triggered = false;
        let matchedReason: string | null = null;

        if (triggerNow && !alreadyEscalated) {
          transcript = `Haan ${p.displayName}, woh ${primaryPhrase}, bas 10 minute mein pahunch rahi hoon.`;
          reply = p.covertReassuranceLine;
          prism = {
            safePhraseTriggered: 0.95,
            distressProbability: 0.86,
            urgencyLevel: 8.9,
            timestamp: now,
          };
          triggered = true;
          matchedReason = `Sarvam Prism (Mock): Secret catchphrase matched ("${primaryPhrase}")`;
        } else if (alreadyEscalated) {
          transcript = `Haan bas main gate ke paas hi pahunch rahi hoon, line par rehna.`;
          reply = `Haan ${name}, bilkul chinta mat karo. Main aur bhaiya bahar hi khade hain, phone mat rakhna.`;
          prism = {
            safePhraseTriggered: 0.32,
            distressProbability: 0.78,
            urgencyLevel: 8.2,
            timestamp: now,
          };
          triggered = false;
        } else {
          transcript = `Haan ${p.displayName}, cab mein baith gayi hoon, thoda traffic hai.`;
          reply = `Achha theek hai ${name}, aaram se aao. Main gate ke paas hi wait kar raha hoon.`;
          prism = {
            safePhraseTriggered: 0.06,
            distressProbability: 0.14,
            urgencyLevel: 1.5,
            timestamp: now,
          };
          triggered = false;
        }

        const nextTurns: ChatTurn[] = [
          ...turnsRef.current,
          { role: "user", content: transcript },
          { role: "assistant", content: reply },
        ];
        turnsRef.current = nextTurns.slice(-4);

        reportTurn({ transcript, reply, prism, triggered, matchedReason });
        await speakLine(reply);
      } finally {
        isBusyRef.current = false;
      }
    },
    [speakLine],
  );

  const processLiveAudioClip = useCallback(
    async (rawBlob: Blob) => {
      if (isBusyRef.current || !mountedRef.current) return;
      if (turnCountRef.current >= MAX_LIVE_TURNS) return;
      if (rawBlob.size < 1200) return;

      isBusyRef.current = true;

      try {
        const {
          riderName: name,
          persona: p,
          catchphrases: phrases,
          language: lang,
          covertSosEscalated: alreadyEscalated,
          onTurnAnalyzed: reportTurn,
        } = propsRef.current;

        // Convert to clean 16kHz mono WAV (or clean MIME without ;codecs=opus) for Saaras v4
        propsRef.current.onStatusChange?.(`stt: uploading (${Math.round(rawBlob.size / 1024)}KB)`);
        const { blob: uploadBlob, filename } = await convertBlobToCleanUpload(
          rawBlob,
          audioCtxRef.current,
        );

        // 1. STT via Sarvam Saaras v4 (codemix)
        const form = new FormData();
        form.append("file", uploadBlob, filename);
        form.append("languageCode", p.language || lang);

        const sttRes = await fetch("/api/stt", {
          method: "POST",
          body: form,
        });
        if (!sttRes.ok) {
          const errText = await sttRes.text().catch(() => "");
          console.warn("[VoiceCallEngine] STT failed:", sttRes.status, errText);
          propsRef.current.onStatusChange?.(`stt err ${sttRes.status}: ${errText.slice(0, 40)}`);
          return;
        }

        const sttData = (await sttRes.json()) as { transcript?: string };
        const transcript = (sttData.transcript || "").trim();
        if (!transcript || transcript.length < 2) {
          propsRef.current.onStatusChange?.("stt: no speech heard");
          return;
        }
        // Only count real non-empty spoken turns toward the 8-turn cap
        turnCountRef.current += 1;
        propsRef.current.onStatusChange?.(`prism+chat: "${transcript.slice(0, 26)}"`);

        // 2. Parallel Sarvam Prism + Sarvam 105B Conversations
        const [prismRes, chatRes] = await Promise.all([
          fetch("/api/prism", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              transcript,
              catchphrases: phrases,
              riderName: name,
            }),
          }),
          fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode: "decoy_turn",
              riderName: name,
              persona: {
                displayName: p.displayName,
                relationLabel: p.relationLabel,
                language: p.language || lang,
                covertReassuranceLine: p.covertReassuranceLine,
              },
              turns: turnsRef.current.slice(-4),
              latestUserTranscript: transcript,
              covertSosActive: alreadyEscalated,
            }),
          }),
        ]);

        const now = new Date().toISOString();
        let prism: PrismScore = {
          safePhraseTriggered: 0,
          distressProbability: 0,
          urgencyLevel: 0,
          timestamp: now,
        };
        let triggered = false;
        let matchedReason: string | null = null;

        if (prismRes.ok) {
          const pData = (await prismRes.json()) as {
            score?: PrismScore;
            triggered?: boolean;
            matchedReason?: string | null;
          };
          if (pData.score) prism = pData.score;
          triggered = Boolean(pData.triggered);
          matchedReason = pData.matchedReason ?? null;
        } else {
          console.warn("[VoiceCallEngine] Prism error:", prismRes.status);
        }

        let reply =
          triggered || alreadyEscalated
            ? p.covertReassuranceLine
            : `Haan ${name}, main line par hi hoon.`;
        if (chatRes.ok) {
          const cData = (await chatRes.json()) as { reply?: string };
          if (cData.reply) {
            reply =
              triggered && !alreadyEscalated
                ? p.covertReassuranceLine
                : cData.reply;
          }
        }

        const nextTurns: ChatTurn[] = [
          ...turnsRef.current,
          { role: "user", content: transcript },
          { role: "assistant", content: reply },
        ];
        turnsRef.current = nextTurns.slice(-4);

        reportTurn({ transcript, reply, prism, triggered, matchedReason });

        // 3. Speak decoy response via Sarvam Bulbul v4 Flash on the persistent audio player
        propsRef.current.onStatusChange?.(
          `tts: speaking (turn ${turnCountRef.current}/${MAX_LIVE_TURNS})`,
        );
        await speakLine(reply);
      } catch (err) {
        console.warn("[VoiceCallEngine] Turn error:", err);
        propsRef.current.onStatusChange?.(
          `err: ${err instanceof Error ? err.message.slice(0, 40) : "turn failed"}`,
        );
      } finally {
        isBusyRef.current = false;
      }
    },
    [speakLine],
  );

  // Opening greeting on mount
  useEffect(() => {
    mountedRef.current = true;
    const greetingTimer = setTimeout(() => {
      if (mountedRef.current) {
        void speakLine(propsRef.current.persona.openingLine);
      }
    }, 350);

    return () => {
      mountedRef.current = false;
      clearTimeout(greetingTimer);
      stopAudioRef.current?.();
    };
  }, [speakLine]);

  // Live Mode MediaRecorder + Web Audio silence-detection VAD (1.4s silence / 7.5s cap)
  useEffect(() => {
    if (mockMode) return;
    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    let vadInterval: ReturnType<typeof setInterval> | null = null;

    const startRecordingCycle = () => {
      if (cancelled || !stream) return;
      if (turnCountRef.current >= MAX_LIVE_TURNS) return;
      try {
        const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/webm")
            ? "audio/webm"
            : MediaRecorder.isTypeSupported("audio/mp4")
              ? "audio/mp4"
              : "";
        const rec = mime
          ? new MediaRecorder(stream, { mimeType: mime })
          : new MediaRecorder(stream);

        chunksRef.current = [];
        hasSpeechRef.current = false;
        forceSubmitRef.current = false;
        const nowTs = Date.now();
        recStartedAtRef.current = nowTs;
        clipStartedAtRef.current = nowTs;
        lastLoudAtRef.current = nowTs;

        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            chunksRef.current.push(ev.data);
          }
        };

        rec.onstop = () => {
          const blob = new Blob(chunksRef.current, {
            type: rec.mimeType || "audio/webm",
          });
          const shouldSend =
            (hasSpeechRef.current || forceSubmitRef.current) &&
            !propsRef.current.isMuted &&
            !propsRef.current.isHeld;
          chunksRef.current = [];
          forceSubmitRef.current = false;

          if (shouldSend && !cancelled) {
            void processLiveAudioClip(blob).finally(() => {
              if (!cancelled) startRecordingCycle();
            });
          } else if (!cancelled) {
            setTimeout(() => {
              if (!cancelled) startRecordingCycle();
            }, 200);
          }
        };

        mediaRecorderRef.current = rec;
        rec.start(250);
      } catch {
        // Ignore recorder init failures gracefully
      }
    };

    const initMic = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          audioCtx = new AudioCtx();
          audioCtxRef.current = audioCtx;
          if (audioCtx.state === "suspended") {
            audioCtx.resume().catch(() => {});
          }
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 1024;
          // CRITICAL for Android Chrome: connect AnalyserNode to a 0-gain sink -> destination
          // so Chromium's audio render thread actually pulls microphone frames!
          const silentGain = audioCtx.createGain();
          silentGain.gain.value = 0;
          source.connect(analyser);
          analyser.connect(silentGain);
          silentGain.connect(audioCtx.destination);
          propsRef.current.onStatusChange?.(`mic: live (${audioCtx.state})`);

          const buf = new Float32Array(analyser.fftSize);
          let tickCount = 0;
          vadInterval = setInterval(() => {
            if (cancelled) return;
            if (audioCtx && audioCtx.state === "suspended") {
              audioCtx.resume().catch(() => {});
            }
            const rec = mediaRecorderRef.current;
            if (!rec || rec.state !== "recording") return;
            if (
              isBusyRef.current ||
              isSpeakingRef.current ||
              propsRef.current.isMuted ||
              propsRef.current.isHeld
            ) {
              clipStartedAtRef.current = Date.now();
              lastLoudAtRef.current = Date.now();
              hasSpeechRef.current = false;
              return;
            }

            analyser.getFloatTimeDomainData(buf);
            let sumSq = 0;
            for (let i = 0; i < buf.length; i += 1) {
              sumSq += buf[i] * buf[i];
            }
            const rms = Math.sqrt(sumSq / buf.length);
            const now = Date.now();

            // Adaptive ambient noise floor so fan/AC hum never falsely triggers STT
            const dynamicThreshold = Math.max(
              MIN_RMS_FLOOR,
              noiseFloorRef.current * 2.4,
            );
            if (!hasSpeechRef.current && rms < dynamicThreshold) {
              noiseFloorRef.current = noiseFloorRef.current * 0.92 + rms * 0.08;
            }

            tickCount += 1;
            if (tickCount % 7 === 0) {
              propsRef.current.onStatusChange?.(
                `rms:${rms.toFixed(3)} / thr:${dynamicThreshold.toFixed(3)} • ${
                  propsRef.current.isManualRecording
                    ? "REC"
                    : hasSpeechRef.current
                      ? "voice"
                      : "ready"
                }`,
              );
            }

            // While user is explicitly holding/toggling Record, don't auto-cut early
            if (propsRef.current.isManualRecording) {
              if (now - recStartedAtRef.current >= MAX_CLIP_MS) {
                forceSubmitRef.current = true;
                rec.stop();
              }
              return;
            }

            if (rms >= dynamicThreshold) {
              if (!hasSpeechRef.current) {
                clipStartedAtRef.current = now;
              }
              hasSpeechRef.current = true;
              lastLoudAtRef.current = now;
            }

            const speechElapsed = now - clipStartedAtRef.current;
            const totalRecElapsed = now - recStartedAtRef.current;
            const silenceElapsed = now - lastLoudAtRef.current;

            if (
              hasSpeechRef.current &&
              ((silenceElapsed >= SILENCE_MS && speechElapsed >= MIN_SPEECH_MS) ||
                speechElapsed >= MAX_CLIP_MS ||
                totalRecElapsed >= 10_000)
            ) {
              rec.stop();
            } else if (!hasSpeechRef.current && totalRecElapsed >= MAX_CLIP_MS) {
              rec.stop();
            }
          }, 150);
        }

        startRecordingCycle();
      } catch (err) {
        console.warn("[VoiceCallEngine] Mic permission/init error:", err);
        propsRef.current.onStatusChange?.(
          `mic err: ${err instanceof Error ? err.message.slice(0, 35) : "denied"}`,
        );
      }
    };

    void initMic();

    return () => {
      cancelled = true;
      if (vadInterval) clearInterval(vadInterval);
      try {
        if (mediaRecorderRef.current?.state === "recording") {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      mediaRecorderRef.current = null;
      audioCtxRef.current = null;
      stream?.getTracks().forEach((t) => t.stop());
      audioCtx?.close().catch(() => {});
    };
  }, [mockMode, processLiveAudioClip]);

  // Explicit Record toggle start: reset recorder to a clean fresh clip when turned ON
  const prevManualRecRef = useRef(isManualRecording);
  useEffect(() => {
    if (isManualRecording === prevManualRecRef.current) return;
    prevManualRecRef.current = isManualRecording;
    if (propsRef.current.mockMode) return;

    const rec = mediaRecorderRef.current;
    if (isManualRecording && rec && rec.state === "recording" && !isBusyRef.current) {
      hasSpeechRef.current = false;
      forceSubmitRef.current = false;
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
  }, [isManualRecording]);

  // Manual tap-to-send override (Avatar or finishing Record)
  const prevManualRef = useRef(manualSendSeq);
  useEffect(() => {
    if (manualSendSeq === prevManualRef.current) return;
    prevManualRef.current = manualSendSeq;

    if (audioCtxRef.current?.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }

    if (propsRef.current.mockMode) {
      void runMockTurn(false);
      return;
    }

    const rec = mediaRecorderRef.current;
    if (rec && rec.state === "recording" && !isBusyRef.current) {
      forceSubmitRef.current = true;
      rec.stop();
    }
  }, [manualSendSeq, runMockTurn]);

  // Explicit simulated Prism catchphrase trigger (from Keypad dtmf_test)
  const prevSimRef = useRef(simulatePrismSeq);
  useEffect(() => {
    if (simulatePrismSeq === prevSimRef.current) return;
    prevSimRef.current = simulatePrismSeq;
    void runMockTurn(true);
  }, [simulatePrismSeq, runMockTurn]);

  return null;
}
