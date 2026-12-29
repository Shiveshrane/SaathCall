"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ConversationAgent as SarvamConversationAgent,
  InteractionConfig as SarvamInteractionConfig,
} from "@sarvam/voice-agents-sdk/browser";
import { FastBrowserAudioInterface } from "@/lib/fastVoiceAudio";
import { DEFAULT_OPENING_BY_LANG } from "@/lib/mockData";
import {
  consumePrefetchedSignedUrl,
  getPreloadedVoiceAgentConfig,
  getPreloadedVoiceAgentSdk,
  type VoiceAgentConfigResponse,
} from "@/lib/voiceAgentPreload";
import type {
  ChatTurn,
  PersonaConfig,
  PrismScore,
  SupportedLanguage,
} from "@/lib/types";

export const MAX_LIVE_TURNS = 8;
export const MAX_VOICE_AGENT_SECONDS = 90;

const SILENCE_MS = 1500;
const MAX_CLIP_MS = 8000;
const MIN_SPEECH_MS = 600;
const MIN_RMS_FLOOR = 0.028;

/**
 * Keeps the Voice Agent's initial_bot_message ultra-short (2-4 words) so Sarvam
 * streams the first "Hello" as fast as possible (~1-2s instead of waiting to
 * synthesize a long multi-clause sentence).
 */
function buildFastOpeningGreeting(
  openingLine: string,
  language: SupportedLanguage,
): string {
  const clean = openingLine.trim();
  const fallback = DEFAULT_OPENING_BY_LANG[language] || "Hello beta?";
  if (!clean) return fallback;
  if (
    language !== "hi-IN" &&
    language !== "en-IN" &&
    /^(hello beta|hey,\s*hello|hello\?\s*kahan)/i.test(clean)
  ) {
    return fallback;
  }
  if (clean.length <= 36) return clean;
  const firstClause = clean.split(/[?,.!]/)[0]?.trim();
  if (firstClause && firstClause.length >= 4 && firstClause.length <= 36) {
    return `${firstClause}?`;
  }
  return fallback;
}

type LiveEngineMode = "resolving" | "voice-agent" | "clip-fallback";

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
  /** Incrementing this counter flushes current recording (Clip Live) or runs next mock turn (Mock) */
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

function mapLanguageToSarvamName(
  code: SupportedLanguage,
): NonNullable<SarvamInteractionConfig["initial_language_name"]> {
  type LangName = NonNullable<SarvamInteractionConfig["initial_language_name"]>;
  switch (code) {
    case "hi-IN":
      return "Hindi" as LangName;
    case "mr-IN":
      return "Marathi" as LangName;
    case "gu-IN":
      return "Gujarati" as LangName;
    case "bn-IN":
      return "Bengali" as LangName;
    case "ta-IN":
      return "Tamil" as LangName;
    case "te-IN":
      return "Telugu" as LangName;
    case "kn-IN":
      return "Kannada" as LangName;
    case "ml-IN":
      return "Malayalam" as LangName;
    case "pa-IN":
      return "Punjabi" as LangName;
    case "or-IN":
      return "Odia" as LangName;
    case "en-IN":
    default:
      return "English" as LangName;
  }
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
  const baseMime =
    (rawBlob.type || "audio/webm").split(";")[0].trim() || "audio/webm";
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
  voiceGender: "male" | "female",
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
    const voices = window.speechSynthesis.getVoices?.() || [];
    const langPrefix = (lang || "hi-IN").split("-")[0].toLowerCase();
    const langPool = voices.filter((v) =>
      (v.lang || "").toLowerCase().startsWith(langPrefix),
    );
    const pool = langPool.length > 0 ? langPool : voices;
    const maleRe = /\b(rishi|neel|daniel|alex|aaron|arthur|david|mark|male)\b/i;
    const femaleRe = /\b(lekha|vani|isha|samantha|karen|veena|zira|heera|female)\b/i;
    const matched = pool.find((v) =>
      voiceGender === "male" ? maleRe.test(v.name) : femaleRe.test(v.name),
    );
    if (matched) {
      utter.voice = matched;
    } else {
      utter.pitch = voiceGender === "male" ? 0.84 : 1.16;
    }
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
  const [liveEngineMode, setLiveEngineMode] = useState<LiveEngineMode>(
    mockMode ? "clip-fallback" : "resolving",
  );

  const isBusyRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const turnCountRef = useRef(0);
  const mockStepRef = useRef(0);
  const turnsRef = useRef<ChatTurn[]>([]);
  const mountedRef = useRef(true);
  const stopAudioRef = useRef<(() => void) | null>(null);
  const clipGreetingSpokenRef = useRef(false);

  // Voice Agent SDK refs
  const agentRef = useRef<SarvamConversationAgent | null>(null);
  const agentAudioRef = useRef<FastBrowserAudioInterface | null>(null);
  const lastBotReplyRef = useRef<string>("");
  const lastUserTranscriptRef = useRef<{ text: string; at: number }>({
    text: "",
    at: 0,
  });

  // Single persistent HTMLAudioElement reused across ALL clip/mock turns (prevents Android autoplay blocks!)
  const persistentAudioRef = useRef<HTMLAudioElement | null>(null);

  // Live clip fallback MediaRecorder + VAD refs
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

  // Initialize persistent HTMLAudioElement for Mock / Clip fallback mode
  useEffect(() => {
    if (typeof window === "undefined") return;
    mountedRef.current = true;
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
      mountedRef.current = false;
      window.removeEventListener("pointerdown", unlockOnGesture);
      stopAudioRef.current?.();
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

  // Live-adjust volume immediately whenever user toggles Speaker or Hold
  useEffect(() => {
    const vol = isHeld ? 0.0 : isSpeaker ? 1.0 : 0.22;
    if (persistentAudioRef.current) {
      persistentAudioRef.current.volume = vol;
    }
    if (agentAudioRef.current) {
      agentAudioRef.current.setOutputGain(isHeld ? 0.0 : isSpeaker ? 1.0 : 0.25);
    }
  }, [isSpeaker, isHeld]);

  // Live-sync Mute / Hold state into the Sarvam Voice Agent WebSocket
  useEffect(() => {
    const agent = agentRef.current;
    if (!agent || !agent.isConnected()) return;
    if (isMuted || isHeld) {
      agent.mute();
    } else {
      agent.unmute();
    }
  }, [isMuted, isHeld]);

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
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: mimeType || "audio/mpeg" });
        objectUrl = URL.createObjectURL(blob);

        audio.pause();
        audio.src = objectUrl;
        audio.volume = Math.max(0, Math.min(1, volume));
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
        isHeld: held,
        onSpeakingChange: setSpk,
      } = propsRef.current;
      const targetVolume = held ? 0.0 : spkOn ? 1.0 : 0.22;

      const finish = () => {
        isSpeakingRef.current = false;
        if (mountedRef.current) setSpk(false);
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
        p.voiceGender || "female",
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

  // Silent background Sarvam Prism scoring for live Voice Agent utterances
  const analyzeTranscriptWithPrism = useCallback(async (transcript: string) => {
    const clean = transcript.trim();
    if (clean.length < 2) return;

    // Deduplicate identical partial/repeated transcripts within 5s
    const norm = clean.toLowerCase();
    const nowMs = Date.now();
    if (
      lastUserTranscriptRef.current.text === norm &&
      nowMs - lastUserTranscriptRef.current.at < 5000
    ) {
      return;
    }
    lastUserTranscriptRef.current = { text: norm, at: nowMs };

    try {
      const {
        riderName: name,
        catchphrases: phrases,
        onTurnAnalyzed: reportTurn,
      } = propsRef.current;

      const res = await fetch("/api/prism", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: clean,
          catchphrases: phrases,
          riderName: name,
        }),
      });
      if (!res.ok || !mountedRef.current) return;

      const pData = (await res.json()) as {
        score?: PrismScore;
        triggered?: boolean;
        matchedReason?: string | null;
      };
      if (!pData.score) return;

      reportTurn({
        transcript: clean,
        reply: lastBotReplyRef.current || "",
        prism: pData.score,
        triggered: Boolean(pData.triggered),
        matchedReason: pData.matchedReason ?? null,
      });
    } catch {
      // Never interrupt the live voice stream if Prism fails transiently
    }
  }, []);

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

        propsRef.current.onStatusChange?.(
          `stt: uploading (${Math.round(rawBlob.size / 1024)}KB)`,
        );
        const { blob: uploadBlob, filename } = await convertBlobToCleanUpload(
          rawBlob,
          audioCtxRef.current,
        );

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
          propsRef.current.onStatusChange?.(
            `stt err ${sttRes.status}: ${errText.slice(0, 40)}`,
          );
          return;
        }

        const sttData = (await sttRes.json()) as { transcript?: string };
        const transcript = (sttData.transcript || "").trim();
        if (!transcript || transcript.length < 2) {
          propsRef.current.onStatusChange?.("stt: no speech heard");
          return;
        }
        turnCountRef.current += 1;
        propsRef.current.onStatusChange?.(
          `prism+chat: "${transcript.slice(0, 26)}"`,
        );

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

  // Path 1: Try Sarvam Voice Agents (real-time sub-second WebSocket) in Live Mode;
  // automatically fall back to Path 2 (Saaras v4 + 105B + Bulbul v4 Flash clip pipeline) if unconfigured or fails.
  useEffect(() => {
    if (mockMode) {
      setLiveEngineMode("clip-fallback");
      return;
    }

    let cancelled = false;
    let activeAgent: SarvamConversationAgent | null = null;
    let capTimer: ReturnType<typeof setTimeout> | null = null;

    const bootVoiceAgentOrFallback = async () => {
      setLiveEngineMode("resolving");
      propsRef.current.onStatusChange?.("agent: connecting...");

      // Uses preloaded config + preloaded SDK chunk when warmed on Home/Disguise mount (0ms wait)
      let cfg: VoiceAgentConfigResponse | null = null;
      try {
        cfg = await getPreloadedVoiceAgentConfig();
      } catch {
        // Fall through to clip mode
      }

      if (cancelled) return;

      if (!cfg?.enabled || !cfg.orgId || !cfg.workspaceId || !cfg.appId) {
        propsRef.current.onStatusChange?.("agent: not configured -> clip mode");
        setLiveEngineMode("clip-fallback");
        return;
      }

      try {
        const sdk = await getPreloadedVoiceAgentSdk();
        if (cancelled) return;

        const {
          riderName: rName,
          persona: p,
          language: lang,
          isSpeaker: spkOn,
          isHeld: held,
        } = propsRef.current;

        const audioInterface = new FastBrowserAudioInterface(16000, {
          outputGain: held ? 0.0 : spkOn ? 1.0 : 0.25,
          outputLevelCallback: (level) => {
            if (!mountedRef.current) return;
            const speaking = level.rms > 0.015;
            if (speaking && !isSpeakingRef.current) {
              isSpeakingRef.current = true;
              propsRef.current.onSpeakingChange(true);
            }
          },
        });
        agentAudioRef.current = audioInterface;

        const agentLang = p.language || lang;
        const fastGreeting = buildFastOpeningGreeting(p.openingLine, agentLang);
        const timingMetrics = { urlMs: -1, wsMs: -1, audioMs: -1 };

        const resolvedAppId =
          p.voiceGender === "female"
            ? cfg.femaleAppId || cfg.appId
            : cfg.maleAppId || cfg.appId;

        const agent = new sdk.ConversationAgent({
          apiKey: "",
          baseUrl: "/api/voice-agent/",
          config: {
            org_id: cfg.orgId,
            workspace_id: cfg.workspaceId,
            app_id: resolvedAppId,
            ...(cfg.version !== undefined ? { version: cfg.version } : {}),
            user_identifier: `rider-${Math.random().toString(36).slice(2, 10)}`,
            user_identifier_type: "custom",
            interaction_type: sdk.InteractionType.CALL,
            input_sample_rate: 16000,
            output_sample_rate: 16000,
            agent_variables: {
              rider_name: rName,
              persona_name: p.displayName,
              relation: p.relationLabel,
              voice_gender: p.voiceGender,
              language: mapLanguageToSarvamName(agentLang),
              reassurance_line: p.covertReassuranceLine,
            },
            initial_language_name: mapLanguageToSarvamName(agentLang),
            initial_bot_message: fastGreeting,
          },
          audioInterface,
          telemetryCallback: (evt) => {
            if (!mountedRef.current) return;
            const props = (evt.properties || {}) as Record<string, unknown>;
            if (evt.name === "signed_url_received" && typeof props.durationMs === "number") {
              timingMetrics.urlMs = Math.round(props.durationMs);
            } else if (evt.name === "ws_connected" && typeof props.durationMs === "number") {
              timingMetrics.wsMs = Math.round(props.durationMs);
            } else if (
              evt.name === "first_audio_packet_received" &&
              typeof props.latencyMs === "number"
            ) {
              timingMetrics.audioMs = Math.round(props.latencyMs);
              propsRef.current.onStatusChange?.(
                `agent: live (url:${timingMetrics.urlMs}ms ws:${timingMetrics.wsMs}ms 1st:${timingMetrics.audioMs}ms)`,
              );
            }
          },
          stateCallback: (nextState) => {
            if (!mountedRef.current) return;
            if (nextState === sdk.AgentState.SPEAKING) {
              isSpeakingRef.current = true;
              propsRef.current.onSpeakingChange(true);
              if (timingMetrics.audioMs < 0) {
                propsRef.current.onStatusChange?.("agent: speaking (live ws)");
              }
            } else if (nextState === sdk.AgentState.LISTENING) {
              isSpeakingRef.current = false;
              propsRef.current.onSpeakingChange(false);
              propsRef.current.onStatusChange?.(
                timingMetrics.audioMs >= 0
                  ? `agent: live (1st:${timingMetrics.audioMs}ms)`
                  : "agent: live (sub-second)",
              );
            } else if (nextState === sdk.AgentState.ERROR) {
              isSpeakingRef.current = false;
              propsRef.current.onSpeakingChange(false);
              propsRef.current.onStatusChange?.("agent: ws error");
            }
          },
          transcriptCallback: async (msg) => {
            if (!mountedRef.current) return;
            const role = String(msg.role || "").toLowerCase();
            const content = String(msg.content || "").trim();
            if (!content) return;
            if (role === "bot" || role === "assistant") {
              lastBotReplyRef.current = content;
              return;
            }
            if (role === "user") {
              propsRef.current.onStatusChange?.(
                `agent prism: "${content.slice(0, 24)}"`,
              );
              await analyzeTranscriptWithPrism(content);
            }
          },
          endCallback: async () => {
            if (!mountedRef.current) return;
            isSpeakingRef.current = false;
            propsRef.current.onSpeakingChange(false);
          },
        });

        // If we already prefetched a fresh signed URL during IncomingCallScreen / tap gesture,
        // skip the redundant 1-1.5s HTTP round-trip!
        const innerAgent = (
          agent as unknown as {
            agent?: {
              getSignedUrl?: () => Promise<{ signedUrl: string; referenceId: string }>;
              addUserIdentifierParamsToString?: (u: string) => string;
              modifySignedUrlString?: (u: string) => string;
            };
          }
        ).agent;
        if (
          innerAgent &&
          typeof innerAgent.getSignedUrl === "function" &&
          typeof innerAgent.addUserIdentifierParamsToString === "function" &&
          typeof innerAgent.modifySignedUrlString === "function"
        ) {
          const origGetSignedUrl = innerAgent.getSignedUrl.bind(innerAgent);
          innerAgent.getSignedUrl = async () => {
            const prefetched = await consumePrefetchedSignedUrl(resolvedAppId);
            if (prefetched) {
              timingMetrics.urlMs = 0;
              let signedUrl = innerAgent.addUserIdentifierParamsToString!(prefetched.url);
              signedUrl = innerAgent.modifySignedUrlString!(signedUrl);
              return { signedUrl, referenceId: prefetched.reference_id };
            }
            return origGetSignedUrl();
          };
        }

        activeAgent = agent;
        agentRef.current = agent;
        await agent.start();

        const connected = await agent.waitForConnect(12);
        if (!connected) {
          throw new Error("Voice Agent WebSocket connect timeout");
        }
        if (cancelled) {
          await agent.stop();
          return;
        }

        if (propsRef.current.isMuted || propsRef.current.isHeld) {
          agent.mute();
        }
        setLiveEngineMode("voice-agent");
        propsRef.current.onStatusChange?.("agent: live (sub-second)");

        // Hard 90-second billing guardrail to protect hackathon credits
        capTimer = setTimeout(() => {
          propsRef.current.onStatusChange?.("agent: 90s credit cap reached");
          void agent.stop().catch(() => {});
        }, MAX_VOICE_AGENT_SECONDS * 1000);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "agent failed";
        console.warn("[VoiceCallEngine] Voice Agent fallback:", msg);
        if (activeAgent) {
          await activeAgent.stop().catch(() => {});
          activeAgent = null;
        }
        agentRef.current = null;
        agentAudioRef.current = null;
        if (!cancelled) {
          propsRef.current.onStatusChange?.(
            `agent fallback -> clip (${msg.slice(0, 28)})`,
          );
          setLiveEngineMode("clip-fallback");
        }
      }
    };

    void bootVoiceAgentOrFallback();

    return () => {
      cancelled = true;
      if (capTimer) clearTimeout(capTimer);
      agentAudioRef.current = null;
      const toStop = activeAgent || agentRef.current;
      agentRef.current = null;
      if (toStop) {
        void toStop.stop().catch(() => {});
      }
      isSpeakingRef.current = false;
      propsRef.current.onSpeakingChange(false);
    };
  }, [mockMode, analyzeTranscriptWithPrism]);

  // Opening greeting for Mock Mode and Clip Fallback Mode only
  // (Voice Agent Mode speaks initial_bot_message automatically over WebSocket)
  useEffect(() => {
    if (!mockMode && liveEngineMode !== "clip-fallback") return;
    if (clipGreetingSpokenRef.current) return;
    clipGreetingSpokenRef.current = true;

    const greetingTimer = setTimeout(() => {
      if (mountedRef.current) {
        void speakLine(propsRef.current.persona.openingLine);
      }
    }, 350);

    return () => {
      clearTimeout(greetingTimer);
    };
  }, [mockMode, liveEngineMode, speakLine]);

  // Path 2: Live Mode MediaRecorder + Web Audio silence-detection VAD (only when clip-fallback is active)
  useEffect(() => {
    if (mockMode || liveEngineMode !== "clip-fallback") return;
    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      propsRef.current.onStatusChange?.("mic: unavailable in browser");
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
        propsRef.current.onStatusChange?.("mic: permission denied");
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
  }, [mockMode, liveEngineMode, processLiveAudioClip]);

  // Explicit Record toggle start (clip fallback mode)
  const prevManualRecRef = useRef(isManualRecording);
  useEffect(() => {
    if (isManualRecording === prevManualRecRef.current) return;
    prevManualRecRef.current = isManualRecording;
    if (propsRef.current.mockMode || liveEngineMode !== "clip-fallback") return;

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
  }, [isManualRecording, liveEngineMode]);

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

    if (liveEngineMode !== "clip-fallback") return;

    const rec = mediaRecorderRef.current;
    if (rec && rec.state === "recording" && !isBusyRef.current) {
      forceSubmitRef.current = true;
      rec.stop();
    }
  }, [manualSendSeq, liveEngineMode, runMockTurn]);

  // Explicit simulated Prism catchphrase trigger (from Keypad dtmf_test)
  const prevSimRef = useRef(simulatePrismSeq);
  useEffect(() => {
    if (simulatePrismSeq === prevSimRef.current) return;
    prevSimRef.current = simulatePrismSeq;
    void runMockTurn(true);
  }, [simulatePrismSeq, runMockTurn]);

  return null;
}
