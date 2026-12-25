"use client";

import type { AnomalyType, TelemetryPoint } from "@/lib/types";

const EARTH_RADIUS_KM = 6371;
const MIN_PUSH_INTERVAL_MS = 4000;
const GEOCODE_THROTTLE_MS = 20000;
const SUDDEN_STOP_THRESHOLD_MS = 90_000;

interface BatteryManagerLike {
  level: number;
  charging: boolean;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function readBatteryPercent(): Promise<number | null> {
  try {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<BatteryManagerLike>;
    };
    if (!nav.getBattery) return null;
    const battery = await nav.getBattery();
    if (typeof battery?.level !== "number" || !Number.isFinite(battery.level)) {
      return null;
    }
    return Math.max(0, Math.min(100, Math.round(battery.level * 100)));
  } catch {
    return null;
  }
}

export async function reverseGeocodeNominatim(
  lat: number,
  lng: number,
): Promise<string | undefined> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toFixed(6),
    )}&lon=${encodeURIComponent(lng.toFixed(6))}&zoom=17&addressdetails=1`;

    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timeout);
    if (!res.ok) return undefined;

    const data = (await res.json()) as {
      display_name?: string;
      address?: {
        road?: string;
        neighbourhood?: string;
        suburb?: string;
        city?: string;
        town?: string;
        village?: string;
      };
    };

    const addr = data.address;
    if (addr) {
      const parts = [
        addr.road,
        addr.neighbourhood || addr.suburb,
        addr.city || addr.town || addr.village,
      ].filter((p): p is string => Boolean(p && p.trim()));
      if (parts.length > 0) return parts.join(", ");
    }

    if (typeof data.display_name === "string" && data.display_name.trim()) {
      return data.display_name.split(",").slice(0, 3).join(",").trim();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export interface LocationTrackerCallbacks {
  onUpdate: (payload: {
    point: TelemetryPoint;
    anomalies: AnomalyType[];
    anomalyEvent?: { title: string; detail: string };
  }) => void;
  onError?: (message: string) => void;
}

export interface LocationTrackerHandle {
  stop: () => void;
}

/**
 * Starts real phone GPS streaming via navigator.geolocation.watchPosition()
 * on a 4-second push cadence with pure-JS speed, sudden-stop, battery, and
 * 20-second throttled Nominatim reverse geocoding (0 Sarvam credits).
 */
export function startRealLocationTracker(
  callbacks: LocationTrackerCallbacks,
): LocationTrackerHandle {
  if (typeof window === "undefined" || !("geolocation" in navigator)) {
    callbacks.onError?.("Geolocation is not supported on this browser.");
    return { stop: () => {} };
  }

  let stopped = false;
  let lastPushAt = 0;
  let lastGeocodeAt = 0;
  let lastAddress: string | undefined;
  let prevPoint: { lat: number; lng: number; timeMs: number } | null = null;
  let hadMoved = false;
  let stoppedSinceMs: number | null = null;
  let suddenStopAlerted = false;
  let lowBatteryAlerted = false;
  let highwayAlerted = false;

  const handlePosition = async (pos: GeolocationPosition) => {
    if (stopped) return;

    const nowMs = Date.now();
    // Allow immediate first fix, then throttle to 4s cadence
    if (lastPushAt !== 0 && nowMs - lastPushAt < MIN_PUSH_INTERVAL_MS) {
      return;
    }
    lastPushAt = nowMs;

    const lat = pos.coords.latitude;
    const lng = pos.coords.longitude;
    const accuracy = Number.isFinite(pos.coords.accuracy)
      ? Math.round(pos.coords.accuracy)
      : 15;
    const heading =
      typeof pos.coords.heading === "number" && Number.isFinite(pos.coords.heading)
        ? Math.round(pos.coords.heading)
        : 0;

    // Prefer native GPS speed (m/s -> km/h), fall back to Haversine delta
    let speedKmh = 0;
    if (
      typeof pos.coords.speed === "number" &&
      Number.isFinite(pos.coords.speed) &&
      pos.coords.speed >= 0
    ) {
      speedKmh = Math.round(pos.coords.speed * 3.6);
    } else if (prevPoint) {
      const dtHours = (nowMs - prevPoint.timeMs) / 3_600_000;
      if (dtHours > 0.0005) {
        const distKm = haversineKm(prevPoint.lat, prevPoint.lng, lat, lng);
        const computed = distKm / dtHours;
        speedKmh = computed < 180 ? Math.round(computed) : 0;
      }
    }

    prevPoint = { lat, lng, timeMs: nowMs };

    const [batteryPct, resolvedAddress] = await Promise.all([
      readBatteryPercent(),
      nowMs - lastGeocodeAt >= GEOCODE_THROTTLE_MS || !lastAddress
        ? reverseGeocodeNominatim(lat, lng).then((addr) => {
            lastGeocodeAt = nowMs;
            if (addr) lastAddress = addr;
            return lastAddress;
          })
        : Promise.resolve(lastAddress),
    ]);

    if (stopped) return;

    // Pure-JS anomaly rules (0 credits)
    const anomalies: AnomalyType[] = [];
    let anomalyEvent: { title: string; detail: string } | undefined;

    if (speedKmh >= 8) {
      hadMoved = true;
      stoppedSinceMs = null;
      suddenStopAlerted = false;
    } else if (speedKmh < 2 && hadMoved) {
      if (stoppedSinceMs === null) {
        stoppedSinceMs = nowMs;
      } else if (nowMs - stoppedSinceMs >= SUDDEN_STOP_THRESHOLD_MS) {
        anomalies.push("SUDDEN_STOP");
        if (!suddenStopAlerted) {
          suddenStopAlerted = true;
          anomalyEvent = {
            title: "Sudden Stop Detected (> 90s)",
            detail: resolvedAddress || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          };
        }
      }
    }

    if (speedKmh >= 60) {
      anomalies.push("HIGHWAY_SPEED");
      if (!highwayAlerted) {
        highwayAlerted = true;
        anomalyEvent = anomalyEvent ?? {
          title: `High Speed Detected (${speedKmh} km/h)`,
          detail: resolvedAddress || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        };
      }
    } else {
      highwayAlerted = false;
    }

    if (batteryPct !== null && batteryPct <= 15) {
      anomalies.push("LOW_BATTERY");
      if (!lowBatteryAlerted) {
        lowBatteryAlerted = true;
        anomalyEvent = anomalyEvent ?? {
          title: `Low Battery Alert (${batteryPct}%)`,
          detail: "Rider phone battery is critically low.",
        };
      }
    }

    if (anomalies.length === 0) {
      anomalies.push("MOVING_NORMAL");
    }

    const point: TelemetryPoint = {
      lat,
      lng,
      speedKmh,
      heading,
      accuracy,
      batteryPct,
      timestamp: new Date(nowMs).toISOString(),
      address: resolvedAddress,
    };

    callbacks.onUpdate({ point, anomalies, anomalyEvent });
  };

  const handleError = (err: GeolocationPositionError) => {
    if (stopped) return;
    if (err.code === err.PERMISSION_DENIED) {
      callbacks.onError?.(
        "Location permission denied. Enable GPS in browser settings or use Demo Simulator.",
      );
    } else if (err.code === err.POSITION_UNAVAILABLE) {
      callbacks.onError?.("GPS signal unavailable right now — retrying...");
    } else {
      callbacks.onError?.("Waiting for GPS lock...");
    }
  };

  const watchId = navigator.geolocation.watchPosition(handlePosition, handleError, {
    enableHighAccuracy: true,
    maximumAge: 3000,
    timeout: 15000,
  });

  return {
    stop: () => {
      stopped = true;
      try {
        navigator.geolocation.clearWatch(watchId);
      } catch {
        // ignore
      }
    },
  };
}
