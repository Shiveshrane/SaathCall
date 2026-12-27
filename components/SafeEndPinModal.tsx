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
      <div className="w-full max-w-xs rounded-3xl border border-zinc-800 bg-[#11131a] p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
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
            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
            aria-label="Close PIN modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1.5 text-xs text-zinc-400">
          Live GPS tracking stays active until you enter your 4-digit Safe-End PIN.
        </p>

        {/* 4 PIN dots */}
        <div className="my-5 flex items-center justify-center gap-4">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`h-3.5 w-3.5 rounded-full border transition ${
                i < entered.length
                  ? "border-emerald-400 bg-emerald-400"
                  : "border-zinc-600 bg-transparent"
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-center text-[11px] text-amber-300">
            {error}
          </p>
        )}

        {/* Numeric Pad */}
        <div className="grid grid-cols-3 gap-2.5">
          {PAD_KEYS.map((key, idx) => {
            if (key === "") {
              return <div key={`empty-${idx}`} />;
            }
            if (key === "del") {
              return (
                <button
                  key="del"
                  type="button"
                  onClick={handleDelete}
                  className="flex h-12 items-center justify-center rounded-2xl bg-zinc-900 text-zinc-300 transition active:scale-95 hover:bg-zinc-800"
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
                className="flex h-12 items-center justify-center rounded-2xl bg-zinc-900 text-lg font-semibold text-zinc-100 transition active:scale-95 hover:bg-zinc-800"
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
