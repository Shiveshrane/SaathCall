"use client";

import { useState } from "react";
import { Delete, ShieldCheck, X } from "lucide-react";

interface SafeEndPinModalProps {
  open: boolean;
  expectedPin: string;
  onConfirmSafe: () => Promise<void> | void;
  onClose: () => void;
}

const PAD_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

export default function SafeEndPinModal({
  open,
  expectedPin,
  onConfirmSafe,
  onClose,
}: SafeEndPinModalProps) {
  const [entered, setEntered] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleDigit = (digit: string) => {
    if (submitting) return;
    setError(null);
    if (entered.length >= 4) return;
    const next = entered + digit;
    setEntered(next);

    const targetPin = (expectedPin || "2580").trim();
    if (next.length === 4) {
      if (next === targetPin) {
        setSubmitting(true);
        // Fire safe-end immediately (stops GPS synchronously) and close modal right away
        // without blocking on the Upstash network round-trip.
        void Promise.resolve(onConfirmSafe()).catch(() => {});
        setEntered("");
        setError(null);
        setSubmitting(false);
        onClose();
      } else {
        setError("Incorrect 4-digit Safe-End PIN. Tracking remains active.");
        setTimeout(() => setEntered(""), 320);
      }
    }
  };

  const handleDelete = () => {
    if (submitting) return;
    setError(null);
    setEntered((prev) => prev.slice(0, -1));
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 px-5 backdrop-blur-sm">
      <div className="w-full max-w-xs rounded-[32px] border border-[#F4EEE3]/15 bg-[#151311] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#E9A23B]" />
            <h2 className="text-sm font-semibold text-[#F4EEE3]">
              Enter Safe-End PIN
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setEntered("");
              setError(null);
              onClose();
            }}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#ABA396] hover:bg-[#2A2622] hover:text-[#F4EEE3]"
            aria-label="Close PIN modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1.5 text-xs text-[#ABA396]">
          Live GPS tracking stays active until you enter your 4-digit Safe-End PIN.
        </p>

        {/* 4 PIN dots */}
        <div className="my-5 flex items-center justify-center gap-4">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`h-3.5 w-3.5 rounded-full border transition ${
                i < entered.length
                  ? "border-[#E9A23B] bg-[#E9A23B]"
                  : "border-[#6F685E] bg-transparent"
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="mb-3 rounded-xl border border-[#D9826A]/30 bg-amber-500/10 px-3 py-1.5 text-center text-[11px] text-[#E9A23B]">
            {error}
          </p>
        )}

        {/* Numeric Pad */}
        <div className="grid grid-cols-3 justify-items-center gap-3">
          {PAD_KEYS.map((key, idx) => {
            if (key === "") {
              return <div key={`empty-${idx}`} className="h-16 w-16" />;
            }
            if (key === "del") {
              return (
                <button
                  key="del"
                  type="button"
                  onClick={handleDelete}
                  className="flex h-16 w-16 items-center justify-center rounded-full border border-[#F4EEE3]/[0.08] bg-[#F4EEE3]/[0.075] text-[#F4EEE3] transition active:scale-95 hover:bg-[#F4EEE3]/15"
                  aria-label="Delete digit"
                >
                  <Delete className="h-5 w-5" />
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleDigit(key)}
                disabled={submitting}
                className="flex h-16 w-16 items-center justify-center rounded-full border border-[#F4EEE3]/[0.08] bg-[#F4EEE3]/[0.075] text-2xl font-medium text-[#F4EEE3] transition active:scale-95 hover:bg-[#F4EEE3]/15"
              >
                {key}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
