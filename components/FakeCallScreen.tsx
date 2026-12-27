"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Disc,
  Grid3x3,
  MicOff,
  Pause,
  PhoneOff,
  UserPlus,
  UserRound,
  Volume2,
  X,
} from "lucide-react";
import VoiceCallEngine from "@/components/VoiceCallEngine";
import type { PersonaConfig, PrismScore, SupportedLanguage } from "@/lib/types";

interface FakeCallScreenProps {
  riderName: string;
  persona: PersonaConfig;
  isCovertSosLive: boolean;
  isPrismEscalated?: boolean;
  mockMode: boolean;
  catchphrases?: string[];
  language?: SupportedLanguage;
  safeEndPin?: string;
  onPinSafeEnd?: () => void;
  onVoiceTurnAnalyzed?: (payload: {
    transcript: string;
    reply: string;
    prism: PrismScore;
    triggered: boolean;
    matchedReason: string | null;
  }) => void;
  onEndCall: () => void;
}

const DIALPAD_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function FakeCallScreen({
  riderName,
  persona,
  isCovertSosLive,
  isPrismEscalated = false,
  mockMode,
  catchphrases = [],
  language = "hi-IN",
  safeEndPin,
  onPinSafeEnd,
  onVoiceTurnAnalyzed,
  onEndCall,
}: FakeCallScreenProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaker, setIsSpeaker] = useState(false);
  const [isHeld, setIsHeld] = useState(false);
  const [isManualRecording, setIsManualRecording] = useState(false);
  const [showKeypad, setShowKeypad] = useState(false);
  const [digits, setDigits] = useState("");
  const [isCallerSpeaking, setIsCallerSpeaking] = useState(false);
  const [voiceDiag, setVoiceDiag] = useState<string>("");
  const [manualSendSeq, setManualSendSeq] = useState(0);
  const [simulatePrismSeq, setSimulatePrismSeq] = useState(0);

  const onEndCallRef = useRef(onEndCall);
  onEndCallRef.current = onEndCall;

  useEffect(() => {
    const prevTitle = document.title;
    document.title = `Voice Call • ${persona.displayName}`;
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onEndCallRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.title = prevTitle;
      clearInterval(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [persona.displayName]);

  return (
    <div
      className="safe-top safe-bottom fixed inset-0 z-50 flex flex-col items-center justify-between px-7 py-8 text-white"
      style={{
        background:
          "radial-gradient(circle at 50% 18%, #161d29 0%, #090b10 55%, #050608 100%)",
      }}
    >
      {/* Headless Sarvam / Mock Voice Engine — zero AI labels on call UI */}
      <VoiceCallEngine
        riderName={riderName}
        persona={persona}
        catchphrases={catchphrases}
        language={language}
        mockMode={mockMode}
        isMuted={isMuted}
        isSpeaker={isSpeaker}
        isHeld={isHeld}
        isManualRecording={isManualRecording}
        covertSosEscalated={isPrismEscalated}
        manualSendSeq={manualSendSeq}
        simulatePrismSeq={simulatePrismSeq}
        onSpeakingChange={setIsCallerSpeaking}
        onStatusChange={setVoiceDiag}
        onTurnAnalyzed={(payload) => {
          onVoiceTurnAnalyzed?.(payload);
        }}
      />

      <div className="flex w-full max-w-md items-center justify-start">
        <button
          type="button"
          onClick={onEndCall}
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-white/10 hover:text-white"
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
      </div>

      {/* Caller identity & timer — tapping avatar acts as discreet tap-to-send override */}
      <div className="flex flex-col items-center text-center">
        <button
          type="button"
          onClick={() => setManualSendSeq((n) => n + 1)}
          className="relative flex h-24 w-24 items-center justify-center rounded-full focus:outline-none"
          aria-label="Caller avatar"
        >
          {isCallerSpeaking && (
            <span className="animate-ring-pulse absolute inset-0 rounded-full border border-white/25" />
          )}
          <span
            className={`relative flex h-20 w-20 items-center justify-center rounded-full ${persona.avatarBg} ring-1 ring-white/15 transition ${
              isCallerSpeaking ? "scale-[1.03]" : ""
            }`}
          >
            <UserRound className="h-9 w-9 text-zinc-100" />
          </span>
        </button>

        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white">
          {persona.displayName}
        </h1>
        <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-zinc-400">
          <span>Mobile • {persona.phoneDisplay}</span>
          <span className="rounded border border-zinc-700/80 bg-zinc-900/80 px-1 py-0.5 font-mono text-[9px] font-medium tracking-wider text-zinc-400">
            HD
          </span>
        </p>

        {/* CRITICAL COVERT UX: ONLY a subtle 6px dim-green dot next to timer */}
        <div className="mt-3 flex items-center gap-2">
          <span className="font-mono text-base tracking-wider text-zinc-300">
            {isHeld ? "On hold" : formatDuration(elapsedSeconds)}
          </span>
          {(isCovertSosLive || isPrismEscalated) && (
            <span
              className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500/70"
              aria-hidden="true"
            />
          )}
        </div>
      </div>

      {/* Main 3x2 controls or Keypad overlay */}
      {showKeypad ? (
        <div className="w-full max-w-xs space-y-4">
          <div className="flex h-10 items-center justify-between border-b border-zinc-800 px-2">
            <span className="font-mono text-lg tracking-[0.2em] text-zinc-200">
              {digits || " "}
            </span>
            <button
              type="button"
              onClick={() => setShowKeypad(false)}
              className="text-zinc-400 hover:text-zinc-200"
              aria-label="Close keypad"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {DIALPAD_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  const next = (digits + key).slice(-12);
                  const cleanPin = (safeEndPin || "").trim();
                  if (
                    isCovertSosLive &&
                    cleanPin.length === 4 &&
                    onPinSafeEnd &&
                    (next.endsWith(cleanPin) || next.endsWith(`${cleanPin}#`))
                  ) {
                    setDigits("");
                    setShowKeypad(false);
                    onPinSafeEnd();
                    return;
                  }
                  setDigits(next);
                }}
                className="flex h-14 items-center justify-center rounded-full bg-zinc-900/90 text-xl font-medium text-zinc-100 transition active:scale-95 active:bg-zinc-800"
              >
                {key}
              </button>
            ))}
          </div>
          {mockMode ? (
            <button
              type="button"
              onClick={() => {
                setSimulatePrismSeq((n) => n + 1);
                setShowKeypad(false);
              }}
              className="w-full rounded-lg border border-zinc-800/80 bg-zinc-950/80 py-2 text-[10px] font-medium tracking-wide text-zinc-500 transition hover:text-zinc-300"
            >
              dtmf_test: tone_check
            </button>
          ) : (
            <p className="truncate text-center font-mono text-[10px] text-zinc-600">
              {voiceDiag || "voice: initializing..."}
            </p>
          )}
        </div>
      ) : (
        <div className="grid w-full max-w-xs grid-cols-3 gap-x-5 gap-y-6">
          <CallButton
            icon={<MicOff className="h-5 w-5" />}
            label="Mute"
            active={isMuted}
            onClick={() => setIsMuted((v) => !v)}
          />
          <CallButton
            icon={<Grid3x3 className="h-5 w-5" />}
            label="Keypad"
            onClick={() => setShowKeypad(true)}
          />
          <CallButton
            icon={<Volume2 className="h-5 w-5" />}
            label="Speaker"
            active={isSpeaker}
            onClick={() => setIsSpeaker((v) => !v)}
          />
          <CallButton icon={<UserPlus className="h-5 w-5" />} label="Add call" disabled />
          <CallButton
            icon={<Pause className="h-5 w-5" />}
            label="Hold"
            active={isHeld}
            onClick={() => setIsHeld((v) => !v)}
          />
          {/* Discreet Record button: in Live Mode tap to start speaking, tap again to send cleanly! */}
          <CallButton
            icon={<Disc className="h-5 w-5" />}
            label="Record"
            active={isManualRecording}
            onClick={() => {
              if (mockMode) {
                setManualSendSeq((n) => n + 1);
                return;
              }
              if (!isManualRecording) {
                setIsManualRecording(true);
              } else {
                setIsManualRecording(false);
                setManualSendSeq((n) => n + 1);
              }
            }}
          />
        </div>
      )}

      {/* End call button — closes UI cleanly without stopping covert tracking */}
      <div className="pb-4">
        <button
          type="button"
          onClick={onEndCall}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-600 shadow-lg shadow-rose-950/60 transition active:scale-95 hover:bg-rose-500"
          aria-label="End call"
        >
          <PhoneOff className="h-7 w-7 text-white" />
        </button>
      </div>
    </div>
  );
}

function CallButton({
  icon,
  label,
  active = false,
  disabled = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex flex-col items-center gap-2 disabled:opacity-45"
    >
      <span
        className={`flex h-14 w-14 items-center justify-center rounded-full transition active:scale-95 ${
          active
            ? "bg-white text-zinc-950"
            : "bg-white/10 text-zinc-100 hover:bg-white/15"
        }`}
      >
        {icon}
      </span>
      <span className="text-[11px] font-medium text-zinc-400">{label}</span>
    </button>
  );
}
