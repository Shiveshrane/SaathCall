"use client";

import { useEffect, useRef } from "react";
import { ArrowLeft, Phone, PhoneOff, UserRound } from "lucide-react";
import { prefetchVoiceAgentSignedUrl } from "@/lib/voiceAgentPreload";
import type { PersonaConfig } from "@/lib/types";

interface IncomingCallScreenProps {
  persona: PersonaConfig;
  onAccept: () => void;
  onDecline: () => void;
}

export default function IncomingCallScreen({
  persona,
  onAccept,
  onDecline,
}: IncomingCallScreenProps) {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const vibIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onDeclineRef = useRef(onDecline);
  onDeclineRef.current = onDecline;

  useEffect(() => {
    const playChime = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;

        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") {
          ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime;
        const notes = [
          { freq: 440, start: 0, dur: 0.45 },
          { freq: 480, start: 0, dur: 0.45 },
          { freq: 440, start: 0.58, dur: 0.45 },
          { freq: 480, start: 0.58, dur: 0.45 },
        ];

        for (const n of notes) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(n.freq, now + n.start);
          gain.gain.setValueAtTime(0.0001, now + n.start);
          gain.gain.exponentialRampToValueAtTime(0.09, now + n.start + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + n.start);
          osc.stop(now + n.start + n.dur + 0.02);
        }
      } catch {
        // Autoplay or audio API unavailable — silent visual ring still works
      }
    };

    const pulseVibrate = () => {
      try {
        navigator.vibrate?.([350, 200, 350]);
      } catch {
        // Ignore unsupported vibration API
      }
    };

    playChime();
    pulseVibrate();
    // Prefetch signed WS URL while phone is ringing (0 credits until accepted)
    prefetchVoiceAgentSignedUrl(persona.voiceGender);
    ringIntervalRef.current = setInterval(playChime, 2400);
    vibIntervalRef.current = setInterval(pulseVibrate, 2400);

    return () => {
      if (ringIntervalRef.current) clearInterval(ringIntervalRef.current);
      if (vibIntervalRef.current) clearInterval(vibIntervalRef.current);
      try {
        navigator.vibrate?.(0);
      } catch {
        // ignore
      }
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      if (ctx) {
        ctx.close().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDeclineRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div
      className="safe-top safe-bottom fixed inset-0 z-50 flex flex-col items-center justify-between px-8 py-10 text-white"
      style={{
        background:
          "radial-gradient(circle at 50% 25%, #182334 0%, #090d14 55%, #04060a 100%)",
      }}
    >
      <div className="flex w-full max-w-md items-center justify-start">
        <button
          type="button"
          onClick={onDecline}
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-white/10 hover:text-white"
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
      </div>

      {/* Top caller identity */}
      <div className="flex flex-col items-center text-center">
        <p className="text-xs font-medium uppercase tracking-[0.22em] text-zinc-400">
          Incoming voice call
        </p>

        <div className="relative mt-8 flex h-28 w-28 items-center justify-center">
          <span className="animate-ring-pulse absolute inset-0 rounded-full border border-emerald-400/40" />
          <span className="animate-ring-pulse-delayed absolute inset-0 rounded-full border border-sky-400/30" />
          <div
            className={`relative flex h-24 w-24 items-center justify-center rounded-full ${persona.avatarBg} shadow-2xl ring-1 ring-white/15`}
          >
            <UserRound className="h-11 w-11 text-zinc-100" />
          </div>
        </div>

        <h1 className="mt-7 text-4xl font-semibold tracking-tight text-white">
          {persona.displayName}
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Mobile • {persona.phoneDisplay}
        </p>
      </div>

      {/* Bottom controls */}
      <div className="flex w-full max-w-xs items-center justify-between pb-6">
        <button
          type="button"
          onClick={onDecline}
          className="group flex flex-col items-center gap-2.5"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-600 shadow-lg shadow-rose-900/50 transition active:scale-95 group-hover:bg-rose-500">
            <PhoneOff className="h-7 w-7 text-white" />
          </span>
          <span className="text-xs font-medium text-zinc-300">Decline</span>
        </button>

        <button
          type="button"
          onClick={onAccept}
          className="group flex flex-col items-center gap-2.5"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 shadow-lg shadow-emerald-900/50 transition active:scale-95 group-hover:bg-emerald-400">
            <Phone className="h-7 w-7 text-white" />
          </span>
          <span className="text-xs font-medium text-zinc-300">Accept</span>
        </button>
      </div>
    </div>
  );
}
