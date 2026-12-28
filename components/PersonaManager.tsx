"use client";

import { useState } from "react";
import { Check, CheckCircle2, Phone, Plus, Trash2 } from "lucide-react";
import {
  AVATAR_COLORS,
  DEFAULT_OPENING_BY_LANG,
  LANGUAGE_OPTIONS,
} from "@/lib/mockData";
import type {
  PersonaConfig,
  RiderCircleConfig,
  SupportedLanguage,
  VoiceGender,
} from "@/lib/types";

interface PersonaManagerProps {
  config: RiderCircleConfig;
  onChange: (next: RiderCircleConfig) => void;
  onSave: (next: RiderCircleConfig) => Promise<void>;
  onTestCall: (personaId: string) => void;
  isSaving: boolean;
}

const LEGACY_BG_HEX: Record<string, string> = {
  "bg-slate-700": "#7A5C3E",
  "bg-zinc-700": "#5E6B52",
  "bg-stone-700": "#8A4F3D",
  "bg-emerald-800": "#8C6A2F",
  "bg-sky-800": "#4F5D6B",
  "bg-indigo-800": "#6B5876",
};

function resolveAvatarColor(avatarBg: string): string {
  if (!avatarBg) return "#7A5C3E";
  if (avatarBg.startsWith("#")) return avatarBg;
  const m = avatarBg.match(/bg-\[(#[0-9a-fA-F]{6})\]/);
  if (m) return m[1];
  return LEGACY_BG_HEX[avatarBg] || "#7A5C3E";
}

function initialsOf(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || "")
      .join("") || "?"
  );
}

/**
 * Pixel-for-pixel web mirror of mobile/src/screens/PersonasTab.tsx
 * (Callers — Ink & Marigold inset-grouped design).
 */
export default function PersonaManager({
  config,
  onChange,
  onSave,
  onTestCall,
  isSaving,
}: PersonaManagerProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  const updatePersona = (
    id: string,
    patch: Partial<PersonaConfig>,
    saveImmediately = false,
  ) => {
    const next: RiderCircleConfig = {
      ...config,
      personas: config.personas.map((p) =>
        p.id === id ? { ...p, ...patch } : p,
      ),
    };
    onChange(next);
    if (saveImmediately) {
      void onSave(next);
    }
  };

  const updatePersonaLanguage = (
    persona: PersonaConfig,
    nextLang: SupportedLanguage,
  ) => {
    const knownDefaults = new Set([
      "",
      "Hello beta?",
      "Hey, hello?",
      "Hello? Kahan tak pahunche?",
      "Hey! Hello, sun raha hai?",
      ...Object.values(DEFAULT_OPENING_BY_LANG),
    ]);
    const shouldReplaceOpening = knownDefaults.has(persona.openingLine.trim());
    updatePersona(
      persona.id,
      {
        language: nextLang,
        ...(shouldReplaceOpening
          ? { openingLine: DEFAULT_OPENING_BY_LANG[nextLang] }
          : {}),
      },
      true,
    );
  };

  const addPersona = () => {
    const newId = `persona-${Date.now()}`;
    const item: PersonaConfig = {
      id: newId,
      displayName: "Bhaiya",
      relationLabel: "Brother",
      phoneDisplay: "+91 98201 ••512",
      avatarBg: AVATAR_COLORS[4].value,
      language: config.preferredLanguage,
      voiceGender: "male",
      openingLine:
        DEFAULT_OPENING_BY_LANG[config.preferredLanguage] ||
        "Hello? Kahan tak pahunche?",
      covertReassuranceLine:
        "Haan, koi baat nahi, main bahar gate par hi khada hoon. Line pe reh jab tak tu andar nahi aati.",
      isBailoutPreset: false,
    };
    const next = { ...config, personas: [...config.personas, item] };
    onChange(next);
    setExpandedId(newId);
  };

  const removePersona = (id: string) => {
    if (config.personas.length <= 1) return;
    const remaining = config.personas.filter((p) => p.id !== id);
    const nextShortcut =
      config.disguiseShortcut.defaultPersonaId === id
        ? { ...config.disguiseShortcut, defaultPersonaId: remaining[0].id }
        : config.disguiseShortcut;
    const next = {
      ...config,
      personas: remaining,
      disguiseShortcut: nextShortcut,
    };
    onChange(next);
    void onSave(next);
  };

  const handleSave = async () => {
    await onSave(config);
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2200);
  };

  return (
    <div className="space-y-5 pb-4">
      {/* Large Serif Header + New Pill */}
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[32px] leading-tight tracking-tight text-[#F4EEE3]">
            Callers
          </h1>
          <p className="mt-0.5 text-[12px] text-[#6F685E]">
            Tap any caller to customize voice &amp; script
          </p>
        </div>
        <button
          type="button"
          onClick={addPersona}
          className="inline-flex items-center gap-1 rounded-full border border-[#E9A23B]/35 bg-[#E9A23B]/[0.13] px-3.5 py-2 text-[13px] font-bold text-[#E9A23B] transition hover:bg-[#E9A23B]/20"
        >
          <Plus className="h-4 w-4" />
          <span>New</span>
        </button>
      </header>

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-full border border-[#E9A23B]/35 bg-[#E9A23B]/[0.13] px-4 py-2.5 text-[12.5px] font-medium text-[#F4EEE3]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#E9A23B]" />
          <span>Callers saved privately on device.</span>
        </div>
      )}

      {/* Clean Caller Rows */}
      <div className="space-y-3">
        {config.personas.map((p) => {
          const open = expandedId === p.id;
          return (
            <div
              key={p.id}
              className="overflow-hidden rounded-[24px] border border-[#F4EEE3]/[0.08] bg-[#151311]"
            >
              <div className="flex items-center gap-3 p-3.5">
                <button
                  type="button"
                  onClick={() => setExpandedId(open ? null : p.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[15px] font-bold text-white"
                    style={{ backgroundColor: resolveAvatarColor(p.avatarBg) }}
                  >
                    {initialsOf(p.displayName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[15.5px] font-semibold text-[#F4EEE3]">
                        {p.displayName || "Unnamed"}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          p.isBailoutPreset
                            ? "bg-[#A9BED1]/[0.14] text-[#A9BED1]"
                            : "bg-[#E9A23B]/[0.14] text-[#E9A23B]"
                        }`}
                      >
                        {p.isBailoutPreset ? "Bailout" : "Safety"}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[12px] text-[#6F685E]">
                      {p.relationLabel} ·{" "}
                      {(p.voiceGender ?? "female") === "male"
                        ? "Male"
                        : "Female"}{" "}
                      · {p.language.split("-")[0].toUpperCase()}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onTestCall(p.id)}
                  className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-[#E9A23B] text-[#1A1206] transition hover:brightness-105"
                  aria-label={`Call ${p.displayName}`}
                >
                  <Phone className="h-[15px] w-[15px] fill-current" />
                </button>
              </div>

              {open && (
                <div className="bg-[#F4EEE3]/[0.02] pb-3.5">
                  <div className="h-px bg-[#F4EEE3]/[0.08]" />
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="text-[13.5px] font-medium text-[#ABA396]">
                      Name
                    </span>
                    <input
                      type="text"
                      value={p.displayName}
                      onChange={(e) =>
                        updatePersona(p.id, { displayName: e.target.value })
                      }
                      placeholder="Papa"
                      className="flex-1 bg-transparent text-right text-[14px] text-[#F4EEE3] placeholder-[#6F685E] focus:outline-none"
                    />
                  </div>
                  <div className="ml-4 h-px bg-[#F4EEE3]/[0.08]" />
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="text-[13.5px] font-medium text-[#ABA396]">
                      Relation
                    </span>
                    <input
                      type="text"
                      value={p.relationLabel}
                      onChange={(e) =>
                        updatePersona(p.id, { relationLabel: e.target.value })
                      }
                      placeholder="Dad"
                      className="flex-1 bg-transparent text-right text-[14px] text-[#F4EEE3] placeholder-[#6F685E] focus:outline-none"
                    />
                  </div>
                  <div className="ml-4 h-px bg-[#F4EEE3]/[0.08]" />
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="text-[13.5px] font-medium text-[#ABA396]">
                      Caller ID
                    </span>
                    <input
                      type="text"
                      value={p.phoneDisplay}
                      onChange={(e) =>
                        updatePersona(p.id, { phoneDisplay: e.target.value })
                      }
                      placeholder="+91 98204 ••118"
                      className="flex-1 bg-transparent text-right text-[14px] text-[#F4EEE3] placeholder-[#6F685E] focus:outline-none"
                    />
                  </div>
                  <div className="ml-4 h-px bg-[#F4EEE3]/[0.08]" />

                  <div className="space-y-1.5 px-4 py-3">
                    <span className="block text-[13.5px] font-medium text-[#ABA396]">
                      Opening Greeting
                    </span>
                    <input
                      type="text"
                      value={p.openingLine}
                      onChange={(e) =>
                        updatePersona(p.id, { openingLine: e.target.value })
                      }
                      placeholder="Hello beta? Kahan pahunche?"
                      className="w-full rounded-[12px] border border-[#F4EEE3]/[0.08] bg-[#F4EEE3]/[0.04] px-3 py-2 text-[13.5px] text-[#F4EEE3] placeholder-[#6F685E] focus:border-[#E9A23B]/40 focus:outline-none"
                    />
                  </div>

                  {/* Male / Female Voice Pills */}
                  <div className="mt-1 grid grid-cols-2 gap-2 px-4">
                    {(["female", "male"] as VoiceGender[]).map((g) => {
                      const active = (p.voiceGender ?? "female") === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() =>
                            updatePersona(p.id, { voiceGender: g }, true)
                          }
                          className={`rounded-full border py-2 text-[12px] transition ${
                            active
                              ? "border-[#E9A23B]/35 bg-[#E9A23B]/[0.13] font-bold text-[#E9A23B]"
                              : "border-[#F4EEE3]/[0.08] bg-[#F4EEE3]/[0.04] font-medium text-[#ABA396]"
                          }`}
                        >
                          {g === "male" ? "Male Voice" : "Female Voice"}
                        </button>
                      );
                    })}
                  </div>

                  {/* Horizontal Native Language Pills */}
                  <div className="mt-2.5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
                    {LANGUAGE_OPTIONS.map((l) => {
                      const active = p.language === l.code;
                      return (
                        <button
                          key={l.code}
                          type="button"
                          onClick={() => updatePersonaLanguage(p, l.code)}
                          className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] transition ${
                            active
                              ? "border-[#E9A23B]/35 bg-[#E9A23B]/[0.13] font-bold text-[#E9A23B]"
                              : "border-[#F4EEE3]/[0.08] bg-[#F4EEE3]/[0.04] font-medium text-[#ABA396]"
                          }`}
                        >
                          {l.nativeLabel}
                        </button>
                      );
                    })}
                  </div>

                  {/* Social Bailout Preset Switch */}
                  <div className="mt-3 flex items-center justify-between px-4">
                    <span className="text-[13.5px] font-medium text-[#ABA396]">
                      Social Bailout preset (no GPS)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updatePersona(
                          p.id,
                          { isBailoutPreset: !p.isBailoutPreset },
                          true,
                        )
                      }
                      className={`h-7 w-12 shrink-0 rounded-full p-0.5 transition ${
                        p.isBailoutPreset ? "bg-[#A9BED1]" : "bg-[#2A2622]"
                      }`}
                      aria-label="Toggle Social Bailout preset"
                    >
                      <span
                        className={`block h-6 w-6 rounded-full bg-white shadow transition ${
                          p.isBailoutPreset ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  {config.personas.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePersona(p.id)}
                      className="mt-3 flex w-full items-center justify-center gap-1.5 py-1.5 text-[12.5px] font-semibold text-[#E07A7A] hover:opacity-80"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove Caller</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => void handleSave()}
        disabled={isSaving}
        className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#E9A23B] text-[15px] font-bold text-[#1A1206] transition hover:brightness-105"
      >
        <Check className="h-[18px] w-[18px]" />
        <span>{isSaving ? "Saving..." : "Save Callers On Device"}</span>
      </button>
    </div>
  );
}
