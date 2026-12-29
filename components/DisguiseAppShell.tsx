"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Calculator as CalculatorIcon,
  Delete,
  Download,
  Loader2,
  Plus,
  StickyNote,
} from "lucide-react";
import FakeCallScreen from "@/components/FakeCallScreen";
import IncomingCallScreen from "@/components/IncomingCallScreen";
import SafeEndPinModal from "@/components/SafeEndPinModal";
import { loadLocalCircleConfig } from "@/lib/localDb";
import {
  DEFAULT_PERSONAS,
  DISGUISE_APPS,
  createDefaultCircleConfig,
} from "@/lib/mockData";
import { useCovertSosController } from "@/lib/stateMachine";
import {
  preloadVoiceAgentResources,
  primeCallStartOnGesture,
} from "@/lib/voiceAgentPreload";
import type {
  DisguiseAppId,
  PersonaConfig,
  RiderCircleConfig,
} from "@/lib/types";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface DisguiseAppShellProps {
  appId: DisguiseAppId;
  modeOverride?: "fail" | "app";
}

type CallStage = "NONE" | "ARMING" | "INCOMING" | "ACTIVE";
type FailPhase = "SPLASH" | "FAILED_ONCE" | "RETRYING" | "FAILED_TWICE" | "CANCELLED";

export default function DisguiseAppShell({
  appId,
  modeOverride,
}: DisguiseAppShellProps) {
  const meta = DISGUISE_APPS[appId];
  const [config, setConfig] = useState<RiderCircleConfig>(() =>
    createDefaultCircleConfig(),
  );
  const [loaded, setLoaded] = useState(false);

  const [failPhase, setFailPhase] = useState<FailPhase>("SPLASH");
  const [callStage, setCallStage] = useState<CallStage>("NONE");
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>("papa");

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [isStandalone, setIsStandalone] = useState(false);
  const [fromNativeApp, setFromNativeApp] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRandomIdRef = useRef<string | null>(null);
  const configRef = useRef(config);
  configRef.current = config;

  const activePersona: PersonaConfig =
    config.personas.find((p) => p.id === selectedPersonaId) ??
    config.personas.find((p) => p.id === config.disguiseShortcut.defaultPersonaId) ??
    config.personas[0] ??
    DEFAULT_PERSONAS[0];

  const {
    state: sosState,
    activateLiveGpsSos,
    handleVoiceTurnAnalyzed,
    confirmSafeEndWithPin,
  } = useCovertSosController(config, activePersona.id);

  useEffect(() => {
    let active = true;
    preloadVoiceAgentResources();
    loadLocalCircleConfig().then(({ config: loadedCfg }) => {
      if (!active) return;
      setConfig(loadedCfg);
      setLoaded(true);
    });

    const standalone =
      typeof window !== "undefined" &&
      (window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone ===
          true);
    setIsStandalone(standalone);
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("fromApp") === "1") {
        setFromNativeApp(true);
      }
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    return () => {
      active = false;
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const failToOpenEnabled =
    modeOverride === "fail"
      ? true
      : modeOverride === "app"
        ? false
        : config.disguiseShortcut.failToOpenEnabled;

  useEffect(() => {
    if (!loaded || !failToOpenEnabled) return;
    setFailPhase("SPLASH");
    const t = setTimeout(() => {
      setFailPhase("FAILED_ONCE");
    }, 220);
    return () => clearTimeout(t);
  }, [loaded, failToOpenEnabled]);

  const pickRandomSafetyPersona = useCallback((): PersonaConfig => {
    const all = configRef.current.personas;
    const safetyPool = all.filter((p) => !p.isBailoutPreset);
    const pool = safetyPool.length > 0 ? safetyPool : all;
    const withoutPrev =
      pool.length > 1
        ? pool.filter((p) => p.id !== lastRandomIdRef.current)
        : pool;
    const chosen =
      withoutPrev[Math.floor(Math.random() * withoutPrev.length)] ??
      pool[0] ??
      DEFAULT_PERSONAS[0];
    lastRandomIdRef.current = chosen.id;
    return chosen;
  }, []);

  const triggerDecoyCall = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const randomPersona = pickRandomSafetyPersona();
    setSelectedPersonaId(randomPersona.id);
    const timing = configRef.current.disguiseShortcut.triggerTiming;
    if (timing === "instant") {
      primeCallStartOnGesture(
        configRef.current.mockMode,
        randomPersona.voiceGender,
      );
      setCallStage("ACTIVE");
      void activateLiveGpsSos(
        `Decoy call started via ${meta.appName} (${randomPersona.displayName}) — live GPS active`,
      );
      return;
    }
    setCallStage("ARMING");
    const delayMs = 3000 + Math.floor(Math.random() * 7000);
    timerRef.current = setTimeout(() => {
      setCallStage("INCOMING");
    }, delayMs);
  }, [activateLiveGpsSos, meta.appName, pickRandomSafetyPersona]);

  const handleRetryClick = () => {
    setFailPhase("RETRYING");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setFailPhase("CANCELLED");
      // If opened from an installed mobile Home Screen shortcut, hand off to native
      // SaathCall app (if installed) AND still keep web fallback armed just in case!
      if (isStandalone && typeof window !== "undefined") {
        const appParam =
          appId === "journal"
            ? "Journal"
            : appId === "notes"
              ? "Notes"
              : "Calculator";
        try {
          window.location.href = `saathcall://decoy?app=${appParam}&auto=1`;
        } catch {
          // fall through to web decoy call
        }
      }
      triggerDecoyCall();
    }, 650);
  };

  const handleCancelClick = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setCallStage("NONE");
    setFailPhase("CANCELLED");
  };

  const handleReopen = () => {
    setCallStage("NONE");
    setFailPhase("SPLASH");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setFailPhase("FAILED_ONCE");
    }, 450);
  };

  const handleInstallShortcut = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  if (callStage === "INCOMING") {
    return (
      <IncomingCallScreen
        persona={activePersona}
        onAccept={() => {
          primeCallStartOnGesture(
            configRef.current.mockMode,
            activePersona.voiceGender,
          );
          setCallStage("ACTIVE");
          void activateLiveGpsSos(
            `Decoy call picked up via ${meta.appName} — live GPS active`,
          );
        }}
        onDecline={() => {
          setCallStage("NONE");
          setFailPhase("CANCELLED");
        }}
      />
    );
  }

  if (callStage === "ACTIVE") {
    return (
      <FakeCallScreen
        riderName={config.riderName}
        persona={activePersona}
        isCovertSosLive={sosState.isCovertSosLive}
        isPrismEscalated={sosState.isPrismEscalated}
        mockMode={config.mockMode}
        catchphrases={config.catchphrases}
        language={config.preferredLanguage}
        safeEndPin={config.safeEndPin}
        onPinSafeEnd={() => {
          void confirmSafeEndWithPin();
        }}
        onVoiceTurnAnalyzed={(payload) => {
          void handleVoiceTurnAnalyzed(payload);
        }}
        onEndCall={() => {
          setCallStage("NONE");
          setFailPhase("CANCELLED");
        }}
      />
    );
  }

  return (
    <div className="safe-top safe-bottom min-h-dvh bg-[#0d0f14] text-zinc-100 select-none">
      {/* Subtle browser top bar (hidden in standalone shortcut); tiny 6px dot opens Safe-End PIN if SOS is live */}
      {!isStandalone ? (
        <div className="flex items-center justify-between border-b border-zinc-900 bg-black/40 px-3 py-2 text-[11px] text-zinc-400">
          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Setup
          </Link>

          <div className="flex items-center gap-2 truncate px-2 text-zinc-500">
            <span className="truncate">Shortcut: {meta.appName}</span>
            {sosState.isCovertSosLive && (
              <button
                type="button"
                onClick={() => setPinModalOpen(true)}
                className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-zinc-800"
                title="Active tracking — enter Safe-End PIN"
                aria-label="Open Safe-End PIN"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500/80" />
              </button>
            )}
          </div>

          {installPrompt ? (
            <button
              type="button"
              onClick={handleInstallShortcut}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/90 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500"
            >
              <Download className="h-3 w-3" />
              Install
            </button>
          ) : (
            <span className="text-[10px] text-zinc-600">Add to Home</span>
          )}
        </div>
      ) : (
        sosState.isCovertSosLive && (
          <button
            type="button"
            onClick={() => setPinModalOpen(true)}
            className="fixed right-3 top-3 z-50 flex h-6 w-6 items-center justify-center rounded-full"
            aria-label="Open Safe-End PIN"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500/75" />
          </button>
        )
      )}

      {/* 1-Tap Install Banner when opened from SaathCall Mobile App */}
      {!isStandalone && fromNativeApp && (
        <div className="mx-auto max-w-md px-4 pt-4">
          <div className="flex items-center gap-3.5 rounded-[24px] border border-[#E9A23B]/35 bg-[#151311] p-4 shadow-xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={meta.iconPath}
              alt={meta.appName}
              className="h-12 w-12 shrink-0 rounded-2xl shadow"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#F4EEE3]">
                Add &ldquo;{meta.shortName}&rdquo; to Home Screen
              </p>
              <p className="mt-0.5 text-xs text-[#ABA396]">
                {installPrompt
                  ? "Tap Install below to place this icon on your phone."
                  : "Tap your browser menu (⋮ or Share) → Add to Home screen."}
              </p>
            </div>
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallShortcut}
                className="shrink-0 rounded-full bg-[#E9A23B] px-4 py-2 text-xs font-bold text-[#1A1206]"
              >
                Install
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mode A: Realistic Fail-to-Open Confirmation Cover */}
      {failToOpenEnabled ? (
        <div className="flex min-h-[calc(100dvh-44px)] flex-col items-center justify-center px-6">
          {callStage === "ARMING" ? (
            <div className="flex flex-col items-center gap-3 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-zinc-400" />
              <p className="text-sm text-zinc-400">Opening {meta.appName}...</p>
            </div>
          ) : failPhase === "SPLASH" || failPhase === "RETRYING" ? (
            <div className="flex flex-col items-center gap-4 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={meta.iconPath}
                alt={meta.appName}
                className="h-16 w-16 rounded-2xl shadow-lg"
              />
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>
                  {failPhase === "RETRYING"
                    ? "Sending Diagnostic..."
                    : `Starting ${meta.appName}...`}
                </span>
              </div>
            </div>
          ) : failPhase === "CANCELLED" ? (
            <div className="w-full max-w-xs space-y-4 rounded-2xl border border-zinc-800/80 bg-zinc-950 p-5 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={meta.iconPath}
                alt={meta.appName}
                className="mx-auto h-12 w-12 rounded-xl opacity-75"
              />
              <div>
                <p className="text-sm font-medium text-zinc-200">
                  {meta.appName} closed
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  No actions started.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleReopen}
                  className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  Open Again
                </button>
                <Link
                  href="/"
                  className="flex-1 rounded-xl bg-zinc-800 py-2.5 text-center text-xs font-medium text-zinc-300 hover:bg-zinc-700"
                >
                  Back
                </Link>
              </div>
              {sosState.isCovertSosLive && (
                <button
                  type="button"
                  onClick={() => setPinModalOpen(true)}
                  className="w-full rounded-xl border border-emerald-500/35 bg-emerald-500/15 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                >
                  I&apos;m Safe — Stop Live Tracking (PIN)
                </button>
              )}
            </div>
          ) : (
            <div className="w-full max-w-xs rounded-[28px] border border-zinc-800 bg-[#1e2128] p-6 shadow-2xl">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-zinc-300">
                  <AlertCircle className="h-5 w-5" />
                </span>
                <div>
                  <h1 className="text-base font-semibold text-zinc-100">
                    &ldquo;{meta.shortName}&rdquo; Cannot Be Opened
                  </h1>
                  <p className="font-mono text-[10px] text-zinc-500">
                    {meta.crashErrorCode}
                  </p>
                </div>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-zinc-300">
                {meta.shortName} quit unexpectedly while initializing local
                components. You can send a diagnostic report to help resolve
                this issue.
              </p>

              <div className="mt-6 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCancelClick}
                  className="rounded-full px-4 py-2 text-sm font-medium text-zinc-300 transition hover:bg-white/10 active:scale-95"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleRetryClick}
                  className="rounded-full bg-[#0A84FF]/20 px-5 py-2 text-sm font-semibold text-[#0A84FF] transition hover:bg-[#0A84FF]/30 active:scale-95"
                >
                  Send Diagnostic
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="mx-auto max-w-md px-4 py-4">
          {appId === "calculator" && (
            <WorkingCalculator
              safePin={config.safeEndPin}
              onSecretTrigger={triggerDecoyCall}
            />
          )}
          {appId === "notes" && (
            <WorkingNotes onSecretTrigger={triggerDecoyCall} />
          )}
          {appId === "journal" && (
            <WorkingJournal onSecretTrigger={triggerDecoyCall} />
          )}
        </div>
      )}

      <SafeEndPinModal
        open={pinModalOpen}
        expectedPin={config.safeEndPin}
        onConfirmSafe={confirmSafeEndWithPin}
        onClose={() => setPinModalOpen(false)}
      />
    </div>
  );
}

function WorkingCalculator({
  safePin,
  onSecretTrigger,
}: {
  safePin: string;
  onSecretTrigger: () => void;
}) {
  const [display, setDisplay] = useState("0");
  const [prevVal, setPrevVal] = useState<number | null>(null);
  const [op, setOp] = useState<string | null>(null);
  const [resetNext, setResetNext] = useState(false);
  const lastEqualsAtRef = useRef<number>(0);

  const inputDigit = (d: string) => {
    if (resetNext || display === "0") {
      setDisplay(d);
      setResetNext(false);
    } else if (display.length < 12) {
      setDisplay(display + d);
    }
  };

  const chooseOp = (nextOp: string) => {
    const val = parseFloat(display);
    if (prevVal !== null && op && !resetNext) {
      const computed = compute(prevVal, val, op);
      setDisplay(String(computed));
      setPrevVal(computed);
    } else {
      setPrevVal(val);
    }
    setOp(nextOp);
    setResetNext(true);
  };

  const handleEquals = () => {
    const now = Date.now();
    if (display === safePin || now - lastEqualsAtRef.current < 900) {
      lastEqualsAtRef.current = 0;
      onSecretTrigger();
      return;
    }
    lastEqualsAtRef.current = now;

    if (prevVal !== null && op) {
      const computed = compute(prevVal, parseFloat(display), op);
      setDisplay(String(computed));
      setPrevVal(null);
      setOp(null);
      setResetNext(true);
    }
  };

  const clearAll = () => {
    setDisplay("0");
    setPrevVal(null);
    setOp(null);
    setResetNext(false);
  };

  const backspace = () => {
    if (display.length <= 1) setDisplay("0");
    else setDisplay(display.slice(0, -1));
  };

  return (
    <div className="flex min-h-[calc(100dvh-100px)] flex-col justify-between pt-4">
      <div className="flex items-center gap-2 text-xs text-zinc-500">
        <CalculatorIcon className="h-4 w-4 text-orange-400" />
        <span>Calculator</span>
      </div>

      <div className="my-6 text-right">
        <p className="h-6 font-mono text-sm text-zinc-500">
          {prevVal !== null && op ? `${prevVal} ${op}` : ""}
        </p>
        <p className="truncate font-light tracking-tight text-white text-5xl tabular-nums">
          {display}
        </p>
      </div>

      <div className="grid grid-cols-4 gap-3 pb-4">
        <CalcBtn label="AC" tone="muted" onClick={clearAll} />
        <CalcBtn label="⌫" tone="muted" onClick={backspace} icon={<Delete className="h-5 w-5" />} />
        <CalcBtn label="%" tone="muted" onClick={() => setDisplay(String(parseFloat(display) / 100))} />
        <CalcBtn label="÷" tone="op" onClick={() => chooseOp("÷")} />

        {["7", "8", "9"].map((d) => (
          <CalcBtn key={d} label={d} onClick={() => inputDigit(d)} />
        ))}
        <CalcBtn label="×" tone="op" onClick={() => chooseOp("×")} />

        {["4", "5", "6"].map((d) => (
          <CalcBtn key={d} label={d} onClick={() => inputDigit(d)} />
        ))}
        <CalcBtn label="−" tone="op" onClick={() => chooseOp("-")} />

        {["1", "2", "3"].map((d) => (
          <CalcBtn key={d} label={d} onClick={() => inputDigit(d)} />
        ))}
        <CalcBtn label="+" tone="op" onClick={() => chooseOp("+")} />

        <CalcBtn label="0" span2 onClick={() => inputDigit("0")} />
        <CalcBtn
          label="."
          onClick={() => {
            if (!display.includes(".")) setDisplay(display + ".");
          }}
        />
        <CalcBtn label="=" tone="eq" onClick={handleEquals} />
      </div>
    </div>
  );
}

function compute(a: number, b: number, op: string): number {
  let res = b;
  if (op === "+") res = a + b;
  if (op === "-") res = a - b;
  if (op === "×") res = a * b;
  if (op === "÷") res = b === 0 ? 0 : a / b;
  return Math.round(res * 1e6) / 1e6;
}

function CalcBtn({
  label,
  tone = "num",
  span2 = false,
  icon,
  onClick,
}: {
  label: string;
  tone?: "num" | "muted" | "op" | "eq";
  span2?: boolean;
  icon?: React.ReactNode;
  onClick: () => void;
}) {
  const styles =
    tone === "eq"
      ? "bg-orange-500 text-white hover:bg-orange-400"
      : tone === "op"
        ? "bg-orange-500/20 text-orange-300 hover:bg-orange-500/30"
        : tone === "muted"
          ? "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
          : "bg-zinc-900 text-zinc-100 hover:bg-zinc-800";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-16 items-center justify-center rounded-2xl text-xl font-medium transition active:scale-95 ${styles} ${
        span2 ? "col-span-2" : ""
      }`}
    >
      {icon ?? label}
    </button>
  );
}

function WorkingNotes({ onSecretTrigger }: { onSecretTrigger: () => void }) {
  const [notes, setNotes] = useState([
    {
      id: "n1",
      title: "Groceries",
      body: "Milk, bread, coriander, apples, curd",
      date: "Today",
    },
    {
      id: "n2",
      title: "Electricity Bill",
      body: "Due on 28th — pay via UPI before Friday",
      date: "Yesterday",
    },
  ]);
  const [draft, setDraft] = useState("");
  const tapsRef = useRef<number[]>([]);

  const handleTitleTap = () => {
    const now = Date.now();
    tapsRef.current = [...tapsRef.current.filter((t) => now - t < 1200), now];
    if (tapsRef.current.length >= 3) {
      tapsRef.current = [];
      onSecretTrigger();
    }
  };

  const addNote = () => {
    if (!draft.trim()) return;
    setNotes((prev) => [
      { id: `n-${Date.now()}`, title: "Quick note", body: draft.trim(), date: "Just now" },
      ...prev,
    ]);
    setDraft("");
  };

  return (
    <div className="space-y-4 pt-2">
      <button
        type="button"
        onClick={handleTitleTap}
        className="flex items-center gap-2 text-left"
      >
        <StickyNote className="h-5 w-5 text-amber-400" />
        <h1 className="text-xl font-semibold text-zinc-100">Quick Notes</h1>
      </button>

      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Write a quick note..."
          className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
        />
        <button
          type="button"
          onClick={addNote}
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-zinc-950 hover:bg-amber-400"
          aria-label="Add note"
        >
          <Plus className="h-5 w-5" />
        </button>
      </div>

      <div className="space-y-2.5">
        {notes.map((n) => (
          <div
            key={n.id}
            className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-zinc-200">{n.title}</p>
              <span className="text-[11px] text-zinc-500">{n.date}</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">{n.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function WorkingJournal({ onSecretTrigger }: { onSecretTrigger: () => void }) {
  const [entry, setEntry] = useState(
    "Long week wrapping up work. Planning to catch up on sleep and visit family over the weekend.",
  );
  const tapsRef = useRef<number[]>([]);
  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const handleDateTap = () => {
    const now = Date.now();
    tapsRef.current = [...tapsRef.current.filter((t) => now - t < 1200), now];
    if (tapsRef.current.length >= 3) {
      tapsRef.current = [];
      onSecretTrigger();
    }
  };

  return (
    <div className="space-y-4 pt-2">
      <button
        type="button"
        onClick={handleDateTap}
        className="flex items-center gap-2.5 text-left"
      >
        <BookOpen className="h-5 w-5 text-indigo-400" />
        <div>
          <h1 className="text-lg font-semibold text-zinc-100">Daily Journal</h1>
          <p className="text-xs text-zinc-500">{today}</p>
        </div>
      </button>

      <textarea
        rows={10}
        value={entry}
        onChange={(e) => setEntry(e.target.value)}
        placeholder="How was your day?"
        className="w-full rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-sm leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none"
      />
    </div>
  );
}
