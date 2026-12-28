"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  PhoneCall,
  Plus,
  Save,
  Trash2,
  UserRound,
} from "lucide-react";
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

export default function PersonaManager({
  config,
  onChange,
  onSave,
  onTestCall,
  isSaving,
}: PersonaManagerProps) {
  const [expandedId, setExpandedId] = useState<string | null>(
    config.personas[0]?.id ?? null,
  );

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
    const newPersona: PersonaConfig = {
      id: newId,
      displayName: "Bhaiya",
      relationLabel: "Brother",
      phoneDisplay: "+91 98201 ••512",
      avatarBg: "bg-[#4F5D6B]",
      language: config.preferredLanguage,
      voiceGender: "male",
      openingLine:
        DEFAULT_OPENING_BY_LANG[config.preferredLanguage] ||
        "Hello? Kahan tak pahunche?",
      covertReassuranceLine:
        "Haan, koi baat nahi, main bahar gate par hi khada hoon. Line pe reh jab tak tu andar nahi aati.",
    };
    const next = { ...config, personas: [...config.personas, newPersona] };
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
    onChange({
      ...config,
      personas: remaining,
      disguiseShortcut: nextShortcut,
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#F4EEE3]/[0.08] bg-[#151311] p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#F4EEE3]">
              Decoy Call Personas ({config.personas.length})
            </h2>
            <p className="text-[11px] text-[#6F685E]">
              Customize Mom, Dad, Didi or add anyone you want calling you.
            </p>
          </div>
          <button
            type="button"
            onClick={addPersona}
            className="inline-flex items-center gap-1 rounded-xl bg-[#E9A23B]/15 px-3 py-1.5 text-xs font-semibold text-[#E9A23B] transition hover:bg-[#E9A23B]/25"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Persona
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          {config.personas.map((persona) => {
            const isOpen = expandedId === persona.id;
            return (
              <div
                key={persona.id}
                className="overflow-hidden rounded-2xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18]/70"
              >
                <div className="flex items-center justify-between gap-2 p-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : persona.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${persona.avatarBg} text-white`}
                    >
                      <UserRound className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#F4EEE3]">
                        {persona.displayName || "Unnamed Persona"}
                      </p>
                      <p className="truncate text-[11px] text-[#ABA396]">
                        {persona.relationLabel} • {persona.phoneDisplay}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onTestCall(persona.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#E9A23B] text-[#1A1206] px-2.5 py-1.5 text-[11px] font-semibold  hover:brightness-105"
                    >
                      <PhoneCall className="h-3 w-3" />
                      Test
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : persona.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#ABA396] hover:bg-[#2A2622]"
                      aria-label="Toggle persona editor"
                    >
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="space-y-3 border-t border-[#F4EEE3]/[0.08]/80 bg-black/25 p-3.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block">
                        <span className="text-[11px] text-[#ABA396]">Caller Name</span>
                        <input
                          type="text"
                          value={persona.displayName}
                          onChange={(e) =>
                            updatePersona(persona.id, { displayName: e.target.value })
                          }
                          placeholder="Papa / Mom / Bhaiya"
                          className="mt-1 w-full rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-3 py-1.5 text-xs text-[#F4EEE3] focus:border-emerald-500/60 focus:outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] text-[#ABA396]">Relation</span>
                        <input
                          type="text"
                          value={persona.relationLabel}
                          onChange={(e) =>
                            updatePersona(persona.id, { relationLabel: e.target.value })
                          }
                          placeholder="Father / Friend"
                          className="mt-1 w-full rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-3 py-1.5 text-xs text-[#F4EEE3] focus:border-emerald-500/60 focus:outline-none"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block">
                        <span className="text-[11px] text-[#ABA396]">
                          Number Shown on Call Screen
                        </span>
                        <input
                          type="text"
                          value={persona.phoneDisplay}
                          onChange={(e) =>
                            updatePersona(persona.id, { phoneDisplay: e.target.value })
                          }
                          placeholder="+91 98204 ••118"
                          className="mt-1 w-full rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-3 py-1.5 text-xs text-[#F4EEE3] focus:border-emerald-500/60 focus:outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] text-[#ABA396]">Voice Language</span>
                        <select
                          value={persona.language}
                          onChange={(e) =>
                            updatePersonaLanguage(
                              persona,
                              e.target.value as SupportedLanguage,
                            )
                          }
                          className="mt-1 w-full rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-2.5 py-1.5 text-xs text-[#F4EEE3] focus:border-[#E9A23B]/60 focus:outline-none"
                        >
                          {LANGUAGE_OPTIONS.map((l) => (
                            <option key={l.code} value={l.code}>
                              {l.label} ({l.nativeLabel})
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <span className="text-[11px] text-[#ABA396]">Voice Gender</span>
                        <div className="mt-1 grid grid-cols-2 gap-1.5">
                          {(["female", "male"] as VoiceGender[]).map((g) => (
                            <button
                              key={g}
                              type="button"
                              onClick={() =>
                                updatePersona(persona.id, { voiceGender: g }, true)
                              }
                              className={`rounded-lg border py-1.5 text-[11px] font-medium capitalize transition ${
                                (persona.voiceGender ?? "female") === g
                                  ? "border-[#E9A23B]/60 bg-[#E9A23B]/15 text-[#E9A23B]"
                                  : "border-[#F4EEE3]/[0.08] bg-[#1E1B18] text-[#ABA396] hover:text-[#F4EEE3]"
                              }`}
                            >
                              {g}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="text-[11px] text-[#ABA396]">Avatar Color</span>
                        <div className="mt-2 flex items-center gap-2">
                          {AVATAR_COLORS.map((c) => (
                            <button
                              key={c.value}
                              type="button"
                              onClick={() =>
                                updatePersona(persona.id, { avatarBg: c.value }, true)
                              }
                              className={`h-5 w-5 rounded-full ${c.value} ring-offset-2 ring-offset-[#151311] transition ${
                                persona.avatarBg === c.value ? "ring-2 ring-[#E9A23B]" : ""
                              }`}
                              title={c.label}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <label className="flex items-center justify-between rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-3 py-2 text-xs text-[#D6CEC0]">
                      <span>Social Bailout preset (AI only, no GPS)</span>
                      <input
                        type="checkbox"
                        checked={Boolean(persona.isBailoutPreset)}
                        onChange={(e) =>
                          updatePersona(
                            persona.id,
                            { isBailoutPreset: e.target.checked },
                            true,
                          )
                        }
                        className="h-4 w-4 accent-[#A9BED1]"
                      />
                    </label>

                    <label className="block">
                      <span className="text-[11px] text-[#ABA396]">
                        Opening Line (what they say first)
                      </span>
                      <input
                        type="text"
                        value={persona.openingLine}
                        onChange={(e) =>
                          updatePersona(persona.id, { openingLine: e.target.value })
                        }
                        className="mt-1 w-full rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-3 py-1.5 text-xs text-[#F4EEE3] focus:border-emerald-500/60 focus:outline-none"
                      />
                    </label>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => removePersona(persona.id)}
                        disabled={config.personas.length <= 1}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] text-rose-400 hover:bg-rose-500/10 disabled:opacity-30"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove Persona
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() => onSave(config)}
        disabled={isSaving}
        className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#E9A23B] text-[#1A1206] py-3 text-xs font-semibold  transition hover:brightness-105 disabled:opacity-60"
      >
        <Save className="h-4 w-4" />
        {isSaving ? "Saving Personas..." : "Save Personas On Device"}
      </button>
    </div>
  );
}
