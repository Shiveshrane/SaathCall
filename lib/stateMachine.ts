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
  RiderCircleConfig,
  TelemetryPoint,
} from "@/lib/types";

export type TrackingMode = "idle" | "live-gps" | "simulated";

export interface CovertSosState {
  isCovertSosLive: boolean;
  trackingMode: TrackingMode;
  gpsStatus: string | null;
  lastLocation: TelemetryPoint | null;
  simStep: number;
  whatsappStatus: "idle" | "sent" | "preview" | "error";
  waMeLinks: Array<{ name: string; relation: string; url: string }>;
  isBusy: boolean;
}

export function useCovertSosController(
  config: RiderCircleConfig,
  activePersonaId: PersonaId,
) {
  const [isCovertSosLive, setIsCovertSosLive] = useState(false);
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

  const trackerRef = useRef<LocationTrackerHandle | null>(null);
  const simIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const simIndexRef = useRef(0);
  const sosStartedRef = useRef(false);
  const whatsappFiredRef = useRef(false);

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

  const fireWhatsAppOnce = useCallback(
    async (reason: string, location: TelemetryPoint | null) => {
      if (whatsappFiredRef.current) return;
      whatsappFiredRef.current = true;

      const cfg = configRef.current;
      try {
        const res = await fetch("/api/notify/whatsapp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            circleCode: cfg.circleCode,
            riderName: cfg.riderName,
            triggerReason: reason,
            location,
            contacts: cfg.contacts,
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
          whatsappFiredRef.current = false;
          setIsCovertSosLive(false);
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

      if (!alreadyLive) {
        // Fire without blocking geolocation start so GPS locks immediately
        void postStream({
          circleCode: cfg.circleCode,
          action: "START_SOS",
          triggerReason,
          activePersona: personaRef.current,
          riderSnapshot: {
            riderName: cfg.riderName,
            cabDetails: "",
            destination: "",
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
            circleCode: configRef.current.circleCode,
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
   * Terminates COVERT_SOS_LIVE after 4-digit Safe-End PIN verification.
   */
  const confirmSafeEndWithPin = useCallback(async () => {
    setIsBusy(true);
    stopAllStreams();
    sosStartedRef.current = false;
    whatsappFiredRef.current = false;
    setIsCovertSosLive(false);
    setTrackingMode("idle");
    setGpsStatus(null);
    setSimStep(0);

    await postStream({
      circleCode: configRef.current.circleCode,
      action: "SAFE_END",
      event: {
        detail: "I am safe — SOS cancelled with 4-digit Safe-End PIN.",
      },
    });
    setIsBusy(false);
  }, [postStream, stopAllStreams]);

  const resetSession = useCallback(async () => {
    stopAllStreams();
    sosStartedRef.current = false;
    whatsappFiredRef.current = false;
    setIsCovertSosLive(false);
    setTrackingMode("idle");
    setGpsStatus(null);
    setLastLocation(null);
    setSimStep(0);
    setWhatsappStatus("idle");
    setWaMeLinks([]);

    await postStream({
      circleCode: configRef.current.circleCode,
      action: "RESET",
      riderSnapshot: {
        riderName: configRef.current.riderName,
      },
    });
  }, [postStream, stopAllStreams]);

  return {
    state: {
      isCovertSosLive,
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
    confirmSafeEndWithPin,
    resetSession,
  };
}
