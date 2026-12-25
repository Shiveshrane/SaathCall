"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair } from "lucide-react";
import type { AnomalyType, SosStatus, TelemetryPoint } from "@/lib/types";

interface LiveTrackingMapProps {
  currentLocation: TelemetryPoint | null;
  trail: TelemetryPoint[];
  status: SosStatus;
  anomalies: AnomalyType[];
}

const DEFAULT_CENTER: [number, number] = [19.0604, 72.8482]; // Bandra, Mumbai

export default function LiveTrackingMap({
  currentLocation,
  trail,
  status,
  anomalies,
}: LiveTrackingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const startMarkerRef = useRef<L.Marker | null>(null);
  const liveMarkerRef = useRef<L.Marker | null>(null);
  const [followPin, setFollowPin] = useState(true);
  const followPinRef = useRef(true);

  useEffect(() => {
    followPinRef.current = followPin;
  }, [followPin]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 14,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    map.on("dragstart", () => {
      setFollowPin(false);
    });

    mapRef.current = map;

    // Ensure Leaflet sizes properly inside responsive flex/grid containers
    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      polylineRef.current = null;
      startMarkerRef.current = null;
      liveMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const coords: [number, number][] = trail.map((pt) => [pt.lat, pt.lng]);

    if (coords.length > 0) {
      if (!polylineRef.current) {
        polylineRef.current = L.polyline(coords, {
          color: status === "SAFE_ENDED" ? "#38bdf8" : "#22c55e",
          weight: 4,
          opacity: 0.85,
          lineJoin: "round",
          lineCap: "round",
        }).addTo(map);
      } else {
        polylineRef.current.setLatLngs(coords);
        polylineRef.current.setStyle({
          color: status === "SAFE_ENDED" ? "#38bdf8" : "#22c55e",
        });
      }

      const startPt = coords[0];
      const startIcon = L.divIcon({
        className: "",
        iconSize: [14, 14],
        iconAnchor: [7, 7],
        html: `<div style="width:14px;height:14px;border-radius:9999px;background:#18181b;border:3px solid #94a3b8;box-shadow:0 0 6px rgba(0,0,0,0.6);"></div>`,
      });

      if (!startMarkerRef.current) {
        startMarkerRef.current = L.marker(startPt, { icon: startIcon }).addTo(map);
      } else {
        startMarkerRef.current.setLatLng(startPt);
      }
    } else {
      if (polylineRef.current) {
        polylineRef.current.remove();
        polylineRef.current = null;
      }
      if (startMarkerRef.current) {
        startMarkerRef.current.remove();
        startMarkerRef.current = null;
      }
    }

    if (currentLocation) {
      const hasAlert =
        anomalies.includes("SUDDEN_STOP") ||
        anomalies.includes("ROUTE_DEVIATION") ||
        anomalies.includes("HIGHWAY_SPEED");
      const pinVariant =
        status === "SAFE_ENDED"
          ? "saath-pin-safe"
          : hasAlert
            ? "saath-pin-alert"
            : "";

      const liveIcon = L.divIcon({
        className: "",
        iconSize: [22, 22],
        iconAnchor: [11, 11],
        html: `<div class="saath-pin-pulse ${pinVariant}"><span class="saath-pin-core"></span></div>`,
      });

      const latLng: [number, number] = [currentLocation.lat, currentLocation.lng];
      if (!liveMarkerRef.current) {
        liveMarkerRef.current = L.marker(latLng, { icon: liveIcon }).addTo(map);
        map.setView(latLng, 15, { animate: false });
      } else {
        liveMarkerRef.current.setLatLng(latLng);
        liveMarkerRef.current.setIcon(liveIcon);
        if (followPinRef.current) {
          map.panTo(latLng, { animate: true, duration: 0.6 });
        }
      }
    } else if (liveMarkerRef.current) {
      liveMarkerRef.current.remove();
      liveMarkerRef.current = null;
    }
  }, [currentLocation, trail, status, anomalies]);

  const handleRecenter = () => {
    setFollowPin(true);
    if (mapRef.current && currentLocation) {
      mapRef.current.flyTo([currentLocation.lat, currentLocation.lng], 15, {
        duration: 0.6,
      });
    }
  };

  return (
    <div className="relative h-[420px] w-full overflow-hidden rounded-2xl border border-zinc-800 bg-[#0d1117] lg:h-[calc(100dvh-140px)] lg:min-h-[540px]">
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-right Follow Pin control */}
      <button
        type="button"
        onClick={handleRecenter}
        className={`absolute right-3 top-3 z-[500] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium backdrop-blur-md transition ${
          followPin
            ? "border-emerald-500/40 bg-zinc-950/85 text-emerald-300"
            : "border-zinc-700 bg-zinc-950/85 text-zinc-200 hover:bg-zinc-900"
        }`}
      >
        <Crosshair className="h-3.5 w-3.5" />
        {followPin ? "Following Pin" : "Follow Pin"}
      </button>

      {/* Bottom overlay hint when waiting for first point */}
      {!currentLocation && (
        <div className="pointer-events-none absolute inset-x-4 bottom-4 z-[500] rounded-xl border border-zinc-800/90 bg-zinc-950/85 px-4 py-3 text-center backdrop-blur-md">
          <p className="text-xs font-medium text-zinc-200">
            Waiting for first GPS ping
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Trigger SOS on the rider phone or click{" "}
            <span className="text-emerald-300">Simulate Moving Cab</span> in the
            feed.
          </p>
        </div>
      )}
    </div>
  );
}
