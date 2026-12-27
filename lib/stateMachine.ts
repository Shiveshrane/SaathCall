"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  startRealLocationTracker,
  type LocationTrackerHandle,
} from "@/lib/locationEngine";
import { SIMULATED_CAB_ROUTE } from "@/lib/mockData";
import type {
  AnomalyType,
  PersonaId,
  PrismScore,
  RiderCircleConfig,
  ScannedRideInfo,
  TelemetryPoint,
} from "@/lib/types";

export type TrackingMode = "idle" | "live-gps" | "simulated";

export interface CovertSosState {
  isCovertSosLive: boolean;
  isPrismEscalated: boolean;
  latestPrism: PrismScore | null;
  /** Unique one-time trip code for the currently active live session (expires 10m after Safe-End) */
  activeSessionCode: string | null;
  trackingMode: TrackingMode;
  gpsStatus: string | null;
  lastLocation: TelemetryPoint | null;
  simStep: number;
  whatsappStatus: "idle" | "sent" | "preview" | "error";
  waMeLinks: Array<{ name: string; relation: string; url: string }>;
  isBusy: boolean;
}

/**
 * Generates an unguessable one-time per-trip map code (e.g. "trip-k7m2p9x4q8").
 * Every real call/trip gets its own isolated link with zero history from past trips,
 * and auto-deletes from Redis 10 minutes after Safe-End.
 */
function generateOneTimeTripCode(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let token = "";
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const bytes = new Uint8Array(10);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      token += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < 10; i += 1) {
      token += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `trip-${token}`;
}

export function useCovertSosController(
  config: RiderCircleConfig,
  activePersonaId: PersonaId,
  activeRideInfo: ScannedRideInfo | null = null,
) {
  const [isCovertSosLive, setIsCovertSosLive] = useState(false);
  const [isPrismEscalated, setIsPrismEscalated] = useState(false);
  const [latestPrism, setLatestPrism] = useState<PrismScore | null>(null);
  const [activeSessionCode, setActiveSessionCode] = useState<string | null>(null);
  const [trackingMode, setTrackingMode] = useState<TrackingMode>("idle");
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [lastLocation, setLastLocation] = useState<TelemetryPoint | null>(null);
  const [simStep, setSimStep] = useState(0);
  const [whatsappStatus, setWhatsappStatus] = useState<
    "idle" | "sent" | "preview" | "error"
  >("idle");
  const [waMeLinks, setWaMeLinks] = useState<
    Array<{ name: string; relation: string; url: string }>
  >([]);
  const [isBusy, setIsBusy] = useState(false);

  const configRef = useRef(config);
  configRef.current = config;
  const personaRef = useRef(activePersonaId);
  personaRef.current = activePersonaId;
  const activeRideRef = useRef<ScannedRideInfo | null>(activeRideInfo);
  activeRideRef.current = activeRideInfo;
  const lastLocationRef = useRef<TelemetryPoint | null>(null);
  lastLocationRef.current = lastLocation;

  const trackerRef = useRef<LocationTrackerHandle | null>(null);
  const simIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const simIndexRef = useRef(0);
  const sosStartedRef = useRef(false);
  const activeSessionCodeRef = useRef<string | null>(null);
  const whatsappFiredRef = useRef(false);
  const prismEscalatedFiredRef = useRef(false);

  const getCurrentCode = () =>
    activeSessionCodeRef.current || configRef.current.circleCode;

  const stopAllStreams = useCallback(() => {
    if (trackerRef.current) {
      trackerRef.current.stop();
      trackerRef.current = null;
    }
    if (simIntervalRef.current) {
      clearInterval(simIntervalRef.current);
      simIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopAllStreams();
    };
  }, [stopAllStreams]);

  const fireAlertNotification = useCallback(
    async (
      reason: string,
      location: TelemetryPoint | null,
      options?: { urgency?: "NORMAL" | "HIGH"; prism?: PrismScore | null; force?: boolean },
    ) => {
      if (!options?.force && whatsappFiredRef.current) return;
      if (!options?.force) whatsappFiredRef.current = true;

      const cfg = configRef.current;
      const sessionCode = getCurrentCode();
      try {
        const res = await fetch("/api/notify/whatsapp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            circleCode: sessionCode,
            riderName: cfg.riderName,
            triggerReason: reason,
            location,
            contacts: cfg.contacts,
            urgency: options?.urgency || "NORMAL",
            prism: options?.prism || null,
            rideInfo: activeRideRef.current,
            mockMode: cfg.mockMode,
            appUrl:
              typeof window !== "undefined" ? window.location.origin : undefined,
          }),
        });
        if (!res.ok) {
          setWhatsappStatus("error");
          return;
        }
        const data = (await res.json()) as {
          mode: "telegram" | "twilio" | "preview";
          waMeLinks?: Array<{ name: string; relation: string; url: string }>;
        };
        setWhatsappStatus(
          data.mode === "telegram" || data.mode === "twilio" ? "sent" : "preview",
        );
        if (Array.isArray(data.waMeLinks)) {
          setWaMeLinks(data.waMeLinks);
        }
      } catch {
        setWhatsappStatus("error");
      }
    },
    [],
  );

  const fireWhatsAppOnce = useCallback(
    (reason: string, location: TelemetryPoint | null) =>
      fireAlertNotification(reason, location, { urgency: "NORMAL" }),
    [fireAlertNotification],
  );

  const postStream = useCallback(
    async (payload: Record<string, unknown>) => {
      try {
        const res = await fetch("/api/sos/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as {
          remoteSafeEnded?: boolean;
          session?: { status?: string } | null;
        } | null;

        // Auto-stop phone GPS if a family member confirmed Rider Safe remotely
        if (
          payload.action === "LOCATION_UPDATE" &&
          (data?.remoteSafeEnded || data?.session?.status === "SAFE_ENDED")
        ) {
          stopAllStreams();
          sosStartedRef.current = false;
          activeSessionCodeRef.current = null;
          whatsappFiredRef.current = false;
          prismEscalatedFiredRef.current = false;
          setActiveSessionCode(null);
          setIsCovertSosLive(false);
          setIsPrismEscalated(false);
          setTrackingMode("idle");
          setGpsStatus("Confirmed safe by family — GPS stopped.");
        }
      } catch {
        // Keep covert tracking resilient to transient drops
      }
    },
    [stopAllStreams],
  );

  /**
   * Primary Phase 2 trigger: activates COVERT_SOS_LIVE using the phone's
   * REAL GPS (navigator.geolocation.watchPosition) + fires WhatsApp SOS once.
   */
  const activateLiveGpsSos = useCallback(
    async (triggerReason: string) => {
      const cfg = configRef.current;
      const alreadyLive = sosStartedRef.current;
      sosStartedRef.current = true;
      setIsCovertSosLive(true);
      setTrackingMode("live-gps");
      setGpsStatus("Acquiring live GPS fix...");

      // Stop any running demo simulation so real GPS owns the stream
      if (simIntervalRef.current) {
        clearInterval(simIntervalRef.current);
        simIntervalRef.current = null;
      }

      // Generate a brand-new ONE-TIME trip link for every new live session!
      // Only this trip's GPS, transcripts & Prism scores live at this link,
      // and it auto-deletes 10 minutes after Safe-End.
      let sessionCode = activeSessionCodeRef.current;
      if (!alreadyLive || !sessionCode || !sessionCode.startsWith("trip-")) {
        sessionCode = generateOneTimeTripCode();
        activeSessionCodeRef.current = sessionCode;
        setActiveSessionCode(sessionCode);
        whatsappFiredRef.current = false;
        prismEscalatedFiredRef.current = false;
        setIsPrismEscalated(false);
        setLatestPrism(null);
      }

      if (!alreadyLive) {
        const scanned = activeRideRef.current;
        const cabLabel = scanned
          ? [
              scanned.vehicleNumber,
              scanned.driverName !== "Not listed" ? scanned.driverName : "",
              scanned.vehicleType,
            ]
              .filter(Boolean)
              .join(" • ")
          : "";
        // Fire without blocking geolocation start so GPS locks immediately
        void postStream({
          circleCode: sessionCode,
          action: "START_SOS",
          triggerReason,
          activePersona: personaRef.current,
          riderSnapshot: {
            riderName: cfg.riderName,
            cabDetails: cabLabel,
            destination: scanned?.dropLocation || "",
          },
        });
      }

      // If tracker is already active, don't duplicate watchers
      if (trackerRef.current) return;

      let firstFixHandled = false;
      trackerRef.current = startRealLocationTracker({
        onUpdate: ({ point, anomalies, anomalyEvent }) => {
          setLastLocation(point);
          setGpsStatus(
            point.address
              ? `Live GPS • ${point.address}`
              : `Live GPS • ${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`,
          );

          if (!firstFixHandled) {
            firstFixHandled = true;
            void fireWhatsAppOnce(triggerReason, point);
          }

          void postStream({
            circleCode: getCurrentCode(),
            action: "LOCATION_UPDATE",
            status: "COVERT_SOS_LIVE",
            activePersona: personaRef.current,
            location: point,
            anomalies,
            riderSnapshot: {
              riderName: configRef.current.riderName,
            },
            event: anomalyEvent
              ? {
                  type: "ANOMALY",
                  title: anomalyEvent.title,
                  detail: anomalyEvent.detail,
                  timestamp: point.timestamp,
                }
              : undefined,
          });
        },
        onError: (msg) => {
          setGpsStatus(msg);
          // Even if GPS is slow/denied indoors, still fire WhatsApp SOS once with tracking URL
          if (!whatsappFiredRef.current) {
            void fireWhatsAppOnce(triggerReason, null);
          }
        },
      });

      // Fallback timer: if GPS takes >5s to lock indoors, still dispatch WhatsApp with live URL
      setTimeout(() => {
        if (sosStartedRef.current && !whatsappFiredRef.current) {
          void fireWhatsAppOnce(triggerReason, null);
        }
      }, 5000);
    },
    [fireWhatsAppOnce, postStream],
  );

  /**
   * Demo simulator trigger: streams the 18-point Mumbai cab route (0 credits).
   */
  const startSimulatedCabSos = useCallback(
    (triggerReason = "Simulated Covert SOS + Moving Cab") => {
      stopAllStreams();
      sosStartedRef.current = true;
      activeSessionCodeRef.current = configRef.current.circleCode;
      setActiveSessionCode(configRef.current.circleCode);
      setIsCovertSosLive(true);
      setTrackingMode("simulated");
      setGpsStatus("Demo Simulator (Mumbai route)");
      simIndexRef.current = 0;
      setSimStep(1);

      const pushIndex = (idx: number, isStart: boolean) => {
        const wp = SIMULATED_CAB_ROUTE[idx % SIMULATED_CAB_ROUTE.length];
        const cfg = configRef.current;
        const now = new Date().toISOString();
        const loc: TelemetryPoint = { ...wp.point, timestamp: now };
        setLastLocation(loc);

        if (isStart) {
          void fireWhatsAppOnce(triggerReason, loc);
        }

        const isAlert = wp.anomalies.some((a: AnomalyType) => a !== "MOVING_NORMAL");
        void postStream({
          circleCode: cfg.circleCode,
          action: isStart ? "START_SOS" : "LOCATION_UPDATE",
          triggerReason,
          activePersona: personaRef.current,
          location: loc,
          anomalies: wp.anomalies,
          riderSnapshot: {
            riderName: cfg.riderName,
            cabDetails: "Simulated Cab Demo",
            destination: "Bandra West, Mumbai",
          },
          event:
            !isStart && wp.note
              ? {
                  type: isAlert ? "ANOMALY" : "LOCATION_UPDATE",
                  title: wp.note,
                  detail: wp.point.address || "",
                  timestamp: now,
                }
              : undefined,
        });
      };

      pushIndex(0, true);
      simIntervalRef.current = setInterval(() => {
        simIndexRef.current = (simIndexRef.current + 1) % SIMULATED_CAB_ROUTE.length;
        setSimStep(simIndexRef.current + 1);
        pushIndex(simIndexRef.current, false);
      }, 3000);
    },
    [fireWhatsAppOnce, postStream, stopAllStreams],
  );

  /**
   * Handles every Sarvam Prism + Sarvam 105B voice turn:
   * - Streams live Prism confidence scores + concise transcript snippet to /family/[code]
   * - If Prism triggers (safePhrase >= 0.70 || distress >= 0.75), executes Tier-2
   *   High-Urgency Escalation + fires a 2nd urgent Telegram SOS alert!
   */
  const handleVoiceTurnAnalyzed = useCallback(
    async (payload: {
      transcript: string;
      reply: string;
      prism: PrismScore;
      triggered: boolean;
      matchedReason: string | null;
    }) => {
      setLatestPrism(payload.prism);
      const sessionCode = getCurrentCode();

      const snippet =
        payload.transcript.length > 110
          ? `${payload.transcript.slice(0, 107)}...`
          : payload.transcript;

      if (payload.triggered) {
        setIsPrismEscalated(true);
        if (!sosStartedRef.current) {
          void activateLiveGpsSos(
            payload.matchedReason || "Sarvam Prism covert escalation",
          );
        }

        await postStream({
          circleCode: activeSessionCodeRef.current || sessionCode,
          action: "APPEND_EVENT",
          prism: payload.prism,
          prismEscalated: true,
          triggerReason:
            payload.matchedReason || "Sarvam Prism covert SOS triggered",
          event: {
            type: "SOS_TRIGGERED",
            title: payload.matchedReason || "Sarvam Prism Escalation Triggered",
            detail: `Heard: "${snippet}"`,
            timestamp: payload.prism.timestamp,
            prism: payload.prism,
          },
        });

        // Tier-2 high-urgency Telegram SOS alert (fires once per session)
        if (!prismEscalatedFiredRef.current) {
          prismEscalatedFiredRef.current = true;
          void fireAlertNotification(
            payload.matchedReason || "Sarvam Prism detected catchphrase/distress",
            lastLocationRef.current,
            {
              urgency: "HIGH",
              prism: payload.prism,
              force: true,
            },
          );
        }
      } else {
        await postStream({
          circleCode: activeSessionCodeRef.current || sessionCode,
          action: "APPEND_EVENT",
          prism: payload.prism,
          event: {
            type: "TRANSCRIPT",
            title: "Call Check-in Scored by Sarvam Prism",
            detail: `Heard: "${snippet}"`,
            timestamp: payload.prism.timestamp,
            prism: payload.prism,
          },
        });
      }
    },
    [activateLiveGpsSos, fireAlertNotification, postStream],
  );

  /**
   * Terminates COVERT_SOS_LIVE after 4-digit Safe-End PIN verification.
   */
  const confirmSafeEndWithPin = useCallback(async () => {
    const codeToEnd = getCurrentCode();
    setIsBusy(true);
    stopAllStreams();
    sosStartedRef.current = false;
    activeSessionCodeRef.current = null;
    whatsappFiredRef.current = false;
    prismEscalatedFiredRef.current = false;
    setActiveSessionCode(null);
    setIsCovertSosLive(false);
    setIsPrismEscalated(false);
    setLatestPrism(null);
    setTrackingMode("idle");
    setGpsStatus(null);
    setSimStep(0);

    await postStream({
      circleCode: codeToEnd,
      action: "SAFE_END",
      event: {
        detail: "I am safe — SOS cancelled with 4-digit Safe-End PIN.",
      },
    });
    setIsBusy(false);
  }, [postStream, stopAllStreams]);

  const resetSession = useCallback(async () => {
    const codeToReset = getCurrentCode();
    stopAllStreams();
    sosStartedRef.current = false;
    activeSessionCodeRef.current = null;
    whatsappFiredRef.current = false;
    prismEscalatedFiredRef.current = false;
    setActiveSessionCode(null);
    setIsCovertSosLive(false);
    setIsPrismEscalated(false);
    setLatestPrism(null);
    setTrackingMode("idle");
    setGpsStatus(null);
    setLastLocation(null);
    setSimStep(0);
    setWhatsappStatus("idle");
    setWaMeLinks([]);

    await postStream({
      circleCode: codeToReset,
      action: "RESET",
      riderSnapshot: {
        riderName: configRef.current.riderName,
      },
    });
  }, [postStream, stopAllStreams]);

  const triggerCatchphraseDemo = useCallback(() => {
    const cfg = configRef.current;
    const phrase = cfg.catchphrases[0] || "blue file bag mein hai";
    const now = new Date().toISOString();
    const score: PrismScore = {
      safePhraseTriggered: 0.96,
      distressProbability: 0.88,
      urgencyLevel: 9.1,
      timestamp: now,
    };

    startSimulatedCabSos(
      `Sarvam Prism (Demo): Secret catchphrase matched ("${phrase}")`,
    );
    setIsPrismEscalated(true);
    setLatestPrism(score);

    setTimeout(() => {
      void postStream({
        circleCode: configRef.current.circleCode,
        action: "APPEND_EVENT",
        prism: score,
        prismEscalated: true,
        triggerReason: `Sarvam Prism (Demo): Catchphrase detected ("${phrase}")`,
        event: {
          type: "SOS_TRIGGERED",
          title: `Sarvam Prism (Demo): Catchphrase matched ("${phrase}")`,
          detail: `Heard: "Haan papa, woh ${phrase}, bas 10 minute mein pahunch rahi hoon."`,
          timestamp: now,
          prism: score,
        },
      });
    }, 350);
  }, [postStream, startSimulatedCabSos]);

  const triggerSuddenStopDemo = useCallback(() => {
    const cfg = configRef.current;
    const now = new Date().toISOString();
    const base =
      lastLocationRef.current ??
      ({
        ...SIMULATED_CAB_ROUTE[
          Math.min(simIndexRef.current, SIMULATED_CAB_ROUTE.length - 1)
        ].point,
        timestamp: now,
      } satisfies TelemetryPoint);

    const stopPoint: TelemetryPoint = {
      ...base,
      speedKmh: 0,
      batteryPct: base.batteryPct !== null ? Math.min(base.batteryPct, 14) : 14,
      timestamp: now,
      address: base.address || "Western Express Hwy Flyover (Unscheduled Stop)",
    };

    setLastLocation(stopPoint);
    setIsCovertSosLive(true);

    void postStream({
      circleCode: cfg.circleCode,
      action: "LOCATION_UPDATE",
      status: "COVERT_SOS_LIVE",
      activePersona: personaRef.current,
      location: stopPoint,
      anomalies: ["SUDDEN_STOP", "ROUTE_DEVIATION", "LOW_BATTERY"],
      event: {
        type: "ANOMALY",
        title: "Sudden Stop + Route Deviation Detected (Demo)",
        detail: "Vehicle halted off-route for > 90s • Battery low (14%)",
        timestamp: now,
      },
    });
  }, [postStream]);

  return {
    state: {
      isCovertSosLive,
      isPrismEscalated,
      latestPrism,
      activeSessionCode,
      trackingMode,
      gpsStatus,
      lastLocation,
      simStep,
      whatsappStatus,
      waMeLinks,
      isBusy,
    } satisfies CovertSosState,
    activateLiveGpsSos,
    startSimulatedCabSos,
    triggerCatchphraseDemo,
    triggerSuddenStopDemo,
    handleVoiceTurnAnalyzed,
    confirmSafeEndWithPin,
    resetSession,
  };
}
