"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  RefreshCw,
  Save,
  Send,
  Share2,
  Shield,
  Trash2,
  Users,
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

export default function FamilyCircleManager({
  config,
  onChange,
  onSave,
  isSaving,
  saveState,
  localDbBackend,
  saveMessage,
}: FamilyCircleManagerProps) {
  const [showCatchphrases, setShowCatchphrases] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [copied, setCopied] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [testingWa, setTestingWa] = useState(false);
  const [waTestResult, setWaTestResult] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);

  const botUsername =
    (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "saathcall_alert_bot").replace(
      /^@/,
      "",
    );
  const botUrl = `https://t.me/${botUsername}?start=connect`;

  const handleShareBotInvite = async () => {
    const inviteText = `Hi! To receive my live safety alerts from SaathCall, please install/open Telegram, tap ${botUrl}, press Start, and send me the numeric Chat ID it replies with.`;
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: "Join my SaathCall Safety Circle",
          text: inviteText,
          url: botUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(inviteText);
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 2000);
    } catch {
      // user cancelled share sheet
    }
  };

  const sharePath = `/family/${config.circleCode}`;

  const updateField = <K extends keyof RiderCircleConfig>(
    key: K,
    value: RiderCircleConfig[K],
  ) => {
    onChange({ ...config, [key]: value });
  };

  const regenerateCodeFromName = () => {
    const slug =
      config.riderName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 14) || "rider";
    const digits = Math.floor(1000 + Math.random() * 9000);
    updateField("circleCode", `${slug}-${digits}`);
  };

  const updateContact = (id: string, patch: Partial<FamilyContact>) => {
    onChange({
      ...config,
      contacts: config.contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  };

  const addContact = () => {
    const newContact: FamilyContact = {
      id: `contact-${Date.now()}`,
      name: "",
      relation: "Family",
      whatsappNumber: "+91",
      preferredLanguage: config.preferredLanguage,
    };
    onChange({ ...config, contacts: [...config.contacts, newContact] });
  };

  const removeContact = (id: string) => {
    onChange({ ...config, contacts: config.contacts.filter((c) => c.id !== id) });
  };

  const updateCatchphrase = (index: number, value: string) => {
    const next = [...config.catchphrases];
    next[index] = value;
    updateField("catchphrases", next);
  };

  const addCatchphrase = () => {
    updateField("catchphrases", [...config.catchphrases, ""]);
  };

  const removeCatchphrase = (index: number) => {
    if (config.catchphrases.length <= 2) return;
    updateField(
      "catchphrases",
      config.catchphrases.filter((_, i) => i !== index),
    );
  };

  const handleTestWhatsApp = async () => {
    setTestingWa(true);
    setWaTestResult(null);
    try {
      const res = await fetch("/api/notify/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          circleCode: config.circleCode,
          riderName: config.riderName,
          contacts: config.contacts,
          appUrl: typeof window !== "undefined" ? window.location.origin : undefined,
          isTest: true,
        }),
      });
      const data = (await res.json()) as {
        mode?: "telegram" | "preview";
        channel?: "telegram" | "preview";
        dispatchedCount?: number;
        errors?: string[];
      };
      if (data.mode === "telegram" && (data.dispatchedCount ?? 0) > 0) {
        setWaTestResult(
          `Test Telegram alert sent to ${data.dispatchedCount} chat(s)!`,
        );
      } else if (data.errors && data.errors.length > 0) {
        setWaTestResult(`Alert note: ${data.errors[0]}`);
      } else {
        setWaTestResult(
          "Preview mode — add TELEGRAM_BOT_TOKEN in Vercel + a family Telegram Chat ID to send instant Telegram alerts.",
        );
      }
    } catch {
      setWaTestResult("Could not reach WhatsApp route.");
    } finally {
      setTestingWa(false);
    }
  };

  const handleCopy = async () => {
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      await navigator.clipboard.writeText(`${origin}${sharePath}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config.riderName.trim()) {
      setFormError("Please enter your name.");
      return;
    }
    if (!/^\d{4}$/.test(config.safeEndPin.trim())) {
      setFormError("Safe-End PIN must be exactly 4 digits.");
      return;
    }
    const filledCatchphrases = config.catchphrases
      .map((p) => p.trim())
      .filter(Boolean);
    if (filledCatchphrases.length < 2) {
      setFormError("Please keep at least 2 non-empty secret catchphrases.");
      return;
    }
    setFormError(null);
    await onSave({
      ...config,
      riderName: config.riderName.trim(),
      riderPhone: config.riderPhone.trim(),
      catchphrases: filledCatchphrases,
      safeEndPin: config.safeEndPin.trim(),
      cabDetails: "",
      destination: "",
      circleCode:
        config.circleCode
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-|-$/g, "") || "ananya-9482",
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Section 1: Your Profile & Safety PIN */}
      <div className="space-y-3 rounded-2xl border border-[#F4EEE3]/[0.08] bg-[#151311] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#E9A23B]" />
            <h2 className="text-sm font-semibold text-[#F4EEE3]">
              Your Profile &amp; Safety PIN
            </h2>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
              saveState === "saved"
                ? "bg-[#E9A23B]/15 text-[#E9A23B]"
                : "bg-[#D9826A]/15 text-[#E9A23B]"
            }`}
          >
            {saveState === "saved"
              ? localDbBackend === "indexeddb"
                ? "On-Device DB"
                : "Local Storage"
              : "Unsaved"}
          </span>
        </div>

        <p className="text-[11px] text-[#6F685E]">
          Saved strictly on your phone ({localDbBackend === "indexeddb" ? "IndexedDB" : "local"}). Your name &amp; persona details are passed as context during decoy calls.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[11px] font-medium text-[#ABA396]">Your Name</span>
            <input
              type="text"
              value={config.riderName}
              onChange={(e) => updateField("riderName", e.target.value)}
              placeholder="Enter your name"
              className="mt-1 w-full rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-3 py-2 text-sm text-[#F4EEE3] placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-[#ABA396]">
              Your Phone Number
            </span>
            <input
              type="tel"
              value={config.riderPhone}
              onChange={(e) => updateField("riderPhone", e.target.value)}
              placeholder="+91 98200 11223"
              className="mt-1 w-full rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-3 py-2 text-sm text-[#F4EEE3] placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-[11px] font-medium text-[#ABA396]">
              4-Digit Safe-End PIN
            </span>
            <div className="relative mt-1">
              <input
                type={showPin ? "text" : "password"}
                inputMode="numeric"
                maxLength={4}
                value={config.safeEndPin}
                onChange={(e) =>
                  updateField("safeEndPin", e.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="2580"
                className="w-full rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] py-2 pl-3 pr-9 text-sm tracking-[0.28em] text-[#F4EEE3] focus:border-emerald-500/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#ABA396] hover:text-[#F4EEE3]"
                aria-label="Toggle PIN visibility"
              >
                {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          <label className="block">
            <span className="text-[11px] font-medium text-[#ABA396]">Language</span>
            <select
              value={config.preferredLanguage}
              onChange={(e) =>
                updateField("preferredLanguage", e.target.value as SupportedLanguage)
              }
              className="mt-1 w-full rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-3 py-2 text-sm text-[#F4EEE3] focus:border-emerald-500/60 focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Private Family Map Code */}
        <div className="rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#ABA396]">
              Private Family Map Code
            </span>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={config.circleCode}
                onChange={(e) => updateField("circleCode", e.target.value)}
                className="w-32 rounded-lg border border-[#F4EEE3]/[0.08] bg-black/50 px-2 py-0.5 text-right font-mono text-xs text-[#E9A23B] focus:border-emerald-500/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={regenerateCodeFromName}
                className="flex h-6 w-6 items-center justify-center rounded-md border border-[#F4EEE3]/15 bg-[#2A2622] text-[#D6CEC0] hover:bg-zinc-700"
                title="Generate new map code from your name"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-black/50 px-2.5 py-1.5 text-xs text-[#D6CEC0]">
              {sharePath}
            </code>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#F4EEE3]/15 bg-[#2A2622] text-[#F4EEE3] hover:bg-zinc-700"
              title="Copy link"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#E9A23B]" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <a
              href={sharePath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E9A23B]/30 bg-[#E9A23B]/12 px-2.5 text-xs font-medium text-[#E9A23B] hover:brightness-105/20"
            >
              Open
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>

      {/* Section 2: Trusted Family Members */}
      <div className="space-y-3 rounded-2xl border border-[#F4EEE3]/[0.08] bg-[#151311] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#E9A23B]" />
            <h2 className="text-sm font-semibold text-[#F4EEE3]">
              Trusted Family Members ({config.contacts.length})
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleTestWhatsApp}
              disabled={testingWa || config.contacts.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-[#F4EEE3]/15 bg-[#1E1B18] px-2.5 py-1 text-[11px] font-medium text-[#F4EEE3] hover:bg-[#2A2622] disabled:opacity-50"
            >
              <Send className="h-3 w-3 text-[#E9A23B]" />
              {testingWa ? "Sending..." : "Test Alert"}
            </button>
            <button
              type="button"
              onClick={addContact}
              className="inline-flex items-center gap-1 rounded-lg bg-[#E9A23B]/15 px-2.5 py-1 text-[11px] font-semibold text-[#E9A23B] hover:bg-[#E9A23B]/25"
            >
              <Plus className="h-3 w-3" />
              Add
            </button>
          </div>
        </div>

        {waTestResult && (
          <p className="rounded-xl border border-emerald-500/25 bg-[#E9A23B]/12 px-3 py-2 text-[11px] text-[#F4EEE3]">
            {waTestResult}
          </p>
        )}

        {/* Clear Telegram Onboarding Guide for New Users */}
        <div className="rounded-xl border border-sky-500/25 bg-sky-950/20 p-3">
          <p className="text-[11px] font-semibold text-[#A9BED1]">
            1-Time Telegram Setup (for Instant Alerts)
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-[#ABA396]">
            Each family member needs Telegram installed and has their own unique Chat ID:
            ask them to open{" "}
            <span className="font-mono text-[#F4EEE3]">@{botUsername}</span>, tap{" "}
            <strong className="text-[#F4EEE3]">Start</strong>, and share the number it
            replies with — then paste it below.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <a
              href={botUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-[#A9BED1]/15 px-2.5 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
            >
              Open @{botUsername}
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={handleShareBotInvite}
              className="inline-flex items-center gap-1 rounded-lg border border-[#F4EEE3]/15 bg-[#1E1B18] px-2.5 py-1.5 text-[11px] font-medium text-[#F4EEE3] hover:bg-[#2A2622]"
            >
              {inviteCopied ? (
                <>
                  <Check className="h-3 w-3 text-[#E9A23B]" />
                  Invite Copied
                </>
              ) : (
                <>
                  <Share2 className="h-3 w-3" />
                  Send Invite to Family
                </>
              )}
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {config.contacts.map((contact) => (
            <div
              key={contact.id}
              className="rounded-xl border border-[#F4EEE3]/[0.08]/80 bg-[#1E1B18]/70 p-3"
            >
              <div className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  value={contact.name}
                  onChange={(e) => updateContact(contact.id, { name: e.target.value })}
                  placeholder="Name (e.g. Rajesh)"
                  className="col-span-5 rounded-lg border border-[#F4EEE3]/[0.08] bg-black/40 px-2.5 py-1.5 text-xs text-[#F4EEE3] placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                />
                <input
                  type="text"
                  value={contact.relation}
                  onChange={(e) => updateContact(contact.id, { relation: e.target.value })}
                  placeholder="Relation"
                  className="col-span-3 rounded-lg border border-[#F4EEE3]/[0.08] bg-black/40 px-2.5 py-1.5 text-xs text-[#F4EEE3] placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                />
                <select
                  value={contact.preferredLanguage}
                  onChange={(e) =>
                    updateContact(contact.id, {
                      preferredLanguage: e.target.value as SupportedLanguage,
                    })
                  }
                  className="col-span-3 rounded-lg border border-[#F4EEE3]/[0.08] bg-black/40 px-1.5 py-1.5 text-[11px] text-[#F4EEE3] focus:border-emerald-500/60 focus:outline-none"
                >
                  {LANGUAGE_OPTIONS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.code.split("-")[0].toUpperCase()}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => removeContact(contact.id)}
                  className="col-span-1 flex items-center justify-center rounded-lg text-[#6F685E] transition hover:bg-[#2A2622] hover:text-rose-400"
                  aria-label="Remove contact"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="tel"
                  value={contact.whatsappNumber}
                  onChange={(e) =>
                    updateContact(contact.id, { whatsappNumber: e.target.value })
                  }
                  placeholder="Phone / WhatsApp (+91...)"
                  className="w-full rounded-lg border border-[#F4EEE3]/[0.08] bg-black/40 px-2.5 py-1.5 text-xs text-[#F4EEE3] placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={contact.telegramChatId || ""}
                  onChange={(e) =>
                    updateContact(contact.id, {
                      telegramChatId: e.target.value.replace(/[^\d-]/g, ""),
                    })
                  }
                  placeholder="Telegram Chat ID (from /start)"
                  className="w-full rounded-lg border border-[#F4EEE3]/[0.08] bg-black/40 px-2.5 py-1.5 text-xs text-[#F4EEE3] placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Section 3: Secret Catchphrases (Min 2, Add Unlimited) */}
      <div className="space-y-3 rounded-2xl border border-[#F4EEE3]/[0.08] bg-[#151311] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#E9A23B]" />
            <div>
              <h2 className="text-sm font-semibold text-[#F4EEE3]">
                Secret Catchphrases ({config.catchphrases.length})
              </h2>
              <p className="text-[11px] text-[#6F685E]">
                Minimum 2 phrases — say any one during a call or standby to trigger SOS.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowCatchphrases((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-2 py-1 text-[11px] text-[#D6CEC0] hover:bg-[#2A2622]"
          >
            {showCatchphrases ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showCatchphrases ? "Hide" : "Show"}
          </button>
        </div>

        <div className="space-y-2">
          {config.catchphrases.map((phrase, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="w-6 shrink-0 text-center font-mono text-[11px] text-[#6F685E]">
                #{idx + 1}
              </span>
              <input
                type={showCatchphrases ? "text" : "password"}
                value={phrase}
                onChange={(e) => updateCatchphrase(idx, e.target.value)}
                placeholder={
                  idx === 0
                    ? "e.g. blue file bag mein hai"
                    : idx === 1
                      ? "e.g. chai thandi ho rahi hai"
                      : "Add another innocent phrase..."
                }
                className="flex-1 rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-3 py-2 text-sm text-[#F4EEE3] placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => removeCatchphrase(idx)}
                disabled={config.catchphrases.length <= 2}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] text-[#ABA396] transition hover:text-rose-400 disabled:opacity-30"
                title={
                  config.catchphrases.length <= 2
                    ? "Minimum 2 catchphrases required"
                    : "Remove catchphrase"
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={addCatchphrase}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#F4EEE3]/15 bg-[#1E1B18]/40 py-2 text-xs font-medium text-[#D6CEC0] transition hover:border-emerald-500/50 hover:text-[#E9A23B]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Another Catchphrase
        </button>
      </div>

      {formError && (
        <p className="rounded-xl border border-[#D9826A]/30 bg-amber-500/10 px-3.5 py-2 text-xs text-[#E9A23B]">
          {formError}
        </p>
      )}

      <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#F4EEE3]/[0.08]/80 bg-[#151311] p-3.5">
        <p className="text-[11px] text-[#ABA396]">
          {saveMessage || "All settings stay privately on your phone."}
        </p>
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#E9A23B] text-[#1A1206] px-4 py-2 text-xs font-semibold  transition hover:brightness-105 disabled:opacity-60"
        >
          <Save className="h-3.5 w-3.5" />
          {isSaving ? "Saving..." : "Save On Device"}
        </button>
      </div>
    </form>
  );
}
