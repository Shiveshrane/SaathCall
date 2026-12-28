"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { LANGUAGE_OPTIONS } from "@/lib/mockData";
import type { LocalDbBackend } from "@/lib/localDb";
import type {
  FamilyContact,
  RiderCircleConfig,
  SupportedLanguage,
} from "@/lib/types";

interface FamilyCircleManagerProps {
  config: RiderCircleConfig;
  onChange: (next: RiderCircleConfig) => void;
  onSave: (next: RiderCircleConfig) => Promise<void>;
  isSaving: boolean;
  saveState: "saved" | "unsaved";
  localDbBackend: LocalDbBackend;
  saveMessage: string | null;
}

/**
 * Pixel-for-pixel web mirror of mobile/src/screens/FamilyTab.tsx
 * (Safety Vault — Ink & Marigold inset-grouped design).
 */
export default function FamilyCircleManager({
  config,
  onChange,
  onSave,
  isSaving,
}: FamilyCircleManagerProps) {
  const [newPhrase, setNewPhrase] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [testingTg, setTestingTg] = useState(false);

  const botUsername = (
    process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "saathcall_alert_bot"
  ).replace(/^@/, "");
  const botUrl = `https://t.me/${botUsername}`;

  const handleSave = async () => {
    const cleanPin = /^\d{4}$/.test(config.safeEndPin.trim())
      ? config.safeEndPin.trim()
      : "2580";
    const next: RiderCircleConfig = { ...config, safeEndPin: cleanPin };
    onChange(next);
    await onSave(next);
    setStatusMsg("Saved privately on this device.");
    setTimeout(() => setStatusMsg(null), 2600);
  };

  const addPhrase = () => {
    const p = newPhrase.trim();
    if (!p) return;
    onChange({ ...config, catchphrases: [...config.catchphrases, p] });
    setNewPhrase("");
  };

  const removePhrase = (idx: number) => {
    if (config.catchphrases.length <= 2) return;
    onChange({
      ...config,
      catchphrases: config.catchphrases.filter((_, i) => i !== idx),
    });
  };

  const addContact = () => {
    const c: FamilyContact = {
      id: `contact-${Date.now()}`,
      name: "",
      relation: "Family",
      whatsappNumber: "+91",
      telegramChatId: "",
      preferredLanguage: config.preferredLanguage,
    };
    onChange({ ...config, contacts: [...config.contacts, c] });
  };

  const updateContact = (id: string, patch: Partial<FamilyContact>) => {
    onChange({
      ...config,
      contacts: config.contacts.map((c) =>
        c.id === id ? { ...c, ...patch } : c,
      ),
    });
  };

  const removeContact = (id: string) => {
    if (config.contacts.length <= 1) return;
    onChange({
      ...config,
      contacts: config.contacts.filter((c) => c.id !== id),
    });
  };

  const handleTestTelegram = async () => {
    setTestingTg(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/notify/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleCode: config.circleCode,
          riderName: config.riderName,
          triggerReason: "Test alert",
          contacts: config.contacts,
          mockMode: true,
          isTest: true,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        dispatchedCount?: number;
        error?: string;
        results?: Array<{ error?: string }>;
      };
      if (res.ok && (data.dispatchedCount ?? 0) > 0) {
        setStatusMsg(`Test Telegram alert sent (${data.dispatchedCount} chat)!`);
      } else {
        setStatusMsg(
          data.error ||
            data.results?.[0]?.error ||
            "Could not send test alert. Check Telegram Chat ID.",
        );
      }
    } catch {
      setStatusMsg("Network error sending test Telegram alert.");
    } finally {
      setTestingTg(false);
    }
  };

  return (
    <div className="space-y-6 pb-4">
      {/* Large Serif Header + Save Pill (matches mobile FamilyTab) */}
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[32px] leading-tight tracking-tight text-[#F4EEE3]">
            Safety Vault
          </h1>
          <p className="mt-0.5 text-[12px] text-[#6F685E]">
            Encrypted on this device · Never uploaded
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={isSaving}
          className="rounded-full border border-[#E9A23B]/35 bg-[#E9A23B]/[0.13] px-4 py-2 text-[13px] font-bold text-[#E9A23B] transition hover:bg-[#E9A23B]/20"
        >
          {isSaving ? "Saving..." : "Save"}
        </button>
      </header>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-full border border-[#E9A23B]/35 bg-[#E9A23B]/[0.13] px-4 py-2.5 text-[12.5px] font-medium text-[#F4EEE3]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#E9A23B]" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Section 1: YOUR PROFILE (Inset Grouped) */}
      <section className="space-y-2.5">
        <p className="pl-1.5 text-[11px] font-bold tracking-[1.1px] text-[#6F685E]">
          YOUR PROFILE
        </p>
        <div className="overflow-hidden rounded-[24px] border border-[#F4EEE3]/[0.08] bg-[#151311]">
          <div className="flex items-center justify-between gap-3 px-4 py-3.5">
            <span className="text-[14px] font-medium text-[#ABA396]">Name</span>
            <input
              type="text"
              value={config.riderName}
              onChange={(e) => onChange({ ...config, riderName: e.target.value })}
              placeholder="Ananya"
              className="w-full flex-1 bg-transparent text-right text-[14.5px] text-[#F4EEE3] placeholder-[#6F685E] focus:outline-none"
            />
          </div>

          <div className="ml-4 h-px bg-[#F4EEE3]/[0.08]" />

          <div className="flex items-center justify-between gap-3 px-4 py-3.5">
            <span className="text-[14px] font-medium text-[#ABA396]">
              Safe-End PIN
            </span>
            <div className="flex flex-1 items-center justify-end gap-2.5">
              <input
                type={showPin ? "text" : "password"}
                inputMode="numeric"
                maxLength={4}
                value={config.safeEndPin}
                onChange={(e) =>
                  onChange({
                    ...config,
                    safeEndPin: e.target.value.replace(/\D/g, "").slice(0, 4),
                  })
                }
                placeholder="2580"
                className="w-24 bg-transparent text-right font-mono text-[14.5px] tracking-[5px] text-[#F4EEE3] placeholder-[#6F685E] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
                className="p-1 text-[#ABA396] transition hover:text-[#E9A23B]"
                aria-label={showPin ? "Hide PIN" : "Show PIN"}
              >
                {showPin ? (
                  <EyeOff className="h-[18px] w-[18px] text-[#E9A23B]" />
                ) : (
                  <Eye className="h-[18px] w-[18px]" />
                )}
              </button>
            </div>
          </div>

          <div className="ml-4 h-px bg-[#F4EEE3]/[0.08]" />

          <div className="flex items-center justify-between gap-3 px-4 py-3.5">
            <span className="text-[14px] font-medium text-[#ABA396]">
              Phone (optional)
            </span>
            <input
              type="tel"
              value={config.riderPhone || ""}
              onChange={(e) =>
                onChange({ ...config, riderPhone: e.target.value })
              }
              placeholder="+91 98200 11223"
              className="w-full flex-1 bg-transparent text-right text-[14.5px] text-[#F4EEE3] placeholder-[#6F685E] focus:outline-none"
            />
          </div>
        </div>

        {/* Language Pills */}
        <div className="flex gap-2 overflow-x-auto px-0.5 pb-1 [scrollbar-width:none]">
          {LANGUAGE_OPTIONS.map((l) => {
            const active = config.preferredLanguage === l.code;
            return (
              <button
                key={l.code}
                type="button"
                onClick={() =>
                  onChange({ ...config, preferredLanguage: l.code })
                }
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] transition ${
                  active
                    ? "border-[#E9A23B]/35 bg-[#E9A23B]/[0.13] font-bold text-[#E9A23B]"
                    : "border-[#F4EEE3]/[0.08] bg-[#F4EEE3]/[0.04] font-medium text-[#ABA396] hover:text-[#F4EEE3]"
                }`}
              >
                {l.nativeLabel}
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 2: SECRET CATCHPHRASES */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1.5">
          <span className="text-[11px] font-bold tracking-[1.1px] text-[#6F685E]">
            SECRET CATCHPHRASES
          </span>
          <span className="text-[11px] font-semibold text-[#E9A23B]">
            On-Device Vault
          </span>
        </div>

        <div className="space-y-3 rounded-[24px] border border-[#F4EEE3]/[0.08] bg-[#151311] p-4">
          <p className="text-[12px] leading-[17px] text-[#6F685E]">
            Say any phrase naturally during a call to escalate silently via
            Sarvam Prism.
          </p>

          <div className="flex flex-wrap gap-2">
            {config.catchphrases.map((phrase, idx) => (
              <span
                key={`${idx}-${phrase}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#F4EEE3]/[0.075] py-1.5 pl-3.5 pr-2.5 text-[12.5px] text-[#F4EEE3]"
              >
                <span>{phrase}</span>
                {config.catchphrases.length > 2 && (
                  <button
                    type="button"
                    onClick={() => removePhrase(idx)}
                    className="text-[#6F685E] hover:text-[#E07A7A]"
                    aria-label="Remove catchphrase"
                  >
                    <XCircle className="h-4 w-4" />
                  </button>
                )}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2 pt-0.5">
            <input
              type="text"
              value={newPhrase}
              onChange={(e) => setNewPhrase(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addPhrase();
                }
              }}
              placeholder="Add an innocent phrase..."
              className="flex-1 rounded-full border border-[#F4EEE3]/[0.08] bg-[#F4EEE3]/[0.04] px-3.5 py-2.5 text-[13px] text-[#F4EEE3] placeholder-[#6F685E] focus:border-[#E9A23B]/40 focus:outline-none"
            />
            <button
              type="button"
              onClick={addPhrase}
              className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-[#E9A23B] text-[#1A1206] transition hover:brightness-105"
              aria-label="Add catchphrase"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </div>
      </section>

      {/* Section 3: TRUSTED FAMILY (Telegram) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1.5">
          <span className="text-[11px] font-bold tracking-[1.1px] text-[#6F685E]">
            TRUSTED FAMILY ({config.contacts.length})
          </span>
          <button
            type="button"
            onClick={addContact}
            className="text-[12.5px] font-semibold text-[#E9A23B] hover:underline"
          >
            + Add Member
          </button>
        </div>

        <a
          href={botUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2.5 rounded-[18px] border border-[#A9BED1]/30 bg-[#A9BED1]/[0.12] px-3 py-2.5 transition hover:bg-[#A9BED1]/[0.18]"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#A9BED1]/20 text-[#A9BED1]">
            <Send className="h-3.5 w-3.5" />
          </span>
          <span className="flex-1 text-[12px] leading-4 text-[#C9D6E2]">
            Open @{botUsername} → tap Start → paste their Chat ID
          </span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#A9BED1]" />
        </a>

        {config.contacts.map((c, idx) => (
          <div
            key={c.id}
            className="overflow-hidden rounded-[24px] border border-[#F4EEE3]/[0.08] bg-[#151311]"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <span className="text-[14px] font-medium text-[#ABA396]">Name</span>
              <input
                type="text"
                value={c.name}
                onChange={(e) => updateContact(c.id, { name: e.target.value })}
                placeholder={`Member ${idx + 1} (e.g. Papa)`}
                className="w-full flex-1 bg-transparent text-right text-[14.5px] text-[#F4EEE3] placeholder-[#6F685E] focus:outline-none"
              />
            </div>
            <div className="ml-4 h-px bg-[#F4EEE3]/[0.08]" />
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <span className="text-[14px] font-medium text-[#ABA396]">
                Relation
              </span>
              <input
                type="text"
                value={c.relation}
                onChange={(e) =>
                  updateContact(c.id, { relation: e.target.value })
                }
                placeholder="Father"
                className="w-full flex-1 bg-transparent text-right text-[14.5px] text-[#F4EEE3] placeholder-[#6F685E] focus:outline-none"
              />
            </div>
            <div className="ml-4 h-px bg-[#F4EEE3]/[0.08]" />
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <span className="text-[14px] font-medium text-[#ABA396]">
                Telegram ID
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={c.telegramChatId || ""}
                onChange={(e) =>
                  updateContact(c.id, { telegramChatId: e.target.value })
                }
                placeholder="123456789"
                className="w-full flex-1 bg-transparent text-right font-mono text-[14.5px] text-[#F4EEE3] placeholder-[#6F685E] focus:outline-none"
              />
            </div>
            <div className="ml-4 h-px bg-[#F4EEE3]/[0.08]" />
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <div className="flex flex-wrap gap-1.5">
                {LANGUAGE_OPTIONS.slice(0, 4).map((l) => {
                  const active = c.preferredLanguage === l.code;
                  return (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() =>
                        updateContact(c.id, {
                          preferredLanguage: l.code as SupportedLanguage,
                        })
                      }
                      className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                        active
                          ? "border-[#E9A23B]/35 bg-[#E9A23B]/[0.13] font-bold text-[#E9A23B]"
                          : "border-[#F4EEE3]/[0.08] bg-[#F4EEE3]/[0.04] text-[#ABA396]"
                      }`}
                    >
                      {l.nativeLabel}
                    </button>
                  );
                })}
              </div>
              {config.contacts.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeContact(c.id)}
                  className="p-1.5 text-[#E07A7A] hover:opacity-80"
                  aria-label="Remove family contact"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        ))}

        <button
          type="button"
          onClick={() => void handleTestTelegram()}
          disabled={testingTg}
          className="flex w-full items-center justify-center gap-2 rounded-full border border-[#A9BED1]/30 bg-[#A9BED1]/[0.12] py-3 text-[13px] font-semibold text-[#A9BED1] transition hover:bg-[#A9BED1]/[0.18]"
        >
          <Send className="h-4 w-4" />
          <span>
            {testingTg ? "Sending test..." : "Send Test Telegram Alert"}
          </span>
        </button>
      </section>

      <button
        type="button"
        onClick={() => void handleSave()}
        disabled={isSaving}
        className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#E9A23B] text-[15px] font-bold text-[#1A1206] transition hover:brightness-105"
      >
        <Lock className="h-4 w-4" />
        <span>{isSaving ? "Saving..." : "Save Vault On Device"}</span>
      </button>
    </div>
  );
}
