"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Lock } from "lucide-react";
import { startCatchphraseListener } from "@/lib/speechListener";
import type { SupportedLanguage } from "@/lib/types";

interface StandbyGuardScreenProps {
  isCovertSosLive: boolean;
  catchphrases?: string[];
  language?: SupportedLanguage;
  onSimulateTrigger: (reason?: string) => void;
  onExit: () => void;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

export default function StandbyGuardScreen({
  isCovertSosLive,
  catchphrases = [],
  language = "hi-IN",
  onSimulateTrigger,
  onExit,
}: StandbyGuardScreenProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<number>(0);
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;
  const onTriggerRef = useRef(onSimulateTrigger);
  onTriggerRef.current = onSimulateTrigger;
  const catchphrasesRef = useRef(catchphrases);
  catchphrasesRef.current = catchphrases;
  const languageRef = useRef(language);
  languageRef.current = language;

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let sentinel: WakeLockSentinelLike | null = null;
    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
        };
        if (nav.wakeLock) {
          sentinel = await nav.wakeLock.request("screen");
        }
      } catch {
        // Unsupported or blocked by browser — graceful no-op
      }
    };
    requestWakeLock();

    return () => {
      if (sentinel) {
        sentinel.release().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onExitRef.current();
    };
    window.addEventListener("keydown", onKeyDown);

    // 0-credit passive voice catchphrase listener in Standby Guard
    const listener =
      catchphrasesRef.current.length > 0
        ? startCatchphraseListener({
            language: languageRef.current,
            catchphrases: catchphrasesRef.current,
            onMatch: (phrase) => {
              onTriggerRef.current(`Standby catchphrase detected: "${phrase}"`);
            },
          })
        : null;

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      listener?.stop();
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    };
  }, []);

  const handleClockTap = () => {
    const ts = Date.now();
    if (ts - lastTapRef.current < 380) {
      onSimulateTrigger();
      lastTapRef.current = 0;
    } else {
      lastTapRef.current = ts;
    }
  };

  const startUnlockHold = () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = setTimeout(() => {
      onExit();
    }, 1500);
  };

  const cancelUnlockHold = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  const dateLabel = now.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return (
    <div className="safe-top safe-bottom fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#050507] px-6 py-8 text-zinc-400 select-none">
      <div className="flex w-full max-w-md items-center justify-start">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-zinc-500 transition hover:bg-zinc-900 hover:text-zinc-300"
          aria-label="Back to home"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
      </div>

      {/* Dimmed clock + tiny 6px dim-green dot when covert SOS is live */}
      <button
        type="button"
        onClick={handleClockTap}
        className="flex flex-col items-center focus:outline-none"
      >
        <div className="flex items-start gap-2">
          <span className="font-light tracking-tight text-zinc-300/80 text-7xl tabular-nums">
            {hours}:{minutes}
          </span>
          {isCovertSosLive && (
            <span
              className="mt-4 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500/70"
              aria-hidden="true"
            />
          )}
        </div>
        <p className="mt-2 text-sm font-normal text-zinc-600">{dateLabel}</p>
      </button>

      {/* Long-press lock icon 1.5s to return to setup */}
      <button
        type="button"
        onPointerDown={startUnlockHold}
        onPointerUp={cancelUnlockHold}
        onPointerCancel={cancelUnlockHold}
        onPointerLeave={cancelUnlockHold}
        className="flex flex-col items-center gap-2 pb-4 text-zinc-700 active:text-zinc-500"
        aria-label="Long press to exit standby screen"
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-zinc-900">
          <Lock className="h-4 w-4" />
        </span>
      </button>
    </div>
  );
}
