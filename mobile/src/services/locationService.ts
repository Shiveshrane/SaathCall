import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { API_BASE_URL } from "../constants/defaults";
import {
  loadActiveTripState,
  saveActiveTripState,
} from "../storage/deviceVault";
import type {
  AnomalyType,
  FamilyContact,
  ScannedRideInfo,
  TelemetryPoint,
  TurnAnalysisPayload,
} from "../types";

export const BACKGROUND_LOCATION_TASK = "saathcall-bg-location";

const isExpoGo =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

let fgSubscription: Location.LocationSubscription | null = null;
let lastGeocodeAt = 0;
let lastCachedAddress: string | undefined;
let telegramTier1Fired = false;
let telegramTier2Fired = false;
let activeTripStopCallback: (() => void) | null = null;

function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function computeSpeedAndAnomalies(
  loc: Location.LocationObject,
  prev: { lat?: number; lng?: number; ts?: number; stoppedSince?: number | null },
): {
  speedKmh: number;
  anomalies: AnomalyType[];
  stoppedSince: number | null;
} {
  let speedKmh = 0;
  if (
    typeof loc.coords.speed === "number" &&
    Number.isFinite(loc.coords.speed) &&
    loc.coords.speed >= 0
  ) {
    speedKmh = loc.coords.speed * 3.6;
  } else if (
    prev.lat !== undefined &&
    prev.lng !== undefined &&
    prev.ts !== undefined
  ) {
    const dtSec = Math.max(1, (loc.timestamp - prev.ts) / 1000);
    const distM = haversineMeters(
      prev.lat,
      prev.lng,
      loc.coords.latitude,
      loc.coords.longitude,
    );
    speedKmh = (distM / dtSec) * 3.6;
  }
  speedKmh = Math.min(180, Math.max(0, Math.round(speedKmh * 10) / 10));

  const anomalies: AnomalyType[] = [];
  let stoppedSince = prev.stoppedSince ?? null;

  if (speedKmh >= 60) {
    anomalies.push("HIGHWAY_SPEED");
    stoppedSince = null;
  } else if (speedKmh < 2) {
    if (!stoppedSince) stoppedSince = loc.timestamp;
    if (loc.timestamp - stoppedSince >= 90_000) {
      anomalies.push("SUDDEN_STOP");
    } else {
      anomalies.push("MOVING_NORMAL");
    }
  } else {
    stoppedSince = null;
    anomalies.push("MOVING_NORMAL");
  }

  return { speedKmh, anomalies, stoppedSince };
}

export function generateOneTimeTripCode(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let token = "";
  for (let i = 0; i < 10; i += 1) {
    token += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `trip-${token}`;
}

async function postStream(
  payload: Record<string, unknown>,
): Promise<{ remoteSafeEnded?: boolean; status?: string } | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/sos/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      remoteSafeEnded?: boolean;
      session?: { status?: string };
    } | null;
    return {
      remoteSafeEnded: Boolean(data?.remoteSafeEnded),
      status: data?.session?.status,
    };
  } catch {
    return null;
  }
}

async function resolveAddressThrottled(
  lat: number,
  lng: number,
): Promise<string | undefined> {
  const now = Date.now();
  if (now - lastGeocodeAt < 20_000 && lastCachedAddress) {
    return lastCachedAddress;
  }
  lastGeocodeAt = now;
  try {
    const results = await Location.reverseGeocodeAsync({
      latitude: lat,
      longitude: lng,
    });
    const first = results[0];
    if (first) {
      const parts = [first.name, first.street, first.district, first.city]
        .filter((s): s is string => Boolean(s && s.trim()))
        .slice(0, 3);
      if (parts.length > 0) {
        lastCachedAddress = parts.join(", ");
        return lastCachedAddress;
      }
    }
  } catch {
    // ignore rate-limits gracefully
  }
  return lastCachedAddress;
}

// Register background task at module top-level (required by expo-task-manager)
try {
  if (!TaskManager.isTaskDefined(BACKGROUND_LOCATION_TASK)) {
    TaskManager.defineTask(
      BACKGROUND_LOCATION_TASK,
      async ({ data, error }: TaskManager.TaskManagerTaskBody<{ locations?: Location.LocationObject[] }>) => {
        if (error || !data?.locations?.length) return;
        const active = loadActiveTripState();
        if (!active) return;

        const latest = data.locations[data.locations.length - 1];
        const { speedKmh, anomalies, stoppedSince } = computeSpeedAndAnomalies(
          latest,
          {
            lat: active.lastLat,
            lng: active.lastLng,
            ts: active.lastTimestamp,
            stoppedSince: active.stoppedSince,
          },
        );

        saveActiveTripState({
          ...active,
          lastLat: latest.coords.latitude,
          lastLng: latest.coords.longitude,
          lastTimestamp: latest.timestamp,
          stoppedSince,
        });

        const res = await postStream({
          circleCode: active.tripCode,
          action: "LOCATION_UPDATE",
          status: "COVERT_SOS_LIVE",
          activePersona: active.activePersona,
          location: {
            lat: latest.coords.latitude,
            lng: latest.coords.longitude,
            speedKmh,
            heading: Math.max(0, Math.round(latest.coords.heading ?? 0)),
            accuracy: Math.max(1, Math.round(latest.coords.accuracy ?? 10)),
            batteryPct: null,
            timestamp: new Date(latest.timestamp).toISOString(),
          },
          anomalies,
          riderSnapshot: { riderName: active.riderName },
        });

        if (res?.remoteSafeEnded || res?.status === "SAFE_ENDED") {
          saveActiveTripState(null);
          try {
            const started =
              await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
            if (started) {
              await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
            }
          } catch {
            // ignore
          }
          activeTripStopCallback?.();
        }
      },
    );
  }
} catch {
  // Ignore task definition warnings in unsupported runtimes
}

export async function dispatchTelegramAlert(params: {
  tripCode: string;
  riderName: string;
  triggerReason: string;
  location: TelemetryPoint | null;
  contacts: FamilyContact[];
  mockMode: boolean;
  urgency?: "NORMAL" | "HIGH";
  prism?: TurnAnalysisPayload["prism"] | null;
  rideInfo?: ScannedRideInfo | null;
  isTest?: boolean;
}): Promise<{ ok: boolean; mode: string; dispatchedCount: number; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/notify/whatsapp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        circleCode: params.tripCode,
        riderName: params.riderName,
        triggerReason: params.triggerReason,
        location: params.location,
        contacts: params.contacts,
        urgency: params.urgency || "NORMAL",
        prism: params.prism || null,
        rideInfo: params.rideInfo || null,
        mockMode: params.mockMode,
        isTest: Boolean(params.isTest),
        appUrl: API_BASE_URL,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      mode?: string;
      dispatchedCount?: number;
      errors?: string[];
    };
    return {
      ok: res.ok,
      mode: data.mode || "preview",
      dispatchedCount: data.dispatchedCount ?? 0,
      error: data.errors?.[0],
    };
  } catch (err) {
    return {
      ok: false,
      mode: "error",
      dispatchedCount: 0,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}

export async function startTripTracking(params: {
  tripCode: string;
  riderName: string;
  activePersona: string;
  triggerReason: string;
  contacts: FamilyContact[];
  mockMode: boolean;
  rideInfo?: ScannedRideInfo | null;
  onUpdate: (point: TelemetryPoint) => void;
  onRemoteSafeEnd: () => void;
  onStatus: (status: string) => void;
}): Promise<void> {
  telegramTier1Fired = false;
  telegramTier2Fired = false;
  lastGeocodeAt = 0;
  lastCachedAddress = undefined;
  activeTripStopCallback = params.onRemoteSafeEnd;

  saveActiveTripState({
    tripCode: params.tripCode,
    riderName: params.riderName,
    activePersona: params.activePersona,
    startedAt: new Date().toISOString(),
  });

  const scanned = params.rideInfo ?? null;
  const cabLabel = scanned
    ? [
        scanned.vehicleNumber,
        scanned.driverName !== "Not listed" ? scanned.driverName : "",
        scanned.vehicleType,
      ]
        .filter(Boolean)
        .join(" • ")
    : "";

  // 1. Register fresh one-time session immediately
  void postStream({
    circleCode: params.tripCode,
    action: "START_SOS",
    triggerReason: params.triggerReason,
    activePersona: params.activePersona,
    riderSnapshot: {
      riderName: params.riderName,
      cabDetails: cabLabel,
      destination: scanned?.dropLocation || "",
    },
  });

  // 2. Request foreground GPS permission
  params.onStatus("Acquiring live GPS fix...");
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== "granted") {
    params.onStatus("Location permission denied — Telegram alert still sent");
    if (!telegramTier1Fired) {
      telegramTier1Fired = true;
      void dispatchTelegramAlert({
        tripCode: params.tripCode,
        riderName: params.riderName,
        triggerReason: params.triggerReason,
        location: null,
        contacts: params.contacts,
        mockMode: params.mockMode,
        rideInfo: scanned,
      });
    }
    return;
  }

  // Fallback timer: send alert within 5s even if GPS is slow indoors
  const fallbackTimer = setTimeout(() => {
    if (!telegramTier1Fired && loadActiveTripState()?.tripCode === params.tripCode) {
      telegramTier1Fired = true;
      void dispatchTelegramAlert({
        tripCode: params.tripCode,
        riderName: params.riderName,
        triggerReason: params.triggerReason,
        location: null,
        contacts: params.contacts,
        mockMode: params.mockMode,
        rideInfo: scanned,
      });
    }
  }, 5000);

  // Stop any previous foreground watcher
  if (fgSubscription) {
    fgSubscription.remove();
    fgSubscription = null;
  }

  let prevLat: number | undefined;
  let prevLng: number | undefined;
  let prevTs: number | undefined;
  let stoppedSince: number | null = null;

  fgSubscription = await Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 4000,
      distanceInterval: 5,
    },
    (loc) => {
      void (async () => {
        const current = loadActiveTripState();
        if (!current || current.tripCode !== params.tripCode) {
          clearTimeout(fallbackTimer);
          return;
        }

        const { speedKmh, anomalies, stoppedSince: nextStop } =
          computeSpeedAndAnomalies(loc, {
            lat: prevLat,
            lng: prevLng,
            ts: prevTs,
            stoppedSince,
          });
        prevLat = loc.coords.latitude;
        prevLng = loc.coords.longitude;
        prevTs = loc.timestamp;
        stoppedSince = nextStop;

        const address = await resolveAddressThrottled(
          loc.coords.latitude,
          loc.coords.longitude,
        );

        const point: TelemetryPoint = {
          lat: loc.coords.latitude,
          lng: loc.coords.longitude,
          speedKmh,
          heading: Math.max(0, Math.round(loc.coords.heading ?? 0)),
          accuracy: Math.max(1, Math.round(loc.coords.accuracy ?? 10)),
          batteryPct: null,
          timestamp: new Date(loc.timestamp).toISOString(),
          address,
        };

        saveActiveTripState({
          ...current,
          lastLat: point.lat,
          lastLng: point.lng,
          lastTimestamp: loc.timestamp,
          stoppedSince,
        });

        params.onUpdate(point);
        params.onStatus(
          address
            ? `Live GPS • ${address}`
            : `Live GPS • ${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`,
        );

        if (!telegramTier1Fired) {
          telegramTier1Fired = true;
          clearTimeout(fallbackTimer);
          void dispatchTelegramAlert({
            tripCode: params.tripCode,
            riderName: params.riderName,
            triggerReason: params.triggerReason,
            location: point,
            contacts: params.contacts,
            mockMode: params.mockMode,
            rideInfo: scanned,
          });
        }

        const res = await postStream({
          circleCode: params.tripCode,
          action: "LOCATION_UPDATE",
          status: "COVERT_SOS_LIVE",
          activePersona: params.activePersona,
          location: point,
          anomalies,
          riderSnapshot: { riderName: params.riderName },
        });

        if (res?.remoteSafeEnded || res?.status === "SAFE_ENDED") {
          await stopTripTracking({ tripCode: params.tripCode, skipServer: true });
          params.onRemoteSafeEnd();
        }
      })();
    },
  );

  // 3. In EAS Dev/Production builds (not Expo Go), also arm disguised background GPS
  if (!isExpoGo) {
    try {
      const bg = await Location.requestBackgroundPermissionsAsync();
      if (bg.status === "granted") {
        await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 5000,
          distanceInterval: 5,
          showsBackgroundLocationIndicator: false,
          foregroundService: {
            notificationTitle: "System Cache Active",
            notificationBody: "Background sync running",
            notificationColor: "#18181b",
          },
        });
      }
    } catch {
      // Foreground watcher remains active if background permission declined
    }
  }
}

export async function stopTripTracking(params: {
  tripCode: string | null;
  skipServer?: boolean;
}): Promise<void> {
  if (fgSubscription) {
    fgSubscription.remove();
    fgSubscription = null;
  }
  activeTripStopCallback = null;
  saveActiveTripState(null);

  if (!isExpoGo) {
    try {
      const started =
        await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
      if (started) {
        await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
      }
    } catch {
      // ignore
    }
  }

  if (params.tripCode && !params.skipServer) {
    void postStream({
      circleCode: params.tripCode,
      action: "SAFE_END",
      event: {
        detail: "I am safe — SOS cancelled with 4-digit Safe-End PIN.",
      },
    });
  }
}

export async function reportPrismTurn(params: {
  tripCode: string;
  riderName: string;
  contacts: FamilyContact[];
  mockMode: boolean;
  lastLocation: TelemetryPoint | null;
  payload: TurnAnalysisPayload;
}): Promise<void> {
  const snippet =
    params.payload.transcript.length > 110
      ? `${params.payload.transcript.slice(0, 107)}...`
      : params.payload.transcript;

  if (params.payload.triggered) {
    await postStream({
      circleCode: params.tripCode,
      action: "APPEND_EVENT",
      prism: params.payload.prism,
      prismEscalated: true,
      triggerReason:
        params.payload.matchedReason || "Sarvam Prism covert escalation",
      event: {
        type: "SOS_TRIGGERED",
        title:
          params.payload.matchedReason || "Sarvam Prism Escalation Triggered",
        detail: `Heard: "${snippet}"`,
        timestamp: params.payload.prism.timestamp,
        prism: params.payload.prism,
      },
    });

    if (!telegramTier2Fired) {
      telegramTier2Fired = true;
      void dispatchTelegramAlert({
        tripCode: params.tripCode,
        riderName: params.riderName,
        triggerReason:
          params.payload.matchedReason ||
          "Sarvam Prism detected catchphrase/distress",
        location: params.lastLocation,
        contacts: params.contacts,
        mockMode: params.mockMode,
        urgency: "HIGH",
        prism: params.payload.prism,
      });
    }
  } else {
    await postStream({
      circleCode: params.tripCode,
      action: "APPEND_EVENT",
      prism: params.payload.prism,
      event: {
        type: "TRANSCRIPT",
        title: "Call Check-in Scored by Sarvam Prism",
        detail: `Heard: "${snippet}"`,
        timestamp: params.payload.prism.timestamp,
        prism: params.payload.prism,
      },
    });
  }
}

export async function attachRideToActiveTrip(params: {
  tripCode: string;
  rideInfo: ScannedRideInfo;
}): Promise<void> {
  const details = [
    params.rideInfo.vehicleNumber,
    params.rideInfo.driverName && params.rideInfo.driverName !== "Not listed"
      ? `Driver: ${params.rideInfo.driverName}`
      : null,
    params.rideInfo.vehicleType || null,
    params.rideInfo.vehicleDescription || null,
  ]
    .filter(Boolean)
    .join(" • ");

  await postStream({
    circleCode: params.tripCode,
    action: "APPEND_EVENT",
    rideInfo: params.rideInfo,
    event: {
      type: "STATUS",
      title: "Vehicle Details Scanned (Document AI)",
      detail: details || "Ride screenshot scanned",
      timestamp: new Date().toISOString(),
    },
  });
}

export async function sendTestTelegramAlert(params: {
  riderName: string;
  contacts: FamilyContact[];
}): Promise<{ ok: boolean; dispatchedCount: number; error?: string }> {
  const res = await dispatchTelegramAlert({
    tripCode: generateOneTimeTripCode(),
    riderName: params.riderName,
    triggerReason: "Test alert",
    location: null,
    contacts: params.contacts,
    mockMode: true,
    isTest: true,
  });
  return {
    ok: res.ok && res.dispatchedCount > 0,
    dispatchedCount: res.dispatchedCount,
    error: res.error,
  };
}
