"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Plus,
  Save,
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
  const [showCatchphrase, setShowCatchphrase] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const sharePath = `/family/${config.circleCode}`;

  const updateField = <K extends keyof RiderCircleConfig>(
    key: K,
    value: RiderCircleConfig[K],
  ) => {
    onChange({ ...config, [key]: value });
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
    if (!/^\d{4}$/.test(config.safeEndPin.trim())) {
      setPinError("Safe-End PIN must be exactly 4 digits.");
      return;
    }
    setPinError(null);
    await onSave({
      ...config,
      riderName: config.riderName.trim(),
      catchphrase: config.catchphrase.trim(),
      safeEndPin: config.safeEndPin.trim(),
      cabDetails: config.cabDetails.trim(),
      destination: config.destination.trim(),
      circleCode:
        config.circleCode
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-|-$/g, "") || "ananya-9482",
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-zinc-800/90 bg-zinc-950/80 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold tracking-tight text-zinc-100">
            Safety Circle Setup
          </h2>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
            saveState === "saved"
              ? "bg-emerald-500/15 text-emerald-300"
              : "bg-amber-500/15 text-amber-300"
          }`}
        >
          {saveState === "saved"
            ? localDbBackend === "indexeddb"
              ? "On-Device DB (IndexedDB)"
              : "On-Device Storage"
            : "Unsaved Changes"}
        </span>
      </div>

      {/* Shareable family URL */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
          Family Live Tracking Link
        </p>
        <div className="mt-1.5 flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-lg bg-black/50 px-2.5 py-1.5 text-xs text-emerald-300">
            {sharePath}
          </code>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200 transition hover:bg-zinc-700"
            title="Copy tracking link"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
          <a
            href={sharePath}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
          >
            Open
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* Rider core fields */}
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-[11px] font-medium text-zinc-400">Rider Name</span>
          <input
            type="text"
            value={config.riderName}
            onChange={(e) => updateField("riderName", e.target.value)}
            placeholder="Ananya"
            className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="text-[11px] font-medium text-zinc-400">Circle Code</span>
          <input
            type="text"
            value={config.circleCode}
            onChange={(e) => updateField("circleCode", e.target.value)}
            placeholder="ananya-9482"
            className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] font-medium text-zinc-400">
            Secret Catchphrase (sounds innocent)
          </span>
          <div className="relative mt-1">
            <input
              type={showCatchphrase ? "text" : "password"}
              value={config.catchphrase}
              onChange={(e) => updateField("catchphrase", e.target.value)}
              placeholder="blue file bag mein hai"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-3 pr-9 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowCatchphrase((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200"
              aria-label="Toggle catchphrase visibility"
            >
              {showCatchphrase ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>

        <label className="block">
          <span className="text-[11px] font-medium text-zinc-400">4-Digit Safe-End PIN</span>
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
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-3 pr-9 text-sm tracking-[0.3em] text-zinc-100 placeholder:tracking-normal placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPin((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200"
              aria-label="Toggle PIN visibility"
            >
              {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {pinError && <p className="mt-1 text-[11px] text-amber-400">{pinError}</p>}
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] font-medium text-zinc-400">Cab / Auto Details</span>
          <input
            type="text"
            value={config.cabDetails}
            onChange={(e) => updateField("cabDetails", e.target.value)}
            placeholder="MH 02 DN 4821 • White Dzire"
            className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="text-[11px] font-medium text-zinc-400">Destination</span>
          <input
            type="text"
            value={config.destination}
            onChange={(e) => updateField("destination", e.target.value)}
            placeholder="Bandra West, Mumbai"
            className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] font-medium text-zinc-400">Preferred Language</span>
          <select
            value={config.preferredLanguage}
            onChange={(e) =>
              updateField("preferredLanguage", e.target.value as SupportedLanguage)
            }
            className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
          >
            {LANGUAGE_OPTIONS.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label} ({lang.nativeLabel})
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-[11px] font-medium text-zinc-400">Rider Phone (optional)</span>
          <input
            type="tel"
            value={config.riderPhone}
            onChange={(e) => updateField("riderPhone", e.target.value)}
            placeholder="+91 98200 11223"
            className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
        </label>
      </div>

      {/* Toggles */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => updateField("standbyAutoRing", !config.standbyAutoRing)}
          className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2.5 text-left transition hover:border-zinc-700"
        >
          <div>
            <p className="text-xs font-medium text-zinc-200">Standby Auto-Ring</p>
            <p className="text-[10px] text-zinc-500">Ring decoy call on trigger</p>
          </div>
          <span
            className={`h-5 w-9 rounded-full p-0.5 transition ${
              config.standbyAutoRing ? "bg-emerald-500" : "bg-zinc-700"
            }`}
          >
            <span
              className={`block h-4 w-4 rounded-full bg-white transition ${
                config.standbyAutoRing ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </span>
        </button>

        <button
          type="button"
          onClick={() => updateField("mockMode", !config.mockMode)}
          className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2.5 text-left transition hover:border-zinc-700"
        >
          <div>
            <p className="text-xs font-medium text-zinc-200">Mock Mode (0 Credits)</p>
            <p className="text-[10px] text-zinc-500">
              {config.mockMode ? "Safe demo mode active" : "Live AI armed (Phase 3)"}
            </p>
          </div>
          <span
            className={`h-5 w-9 rounded-full p-0.5 transition ${
              config.mockMode ? "bg-emerald-500" : "bg-amber-500"
            }`}
          >
            <span
              className={`block h-4 w-4 rounded-full bg-white transition ${
                config.mockMode ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </span>
        </button>
      </div>

      {/* Contacts */}
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
            <Users className="h-3.5 w-3.5 text-zinc-400" />
            Trusted Family Contacts ({config.contacts.length})
          </div>
          <button
            type="button"
            onClick={addContact}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-zinc-800"
          >
            <Plus className="h-3 w-3" />
            Add
          </button>
        </div>

        <div className="space-y-2">
          {config.contacts.map((contact) => (
            <div
              key={contact.id}
              className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-2.5"
            >
              <div className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  value={contact.name}
                  onChange={(e) => updateContact(contact.id, { name: e.target.value })}
                  placeholder="Full name"
                  className="col-span-5 rounded-lg border border-zinc-800 bg-black/40 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                />
                <input
                  type="text"
                  value={contact.relation}
                  onChange={(e) => updateContact(contact.id, { relation: e.target.value })}
                  placeholder="Relation"
                  className="col-span-3 rounded-lg border border-zinc-800 bg-black/40 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
                />
                <select
                  value={contact.preferredLanguage}
                  onChange={(e) =>
                    updateContact(contact.id, {
                      preferredLanguage: e.target.value as SupportedLanguage,
                    })
                  }
                  className="col-span-3 rounded-lg border border-zinc-800 bg-black/40 px-1.5 py-1.5 text-[11px] text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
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
                  className="col-span-1 flex items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-800 hover:text-rose-400"
                  aria-label="Remove contact"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <input
                type="tel"
                value={contact.whatsappNumber}
                onChange={(e) =>
                  updateContact(contact.id, { whatsappNumber: e.target.value })
                }
                placeholder="WhatsApp number (+91...)"
                className="mt-2 w-full rounded-lg border border-zinc-800 bg-black/40 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 pt-1">
        <p className="text-[11px] text-zinc-500">
          {saveMessage || "Stored strictly on this device — never uploaded to a database."}
        </p>
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
        >
          <Save className="h-3.5 w-3.5" />
          {isSaving ? "Saving..." : "Save On Device"}
        </button>
      </div>
    </form>
  );
}
