"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AppWindow,
  Camera,
  Clock3,
  ExternalLink,
  EyeOff,
  FileText,
  Home,
  Lock,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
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

export default function RiderHomePage() {
  const [config, setConfig] = useState<RiderCircleConfig>(() =>
    createDefaultCircleConfig(),
  );
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<MainTab>("home");
  const [screenMode, setScreenMode] = useState<AppScreenMode>("IDLE_SETUP");
  const [activePersonaId, setActivePersonaId] = useState<PersonaId>("papa");

  const [isSaving, setIsSaving] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "unsaved">("saved");
  const [localDbBackend, setLocalDbBackend] = useState<LocalDbBackend>("indexeddb");
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [armedHint, setArmedHint] = useState<string | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [voiceAgentEnabled, setVoiceAgentEnabled] = useState(false);
  const [scannedRide, setScannedRide] = useState<ScannedRideInfo | null>(null);
  const [rideScanOpen, setRideScanOpen] = useState(false);
  const [incidentModalOpen, setIncidentModalOpen] = useState(false);
  const [postSafeOffer, setPostSafeOffer] = useState(false);

  const ringTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
      setConfig(loaded);
      setActivePersonaId(loaded.personas[0]?.id ?? "papa");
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

  const triggerCallNow = (personaId: PersonaId) => {
    clearRingTimer();
    primeCallStartOnGesture(configRef.current.mockMode);
    setActivePersonaId(personaId);
    setScreenMode("ACTIVE_DECOY_CALL");
    void activateLiveGpsSos("Decoy call started — live GPS active");
  };

  const armRandomIncomingCall = (personaId: PersonaId) => {
    clearRingTimer();
    setActivePersonaId(personaId);
    const p = getPersonaById(personaId);
    const delayMs = 1000 + Math.floor(Math.random() * 9000);
    setArmedHint(`Incoming call from ${p.displayName} armed (1–10s)`);
    ringTimerRef.current = setTimeout(() => {
      setArmedHint(null);
      setScreenMode("INCOMING_DECOY_RING");
    }, delayMs);
  };

  const handleStandbyTrigger = (reason?: string) => {
    void activateLiveGpsSos(
      reason ?? "Standby Ride Guard covert trigger",
    );
    if (configRef.current.standbyAutoRing) {
      setScreenMode("INCOMING_DECOY_RING");
    }
  };

  const activePersona = getPersonaById(activePersonaId);
  const shortcutMeta = DISGUISE_APPS[config.disguiseShortcut.appId];
  const shortcutPersona = getPersonaById(config.disguiseShortcut.defaultPersonaId);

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
          primeCallStartOnGesture(configRef.current.mockMode);
          setScreenMode("ACTIVE_DECOY_CALL");
          void activateLiveGpsSos("Decoy call picked up — live GPS active");
        }}
        onDecline={() => setScreenMode("IDLE_SETUP")}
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
          void handleVoiceTurnAnalyzed(payload);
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

  return (
    <div className="safe-top min-h-dvh bg-[#0a0a0f] pb-24 text-zinc-100">
      <div className="mx-auto max-w-lg space-y-4 px-4 pt-3">
        {/* Clean Top Header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              {sosState.isCovertSosLive && (
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-emerald-500/80" />
              )}
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-white">
                SaathCall
              </h1>
              <p className="text-[11px] text-zinc-500">
                {hydrated
                  ? `${config.riderName} • ${config.contacts.length} family • ${config.catchphrases.length} phrases`
                  : "Loading on-device vault..."}
              </p>
            </div>
          </div>

          <a
            href={`/family/${sosState.activeSessionCode || config.circleCode}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/90 px-3 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
          >
            {sosState.activeSessionCode?.startsWith("trip-")
              ? "Live Trip Map"
              : "Family Map"}
            <ExternalLink className="h-3 w-3" />
          </a>
        </header>

        {/* Clear Background Tracking Banner (only visible when live tracking is active) */}
        {sosState.isCovertSosLive && (
          <div className="space-y-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-950/25 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                  <span>Live Location Active</span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                  {sosState.trackingMode === "live-gps"
                    ? sosState.gpsStatus || "Streaming real GPS every 4s"
                    : `Demo cab active (${sosState.simStep}/${SIMULATED_CAB_ROUTE.length})`}
                </p>
                {sosState.activeSessionCode?.startsWith("trip-") && (
                  <p className="mt-0.5 truncate font-mono text-[10px] text-emerald-400/90">
                    One-time link: /family/{sosState.activeSessionCode}
                  </p>
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPinModalOpen(true)}
                className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                I&apos;m Safe — Stop Tracking (PIN)
              </button>
              {sosState.activeSessionCode && (
                <a
                  href={`/family/${sosState.activeSessionCode}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-xl border border-emerald-500/30 bg-zinc-900 px-3 py-2 text-[11px] font-medium text-emerald-300 hover:bg-zinc-800"
                >
                  Map ↗
                </a>
              )}
            </div>
          </div>
        )}

        {/* Gentle Post-Safe-End Voice Incident Log Offer (Dictate) */}
        {postSafeOffer && !sosState.isCovertSosLive && (
          <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-950/20 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-amber-200">
                Glad you&apos;re safe. Log what happened?
              </p>
              <p className="truncate text-[10px] text-zinc-400">
                Record a 10s Hinglish voice note (saved privately on device).
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPostSafeOffer(false);
                  setIncidentModalOpen(true);
                }}
                className="rounded-xl bg-amber-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-500"
              >
                Log Voice
              </button>
              <button
                type="button"
                onClick={() => setPostSafeOffer(false)}
                className="rounded-xl px-2 py-1.5 text-[11px] text-zinc-400 hover:text-zinc-200"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: HOME */}
        {activeTab === "home" && (
          <div className="space-y-4">
            {/* 1-Tap Sarvam AI Engine Mode Toggle (Mock 0 Credits vs Live Sarvam AI) */}
            <section className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-950/90 px-3.5 py-2.5">
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    config.mockMode
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "bg-amber-500/15 text-amber-300"
                  }`}
                >
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-zinc-100">
                    {config.mockMode
                      ? "Mock AI Mode (0 Credits)"
                      : voiceAgentEnabled
                        ? "Live Voice Agent (90s Cap)"
                        : "Live Sarvam AI (8-Turn Cap)"}
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    {config.mockMode
                      ? "Safe demo voice + simulated Prism"
                      : voiceAgentEnabled
                        ? "Voice Agents (Live WS) • Prism • 105B • Bulbul"
                        : "Saaras v4 • Prism • 105B • Bulbul v4"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = { ...config, mockMode: !config.mockMode };
                  setConfig(next);
                  void handleSaveConfig(next);
                }}
                className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition ${
                  config.mockMode ? "bg-emerald-600" : "bg-amber-500"
                }`}
                aria-label="Toggle Live Sarvam AI"
              >
                <span
                  className={`block h-5 w-5 rounded-full bg-white transition ${
                    config.mockMode ? "translate-x-0" : "translate-x-5"
                  }`}
                />
              </button>
            </section>

            {/* Outside App Disguised Shortcut Hero Card */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Active Outside-App Shortcut
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab("fake-apps")}
                  className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
                >
                  Change App →
                </button>
              </div>

              <div className="mt-3 flex items-center gap-3.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={shortcutMeta.iconPath}
                  alt={shortcutMeta.appName}
                  className="h-14 w-14 shrink-0 rounded-2xl shadow-lg"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold text-white">
                    {shortcutMeta.appName}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {config.disguiseShortcut.failToOpenEnabled
                      ? "Fail-to-Open cover (Retry confirms call)"
                      : "Working fake app with hidden trigger"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    Calls <span className="text-zinc-300">{shortcutPersona.displayName}</span>{" "}
                    •{" "}
                    {config.disguiseShortcut.triggerTiming === "instant"
                      ? "Instant"
                      : "Random 1–10s ring"}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <Link
                  href={shortcutMeta.routePath}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
                >
                  Open {shortcutMeta.appName} Shortcut
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            </section>

            {/* Quick 1-Tap Decoy Call Personas */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Quick Decoy Call
                </h2>
                {armedHint ? (
                  <button
                    type="button"
                    onClick={clearRingTimer}
                    className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
                  >
                    {armedHint} • Cancel
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveTab("personas")}
                    className="text-[11px] font-medium text-zinc-400 hover:text-zinc-200"
                  >
                    Edit Personas
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {config.personas.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col rounded-2xl border border-zinc-800/90 bg-zinc-950 p-3"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${p.avatarBg} text-zinc-100`}
                      >
                        <UserRound className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-zinc-100">
                          {p.displayName}
                        </p>
                        <p className="truncate text-[10px] text-zinc-500">
                          {p.relationLabel}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => triggerCallNow(p.id)}
                      className="mt-3 flex w-full items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-[11px] font-semibold text-white transition active:scale-[0.98] hover:bg-emerald-500"
                    >
                      <PhoneCall className="h-3 w-3" />
                      Call Now
                    </button>

                    <button
                      type="button"
                      onClick={() => armRandomIncomingCall(p.id)}
                      className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 py-1.5 text-[10px] font-medium text-zinc-300 transition hover:bg-zinc-800"
                    >
                      <Clock3 className="h-3 w-3" />
                      Ring 1–10s
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Pre-Ride & Post-Ride Safety Tools (Document AI + Dictate) */}
            <section className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setRideScanOpen(true)}
                className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                  scannedRide
                    ? "border-emerald-500/45 bg-emerald-950/20"
                    : "border-zinc-800 bg-zinc-950 hover:border-sky-500/40"
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                  <Camera className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-zinc-100">
                    {scannedRide ? scannedRide.vehicleNumber : "Scan Ride / Plate"}
                  </p>
                  <p className="truncate text-[10px] text-zinc-500">
                    {scannedRide
                      ? "Attached to trip"
                      : "Document AI • 0 typing"}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setIncidentModalOpen(true)}
                className="flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5 text-left transition hover:border-amber-500/40"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                  <FileText className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-zinc-100">
                    Voice Incident Log
                  </p>
                  <p className="truncate text-[10px] text-zinc-500">
                    Sarvam Dictate • Local
                  </p>
                </div>
              </button>
            </section>

            {/* Quick In-App Cover Modes */}
            <section className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  clearRingTimer();
                  setScreenMode("DISGUISED_OR_ARMED");
                }}
                className="flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5 text-left transition hover:border-sky-500/40"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-400">
                  <EyeOff className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-100">
                    Diagnostics Cover
                  </p>
                  <p className="truncate text-[10px] text-zinc-500">
                    Fake signal screen
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  clearRingTimer();
                  setScreenMode("STANDBY_GUARD");
                }}
                className="flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5 text-left transition hover:border-zinc-700"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-800 text-zinc-300">
                  <Lock className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-100">
                    Standby Lock
                  </p>
                  <p className="truncate text-[10px] text-zinc-500">
                    Voice + Wake Lock
                  </p>
                </div>
              </button>
            </section>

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
          </div>
        )}

        {/* TAB 2: FAMILY CONTACTS, PROFILE & CATCHPHRASES */}
        {activeTab === "family" && (
          <FamilyCircleManager
            config={config}
            onChange={handleConfigChange}
            onSave={handleSaveConfig}
            isSaving={isSaving}
            saveState={saveState}
            localDbBackend={localDbBackend}
            saveMessage={saveMessage}
          />
        )}

        {/* TAB 3: CUSTOM PERSONAS */}
        {activeTab === "personas" && (
          <PersonaManager
            config={config}
            onChange={handleConfigChange}
            onSave={handleSaveConfig}
            onTestCall={triggerCallNow}
            isSaving={isSaving}
          />
        )}

        {/* TAB 4: FAKE APPS / OUTSIDE SHORTCUTS */}
        {activeTab === "fake-apps" && (
          <FakeAppShortcutBuilder
            config={config}
            onChange={handleConfigChange}
            onSave={handleSaveConfig}
            isSaving={isSaving}
          />
        )}
      </div>

      {/* Bottom Mobile Navigation Bar */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-zinc-800/90 bg-[#0a0a0f]/95 backdrop-blur-md">
        <div className="mx-auto grid max-w-lg grid-cols-4 px-2 pt-2">
          <NavTab
            active={activeTab === "home"}
            onClick={() => setActiveTab("home")}
            icon={<Home className="h-4 w-4" />}
            label="Home"
          />
          <NavTab
            active={activeTab === "family"}
            onClick={() => setActiveTab("family")}
            icon={<Users className="h-4 w-4" />}
            label="Family"
          />
          <NavTab
            active={activeTab === "personas"}
            onClick={() => setActiveTab("personas")}
            icon={<UserRound className="h-4 w-4" />}
            label="Personas"
          />
          <NavTab
            active={activeTab === "fake-apps"}
            onClick={() => setActiveTab("fake-apps")}
            icon={<AppWindow className="h-4 w-4" />}
            label="Fake Apps"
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

      {/* Pre-Ride Scan Modal (Sarvam Document AI) */}
      <RideScanModal
        open={rideScanOpen}
        mockMode={config.mockMode}
        language={config.preferredLanguage}
        currentRide={scannedRide}
        onAttachRide={setScannedRide}
        onClose={() => setRideScanOpen(false)}
      />

      {/* Post-Ride Voice Incident Report Modal (Sarvam Dictate + IndexedDB v3) */}
      <IncidentReportModal
        open={incidentModalOpen}
        mockMode={config.mockMode}
        language={config.preferredLanguage}
        onClose={() => setIncidentModalOpen(false)}
      />
    </div>
  );
}

function NavTab({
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
      className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition ${
        active ? "text-emerald-400" : "text-zinc-500 hover:text-zinc-300"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
