"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Database, RefreshCw, ShieldCheck } from "lucide-react";
import FamilySituationFeed from "@/components/FamilySituationFeed";
import { SIMULATED_CAB_ROUTE } from "@/lib/mockData";
import type {
  SosSessionState,
  StorageBackend,
} from "@/lib/types";

const LiveTrackingMap = dynamic(() => import("@/components/LiveTrackingMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] w-full items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950 text-xs text-zinc-500 lg:h-[calc(100dvh-140px)] lg:min-h-[540px]">
      Loading live OpenStreetMap...
    </div>
  ),
});

interface FamilyDashboardClientProps {
  circleCode: string;
}

export default function FamilyDashboardClient({
  circleCode,
}: FamilyDashboardClientProps) {
  const [session, setSession] = useState<SosSessionState | null>(null);
  const [storage, setStorage] = useState<StorageBackend | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simStep, setSimStep] = useState(0);

  const simIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const simIndexRef = useRef<number>(0);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/sos/stream?code=${encodeURIComponent(circleCode)}`,
        { cache: "no-store" },
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        session: SosSessionState | null;
        storage: StorageBackend;
        serverTime: string;
      };
      setSession(data.session);
      setStorage(data.storage);
      setLastSync(
        new Date(data.serverTime || Date.now()).toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );
    } catch {
      // Transient polling error — next 3s tick will retry
    }
  }, [circleCode]);

  useEffect(() => {
    fetchState();
    const interval = setInterval(fetchState, 3000);
    return () => clearInterval(interval);
  }, [fetchState]);

  useEffect(() => {
    return () => {
      if (simIntervalRef.current) clearInterval(simIntervalRef.current);
    };
  }, []);

  const pushWaypoint = useCallback(
    async (index: number, isStart: boolean) => {
      const wp = SIMULATED_CAB_ROUTE[index % SIMULATED_CAB_ROUTE.length];
      const now = new Date().toISOString();
      try {
        const res = await fetch("/api/sos/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            circleCode,
            action: isStart ? "START_SOS" : "LOCATION_UPDATE",
            triggerReason: "Simulated catchphrase + cab route (Dashboard demo)",
            activePersona: "papa",
            location: { ...wp.point, timestamp: now },
            anomalies: wp.anomalies,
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
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            session: SosSessionState;
            storage: StorageBackend;
          };
          setSession(data.session);
          setStorage(data.storage);
        }
      } catch {
        // ignore
      }
    },
    [circleCode],
  );

  const handleStartSimulation = () => {
    setIsSimulating(true);
    simIndexRef.current = 0;
    setSimStep(1);
    void pushWaypoint(0, true);

    // Also attach a realistic Sarvam Prism catchphrase escalation so judges see Prism bars immediately
    const now = new Date().toISOString();
    setTimeout(() => {
      void fetch("/api/sos/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleCode,
          action: "APPEND_EVENT",
          prismEscalated: true,
          triggerReason:
            'Sarvam Prism (Demo): Secret catchphrase matched ("blue file bag mein hai")',
          prism: {
            safePhraseTriggered: 0.96,
            distressProbability: 0.88,
            urgencyLevel: 9.1,
            timestamp: now,
          },
          event: {
            type: "SOS_TRIGGERED",
            title:
              'Sarvam Prism (Demo): Catchphrase matched ("blue file bag mein hai")',
            detail:
              'Heard: "Haan papa, woh blue file bag mein hai, bas 10 minute mein pahunch rahi hoon."',
            timestamp: now,
            prism: {
              safePhraseTriggered: 0.96,
              distressProbability: 0.88,
              urgencyLevel: 9.1,
              timestamp: now,
            },
          },
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { session?: SosSessionState } | null) => {
          if (data?.session) setSession(data.session);
        })
        .catch(() => {});
    }, 300);

    if (simIntervalRef.current) clearInterval(simIntervalRef.current);
    simIntervalRef.current = setInterval(() => {
      simIndexRef.current =
        (simIndexRef.current + 1) % SIMULATED_CAB_ROUTE.length;
      setSimStep(simIndexRef.current + 1);
      void pushWaypoint(simIndexRef.current, false);
    }, 3000);
  };

  const handleTriggerSuddenStop = async () => {
    const wp =
      SIMULATED_CAB_ROUTE[simIndexRef.current % SIMULATED_CAB_ROUTE.length];
    const now = new Date().toISOString();
    const base = session?.currentLocation ?? wp.point;

    try {
      const res = await fetch("/api/sos/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleCode,
          action: "LOCATION_UPDATE",
          status: "COVERT_SOS_LIVE",
          activePersona: session?.activePersona ?? "papa",
          location: {
            ...base,
            speedKmh: 0,
            batteryPct: base.batteryPct !== null ? Math.min(base.batteryPct, 14) : 14,
            timestamp: now,
            address: base.address || "Western Express Hwy Flyover (Unscheduled Stop)",
          },
          anomalies: ["SUDDEN_STOP", "ROUTE_DEVIATION", "LOW_BATTERY"],
          event: {
            type: "ANOMALY",
            title: "Sudden Stop + Route Deviation Detected (Demo)",
            detail: "Vehicle halted off-route for > 90s • Battery low (14%)",
            timestamp: now,
          },
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          session: SosSessionState;
          storage: StorageBackend;
        };
        setSession(data.session);
        setStorage(data.storage);
      }
    } catch {
      // ignore
    }
  };

  const handleMarkSafeEnd = async () => {
    if (simIntervalRef.current) {
      clearInterval(simIntervalRef.current);
      simIntervalRef.current = null;
    }
    setIsSimulating(false);

    try {
      const res = await fetch("/api/sos/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleCode,
          action: "SAFE_END",
          event: {
            detail:
              "Confirmed safe by family member — live GPS stopped automatically.",
          },
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { session: SosSessionState };
        setSession(data.session);
      }
    } catch {
      // ignore
    }
  };

  const handleReset = async () => {
    if (simIntervalRef.current) {
      clearInterval(simIntervalRef.current);
      simIntervalRef.current = null;
    }
    setIsSimulating(false);
    setSimStep(0);
    simIndexRef.current = 0;

    try {
      const res = await fetch("/api/sos/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ circleCode, action: "RESET" }),
      });
      if (res.ok) {
        const data = (await res.json()) as { session: SosSessionState };
        setSession(data.session);
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-dvh bg-[#0a0a0f] text-zinc-100">
      <header className="sticky top-0 z-[600] border-b border-zinc-800/80 bg-[#0a0a0f]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300 transition hover:bg-zinc-800"
              aria-label="Back to rider setup"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <div>
                <h1 className="text-sm font-semibold tracking-tight text-white">
                  SaathCall Family Tracker
                </h1>
                <p className="text-[11px] text-zinc-500">
                  {circleCode.startsWith("trip-")
                    ? "One-time trip link (auto-deletes 10 min after Safe-End) • "
                    : "Read-only live safety pipe • Code: "}
                  <span className="font-mono text-zinc-300">{circleCode}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span className="hidden items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-400 sm:inline-flex">
              <Database className="h-3 w-3 text-emerald-400" />
              {storage === "upstash-redis" ? "Upstash Redis" : "Local Memory"}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 font-mono text-zinc-400">
              <RefreshCw className="h-3 w-3 text-zinc-500" />
              {lastSync || "syncing"}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <LiveTrackingMap
            currentLocation={session?.currentLocation ?? null}
            trail={session?.trail ?? []}
            status={session?.status ?? "IDLE"}
            anomalies={session?.anomalies ?? []}
          />
        </div>

        <div className="lg:col-span-5">
          <FamilySituationFeed
            circleCode={circleCode}
            session={session}
            isSimulating={isSimulating}
            simStep={simStep}
            totalSimSteps={SIMULATED_CAB_ROUTE.length}
            onStartSimulation={handleStartSimulation}
            onTriggerSuddenStop={handleTriggerSuddenStop}
            onMarkSafeEnd={handleMarkSafeEnd}
            onReset={handleReset}
          />
        </div>
      </main>
    </div>
  );
}
