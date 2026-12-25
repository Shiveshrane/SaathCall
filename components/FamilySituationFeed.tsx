"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Battery,
  Car,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Gauge,
  MapPin,
  Navigation,
  Phone,
  Play,
  RotateCcw,
  ShieldCheck,
  Square,
  Volume2,
} from "lucide-react";
import type {
  AnomalyType,
  SosSessionState,
  TimelineEvent,
} from "@/lib/types";

interface FamilySituationFeedProps {
  circleCode: string;
  session: SosSessionState | null;
  isSimulating: boolean;
  simStep: number;
  totalSimSteps: number;
  onStartSimulation: () => void;
  onMarkSafeEnd: () => void;
  onReset: () => void;
}

const ANOMALY_META: Record<AnomalyType, { label: string; tone: string }> = {
  MOVING_NORMAL: {
    label: "Moving Normal",
    tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  },
  HIGHWAY_SPEED: {
    label: "Highway Speed",
    tone: "border-amber-500/35 bg-amber-500/10 text-amber-300",
  },
  SUDDEN_STOP: {
    label: "Sudden Stop",
    tone: "border-rose-500/35 bg-rose-500/15 text-rose-300",
  },
  ROUTE_DEVIATION: {
    label: "Route Deviation",
    tone: "border-amber-500/35 bg-amber-500/15 text-amber-300",
  },
  LOW_BATTERY: {
    label: "Low Battery",
    tone: "border-rose-500/35 bg-rose-500/10 text-rose-300",
  },
};

function formatTime(iso: string | undefined | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "—";
  }
}

export default function FamilySituationFeed({
  circleCode,
  session,
  isSimulating,
  simStep,
  totalSimSteps,
  onStartSimulation,
  onMarkSafeEnd,
  onReset,
}: FamilySituationFeedProps) {
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [confirmSafeStep, setConfirmSafeStep] = useState(false);

  const status = session?.status ?? "IDLE";
  const loc = session?.currentLocation ?? null;
  const riderName = session?.riderName || "Rider";
  const cabDetails = session?.cabDetails?.trim() || "";
  const destination = session?.destination?.trim() || "";
  const anomalies = session?.anomalies ?? [];
  const timeline: TimelineEvent[] = session?.timeline ?? [];

  const mapsUrl = loc
    ? `https://www.google.com/maps?q=${loc.lat.toFixed(5)},${loc.lng.toFixed(5)}`
    : null;

  return (
    <div className="space-y-4">
      {/* Status Banner */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {status === "COVERT_SOS_LIVE" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-xs font-semibold tracking-wide text-rose-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" />
                COVERT SOS LIVE
              </span>
            ) : status === "SAFE_ENDED" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/40 bg-sky-500/15 px-3 py-1 text-xs font-semibold tracking-wide text-sky-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                SAFE ENDED
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs font-semibold tracking-wide text-zinc-300">
                STANDBY
              </span>
            )}
          </div>
          <span className="font-mono text-[11px] text-zinc-500">
            /{circleCode}
          </span>
        </div>

        <h2 className="mt-3 text-lg font-semibold tracking-tight text-white">
          {riderName}
        </h2>
        <div className="mt-1.5 space-y-1 text-xs text-zinc-400">
          {cabDetails && (
            <p className="flex items-center gap-1.5">
              <Car className="h-3.5 w-3.5 text-zinc-500" />
              <span>{cabDetails}</span>
            </p>
          )}
          {destination && (
            <p className="flex items-center gap-1.5">
              <Navigation className="h-3.5 w-3.5 text-zinc-500" />
              <span>To: {destination}</span>
            </p>
          )}
          {session?.triggerReason && (
            <p className="flex items-center gap-1.5 text-amber-300/90">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{session.triggerReason}</span>
            </p>
          )}
        </div>

        {/* Family-side Remote Safe Confirmation — automatically stops rider's phone GPS */}
        {status === "COVERT_SOS_LIVE" && (
          <div className="mt-4 border-t border-zinc-800/80 pt-3">
            {!confirmSafeStep ? (
              <button
                type="button"
                onClick={() => setConfirmSafeStep(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/15 py-2.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
              >
                <ShieldCheck className="h-4 w-4" />
                Confirm Rider Safe — Stop Live Tracking
              </button>
            ) : (
              <div className="space-y-2 rounded-xl border border-sky-500/30 bg-sky-950/30 p-3">
                <p className="text-[11px] text-sky-200">
                  Have you verified {riderName} is safe? This will automatically stop
                  live GPS on their phone and auto-delete trip data in 10 min.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmSafeStep(false);
                      onMarkSafeEnd();
                    }}
                    className="flex-1 rounded-lg bg-sky-600 py-2 text-xs font-semibold text-white hover:bg-sky-500"
                  >
                    Yes, Confirm Safe
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSafeStep(false)}
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live Telemetry Grid */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-4">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <MetricTile
            icon={<Gauge className="h-3.5 w-3.5 text-sky-400" />}
            label="Speed"
            value={loc ? `${Math.round(loc.speedKmh)} km/h` : "—"}
          />
          <MetricTile
            icon={<Battery className="h-3.5 w-3.5 text-emerald-400" />}
            label="Battery"
            value={loc && loc.batteryPct !== null ? `${loc.batteryPct}%` : "—"}
          />
          <MetricTile
            icon={<MapPin className="h-3.5 w-3.5 text-zinc-400" />}
            label="Accuracy"
            value={loc ? `±${Math.round(loc.accuracy)}m` : "—"}
          />
          <MetricTile
            icon={<Clock className="h-3.5 w-3.5 text-zinc-400" />}
            label="Updated"
            value={loc ? formatTime(loc.timestamp) : "—"}
          />
        </div>

        <div className="mt-3 rounded-xl border border-zinc-800/80 bg-zinc-900/60 px-3 py-2">
          <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Last Known Location
          </p>
          <p className="mt-0.5 text-xs text-zinc-200">
            {loc?.address
              ? loc.address
              : loc
                ? `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`
                : "No GPS coordinates received yet"}
          </p>
        </div>

        {anomalies.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {anomalies.map((code) => {
              const meta = ANOMALY_META[code];
              return (
                <span
                  key={code}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.tone}`}
                >
                  {meta.label}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Emergency Actions */}
      <div className="grid grid-cols-2 gap-2.5">
        <a
          href={mapsUrl || "#"}
          target={mapsUrl ? "_blank" : undefined}
          rel="noopener noreferrer"
          aria-disabled={!mapsUrl}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
            mapsUrl
              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
              : "pointer-events-none border-zinc-800 bg-zinc-900/60 text-zinc-600"
          }`}
        >
          Google Maps
          <ExternalLink className="h-3.5 w-3.5" />
        </a>

        <a
          href="tel:112"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25"
        >
          <Phone className="h-3.5 w-3.5" />
          Call 112
        </a>

        <button
          type="button"
          disabled
          className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-2.5 text-xs font-medium text-zinc-500"
          title="Enabled in Phase 3 via Sarvam Bulbul v4 Flash"
        >
          <Volume2 className="h-3.5 w-3.5" />
          Regional Audio Briefing (Phase 3)
        </button>
      </div>

      {/* Collapsible Demo Simulator Controls */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/90">
        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left"
        >
          <div>
            <p className="text-xs font-semibold text-zinc-200">
              Demo Simulator Controls
            </p>
            <p className="text-[10px] text-zinc-500">
              Test live map &amp; trail directly from this dashboard (0 credits)
            </p>
          </div>
          {drawerOpen ? (
            <ChevronUp className="h-4 w-4 text-zinc-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-zinc-500" />
          )}
        </button>

        {drawerOpen && (
          <div className="flex flex-wrap gap-2 border-t border-zinc-800/80 px-4 py-3">
            {!isSimulating ? (
              <button
                type="button"
                onClick={onStartSimulation}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                <Play className="h-3.5 w-3.5" />
                Simulate Moving Cab
              </button>
            ) : (
              <button
                type="button"
                onClick={onMarkSafeEnd}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-500"
              >
                <Square className="h-3 w-3" />
                Mark Safe ({simStep}/{totalSimSteps})
              </button>
            )}

            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        )}
      </div>

      {/* WhatsApp Alert Preview */}
      {session?.whatsappPreviewText && (
        <div className="rounded-2xl border border-emerald-500/25 bg-[#0b1f17]/70 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
              {session.whatsappDispatched
                ? "WhatsApp Alert Sent (Twilio)"
                : "WhatsApp Alert Preview"}
            </p>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(session.whatsappPreviewText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] font-medium text-emerald-300 hover:text-emerald-200"
            >
              Share on WhatsApp ↗
            </a>
          </div>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-zinc-200">
            {session.whatsappPreviewText}
          </pre>
        </div>
      )}

      {/* Situation Timeline */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Situation Timeline
          </h3>
          <span className="text-[11px] text-zinc-500">
            {timeline.length} events • {session?.trail.length ?? 0} GPS pts
          </span>
        </div>

        {timeline.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500">
            No events recorded yet. Start a simulated cab route or activate SOS
            from the rider phone.
          </p>
        ) : (
          <ol className="mt-3 space-y-2.5">
            {timeline.slice(0, 12).map((evt) => (
              <li
                key={evt.id}
                className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3 py-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p
                    className={`text-xs font-semibold ${
                      evt.type === "SOS_TRIGGERED"
                        ? "text-rose-300"
                        : evt.type === "ANOMALY"
                          ? "text-amber-300"
                          : evt.type === "SAFE_ENDED"
                            ? "text-sky-300"
                            : "text-zinc-200"
                    }`}
                  >
                    {evt.title}
                  </p>
                  <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                    {formatTime(evt.timestamp)}
                  </span>
                </div>
                {evt.detail && (
                  <p className="mt-0.5 text-[11px] text-zinc-400">{evt.detail}</p>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function MetricTile({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3 py-2.5">
      <div className="flex items-center gap-1 text-[10px] text-zinc-500">
        {icon}
        {label}
      </div>
      <p className="mt-1 font-mono text-sm font-semibold text-zinc-100">{value}</p>
    </div>
  );
}
