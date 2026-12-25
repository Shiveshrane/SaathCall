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
const MIN_SPEECH_MS = 400;
const RMS_SPEECH_THRESHOLD = 0.011;

interface VoiceCallEngineProps {
  riderName: string;
  persona: PersonaConfig;
  catchphrases: string[];
  language: SupportedLanguage;
  mockMode: boolean;
  isMuted: boolean;
  isSpeaker: boolean;
  isHeld: boolean;
  covertSosEscalated: boolean;
  /** Incrementing this counter flushes current recording (Live) or runs next mock turn (Mock) */
  manualSendSeq: number;
  /** Incrementing this counter forces a simulated Prism catchphrase turn in Mock Mode */
  simulatePrismSeq: number;
  onSpeakingChange: (speaking: boolean) => void;
  onTurnAnalyzed: (payload: {
    transcript: string;
    reply: string;
    prism: PrismScore;
    triggered: boolean;
    matchedReason: string | null;
  }) => void;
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
    utter.onstart = onStart;
    utter.onend = onEnd;
    utter.onerror = onEnd;
    window.speechSynthesis.speak(utter);
    return () => {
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

function playBase64Audio(
  base64: string,
  mimeType: string,
  volume: number,
  onStart: () => void,
  onEnd: () => void,
  onAudioRef?: (audio: HTMLAudioElement | null) => void,
): () => void {
  try {
    const audio = new Audio(`data:${mimeType};base64,${base64}`);
    audio.volume = Math.max(0.05, Math.min(1, volume));
    onAudioRef?.(audio);
    let ended = false;
    const done = () => {
      if (ended) return;
      ended = true;
      clearTimeout(safetyTimer);
      onAudioRef?.(null);
      onEnd();
    };
    const safetyTimer = setTimeout(done, 14_000);
    audio.onplay = onStart;
    audio.onended = done;
    audio.onerror = done;
    onStart();
    audio.play().catch(done);
    return () => {
      clearTimeout(safetyTimer);
      try {
        audio.pause();
        audio.src = "";
      } catch {
        // ignore
      }
      if (!ended) {
        ended = true;
        onAudioRef?.(null);
      }
    };
  } catch {
    onAudioRef?.(null);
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
  covertSosEscalated,
  manualSendSeq,
  simulatePrismSeq,
  onSpeakingChange,
  onTurnAnalyzed,
}: VoiceCallEngineProps) {
  const isBusyRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const turnCountRef = useRef(0);
  const mockStepRef = useRef(0);
  const turnsRef = useRef<ChatTurn[]>([]);
  const mountedRef = useRef(true);
  const stopAudioRef = useRef<(() => void) | null>(null);
  const activeAudioElRef = useRef<HTMLAudioElement | null>(null);

  // Live MediaRecorder + VAD refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const hasSpeechRef = useRef(false);
  const clipStartedAtRef = useRef(0);
  const lastLoudAtRef = useRef(0);
  const forceSubmitRef = useRef(false);

  // Latest prop refs (keeps effects dependency-stable)
  const propsRef = useRef({
    riderName,
    persona,
    catchphrases,
    language,
    mockMode,
    isMuted,
    isSpeaker,
    isHeld,
    covertSosEscalated,
    onSpeakingChange,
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
    covertSosEscalated,
    onSpeakingChange,
    onTurnAnalyzed,
  };

  // Live-adjust volume immediately whenever user toggles Speaker ON/OFF
  useEffect(() => {
    if (activeAudioElRef.current) {
      activeAudioElRef.current.volume = isSpeaker ? 1.0 : 0.22;
    }
  }, [isSpeaker]);

  const speakLine = useCallback(async (text: string) => {
    if (!mountedRef.current || !text.trim()) return;
    stopAudioRef.current?.();
    const {
      mockMode: isMock,
      persona: p,
      language: lang,
      isSpeaker: spkOn,
      onSpeakingChange: setSpk,
    } = propsRef.current;
    // Ear-level quiet volume by default; full loudspeaker ONLY when Speaker is toggled ON
    const targetVolume = spkOn ? 1.0 : 0.22;

    const finish = () => {
      isSpeakingRef.current = false;
      if (mountedRef.current) setSpk(false);
      // Reset recorder to a fresh clip right after AI finishes speaking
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
            stopAudioRef.current = playBase64Audio(
              data.audioBase64,
              data.mimeType || "audio/mpeg",
              targetVolume,
              start,
              finish,
              (el) => {
                activeAudioElRef.current = el;
              },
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
  }, []);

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
    async (audioBlob: Blob) => {
      if (isBusyRef.current || !mountedRef.current) return;
      if (turnCountRef.current >= MAX_LIVE_TURNS) return;
      if (audioBlob.size < 1500) return;

      isBusyRef.current = true;
      turnCountRef.current += 1;

      try {
        const {
          riderName: name,
          persona: p,
          catchphrases: phrases,
          language: lang,
          covertSosEscalated: alreadyEscalated,
          onTurnAnalyzed: reportTurn,
        } = propsRef.current;

        // 1. STT via Sarvam Saaras v4 (codemix)
        const ext = audioBlob.type.includes("mp4")
          ? "mp4"
          : audioBlob.type.includes("ogg")
            ? "ogg"
            : "webm";
        const form = new FormData();
        form.append("file", audioBlob, `turn.${ext}`);
        form.append("languageCode", p.language || lang);

        const sttRes = await fetch("/api/stt", {
          method: "POST",
          body: form,
        });
        if (!sttRes.ok) return;

        const sttData = (await sttRes.json()) as { transcript?: string };
        const transcript = (sttData.transcript || "").trim();
        if (!transcript || transcript.length < 2) return;

        // 2. Parallel Sarvam Prism + Sarvam 105B Conversations (cuts latency in half!)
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
            // If Prism JUST triggered on this turn while chat ran in parallel, use calm deterrence line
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

        // 3. Speak decoy response via Sarvam Bulbul v4 Flash
        await speakLine(reply);
      } catch {
        // Keep call screen completely calm even on transient network drops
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
    }, 500);

    return () => {
      mountedRef.current = false;
      clearTimeout(greetingTimer);
      stopAudioRef.current?.();
    };
  }, [speakLine]);

  // Live Mode MediaRecorder + Web Audio silence-detection VAD (1.6s silence / 8s cap)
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
            : "";
        const rec = mime
          ? new MediaRecorder(stream, { mimeType: mime })
          : new MediaRecorder(stream);

        chunksRef.current = [];
        hasSpeechRef.current = false;
        forceSubmitRef.current = false;
        clipStartedAtRef.current = Date.now();
        lastLoudAtRef.current = Date.now();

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
            }, 250);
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
          source.connect(analyser);

          const buf = new Float32Array(analyser.fftSize);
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
              // Keep clip window fresh while AI speaks so we don't cut off immediately after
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

            if (rms >= RMS_SPEECH_THRESHOLD) {
              if (!hasSpeechRef.current) {
                clipStartedAtRef.current = now;
              }
              hasSpeechRef.current = true;
              lastLoudAtRef.current = now;
            }

            const elapsed = now - clipStartedAtRef.current;
            const silenceElapsed = now - lastLoudAtRef.current;

            if (
              hasSpeechRef.current &&
              ((silenceElapsed >= SILENCE_MS && elapsed >= MIN_SPEECH_MS) ||
                elapsed >= MAX_CLIP_MS)
            ) {
              rec.stop();
            } else if (!hasSpeechRef.current && elapsed >= MAX_CLIP_MS) {
              // Flush silent buffer cleanly without calling API
              rec.stop();
            }
          }, 150);
        }

        startRecordingCycle();
      } catch {
        // Mic permission denied — call UI continues cleanly without errors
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

  // Manual tap-to-send override (Avatar or Record button)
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
