"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Clock3,
  ExternalLink,
  EyeOff,
  Lock,
  PhoneCall,
  Play,
  RotateCcw,
  ShieldCheck,
  Square,
  UserRound,
} from "lucide-react";
import DisguiseCoverScreen from "@/components/DisguiseCoverScreen";
import FakeCallScreen from "@/components/FakeCallScreen";
import FamilyCircleManager from "@/components/FamilyCircleManager";
import IncomingCallScreen from "@/components/IncomingCallScreen";
import StandbyGuardScreen from "@/components/StandbyGuardScreen";
import {
  loadLocalCircleConfig,
  saveLocalCircleConfig,
  type LocalDbBackend,
} from "@/lib/localDb";
import {
  PERSONAS,
  SIMULATED_CAB_ROUTE,
  createDefaultCircleConfig,
} from "@/lib/mockData";
import type {
  AppScreenMode,
  PersonaId,
  RiderCircleConfig,
} from "@/lib/types";

const PERSONA_ORDER: PersonaId[] = ["papa", "maa", "didi"];

export default function RiderHomePage() {
  const [config, setConfig] = useState<RiderCircleConfig>(() =>
    createDefaultCircleConfig(),
  );
  const [hydrated, setHydrated] = useState(false);
  const [screenMode, setScreenMode] = useState<AppScreenMode>("IDLE_SETUP");
  const [activePersona, setActivePersona] = useState<PersonaId>("papa");
  const [isSaving, setIsSaving] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "unsaved">("saved");
  const [localDbBackend, setLocalDbBackend] = useState<LocalDbBackend>("indexeddb");
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [isCovertSosLive, setIsCovertSosLive] = useState(false);
  const [isSimulatingCab, setIsSimulatingCab] = useState(false);
  const [simStep, setSimStep] = useState(0);
  const [armedHint, setArmedHint] = useState<string | null>(null);

  const ringTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const simIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const simIndexRef = useRef<number>(0);
  const configRef = useRef<RiderCircleConfig>(config);
  const personaRef = useRef<PersonaId>(activePersona);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    personaRef.current = activePersona;
  }, [activePersona]);

  useEffect(() => {
    let cancelled = false;
    loadLocalCircleConfig().then(({ config: loaded, backend }) => {
      if (cancelled) return;
      setConfig(loaded);
      setLocalDbBackend(backend);
      setSaveState("saved");
      setSaveMessage(
        backend === "indexeddb"
          ? "Stored privately in on-device IndexedDB — never sent to a server."
          : "Stored privately on this device — never sent to a server.",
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
          ? "Saved on device (IndexedDB). Contacts, PIN & catchphrase stay local."
          : "Saved on device. Contacts, PIN & catchphrase stay local.",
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

  const triggerCallNow = (personaId: PersonaId) => {
    clearRingTimer();
    setActivePersona(personaId);
    setScreenMode("ACTIVE_DECOY_CALL");
  };

  const armRandomIncomingCall = (personaId: PersonaId) => {
    clearRingTimer();
    setActivePersona(personaId);
    const delayMs = 1000 + Math.floor(Math.random() * 9000);
    setArmedHint(`Incoming call from ${PERSONAS[personaId].displayName} armed (1–10s)`);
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
        persona={PERSONAS[activePersona]}
        onAccept={() => setScreenMode("ACTIVE_DECOY_CALL")}
        onDecline={() => setScreenMode("IDLE_SETUP")}
      />
    );
  }

  if (screenMode === "ACTIVE_DECOY_CALL") {
    return (
      <FakeCallScreen
        persona={PERSONAS[activePersona]}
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
    <div className="safe-top safe-bottom min-h-dvh bg-[#0a0a0f] text-zinc-100">
      <div className="mx-auto max-w-lg space-y-5 px-4 pb-10 pt-3">
        {/* Top Brand Bar */}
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
                Covert Decoy Call &amp; Family Pipe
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

        {/* Discreet Background Tracking Indicator after hanging up */}
        {isCovertSosLive && (
          <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/90 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs text-zinc-300">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500/80" />
              <span>
                Background tracking active ({simStep}/{SIMULATED_CAB_ROUTE.length})
              </span>
            </div>
            <button
              type="button"
              onClick={stopSimulatedSosSafeEnd}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-zinc-800"
            >
              Stop Tracking
            </button>
          </div>
        )}

        {/* Quick-Launch Decoy Personas */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              1-Tap Decoy Call
            </h2>
            {armedHint && (
              <button
                type="button"
                onClick={clearRingTimer}
                className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
              >
                {armedHint} • Cancel
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {PERSONA_ORDER.map((id) => {
              const p = PERSONAS[id];
              return (
                <div
                  key={id}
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
                    onClick={() => triggerCallNow(id)}
                    className="mt-3 flex w-full items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-[11px] font-semibold text-white transition active:scale-[0.98] hover:bg-emerald-500"
                  >
                    <PhoneCall className="h-3 w-3" />
                    Call Now
                  </button>

                  <button
                    type="button"
                    onClick={() => armRandomIncomingCall(id)}
                    className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 py-1.5 text-[10px] font-medium text-zinc-300 transition hover:bg-zinc-800"
                  >
                    <Clock3 className="h-3 w-3" />
                    Ring 1–10s
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Covert Modes */}
        <section className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              clearRingTimer();
              setScreenMode("DISGUISED_OR_ARMED");
            }}
            className="flex flex-col items-start rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5 text-left transition hover:border-sky-500/40"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/10 text-sky-400">
              <EyeOff className="h-4 w-4" />
            </div>
            <p className="mt-2.5 text-sm font-semibold text-zinc-100">
              Disguise Mode
            </p>
            <p className="mt-0.5 text-[10px] leading-snug text-zinc-500">
              Network cover screen. Long-press header 2s to exit.
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              clearRingTimer();
              setScreenMode("STANDBY_GUARD");
            }}
            className="flex flex-col items-start rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5 text-left transition hover:border-zinc-700"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-800 text-zinc-300">
              <Lock className="h-4 w-4" />
            </div>
            <p className="mt-2.5 text-sm font-semibold text-zinc-100">
              Standby Guard
            </p>
            <p className="mt-0.5 text-[10px] leading-snug text-zinc-500">
              Dimmed lock screen + Wake Lock. Hold lock 1.5s to exit.
            </p>
          </button>
        </section>

        {/* Phase 1 Live Tracking Test Bar */}
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-950/90 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold text-zinc-200">
                Phase 1 Live Tracking Simulator
              </h2>
              <p className="text-[11px] text-zinc-500">
                0 credits • Streams Mumbai cab route to /family/{config.circleCode}
              </p>
            </div>
            <span className="rounded-full bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
              {hydrated ? (isSimulatingCab ? "LIVE" : "IDLE") : "..."}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {!isSimulatingCab ? (
              <button
                type="button"
                onClick={() =>
                  startSimulatedSos("Simulated Covert SOS + Moving Cab (Phase 1)")
                }
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white"
              >
                <Play className="h-3.5 w-3.5" />
                Simulate Covert SOS + Moving Cab
              </button>
            ) : (
              <button
                type="button"
                onClick={stopSimulatedSosSafeEnd}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                <Square className="h-3 w-3" />
                Mark Safe &amp; Stop ({simStep}/{SIMULATED_CAB_ROUTE.length})
              </button>
            )}
            <button
              type="button"
              onClick={resetTracking}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </section>

        {/* Family Circle Setup */}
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
    </div>
  );
}
