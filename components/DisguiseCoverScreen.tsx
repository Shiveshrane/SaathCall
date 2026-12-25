"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  BatteryCharging,
  Cpu,
  Radio,
  RefreshCw,
  Wifi,
} from "lucide-react";

interface DisguiseCoverScreenProps {
  onArmComplete: () => void;
  onExitDisguise: () => void;
}

export default function DisguiseCoverScreen({
  onArmComplete,
  onExitDisguise,
}: DisguiseCoverScreenProps) {
  const [statusText, setStatusText] = useState("Carrier signal fluctuating on Band 40");
  const [isRetrying, setIsRetrying] = useState(false);
  const [logs, setLogs] = useState<string[]>([
    "20:11:04  ims_reg: VoLTE bearer degraded (-109 dBm)",
    "20:12:18  battery_hal: temp 33.4°C • health Good",
    "20:14:02  radio_mgr: cell handover pending (PCI 241)",
  ]);

  const armTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitHoldRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onExitRef = useRef(onExitDisguise);
  onExitRef.current = onExitDisguise;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onExitRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (armTimerRef.current) clearTimeout(armTimerRef.current);
      if (exitHoldRef.current) clearTimeout(exitHoldRef.current);
    };
  }, []);

  const handleRetrySignal = () => {
    if (isRetrying) return;
    setIsRetrying(true);
    setStatusText("Re-registering cell tower...");

    const now = new Date().toTimeString().slice(0, 8);
    setLogs((prev) => [
      `${now}  radio_mgr: requesting RRC re-establishment`,
      ...prev.slice(0, 5),
    ]);

    // Silently arm a random 1–10s timer with zero visible countdown
    const delayMs = 1000 + Math.floor(Math.random() * 9000);
    if (armTimerRef.current) clearTimeout(armTimerRef.current);
    armTimerRef.current = setTimeout(() => {
      setIsRetrying(false);
      onArmComplete();
    }, delayMs);
  };

  const startHeaderHold = () => {
    if (exitHoldRef.current) clearTimeout(exitHoldRef.current);
    exitHoldRef.current = setTimeout(() => {
      onExitDisguise();
    }, 2000);
  };

  const cancelHeaderHold = () => {
    if (exitHoldRef.current) {
      clearTimeout(exitHoldRef.current);
      exitHoldRef.current = null;
    }
  };

  return (
    <div className="safe-top safe-bottom fixed inset-0 z-50 flex flex-col bg-[#0b0d10] text-zinc-200 select-none">
      {/* Header: Android Settings-style back button + 2s header long-press exit */}
      <header
        onPointerDown={startHeaderHold}
        onPointerUp={cancelHeaderHold}
        onPointerCancel={cancelHeaderHold}
        onPointerLeave={cancelHeaderHold}
        className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-4"
      >
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onExitDisguise}
            onPointerDown={(e) => e.stopPropagation()}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-300 transition hover:bg-zinc-800/80 active:scale-95"
            aria-label="Back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-800/90 text-sky-400">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-zinc-100">
              Network &amp; Battery Diagnostics
            </h1>
            <p className="text-[11px] text-zinc-500">System Service v14.2.8</p>
          </div>
        </div>
        <span className="rounded-md border border-zinc-700/80 bg-zinc-900 px-2 py-0.5 text-[10px] font-mono text-zinc-400">
          5G SA
        </span>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 overflow-y-auto px-5 py-5">
        {/* Status Banner */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
            <Radio className={`h-4 w-4 ${isRetrying ? "animate-pulse" : ""}`} />
            <span>{statusText}</span>
          </div>
          <p className="mt-1.5 text-xs text-zinc-400">
            Signal quality dropped below threshold during tower handoff. Refreshing modem
            registration may stabilize voice packets.
          </p>
          <button
            type="button"
            onClick={handleRetrySignal}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600/90 px-4 py-3 text-sm font-semibold text-white transition active:scale-[0.99] hover:bg-sky-500"
          >
            <RefreshCw className={`h-4 w-4 ${isRetrying ? "animate-spin" : ""}`} />
            {isRetrying ? "Scanning towers..." : "Retry Signal"}
          </button>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-950 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <Wifi className="h-3.5 w-3.5 text-sky-400" />
              RSRP Signal
            </div>
            <p className="mt-1 font-mono text-xl font-semibold text-zinc-100">-109 dBm</p>
            <p className="text-[10px] text-amber-400">Weak • Band 40</p>
          </div>

          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-950 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <BatteryCharging className="h-3.5 w-3.5 text-emerald-400" />
              Battery Health
            </div>
            <p className="mt-1 font-mono text-xl font-semibold text-zinc-100">94%</p>
            <p className="text-[10px] text-zinc-400">33.4°C • Good</p>
          </div>

          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-950 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <Cpu className="h-3.5 w-3.5 text-zinc-400" />
              IMS / VoLTE
            </div>
            <p className="mt-1 text-base font-semibold text-zinc-200">Registered</p>
            <p className="text-[10px] text-zinc-500">Jitter 38 ms</p>
          </div>

          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-950 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <Radio className="h-3.5 w-3.5 text-zinc-400" />
              Packet Loss
            </div>
            <p className="mt-1 font-mono text-xl font-semibold text-zinc-200">1.8%</p>
            <p className="text-[10px] text-zinc-500">MCC 404 • MNC 45</p>
          </div>
        </div>

        {/* Diagnostic Console */}
        <div className="rounded-2xl border border-zinc-800/80 bg-black/60 p-3.5">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Modem Telemetry Log
          </p>
          <div className="space-y-1.5 font-mono text-[11px] leading-relaxed text-zinc-400">
            {logs.map((line, i) => (
              <p key={`${i}-${line}`} className="truncate">
                {line}
              </p>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
