"use client";

import Link from "next/link";
import {
  AlertCircle,
  Check,
  ExternalLink,
  Save,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { DISGUISE_APP_LIST, DISGUISE_APPS } from "@/lib/mockData";
import type {
  DisguiseAppId,
  DisguiseShortcutConfig,
  DisguiseTriggerTiming,
  RiderCircleConfig,
} from "@/lib/types";

interface FakeAppShortcutBuilderProps {
  config: RiderCircleConfig;
  onChange: (next: RiderCircleConfig) => void;
  onSave: (next: RiderCircleConfig) => Promise<void>;
  isSaving: boolean;
}

export default function FakeAppShortcutBuilder({
  config,
  onChange,
  onSave,
  isSaving,
}: FakeAppShortcutBuilderProps) {
  const shortcut = config.disguiseShortcut;
  const activeMeta = DISGUISE_APPS[shortcut.appId];

  const updateShortcut = (patch: Partial<DisguiseShortcutConfig>) => {
    const next: RiderCircleConfig = {
      ...config,
      disguiseShortcut: { ...shortcut, ...patch },
    };
    onChange(next);
    // Persist immediately so opening the outside shortcut picks up the latest choice
    void onSave(next);
  };

  return (
    <div className="space-y-4">
      {/* Intro Card */}
      <div className="rounded-2xl border border-[#F4EEE3]/[0.08] bg-[#151311] p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#A9BED1]/15 text-[#A9BED1]">
            <Smartphone className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[#F4EEE3]">
              Outside-App Disguised Shortcut
            </h2>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#ABA396]">
              Install an innocent-looking app (like{" "}
              <span className="text-[#F4EEE3]">Calculator</span>,{" "}
              <span className="text-[#F4EEE3]">Quick Notes</span>, or{" "}
              <span className="text-[#F4EEE3]">Daily Journal</span>) directly onto your
              phone&apos;s home screen / app menu — completely outside SaathCall.
            </p>
          </div>
        </div>

        {/* App Picker Grid */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {DISGUISE_APP_LIST.map((app) => {
            const selected = shortcut.appId === app.id;
            return (
              <button
                key={app.id}
                type="button"
                onClick={() => updateShortcut({ appId: app.id as DisguiseAppId })}
                className={`relative flex flex-col items-center rounded-2xl border p-3 text-center transition ${
                  selected
                    ? "border-emerald-500/60 bg-[#E9A23B]/12"
                    : "border-[#F4EEE3]/[0.08] bg-[#1E1B18]/70 hover:border-[#F4EEE3]/15"
                }`}
              >
                {selected && (
                  <span className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-zinc-950">
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={app.iconPath}
                  alt={app.appName}
                  className="h-12 w-12 rounded-2xl shadow-md"
                />
                <p className="mt-2 text-xs font-semibold text-[#F4EEE3]">
                  {app.shortName}
                </p>
                <p className="mt-0.5 text-[10px] text-[#6F685E]">App Menu Icon</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Fail-to-Open Toggle & Behavior */}
      <div className="space-y-3 rounded-2xl border border-[#F4EEE3]/[0.08] bg-[#151311] p-4">
        <button
          type="button"
          onClick={() =>
            updateShortcut({ failToOpenEnabled: !shortcut.failToOpenEnabled })
          }
          className="flex w-full items-start justify-between gap-3 text-left"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E9A23B]" />
            <div>
              <p className="text-sm font-semibold text-[#F4EEE3]">
                Fail-to-Open Retry Confirmation
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#ABA396]">
                {shortcut.failToOpenEnabled
                  ? `Opening ${activeMeta.appName} shows a realistic "Failed to open" dialog with Cancel & Retry. Tapping Retry again acts as your silent confirmation to start the decoy call.`
                  : `Opening ${activeMeta.appName} launches a working fake app. ${activeMeta.workingTriggerHint}.`}
              </p>
            </div>
          </div>

          <span
            className={`mt-1 h-6 w-11 shrink-0 rounded-full p-0.5 transition ${
              shortcut.failToOpenEnabled ? "bg-emerald-500" : "bg-zinc-700"
            }`}
          >
            <span
              className={`block h-5 w-5 rounded-full bg-white transition ${
                shortcut.failToOpenEnabled ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </span>
        </button>

        {/* Caller & Timing */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <label className="block">
            <span className="text-[11px] font-medium text-[#ABA396]">
              Who Calls You
            </span>
            <select
              value={shortcut.defaultPersonaId}
              onChange={(e) =>
                updateShortcut({ defaultPersonaId: e.target.value })
              }
              className="mt-1 w-full rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-3 py-2 text-xs text-[#F4EEE3] focus:border-emerald-500/60 focus:outline-none"
            >
              {config.personas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayName} ({p.relationLabel})
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] font-medium text-[#ABA396]">
              When Triggered
            </span>
            <select
              value={shortcut.triggerTiming}
              onChange={(e) =>
                updateShortcut({
                  triggerTiming: e.target.value as DisguiseTriggerTiming,
                })
              }
              className="mt-1 w-full rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] px-3 py-2 text-xs text-[#F4EEE3] focus:border-emerald-500/60 focus:outline-none"
            >
              <option value="random_1_10s">Ring in 1–10s (Random)</option>
              <option value="instant">Start Call Instantly</option>
            </select>
          </label>
        </div>

        {/* Visual Mini Preview */}
        <div className="rounded-xl border border-[#F4EEE3]/[0.08] bg-[#1E1B18] p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#E9A23B]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>How your phone menu shortcut works</span>
          </div>
          <ol className="mt-2 space-y-1 text-[11px] text-[#ABA396]">
            <li>
              1. Open <code className="text-[#F4EEE3]">{activeMeta.routePath}</code> in
              Android Chrome &amp; tap <strong className="text-[#F4EEE3]">Add to Home screen</strong>.
            </li>
            <li>
              2. Your phone now shows an icon named{" "}
              <strong className="text-[#F4EEE3]">{activeMeta.appName}</strong> completely
              separate from SaathCall.
            </li>
            <li>
              3.{" "}
              {shortcut.failToOpenEnabled
                ? `Tap ${activeMeta.appName} → fails to open → tap Retry → fails again → tap Retry to confirm decoy call.`
                : activeMeta.workingTriggerHint}
            </li>
          </ol>
        </div>

        <div className="flex gap-2 pt-1">
          <Link
            href={activeMeta.routePath}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E9A23B] text-[#1A1206] px-4 py-2.5 text-xs font-semibold  transition hover:brightness-105"
          >
            Open &amp; Test {activeMeta.appName}
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => onSave(config)}
            disabled={isSaving}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#F4EEE3]/15 bg-[#1E1B18] px-3.5 py-2.5 text-xs font-medium text-[#F4EEE3] hover:bg-[#2A2622]"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
