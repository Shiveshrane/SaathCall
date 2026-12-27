"use client";

import { useState } from "react";
import {
  AlertOctagon,
  ChevronDown,
  ChevronUp,
  Navigation,
  Play,
  RotateCcw,
  Sparkles,
  Square,
} from "lucide-react";

interface DemoSimulatorDrawerProps {
  title?: string;
  subtitle: string;
  defaultOpen?: boolean;
  isLiveActive?: boolean;
  isSimulating?: boolean;
  simStep?: number;
  totalSimSteps?: number;
  mockMode?: boolean;
  onToggleMockMode?: () => void;
  onStartRealGps?: () => void;
  onSimulateCatchphraseCab: () => void;
  onTriggerSuddenStop: () => void;
  onMarkSafe?: () => void;
  markSafeLabel?: string;
  onReset: () => void;
}

export default function DemoSimulatorDrawer({
  title = "Demo Simulator Controls",
  subtitle,
  defaultOpen = false,
  isLiveActive = false,
  isSimulating = false,
  simStep = 0,
  totalSimSteps = 0,
  mockMode,
  onToggleMockMode,
  onStartRealGps,
  onSimulateCatchphraseCab,
  onTriggerSuddenStop,
  onMarkSafe,
  markSafeLabel = "Mark Safe (PIN)",
  onReset,
}: DemoSimulatorDrawerProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="rounded-2xl border border-zinc-800/90 bg-zinc-950/90">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <div className="min-w-0">
          <p className="text-xs font-semibold text-zinc-200">{title}</p>
          <p className="truncate text-[10px] text-zinc-500">{subtitle}</p>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-zinc-500" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500" />
        )}
      </button>

      {open && (
        <div className="space-y-2.5 border-t border-zinc-800/80 px-4 py-3">
          {/* Primary Judge 1-Click Scenario */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={onSimulateCatchphraseCab}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
            >
              <Play className="h-3.5 w-3.5 shrink-0" />
              <span>
                {isSimulating && totalSimSteps > 0
                  ? `Running Demo (${simStep}/${totalSimSteps})`
                  : "Simulate Catchphrase + Moving Cab"}
              </span>
            </button>

            <button
              type="button"
              onClick={onTriggerSuddenStop}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/15 px-3 py-2.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
            >
              <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
              <span>Trigger Sudden Stop Anomaly</span>
            </button>
          </div>

          {/* Optional Rider Controls (Real GPS + Live Sarvam Toggle) */}
          {(onStartRealGps || onToggleMockMode) && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {onStartRealGps && (
                <button
                  type="button"
                  onClick={onStartRealGps}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-100 transition hover:bg-zinc-800"
                >
                  <Navigation className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Start Real Live Phone GPS</span>
                </button>
              )}

              {onToggleMockMode && typeof mockMode === "boolean" && (
                <button
                  type="button"
                  onClick={onToggleMockMode}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    mockMode
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                      : "border-amber-500/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {mockMode
                      ? "Toggle Live Sarvam AI"
                      : "Back to Mock Mode (0 Credits)"}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* End / Reset Actions */}
          <div className="flex gap-2">
            {(isLiveActive || isSimulating) && onMarkSafe && (
              <button
                type="button"
                onClick={onMarkSafe}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
              >
                <Square className="h-3 w-3" />
                <span>{markSafeLabel}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onReset}
              className={`inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 ${
                (isLiveActive || isSimulating) && onMarkSafe ? "" : "flex-1"
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
