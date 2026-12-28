"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calculator,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  ExternalLink,
  Heart,
  LayoutGrid,
  Mic,
  Phone,
  ScanLine,
  Shield,
  Sparkles,
  Timer,
  Users,
  X,
} from "lucide-react";
import DemoSimulatorDrawer from "@/components/DemoSimulatorDrawer";
import DisguiseCoverScreen from "@/components/DisguiseCoverScreen";
import FakeAppShortcutBuilder from "@/components/FakeAppShortcutBuilder";
import FakeCallScreen from "@/components/FakeCallScreen";
import FamilyCircleManager from "@/components/FamilyCircleManager";
import IncidentReportModal from "@/components/IncidentReportModal";
import IncomingCallScreen from "@/components/IncomingCallScreen";
import PersonaManager from "@/components/PersonaManager";
import RideScanModal from "@/components/RideScanModal";
import SafeEndPinModal from "@/components/SafeEndPinModal";
import StandbyGuardScreen from "@/components/StandbyGuardScreen";
import {
  loadLocalCircleConfig,
  saveLocalCircleConfig,
  type LocalDbBackend,
} from "@/lib/localDb";
import {
  DEFAULT_PERSONAS,
  DISGUISE_APPS,
  SIMULATED_CAB_ROUTE,
  createDefaultCircleConfig,
} from "@/lib/mockData";
import { useCovertSosController } from "@/lib/stateMachine";
import {
  getPreloadedVoiceAgentConfig,
  preloadVoiceAgentResources,
  primeCallStartOnGesture,
} from "@/lib/voiceAgentPreload";
import type {
  AppScreenMode,
  PersonaConfig,
  PersonaId,
  RiderCircleConfig,
  ScannedRideInfo,
} from "@/lib/types";

type MainTab = "home" | "family" | "personas" | "fake-apps";
type CallMode = "safety" | "bailout";

const RING_OPTIONS: Array<{ label: string; sec?: number }> = [
  { label: "10 sec", sec: 10 },
  { label: "30 sec", sec: 30 },
  { label: "1 min", sec: 60 },
  { label: "Surprise", sec: undefined },
];

const LEGACY_BG_HEX: Record<string, string> = {
  "bg-slate-700": "#7A5C3E",
  "bg-zinc-700": "#5E6B52",
  "bg-stone-700": "#8A4F3D",
  "bg-emerald-800": "#8C6A2F",
  "bg-sky-800": "#4F5D6B",
  "bg-indigo-800": "#6B5876",
};

function resolveAvatarColor(avatarBg: string): string {
  if (!avatarBg) return "#7A5C3E";
  if (avatarBg.startsWith("#")) return avatarBg;
  const hexMatch = avatarBg.match(/bg-\[(#[0-9a-fA-F]{6})\]/);
  if (hexMatch) return hexMatch[1];
  return LEGACY_BG_HEX[avatarBg] || "#7A5C3E";
}

function initialsOf(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || "")
      .join("") || "?"
  );
}

function greetingFor(date: Date): string {
  const h = date.getHours();
  if (h < 5) return "Late night";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default function RiderHomePage() {
  const [config, setConfig] = useState<RiderCircleConfig>(() =>
    createDefaultCircleConfig(),
  );
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<MainTab>("home");
  const [screenMode, setScreenMode] = useState<AppScreenMode>("IDLE_SETUP");
  const [callMode, setCallMode] = useState<CallMode>("safety");
  const [activePersonaId, setActivePersonaId] = useState<PersonaId>("papa");

  const [isSaving, setIsSaving] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "unsaved">("saved");
  const [localDbBackend, setLocalDbBackend] =
    useState<LocalDbBackend>("indexeddb");
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [armedHint, setArmedHint] = useState<string | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [voiceAgentEnabled, setVoiceAgentEnabled] = useState(false);
  const [scannedRide, setScannedRide] = useState<ScannedRideInfo | null>(null);
  const [rideScanOpen, setRideScanOpen] = useState(false);
  const [incidentModalOpen, setIncidentModalOpen] = useState(false);
  const [postSafeOffer, setPostSafeOffer] = useState(false);
  const [sendingDiagnostic, setSendingDiagnostic] = useState(false);

  const ringTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRandomPersonaRef = useRef<string | null>(null);
  const forceSafetyNextCallRef = useRef(false);
  const configRef = useRef<RiderCircleConfig>(config);
  configRef.current = config;

  const {
    state: sosState,
    activateLiveGpsSos,
    triggerCatchphraseDemo,
    triggerSuddenStopDemo,
    handleVoiceTurnAnalyzed,
    confirmSafeEndWithPin,
    resetSession,
  } = useCovertSosController(config, activePersonaId, scannedRide);

  const handleConfirmSafeAndCleanup = async () => {
    await confirmSafeEndWithPin();
    setScannedRide(null);
    setPostSafeOffer(true);
  };

  useEffect(() => {
    let cancelled = false;
    preloadVoiceAgentResources();
    getPreloadedVoiceAgentConfig()
      .then((data) => {
        if (!cancelled && data?.enabled) {
          setVoiceAgentEnabled(true);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadLocalCircleConfig().then(({ config: loaded, backend }) => {
      if (cancelled) return;
      // Ensure Boss & Roommate bailout presets exist alongside family personas
      const hasBailout = loaded.personas.some((p) => p.isBailoutPreset);
      const mergedPersonas = hasBailout
        ? loaded.personas
        : [
            ...loaded.personas,
            ...DEFAULT_PERSONAS.filter(
              (d) =>
                d.isBailoutPreset &&
                !loaded.personas.some((p) => p.id === d.id),
            ),
          ];
      const nextConfig = { ...loaded, personas: mergedPersonas };
      setConfig(nextConfig);
      setActivePersonaId(nextConfig.personas[0]?.id ?? "papa");
      setLocalDbBackend(backend);
      setSaveState("saved");
      setSaveMessage(
        backend === "indexeddb"
          ? "Stored privately in on-device IndexedDB."
          : "Stored privately on this device.",
      );
      setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (ringTimerRef.current) clearTimeout(ringTimerRef.current);
    };
  }, []);

  const isBailout = callMode === "bailout";

  const orderedPersonas = useMemo(
    () =>
      [...config.personas].sort((a, b) => {
        const aMatch = Boolean(a.isBailoutPreset) === isBailout ? 0 : 1;
        const bMatch = Boolean(b.isBailoutPreset) === isBailout ? 0 : 1;
        return aMatch - bMatch;
      }),
    [config.personas, isBailout],
  );

  useEffect(() => {
    if (orderedPersonas[0]?.id) {
      setActivePersonaId(orderedPersonas[0].id);
    }
  }, [isBailout]);

  const handleSaveConfig = async (next: RiderCircleConfig) => {
    setIsSaving(true);
    try {
      const { config: saved, backend } = await saveLocalCircleConfig(next);
      setConfig(saved);
      setLocalDbBackend(backend);
      setSaveState("saved");
      setSaveMessage(
        backend === "indexeddb"
          ? "Saved on device (IndexedDB). Contacts, personas & catchphrases stay local."
          : "Saved locally on this device.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfigChange = (next: RiderCircleConfig) => {
    setConfig(next);
    setSaveState("unsaved");
  };

  const clearRingTimer = () => {
    if (ringTimerRef.current) {
      clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }
    setArmedHint(null);
  };

  const getPersonaById = (id: string): PersonaConfig =>
    config.personas.find((p) => p.id === id) ??
    config.personas[0] ??
    DEFAULT_PERSONAS[0];

  const pickRandomSafetyPersona = (): PersonaConfig => {
    const all = configRef.current.personas;
    const safetyPool = all.filter((p) => !p.isBailoutPreset);
    const pool = safetyPool.length > 0 ? safetyPool : all;
    const withoutPrev =
      pool.length > 1
        ? pool.filter((p) => p.id !== lastRandomPersonaRef.current)
        : pool;
    const chosen =
      withoutPrev[Math.floor(Math.random() * withoutPrev.length)] ?? pool[0];
    lastRandomPersonaRef.current = chosen.id;
    return chosen;
  };

  const triggerCallNow = (personaId: PersonaId) => {
    clearRingTimer();
    primeCallStartOnGesture(configRef.current.mockMode);
    setActivePersonaId(personaId);
    setScreenMode("ACTIVE_DECOY_CALL");
    if (callMode === "safety") {
      void activateLiveGpsSos("Decoy call started — live GPS active");
    }
  };

  const armScheduledCall = (personaId: PersonaId, delaySec?: number) => {
    clearRingTimer();
    setActivePersonaId(personaId);
    const p = getPersonaById(personaId);
    const delayMs =
      typeof delaySec === "number"
        ? delaySec * 1000
        : 1000 + Math.floor(Math.random() * 9000);
    setArmedHint(
      typeof delaySec === "number"
        ? `${p.displayName} will call in ${
            delaySec >= 60 ? `${Math.round(delaySec / 60)} min` : `${delaySec} sec`
          }`
        : `${p.displayName} will call any moment`,
    );
    ringTimerRef.current = setTimeout(() => {
      ringTimerRef.current = null;
      setArmedHint(null);
      setScreenMode("INCOMING_DECOY_RING");
    }, delayMs);
  };

  const handleDecoySendDiagnostic = () => {
    if (sendingDiagnostic) return;
    setSendingDiagnostic(true);
    setTimeout(() => {
      setSendingDiagnostic(false);
      clearRingTimer();
      setScreenMode("IDLE_SETUP");
      setActiveTab("home");
      const delayMs = 3000 + Math.floor(Math.random() * 7000);
      setArmedHint("Call incoming in a moment");
      ringTimerRef.current = setTimeout(() => {
        ringTimerRef.current = null;
        setArmedHint(null);
        const randomPersona = pickRandomSafetyPersona();
        forceSafetyNextCallRef.current = true;
        setCallMode("safety");
        setActivePersonaId(randomPersona.id);
        setScreenMode("INCOMING_DECOY_RING");
      }, delayMs);
    }, 650);
  };

  const handleStandbyTrigger = (reason?: string) => {
    void activateLiveGpsSos(reason ?? "Standby Ride Guard covert trigger");
    if (configRef.current.standbyAutoRing) {
      setScreenMode("INCOMING_DECOY_RING");
    }
  };

  const activePersona = getPersonaById(activePersonaId);
  const shortcutMeta = DISGUISE_APPS[config.disguiseShortcut.appId];

  // Setup readiness checklist (identical to native mobile)
  const linkedCount = config.contacts.filter((c) =>
    Boolean(c.telegramChatId?.trim()),
  ).length;
  const setupTasks = [
    { done: linkedCount > 0, label: "Link a family member on Telegram" },
    { done: config.safeEndPin.trim() !== "2580", label: "Set your own Safe-End PIN" },
    { done: config.catchphrases.length >= 2, label: "Add at least 2 secret catchphrases" },
  ];
  const remaining = setupTasks.filter((t) => !t.done);
  const firstName = config.riderName.trim().split(/\s+/)[0] || "there";
  const statusLine =
    remaining.length === 0
      ? `Protected · ${linkedCount} on Telegram`
      : `${remaining.length} setup step${remaining.length > 1 ? "s" : ""} left`;

  if (screenMode === "DECOY_CRASH") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-black px-8">
        <div className="w-full max-w-[300px] overflow-hidden rounded-2xl border border-white/10 bg-[#1C1C1E] pt-5 text-center shadow-2xl">
          <div className="mx-auto mb-3.5 flex h-[52px] w-[52px] items-center justify-center rounded-[13px] bg-[#FF9F0A] text-white">
            <Calculator className="h-7 w-7" />
          </div>
          <h2 className="px-4 text-[17px] font-semibold text-white">
            &ldquo;{shortcutMeta.shortName}&rdquo; Cannot Be Opened
          </h2>
          <p className="mt-1.5 px-5 text-[13px] leading-[18px] text-white/60">
            {shortcutMeta.shortName} quit unexpectedly while initializing local
            components. You can send a diagnostic report to help resolve this
            issue.
          </p>
          <p className="mb-4 mt-2.5 font-mono text-[10.5px] text-zinc-500">
            {shortcutMeta.crashErrorCode}
          </p>
          <div className="h-px w-full bg-white/15" />
          <button
            type="button"
            disabled={sendingDiagnostic}
            onClick={handleDecoySendDiagnostic}
            className="flex h-[46px] w-full items-center justify-center gap-2 text-[16px] font-semibold text-[#0A84FF] active:bg-white/5"
          >
            {sendingDiagnostic ? "Sending Diagnostic..." : "Send Diagnostic"}
          </button>
          <div className="h-px w-full bg-white/15" />
          <button
            type="button"
            disabled={sendingDiagnostic}
            onClick={() => setScreenMode("IDLE_SETUP")}
            className="flex h-[46px] w-full items-center justify-center text-[16px] text-[#8E8E93] active:bg-white/5"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  if (screenMode === "DISGUISED_OR_ARMED") {
    return (
      <DisguiseCoverScreen
        onArmComplete={() => setScreenMode("INCOMING_DECOY_RING")}
        onExitDisguise={() => setScreenMode("IDLE_SETUP")}
      />
    );
  }

  if (screenMode === "INCOMING_DECOY_RING") {
    return (
      <IncomingCallScreen
        persona={activePersona}
        onAccept={() => {
          const forceSafety = forceSafetyNextCallRef.current;
          forceSafetyNextCallRef.current = false;
          primeCallStartOnGesture(configRef.current.mockMode);
          setScreenMode("ACTIVE_DECOY_CALL");
          if (forceSafety || callMode === "safety") {
            void activateLiveGpsSos("Decoy call picked up — live GPS active");
          }
        }}
        onDecline={() => {
          forceSafetyNextCallRef.current = false;
          setScreenMode("IDLE_SETUP");
        }}
      />
    );
  }

  if (screenMode === "ACTIVE_DECOY_CALL") {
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
          void handleConfirmSafeAndCleanup();
        }}
        onVoiceTurnAnalyzed={(payload) => {
          if (callMode === "safety" || sosState.isCovertSosLive) {
            void handleVoiceTurnAnalyzed(payload);
          }
        }}
        onEndCall={() => setScreenMode("IDLE_SETUP")}
      />
    );
  }

  if (screenMode === "STANDBY_GUARD") {
    return (
      <StandbyGuardScreen
        isCovertSosLive={sosState.isCovertSosLive}
        catchphrases={config.catchphrases}
        language={config.preferredLanguage}
        onSimulateTrigger={handleStandbyTrigger}
        onExit={() => setScreenMode("IDLE_SETUP")}
      />
    );
  }

  const modeColor = isBailout ? "#A9BED1" : "#E9A23B";
  const modeInk = isBailout ? "#0F1720" : "#1A1206";

  return (
    <div className="safe-top min-h-dvh bg-[#0B0A09] pb-28 text-[#F4EEE3]">
      <div className="mx-auto max-w-[460px] space-y-5 px-5 pt-3">
        {/* TAB 1: HOME */}
        {activeTab === "home" && (
          <>
            {/* Editorial Greeting Header */}
            <header className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[15px] text-[#ABA396]">
                  {greetingFor(new Date())},
                </p>
                <h1 className="font-display text-[34px] leading-tight tracking-tight text-[#F4EEE3]">
                  {hydrated ? firstName : "SaathCall"}
                </h1>
                <div className="mt-1.5 flex items-center gap-2">
                  <span
                    className="inline-block h-[7px] w-[7px] rounded-full"
                    style={{
                      backgroundColor:
                        remaining.length === 0 ? "#9DC0A3" : "#E9A23B",
                    }}
                  />
                  <span className="text-[12.5px] text-[#ABA396]">
                    {statusLine}
                  </span>
                </div>
              </div>

              <div className="mt-1 flex items-center gap-2">
                <a
                  href={`/family/${sosState.activeSessionCode || config.circleCode}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open Family Live Map"
                  className="inline-flex h-[42px] items-center gap-1.5 rounded-full border border-[#F4EEE3]/10 bg-[#F4EEE3]/[0.075] px-3.5 text-[12px] font-medium text-[#F4EEE3] transition hover:border-[#E9A23B]/40 hover:text-[#E9A23B]"
                >
                  <span>Map</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setActiveTab("fake-apps")}
                  title="Decoy Home Screen Icon"
                  className="flex h-[42px] w-[42px] items-center justify-center rounded-full border border-[#F4EEE3]/10 bg-[#F4EEE3]/[0.075] text-[#F4EEE3] transition hover:border-[#E9A23B]/40"
                >
                  <LayoutGrid className="h-[18px] w-[18px]" />
                </button>
              </div>
            </header>

            {/* Live Trip Banner */}
            {sosState.isCovertSosLive && (
              <div className="space-y-2.5 rounded-[24px] border border-[#E9A23B]/35 bg-[#E9A23B]/[0.13] p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-[#E9A23B]" />
                    <span className="text-[15px] font-semibold text-[#F4EEE3]">
                      Sharing your trip
                    </span>
                  </div>
                  {sosState.activeSessionCode && (
                    <a
                      href={`/family/${sosState.activeSessionCode}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[13px] font-semibold text-[#E9A23B] hover:underline"
                    >
                      View map
                    </a>
                  )}
                </div>
                <p className="truncate text-[12.5px] text-[#ABA396]">
                  {sosState.trackingMode === "live-gps"
                    ? sosState.gpsStatus || "Family can see your live location"
                    : `Demo cab active (${sosState.simStep}/${SIMULATED_CAB_ROUTE.length})`}
                </p>
                <button
                  type="button"
                  onClick={() => setPinModalOpen(true)}
                  className="flex h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#E9A23B] text-[14.5px] font-bold text-[#1A1206] transition hover:brightness-105"
                >
                  <CheckCircle2 className="h-[17px] w-[17px]" />
                  <span>I&apos;m safe now</span>
                </button>
              </div>
            )}

            {/* Post-Safe-End Voice Note Offer */}
            {postSafeOffer && !sosState.isCovertSosLive && (
              <div className="flex items-center gap-3 rounded-[18px] border border-[#9DC0A3]/30 bg-[#9DC0A3]/[0.12] p-3.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#9DC0A3]/15 text-[#9DC0A3]">
                  <Heart className="h-4 w-4 fill-current" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-semibold text-[#F4EEE3]">
                    Glad you&apos;re home safe
                  </p>
                  <p className="text-[12px] text-[#ABA396]">
                    Save a private voice note of what happened?
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPostSafeOffer(false);
                    setIncidentModalOpen(true);
                  }}
                  className="rounded-full bg-[#9DC0A3] px-3 py-1.5 text-[12.5px] font-bold text-[#132016]"
                >
                  Record
                </button>
                <button
                  type="button"
                  onClick={() => setPostSafeOffer(false)}
                  className="p-1 text-[#6F685E] hover:text-[#F4EEE3]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Hero Call Studio */}
            <section className="relative overflow-hidden rounded-[32px] border border-[#F4EEE3]/[0.08] bg-[#151311] p-5">
              {/* Soft radial top glow */}
              <div
                className="pointer-events-none absolute -top-36 left-1/2 h-[260px] w-[260px] -translate-x-1/2 rounded-full opacity-[0.11] blur-3xl transition-colors duration-300"
                style={{ backgroundColor: modeColor }}
              />

              {/* Safety / Bailout Segmented Tabs */}
              <div className="relative flex justify-center">
                <div className="inline-flex rounded-full border border-[#F4EEE3]/[0.08] bg-[#F4EEE3]/[0.04] p-[3px]">
                  {(
                    [
                      { id: "safety", label: "Safety" },
                      { id: "bailout", label: "Bailout" },
                    ] as const
                  ).map((m) => {
                    const active = callMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setCallMode(m.id)}
                        className={`rounded-full px-5 py-2 text-[13.5px] font-semibold transition ${
                          active
                            ? "bg-[#1E1B18] text-[#F4EEE3]"
                            : "text-[#6F685E] hover:text-[#ABA396]"
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="relative mt-2.5 px-3 text-center text-[12.5px] leading-[18px] text-[#ABA396]">
                {isBailout
                  ? "A believable excuse to leave. No location is shared."
                  : "A real-sounding call. Family quietly gets your live trip."}
              </p>

              {/* Selected Caller Hero */}
              <div className="relative mt-5 flex flex-col items-center">
                <div
                  className="flex h-[104px] w-[104px] items-center justify-center rounded-full border-2 p-[5px] transition-colors"
                  style={{ borderColor: modeColor }}
                >
                  <div
                    className="flex h-[90px] w-[90px] items-center justify-center rounded-full text-[30px] text-white font-display"
                    style={{
                      backgroundColor: resolveAvatarColor(
                        activePersona.avatarBg,
                      ),
                    }}
                  >
                    {initialsOf(activePersona.displayName)}
                  </div>
                </div>
                <h2 className="font-display mt-3 text-[28px] leading-tight text-[#F4EEE3]">
                  {activePersona.displayName}
                </h2>
                <p className="mt-0.5 text-[13px] text-[#ABA396]">
                  {activePersona.relationLabel} · {activePersona.phoneDisplay}
                </p>
              </div>

              {/* Caller Switcher Strip */}
              <div className="relative mt-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
                {orderedPersonas.map((p) => {
                  const selected = p.id === activePersona.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setActivePersonaId(p.id)}
                      className={`flex shrink-0 items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-[13px] font-medium transition ${
                        selected
                          ? "border-[#F4EEE3]/15 bg-[#F4EEE3]/[0.08] text-[#F4EEE3]"
                          : "border-transparent text-[#6F685E] hover:text-[#ABA396]"
                      }`}
                    >
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold text-white"
                        style={{
                          backgroundColor: resolveAvatarColor(p.avatarBg),
                        }}
                      >
                        {initialsOf(p.displayName)}
                      </span>
                      <span>{p.displayName}</span>
                    </button>
                  );
                })}
              </div>

              {/* Primary Call Now Pill */}
              <button
                type="button"
                onClick={() => triggerCallNow(activePersona.id)}
                className="relative mt-4 flex h-[58px] w-full items-center justify-center gap-2.5 rounded-full text-[17px] font-bold tracking-tight transition active:scale-[0.985]"
                style={{ backgroundColor: modeColor, color: modeInk }}
              >
                <Phone className="h-[19px] w-[19px] fill-current" />
                <span>Call now</span>
              </button>

              {/* Scheduled Ring Options */}
              {armedHint ? (
                <button
                  type="button"
                  onClick={clearRingTimer}
                  className="relative mt-4 flex h-[46px] w-full items-center gap-2 rounded-full border border-[#F4EEE3]/15 bg-[#F4EEE3]/[0.075] px-4 text-left text-[13.5px]"
                >
                  <Timer className="h-4 w-4 shrink-0" style={{ color: modeColor }} />
                  <span className="flex-1 truncate text-[#F4EEE3]">
                    {armedHint}
                  </span>
                  <span className="text-[13px] font-semibold text-[#ABA396]">
                    Cancel
                  </span>
                </button>
              ) : (
                <div className="relative mt-4 space-y-2.5">
                  <p className="text-center text-[12px] text-[#6F685E]">
                    Or have them call you in
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {RING_OPTIONS.map((o) => (
                      <button
                        key={o.label}
                        type="button"
                        onClick={() => armScheduledCall(activePersona.id, o.sec)}
                        className="rounded-full border border-[#F4EEE3]/[0.08] bg-[#F4EEE3]/[0.04] py-2.5 text-[12.5px] font-medium text-[#F4EEE3] transition hover:border-[#F4EEE3]/20 hover:bg-[#F4EEE3]/[0.08]"
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Setup Checklist (only while incomplete) */}
            {remaining.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab("family")}
                className="block w-full space-y-2.5 rounded-[24px] border border-[#F4EEE3]/[0.08] bg-[#151311] p-4 text-left transition hover:border-[#E9A23B]/30"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[15px] font-semibold text-[#F4EEE3]">
                    Finish setting up
                  </span>
                  <span className="text-[13px] font-semibold text-[#E9A23B]">
                    {setupTasks.length - remaining.length}/{setupTasks.length}
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-[#F4EEE3]/[0.08]">
                  <div
                    className="h-1 rounded-full bg-[#E9A23B] transition-all"
                    style={{
                      width: `${
                        ((setupTasks.length - remaining.length) /
                          setupTasks.length) *
                        100
                      }%`,
                    }}
                  />
                </div>
                <div className="space-y-2 pt-0.5">
                  {setupTasks.map((t) => (
                    <div
                      key={t.label}
                      className="flex items-center gap-2.5 text-[13.5px]"
                    >
                      {t.done ? (
                        <CheckCircle2 className="h-[17px] w-[17px] shrink-0 text-[#9DC0A3]" />
                      ) : (
                        <Circle className="h-[17px] w-[17px] shrink-0 text-[#6F685E]" />
                      )}
                      <span
                        className={
                          t.done
                            ? "text-[#6F685E] line-through"
                            : "text-[#F4EEE3]"
                        }
                      >
                        {t.label}
                      </span>
                    </div>
                  ))}
                </div>
              </button>
            )}

            {/* Tools Section */}
            <div className="space-y-2.5">
              <h2 className="font-display px-1 text-[20px] text-[#F4EEE3]">
                Tools
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRideScanOpen(true)}
                  className={`flex flex-col items-start rounded-[24px] border p-4 text-left transition ${
                    scannedRide
                      ? "border-[#9DC0A3]/35 bg-[#151311]"
                      : "border-[#F4EEE3]/[0.08] bg-[#151311] hover:border-[#E9A23B]/30"
                  }`}
                >
                  <span
                    className={`mb-2.5 flex h-[38px] w-[38px] items-center justify-center rounded-[13px] ${
                      scannedRide
                        ? "bg-[#9DC0A3]/[0.14] text-[#9DC0A3]"
                        : "bg-[#E9A23B]/[0.13] text-[#E9A23B]"
                    }`}
                  >
                    {scannedRide ? (
                      <Check className="h-[18px] w-[18px]" />
                    ) : (
                      <ScanLine className="h-[18px] w-[18px]" />
                    )}
                  </span>
                  <p className="w-full truncate text-[14.5px] font-semibold text-[#F4EEE3]">
                    {scannedRide ? scannedRide.vehicleNumber : "Scan your ride"}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[12px] leading-4 text-[#6F685E]">
                    {scannedRide
                      ? `${scannedRide.vehicleType || "Vehicle"} · shared on your next call`
                      : "Snap the plate or an Uber/Ola screenshot"}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setIncidentModalOpen(true)}
                  className="flex flex-col items-start rounded-[24px] border border-[#F4EEE3]/[0.08] bg-[#151311] p-4 text-left transition hover:border-[#A9BED1]/35"
                >
                  <span className="mb-2.5 flex h-[38px] w-[38px] items-center justify-center rounded-[13px] bg-[#A9BED1]/[0.14] text-[#A9BED1]">
                    <Mic className="h-[18px] w-[18px]" />
                  </span>
                  <p className="w-full truncate text-[14.5px] font-semibold text-[#F4EEE3]">
                    Voice report
                  </p>
                  <p className="mt-1 line-clamp-2 text-[12px] leading-4 text-[#6F685E]">
                    Speak what happened. Saved only on this phone.
                  </p>
                </button>
              </div>
            </div>

            {/* Preferences Section */}
            <div className="space-y-2.5">
              <h2 className="font-display px-1 text-[20px] text-[#F4EEE3]">
                Preferences
              </h2>
              <div className="overflow-hidden rounded-[24px] border border-[#F4EEE3]/[0.08] bg-[#151311]">
                {/* Live Sarvam AI Switch */}
                <div className="flex items-center gap-3 px-4 py-3.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#D9826A]/[0.14] text-[#D9826A]">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-medium text-[#F4EEE3]">
                      Live Sarvam AI voice
                    </p>
                    <p className="text-[12px] text-[#6F685E]">
                      {config.mockMode
                        ? "Off · demo voice, uses no credits"
                        : voiceAgentEnabled
                          ? "On · real-time voice agent"
                          : "On · live Sarvam clip mode"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...config, mockMode: !config.mockMode };
                      setConfig(next);
                      void handleSaveConfig(next);
                    }}
                    className={`h-7 w-12 shrink-0 rounded-full p-0.5 transition ${
                      config.mockMode ? "bg-[#2A2622]" : "bg-[#D9826A]"
                    }`}
                    aria-label="Toggle Live Sarvam AI"
                  >
                    <span
                      className={`block h-6 w-6 rounded-full bg-white shadow transition ${
                        config.mockMode ? "translate-x-0" : "translate-x-5"
                      }`}
                    />
                  </button>
                </div>

                <div className="ml-[58px] h-px bg-[#F4EEE3]/[0.08]" />

                {/* Decoy Crash Preview */}
                <button
                  type="button"
                  onClick={() => setScreenMode("DECOY_CRASH")}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-[#F4EEE3]/[0.03]"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#E9A23B]/[0.14] text-[#E9A23B]">
                    <Calculator className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-medium text-[#F4EEE3]">
                      Preview Decoy Crash Icon
                    </p>
                    <p className="text-[12px] text-[#6F685E]">
                      {shortcutMeta.shortName} → Send Diagnostic → random caller
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#6F685E]" />
                </button>

                <div className="ml-[58px] h-px bg-[#F4EEE3]/[0.08]" />

                {/* Outside-App PWA Shortcut */}
                <Link
                  href={shortcutMeta.routePath}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-[#F4EEE3]/[0.03]"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#A9BED1]/[0.14] text-[#A9BED1]">
                    <ExternalLink className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-medium text-[#F4EEE3]">
                      Install {shortcutMeta.appName} Shortcut
                    </p>
                    <p className="text-[12px] text-[#6F685E]">
                      Separate home-screen app icon
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#6F685E]" />
                </Link>
              </div>
            </div>

            {/* Judge-Friendly Collapsible Demo Simulator & GPS Test */}
            <DemoSimulatorDrawer
              title="Judge Demo Simulator & GPS Test"
              subtitle={`Test catchphrase SOS, anomalies, or real GPS on /family/${config.circleCode}`}
              isLiveActive={sosState.isCovertSosLive}
              isSimulating={sosState.trackingMode === "simulated"}
              simStep={sosState.simStep}
              totalSimSteps={SIMULATED_CAB_ROUTE.length}
              mockMode={config.mockMode}
              onToggleMockMode={() => {
                const next = { ...config, mockMode: !config.mockMode };
                setConfig(next);
                void handleSaveConfig(next);
              }}
              onStartRealGps={() => {
                void activateLiveGpsSos("Manual live GPS test");
              }}
              onSimulateCatchphraseCab={triggerCatchphraseDemo}
              onTriggerSuddenStop={triggerSuddenStopDemo}
              onMarkSafe={() => setPinModalOpen(true)}
              markSafeLabel="Mark Safe (Enter PIN)"
              onReset={() => {
                setScannedRide(null);
                setPostSafeOffer(false);
                void resetSession();
              }}
            />
          </>
        )}

        {/* TAB 2: VAULT (FAMILY CONTACTS, PROFILE & CATCHPHRASES) */}
        {activeTab === "family" && (
          <div className="space-y-4">
            <header className="flex items-center justify-between">
              <div>
                <h1 className="font-display text-[32px] leading-tight tracking-tight text-[#F4EEE3]">
                  Safety Vault
                </h1>
                <p className="mt-0.5 text-[12px] text-[#6F685E]">
                  Stored locally in your browser · Never uploaded
                </p>
              </div>
            </header>
            <FamilyCircleManager
              config={config}
              onChange={handleConfigChange}
              onSave={handleSaveConfig}
              isSaving={isSaving}
              saveState={saveState}
              localDbBackend={localDbBackend}
              saveMessage={saveMessage}
            />
          </div>
        )}

        {/* TAB 3: CALLERS (CUSTOM PERSONAS) */}
        {activeTab === "personas" && (
          <div className="space-y-4">
            <header>
              <h1 className="font-display text-[32px] leading-tight tracking-tight text-[#F4EEE3]">
                Callers
              </h1>
              <p className="mt-0.5 text-[12px] text-[#6F685E]">
                Tap any caller to customize voice, language &amp; script
              </p>
            </header>
            <PersonaManager
              config={config}
              onChange={handleConfigChange}
              onSave={handleSaveConfig}
              onTestCall={triggerCallNow}
              isSaving={isSaving}
            />
          </div>
        )}

        {/* TAB 4: DECOY SHORTCUT BUILDER (opened from header grid icon) */}
        {activeTab === "fake-apps" && (
          <div className="space-y-4">
            <header className="flex items-center justify-between">
              <div>
                <h1 className="font-display text-[30px] leading-tight tracking-tight text-[#F4EEE3]">
                  Decoy Icons
                </h1>
                <p className="mt-0.5 text-[12px] text-[#6F685E]">
                  Separate home-screen shortcut triggers
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScreenMode("DECOY_CRASH")}
                className="rounded-full bg-[#E9A23B] px-3.5 py-2 text-[12.5px] font-bold text-[#1A1206]"
              >
                Preview Crash
              </button>
            </header>
            <FakeAppShortcutBuilder
              config={config}
              onChange={handleConfigChange}
              onSave={handleSaveConfig}
              isSaving={isSaving}
            />
          </div>
        )}
      </div>

      {/* Floating Pill Bottom Dock (matches native mobile App.tsx 1:1) */}
      <nav className="safe-bottom pointer-events-none fixed inset-x-0 bottom-0 z-40 px-5 pb-3">
        <div className="pointer-events-auto mx-auto grid max-w-[360px] grid-cols-3 gap-1 rounded-full border border-[#F4EEE3]/15 bg-[#181512]/95 p-[5px] shadow-[0_12px_32px_rgba(0,0,0,0.65)] backdrop-blur-md">
          <DockTab
            active={activeTab === "home"}
            onClick={() => setActiveTab("home")}
            icon={<Shield className="h-[17px] w-[17px]" />}
            label="Home"
          />
          <DockTab
            active={activeTab === "family"}
            onClick={() => setActiveTab("family")}
            icon={<Users className="h-[17px] w-[17px]" />}
            label="Vault"
          />
          <DockTab
            active={activeTab === "personas"}
            onClick={() => setActiveTab("personas")}
            icon={<Phone className="h-[17px] w-[17px]" />}
            label="Callers"
          />
        </div>
      </nav>

      {/* Safe-End 4-Digit PIN Modal */}
      <SafeEndPinModal
        open={pinModalOpen}
        expectedPin={config.safeEndPin}
        onConfirmSafe={handleConfirmSafeAndCleanup}
        onClose={() => setPinModalOpen(false)}
      />

      {/* Pre-Ride Scan Modal (Sarvam Document AI + Vision) */}
      <RideScanModal
        open={rideScanOpen}
        mockMode={config.mockMode}
        language={config.preferredLanguage}
        currentRide={scannedRide}
        onAttachRide={setScannedRide}
        onClose={() => setRideScanOpen(false)}
      />

      {/* Post-Ride Voice Incident Report Modal (Sarvam Dictate + 105B) */}
      <IncidentReportModal
        open={incidentModalOpen}
        mockMode={config.mockMode}
        language={config.preferredLanguage}
        onClose={() => setIncidentModalOpen(false)}
      />
    </div>
  );
}

function DockTab({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-center gap-1.5 rounded-full py-2.5 text-[12.5px] font-semibold transition ${
        active
          ? "bg-[#E9A23B]/[0.14] text-[#E9A23B]"
          : "text-[#6F685E] hover:text-[#ABA396]"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
