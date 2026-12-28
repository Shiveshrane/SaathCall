"use client";

import { useRef, useState } from "react";
import {
  Camera,
  Car,
  CheckCircle2,
  Loader2,
  MapPin,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import type { ScannedRideInfo, SupportedLanguage } from "@/lib/types";

interface RideScanModalProps {
  open: boolean;
  mockMode: boolean;
  language: SupportedLanguage;
  currentRide: ScannedRideInfo | null;
  onAttachRide: (ride: ScannedRideInfo | null) => void;
  onClose: () => void;
}

export default function RideScanModal({
  open,
  mockMode,
  language,
  currentRide,
  onAttachRide,
  onClose,
}: RideScanModalProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const submitScan = async (file: File | null, forceMock: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("language", language);
      form.append("mock", forceMock || mockMode ? "true" : "false");
      if (file) {
        form.append("file", file, file.name || "ride.jpg");
      }

      const res = await fetch("/api/doc-scan", {
        method: "POST",
        body: form,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ride?: ScannedRideInfo;
        error?: string;
      };
      if (!res.ok || !data.ride) {
        setError(data.error || "Could not extract ride details. Try a clearer photo.");
        return;
      }
      onAttachRide(data.ride);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (!file) return;
    void submitScan(file, false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#030407]/82 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Scan Ride or Plate"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] rounded-t-[32px] border border-b-0 border-[#F4EEE3]/15 bg-[#151311] px-5 pb-9 pt-3 text-[#F4EEE3] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#F4EEE3]/20" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Car className="h-[18px] w-[18px] text-[#E9A23B]" />
              <h2 className="text-[18px] font-bold tracking-tight text-[#F4EEE3]">
                Scan Ride / Auto Plate
              </h2>
            </div>
            <p className="mt-1 text-[12px] leading-[17px] text-[#ABA396]">
              Powered by <span className="text-[#E9A23B]">Sarvam Document AI + Vision</span> — zero typing.
              Image is discarded immediately after extraction.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F4EEE3]/[0.075] text-[#ABA396] hover:text-[#F4EEE3]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Hidden native inputs for camera & gallery */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Upload / Capture Actions */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => cameraInputRef.current?.click()}
            className="flex flex-col items-center gap-1.5 rounded-2xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-3 py-4 text-xs font-semibold text-[#F4EEE3] transition hover:border-[#A9BED1]/35 hover:bg-[#1E1B18] disabled:opacity-50"
          >
            <Camera className="h-5 w-5 text-[#A9BED1]" />
            <span>Snap Plate Photo</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center gap-1.5 rounded-2xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-3 py-4 text-xs font-semibold text-[#F4EEE3] transition hover:border-[#A9BED1]/35 hover:bg-[#1E1B18] disabled:opacity-50"
          >
            <Upload className="h-5 w-5 text-[#E9A23B]" />
            <span>Uber / Ola Screenshot</span>
          </button>
        </div>

        {/* 1-Tap Judge Sample Button (0 Credits) */}
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void submitScan(null, true);
          }}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E9A23B]/30 bg-[#E9A23B]/12 py-2.5 text-xs font-semibold text-[#E9A23B] transition hover:brightness-105/20 disabled:opacity-50"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Try Sample Uber Screenshot (0 Credits)
        </button>

        {busy && (
          <div className="mt-4 flex items-center justify-center gap-2 rounded-2xl border border-[#A9BED1]/30 bg-sky-950/25 py-3 text-xs text-sky-200">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>
              {mockMode
                ? "Running Document AI sample..."
                : "Scanning with Sarvam Document AI (Sarvam Vision)..."}
            </span>
          </div>
        )}

        {error && (
          <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}

        {/* Extracted Ephemeral Ride Card */}
        {currentRide && (
          <div className="mt-4 space-y-2.5 rounded-2xl border border-[#E9A23B]/30 bg-[#E9A23B]/10 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E9A23B]">
                <CheckCircle2 className="h-4 w-4" />
                Attached to Active Trip
              </span>
              <span className="rounded-full bg-[#1E1B18] px-2 py-0.5 font-mono text-[10px] text-[#ABA396]">
                {currentRide.source === "document-ai"
                  ? "Document AI"
                  : "Sample (0 Credits)"}
              </span>
            </div>

            <div className="space-y-1.5 text-xs text-[#F4EEE3]">
              <p className="flex items-center gap-2">
                <Car className="h-3.5 w-3.5 shrink-0 text-[#A9BED1]" />
                <span className="font-mono font-semibold text-white">
                  {currentRide.vehicleNumber}
                </span>
                {currentRide.vehicleType && (
                  <span className="truncate text-[#ABA396]">
                    • {currentRide.vehicleType}
                  </span>
                )}
              </p>
              {currentRide.vehicleDescription && (
                <p className="text-[11px] leading-relaxed text-[#D6CEC0]">
                  {currentRide.vehicleDescription}
                </p>
              )}
              {currentRide.driverName && currentRide.driverName !== "Not listed" && (
                <p className="flex items-center gap-2 text-[#D6CEC0]">
                  <UserRound className="h-3.5 w-3.5 shrink-0 text-[#ABA396]" />
                  <span>Driver: {currentRide.driverName}</span>
                </p>
              )}
              {currentRide.dropLocation && (
                <p className="flex items-center gap-2 text-[#D6CEC0]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#E9A23B]" />
                  <span className="truncate">Drop: {currentRide.dropLocation}</span>
                </p>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[#E9A23B]/20 pt-2.5">
              <span className="inline-flex items-center gap-1 text-[10px] text-[#ABA396]">
                <ShieldCheck className="h-3 w-3 text-[#E9A23B]" />
                Auto-clears on Safe-End
              </span>
              <button
                type="button"
                onClick={() => onAttachRide(null)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/15"
              >
                <Trash2 className="h-3 w-3" />
                Clear
              </button>
            </div>
          </div>
        )}

        <p className="mt-4 text-center text-[10px] text-[#6F685E]">
          {mockMode
            ? "Mock Mode ON (0 credits) — switch Home toggle to Live Sarvam AI to scan real photos."
            : "Live Sarvam Document AI active — original photo is never stored."}
        </p>
      </div>
    </div>
  );
}
