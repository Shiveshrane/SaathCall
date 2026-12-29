"use client";

import { useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Battery,
  Car,
  Clock,
  ExternalLink,
  Gauge,
  Languages,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import DemoSimulatorDrawer from "@/components/DemoSimulatorDrawer";
import { LANGUAGE_OPTIONS } from "@/lib/mockData";
import type {
  AnomalyType,
  SosSessionState,
  SupportedLanguage,
  TimelineEvent,
} from "@/lib/types";

interface FamilySituationFeedProps {
  circleCode: string;
  session: SosSessionState | null;
  isSimulating: boolean;
  simStep: number;
  totalSimSteps: number;
  onStartSimulation: () => void;
  onTriggerSuddenStop: () => void;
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
  onTriggerSuddenStop,
  onMarkSafeEnd,
  onReset,
}: FamilySituationFeedProps) {
  const [confirmSafeStep, setConfirmSafeStep] = useState(false);
  const [briefingLang, setBriefingLang] = useState<SupportedLanguage>("hi-IN");
  const [briefingState, setBriefingState] = useState<
    "idle" | "loading" | "playing"
  >("idle");
  const [briefingSource, setBriefingSource] = useState<string | null>(null);
  const [timelineLang, setTimelineLang] = useState<SupportedLanguage>("en-IN");
  const [translatingTimeline, setTranslatingTimeline] = useState(false);
  const [translatedTimeline, setTranslatedTimeline] = useState<
    Record<string, string>
  >({});
  const [timelineModelUsed, setTimelineModelUsed] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const briefingUrlRef = useRef<string | null>(null);

  const status = session?.status ?? "IDLE";
  const loc = session?.currentLocation ?? null;
  const riderName = session?.riderName || "Rider";
  const cabDetails = session?.cabDetails?.trim() || "";
  const destination = session?.destination?.trim() || "";
  const anomalies = session?.anomalies ?? [];
  const prism = session?.latestPrism ?? null;
  const prismEscalated = Boolean(session?.prismEscalated);
  const timeline: TimelineEvent[] = session?.timeline ?? [];

  const mapsUrl = loc
    ? `https://www.google.com/maps?q=${loc.lat.toFixed(5)},${loc.lng.toFixed(5)}`
    : null;

  const stopBriefingAudio = () => {
    try {
      audioRef.current?.pause();
      audioRef.current = null;
    } catch {
      // ignore
    }
    if (briefingUrlRef.current) {
      URL.revokeObjectURL(briefingUrlRef.current);
      briefingUrlRef.current = null;
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    setBriefingState("idle");
  };

  const buildBriefingText = (): string => {
    const statusLabel =
      status === "COVERT_SOS_LIVE"
        ? prismEscalated
          ? "urgent covert safety alert triggered"
          : "live safety tracking active"
        : status === "SAFE_ENDED"
          ? "confirmed safe and tracking stopped"
          : "standby mode with no active alert";
    const area = loc?.address
      ? `near ${loc.address}`
      : loc
        ? `at coordinates ${loc.lat.toFixed(3)}, ${loc.lng.toFixed(3)}`
        : "location is being acquired";
    const speedPart = loc ? `moving at ${Math.round(loc.speedKmh)} kilometers per hour` : "";
    const batteryPart =
      loc && loc.batteryPct !== null ? `phone battery is ${loc.batteryPct} percent` : "";
    const prismPart = prism
      ? `Urgency score is ${prism.urgencyLevel} out of 10.`
      : "";

    if (briefingLang === "hi-IN") {
      const hiStatus =
        status === "COVERT_SOS_LIVE"
          ? prismEscalated
            ? "urgent safety alert active hai"
            : "live tracking chalu hai"
          : status === "SAFE_ENDED"
            ? "ab safe hain aur tracking band ho gayi hai"
            : "abhi koi alert active nahi hai";
      return `${riderName} ke liye ${hiStatus}. Current location ${area} hai. ${
        loc ? `Speed ${Math.round(loc.speedKmh)} kilometer per hour` : ""
      }${
        loc && loc.batteryPct !== null ? ` aur battery ${loc.batteryPct} percent hai.` : "."
      } ${prism ? `Urgency level ${prism.urgencyLevel} out of 10 hai.` : ""} Kripya shanti se live map check karein.`;
    }

    return [
      `${riderName} has ${statusLabel}, currently ${area}.`,
      [speedPart, batteryPart].filter(Boolean).join(" and ") + ".",
      prismPart,
    ]
      .filter((s) => s && s !== ".")
      .join(" ");
  };

  const handlePlayRegionalBriefing = async () => {
    if (briefingState !== "idle") {
      stopBriefingAudio();
      return;
    }

    setBriefingState("loading");
    setBriefingSource(null);
    let spokenText = buildBriefingText();

    const defaultMock = process.env.NEXT_PUBLIC_DEFAULT_MOCK !== "false";

    // In Live Mode, translate via Sarvam Mayura (mayura:v1) then speak via Bulbul v4 Flash
    if (!defaultMock) {
      try {
        let usedMayura = false;
        if (briefingLang !== "en-IN") {
          const trRes = await fetch("/api/translate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: spokenText,
              sourceLanguage: briefingLang === "hi-IN" ? "auto" : "en-IN",
              targetLanguage: briefingLang,
              mode: "modern-colloquial",
            }),
          });
          if (trRes.ok) {
            const trData = (await trRes.json()) as {
              translatedText?: string;
              modelUsed?: string;
            };
            if (trData.translatedText) {
              spokenText = trData.translatedText;
              usedMayura = Boolean(
                trData.modelUsed && !trData.modelUsed.startsWith("fallback"),
              );
            }
          }
        }

        const ttsRes = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: spokenText,
            languageCode: briefingLang,
            voiceGender: "female",
          }),
        });
        if (ttsRes.ok) {
          const ttsData = (await ttsRes.json()) as {
            audioBase64?: string;
            mimeType?: string;
          };
          if (ttsData.audioBase64) {
            // Blob URL is significantly more reliable than large data: URIs on Android Chrome
            const binary = atob(ttsData.audioBase64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i += 1) {
              bytes[i] = binary.charCodeAt(i);
            }
            const blob = new Blob([bytes], {
              type: ttsData.mimeType || "audio/mpeg",
            });
            if (briefingUrlRef.current) {
              URL.revokeObjectURL(briefingUrlRef.current);
            }
            const objectUrl = URL.createObjectURL(blob);
            briefingUrlRef.current = objectUrl;

            const audio = new Audio(objectUrl);
            audioRef.current = audio;
            setBriefingSource(
              usedMayura
                ? "Mayura Translate + Bulbul v4"
                : "Sarvam Bulbul v4 Flash",
            );
            setBriefingState("playing");
            const cleanup = () => {
              if (briefingUrlRef.current === objectUrl) {
                URL.revokeObjectURL(objectUrl);
                briefingUrlRef.current = null;
              }
              setBriefingState("idle");
            };
            audio.onended = cleanup;
            audio.onerror = cleanup;
            await audio.play();
            return;
          }
        }
      } catch {
        // Gracefully fall back to 0-credit browser speechSynthesis
      }
    }

    // 0-credit fallback via browser speechSynthesis (Mock Mode or when SARVAM_API_KEY unset)
    setBriefingSource("Browser Voice (0 Credits)");
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(spokenText);
        utter.lang = briefingLang;
        utter.rate = 0.96;
        utter.onstart = () => setBriefingState("playing");
        utter.onend = () => setBriefingState("idle");
        utter.onerror = () => setBriefingState("idle");
        setBriefingState("playing");
        window.speechSynthesis.speak(utter);
        return;
      } catch {
        // ignore
      }
    }
    setBriefingState("idle");
  };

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

      {/* Sarvam Prism Live Covert Brain Scores */}
      {prism && (
        <div
          className={`rounded-2xl border p-4 ${
            prismEscalated
              ? "border-rose-500/45 bg-rose-950/20"
              : "border-zinc-800 bg-zinc-950/90"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Activity
                className={`h-4 w-4 ${
                  prismEscalated ? "text-rose-400" : "text-emerald-400"
                }`}
              />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                Sarvam Prism Analysis
              </h3>
            </div>
            {prismEscalated ? (
              <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                PRISM ESCALATED
              </span>
            ) : (
              <span className="font-mono text-[10px] text-zinc-500">
                {formatTime(prism.timestamp)}
              </span>
            )}
          </div>

          <div className="mt-3 space-y-2.5">
            <PrismBar
              label="Secret Catchphrase Match"
              pct={Math.round(prism.safePhraseTriggered * 100)}
              alert={prism.safePhraseTriggered >= 0.7}
            />
            <PrismBar
              label="Covert Distress Probability"
              pct={Math.round(prism.distressProbability * 100)}
              alert={prism.distressProbability >= 0.75}
            />
            <div className="flex items-center justify-between pt-0.5 text-[11px]">
              <span className="text-zinc-400">Urgency Score</span>
              <span
                className={`font-mono font-semibold ${
                  prism.urgencyLevel >= 7 ? "text-rose-300" : "text-emerald-300"
                }`}
              >
                {prism.urgencyLevel} / 10
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Quick Emergency Actions + Regional Audio Briefing */}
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

        {/* Regional Family Audio Briefing (Sarvam Bulbul v4 Flash + Mock Fallback) */}
        <div className="col-span-2 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-zinc-200">
              Listen in Regional Language
            </span>
            {briefingSource && (
              <span className="text-[10px] text-emerald-400">
                {briefingSource}
              </span>
            )}
          </div>
          <div className="mt-2 flex gap-2">
            <select
              value={briefingLang}
              onChange={(e) =>
                setBriefingLang(e.target.value as SupportedLanguage)
              }
              className="w-36 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handlePlayRegionalBriefing}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                briefingState === "playing"
                  ? "bg-amber-600 text-white hover:bg-amber-500"
                  : "bg-emerald-600 text-white hover:bg-emerald-500"
              }`}
            >
              {briefingState === "loading" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Generating...
                </>
              ) : briefingState === "playing" ? (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  Stop Briefing
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  Play Audio Briefing
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Demo Simulator Controls — shown ONLY on static demo codes, hidden on real one-time trip links */}
      {!circleCode.startsWith("trip-") && (
        <DemoSimulatorDrawer
          title="Demo Simulator Controls"
          subtitle="Test catchphrase SOS, sudden stop anomaly & moving cab (0 credits)"
          defaultOpen
          isLiveActive={status === "COVERT_SOS_LIVE"}
          isSimulating={isSimulating}
          simStep={simStep}
          totalSimSteps={totalSimSteps}
          onSimulateCatchphraseCab={onStartSimulation}
          onTriggerSuddenStop={onTriggerSuddenStop}
          onMarkSafe={onMarkSafeEnd}
          markSafeLabel={`Mark Safe (${simStep}/${totalSimSteps})`}
          onReset={onReset}
        />
      )}

      {/* WhatsApp Alert Preview */}
      {session?.whatsappPreviewText && (
        <div className="rounded-2xl border border-emerald-500/25 bg-[#0b1f17]/70 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
              {session.whatsappDispatched
                ? "Instant SOS Alert Sent (Telegram)"
                : "SOS Alert Preview"}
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

      {/* Situation Timeline (with Mayura / Sarvam Translate) */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Situation Timeline
            </h3>
            <p className="text-[10px] text-zinc-500">
              {timeline.length} events • {session?.trail.length ?? 0} GPS pts
              {timelineModelUsed ? ` • ${timelineModelUsed}` : ""}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <Languages className="h-3.5 w-3.5 text-emerald-400" />
            <select
              value={timelineLang}
              disabled={translatingTimeline}
              onChange={async (e) => {
                const nextLang = e.target.value as SupportedLanguage;
                setTimelineLang(nextLang);
                if (nextLang === "en-IN") {
                  setTranslatedTimeline({});
                  setTimelineModelUsed(null);
                  return;
                }
                const visible = timeline.slice(0, 8);
                if (visible.length === 0) return;

                const defaultMock =
                  process.env.NEXT_PUBLIC_DEFAULT_MOCK !== "false";
                if (defaultMock) {
                  const mockPrefix: Record<SupportedLanguage, string> = {
                    "hi-IN": "हिन्दी",
                    "mr-IN": "मराठी",
                    "en-IN": "EN",
                    "gu-IN": "ગુજરાતી",
                    "bn-IN": "বাংলা",
                    "ta-IN": "தமிழ்",
                    "te-IN": "తెలుగు",
                    "kn-IN": "ಕನ್ನಡ",
                    "ml-IN": "മലയാളം",
                    "pa-IN": "ਪੰਜਾਬੀ",
                    "or-IN": "ଓଡ଼ିଆ",
                  };
                  const map: Record<string, string> = {};
                  for (const ev of visible) {
                    map[ev.id] = `[${mockPrefix[nextLang]} Demo] ${ev.title}${
                      ev.detail ? ` — ${ev.detail}` : ""
                    }`;
                  }
                  setTranslatedTimeline(map);
                  setTimelineModelUsed("Mayura Preview (0 Credits)");
                  return;
                }

                setTranslatingTimeline(true);
                try {
                  const texts = visible.map((ev) =>
                    ev.detail ? `${ev.title}: ${ev.detail}` : ev.title,
                  );
                  const res = await fetch("/api/translate", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      texts,
                      sourceLanguage: "en-IN",
                      targetLanguage: nextLang,
                      mode: "modern-colloquial",
                    }),
                  });
                  if (res.ok) {
                    const data = (await res.json()) as {
                      translatedTexts?: string[];
                      modelUsed?: string;
                    };
                    const map: Record<string, string> = {};
                    visible.forEach((ev, idx) => {
                      if (data.translatedTexts?.[idx]) {
                        map[ev.id] = data.translatedTexts[idx];
                      }
                    });
                    setTranslatedTimeline(map);
                    setTimelineModelUsed(
                      data.modelUsed && !data.modelUsed.startsWith("fallback")
                        ? `Sarvam ${data.modelUsed}`
                        : null,
                    );
                  }
                } finally {
                  setTranslatingTimeline(false);
                }
              }}
              aria-label="Translate timeline language"
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel}
                </option>
              ))}
            </select>
          </div>
        </div>

        {timeline.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500">
            {circleCode.startsWith("trip-")
              ? "This one-time trip link has either expired (auto-deleted 10 minutes after Safe-End) or is still receiving its first GPS ping. Past trip history is never reused on new links."
              : "No events recorded yet. Start a simulated cab route or activate SOS from the rider phone."}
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
                {timelineLang !== "en-IN" && translatedTimeline[evt.id] && (
                  <p className="mt-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-2 py-1 text-[11px] text-emerald-200">
                    {translatedTimeline[evt.id]}
                  </p>
                )}
                {evt.prism && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[10px]">
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">
                      Phrase {Math.round(evt.prism.safePhraseTriggered * 100)}%
                    </span>
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">
                      Distress {Math.round(evt.prism.distressProbability * 100)}%
                    </span>
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-amber-300">
                      Urgency {evt.prism.urgencyLevel}/10
                    </span>
                  </div>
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

function PrismBar({
  label,
  pct,
  alert,
}: {
  label: string;
  pct: number;
  alert: boolean;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-zinc-400">{label}</span>
        <span
          className={`font-mono font-semibold ${
            alert ? "text-rose-300" : "text-zinc-200"
          }`}
        >
          {pct}%
        </span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            alert ? "bg-rose-500" : "bg-emerald-500"
          }`}
          style={{ width: `${Math.max(2, Math.min(100, pct))}%` }}
        />
      </div>
    </div>
  );
}
