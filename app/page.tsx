"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppWindow,
  ChevronDown,
  ChevronUp,
  Clock3,
  ExternalLink,
  EyeOff,
  Home,
  Lock,
  PhoneCall,
  Play,
  RotateCcw,
  ShieldCheck,
  Square,
  UserRound,
  Users,
} from "lucide-react";
import DisguiseCoverScreen from "@/components/DisguiseCoverScreen";
import FakeAppShortcutBuilder from "@/components/FakeAppShortcutBuilder";
import FakeCallScreen from "@/components/FakeCallScreen";
import FamilyCircleManager from "@/components/FamilyCircleManager";
import IncomingCallScreen from "@/components/IncomingCallScreen";
import PersonaManager from "@/components/PersonaManager";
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
import type {
  AppScreenMode,
  PersonaConfig,
  PersonaId,
  RiderCircleConfig,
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

  const [isCovertSosLive, setIsCovertSosLive] = useState(false);
  const [isSimulatingCab, setIsSimulatingCab] = useState(false);
  const [simStep, setSimStep] = useState(0);
  const [armedHint, setArmedHint] = useState<string | null>(null);
  const [simDrawerOpen, setSimDrawerOpen] = useState(false);

  const ringTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const simIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const simIndexRef = useRef<number>(0);
  const configRef = useRef<RiderCircleConfig>(config);
  const personaRef = useRef<PersonaId>(activePersonaId);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    personaRef.current = activePersonaId;
  }, [activePersonaId]);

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
      if (simIntervalRef.current) clearInterval(simIntervalRef.current);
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
    setActivePersonaId(personaId);
    setScreenMode("ACTIVE_DECOY_CALL");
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

  const pushSimulatedWaypoint = useCallback(
    async (index: number, isStart: boolean, reason?: string) => {
      const wp = SIMULATED_CAB_ROUTE[index % SIMULATED_CAB_ROUTE.length];
      const currentCfg = configRef.current;
      const now = new Date().toISOString();

      const body = {
        circleCode: currentCfg.circleCode,
        action: isStart ? "START_SOS" : "LOCATION_UPDATE",
        triggerReason: reason ?? "Simulated catchphrase trigger (Phase 1 demo)",
        activePersona: personaRef.current,
        location: { ...wp.point, timestamp: now },
        anomalies: wp.anomalies,
        riderSnapshot: {
          riderName: currentCfg.riderName,
          cabDetails: currentCfg.cabDetails,
          destination: currentCfg.destination,
        },
        event:
          !isStart && wp.note
            ? {
                type:
                  wp.anomalies.includes("SUDDEN_STOP") ||
                  wp.anomalies.includes("ROUTE_DEVIATION") ||
                  wp.anomalies.includes("HIGHWAY_SPEED") ||
                  wp.anomalies.includes("LOW_BATTERY")
                    ? "ANOMALY"
                    : "LOCATION_UPDATE",
                title: wp.note,
                detail: wp.point.address || "",
                timestamp: now,
              }
            : undefined,
      };

      try {
        await fetch("/api/sos/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      } catch {
        // Keep demo loop running gracefully
      }
    },
    [],
  );

  const startSimulatedSos = useCallback(
    (reason?: string) => {
      setIsCovertSosLive(true);
      setIsSimulatingCab(true);
      simIndexRef.current = 0;
      setSimStep(1);

      pushSimulatedWaypoint(0, true, reason);

      if (simIntervalRef.current) clearInterval(simIntervalRef.current);
      simIntervalRef.current = setInterval(() => {
        simIndexRef.current = (simIndexRef.current + 1) % SIMULATED_CAB_ROUTE.length;
        setSimStep(simIndexRef.current + 1);
        pushSimulatedWaypoint(simIndexRef.current, false);
      }, 3000);
    },
    [pushSimulatedWaypoint],
  );

  const stopSimulatedSosSafeEnd = useCallback(async () => {
    if (simIntervalRef.current) {
      clearInterval(simIntervalRef.current);
      simIntervalRef.current = null;
    }
    setIsSimulatingCab(false);
    setIsCovertSosLive(false);

    try {
      await fetch("/api/sos/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleCode: configRef.current.circleCode,
          action: "SAFE_END",
          event: {
            detail: "I am safe — tracking stopped from Rider screen.",
          },
        }),
      });
    } catch {
      // ignore
    }
  }, []);

  const resetTracking = useCallback(async () => {
    if (simIntervalRef.current) {
      clearInterval(simIntervalRef.current);
      simIntervalRef.current = null;
    }
    setIsSimulatingCab(false);
    setIsCovertSosLive(false);
    setSimStep(0);
    simIndexRef.current = 0;

    try {
      await fetch("/api/sos/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleCode: configRef.current.circleCode,
          action: "RESET",
          riderSnapshot: {
            riderName: configRef.current.riderName,
            cabDetails: configRef.current.cabDetails,
            destination: configRef.current.destination,
          },
        }),
      });
    } catch {
      // ignore
    }
  }, []);

  const handleStandbyTrigger = () => {
    startSimulatedSos("Standby Ride Guard catchphrase (Phase 1 simulated)");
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
        onAccept={() => setScreenMode("ACTIVE_DECOY_CALL")}
        onDecline={() => setScreenMode("IDLE_SETUP")}
      />
    );
  }

  if (screenMode === "ACTIVE_DECOY_CALL") {
    return (
      <FakeCallScreen
        persona={activePersona}
        isCovertSosLive={isCovertSosLive}
        mockMode={config.mockMode}
        onSimulateCatchphrase={() =>
          startSimulatedSos("Catchphrase spoken during decoy call (simulated)")
        }
        onEndCall={() => setScreenMode("IDLE_SETUP")}
      />
    );
  }

  if (screenMode === "STANDBY_GUARD") {
    return (
      <StandbyGuardScreen
        isCovertSosLive={isCovertSosLive}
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
              {isCovertSosLive && (
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-emerald-500/80" />
              )}
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-white">
                SaathCall
              </h1>
              <p className="text-[11px] text-zinc-500">
                {hydrated
                  ? `${config.contacts.length} contacts • ${config.catchphrases.length} phrases • On-Device`
                  : "Loading on-device vault..."}
              </p>
            </div>
          </div>

          <a
            href={`/family/${config.circleCode}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/90 px-3 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
          >
            Family Map
            <ExternalLink className="h-3 w-3" />
          </a>
        </header>

        {/* Discreet Background Tracking Indicator */}
        {isCovertSosLive && (
          <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/90 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs text-zinc-300">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500/80" />
              <span>
                Tracking active ({simStep}/{SIMULATED_CAB_ROUTE.length})
              </span>
            </div>
            <button
              type="button"
              onClick={stopSimulatedSosSafeEnd}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800"
            >
              Stop Tracking
            </button>
          </div>
        )}

        {/* TAB 1: HOME */}
        {activeTab === "home" && (
          <div className="space-y-4">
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
                    Dimmed wake-lock
                  </p>
                </div>
              </button>
            </section>

            {/* Collapsible Demo Simulator (Cleanly tucked away) */}
            <section className="rounded-2xl border border-zinc-800/80 bg-zinc-950/70">
              <button
                type="button"
                onClick={() => setSimDrawerOpen((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left"
              >
                <div>
                  <p className="text-xs font-semibold text-zinc-300">
                    Live Map Demo Simulator
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    Test moving cab route on /family/{config.circleCode} (0 credits)
                  </p>
                </div>
                {simDrawerOpen ? (
                  <ChevronUp className="h-4 w-4 text-zinc-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-zinc-500" />
                )}
              </button>

              {simDrawerOpen && (
                <div className="flex flex-wrap gap-2 border-t border-zinc-800/80 px-4 py-3">
                  {!isSimulatingCab ? (
                    <button
                      type="button"
                      onClick={() =>
                        startSimulatedSos("Simulated Covert SOS + Moving Cab")
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Simulate SOS + Moving Cab
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopSimulatedSosSafeEnd}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <Square className="h-3 w-3" />
                      Mark Safe ({simStep}/{SIMULATED_CAB_ROUTE.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetTracking}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: FAMILY CONTACTS & CATCHPHRASES */}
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
