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
      <div className="rounded-2xl border border-zinc-800/90 bg-zinc-950/85 p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
            <Smartphone className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Outside-App Disguised Shortcut
            </h2>
            <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">
              Install an innocent-looking app (like{" "}
              <span className="text-zinc-200">Calculator</span>,{" "}
              <span className="text-zinc-200">Quick Notes</span>, or{" "}
              <span className="text-zinc-200">Daily Journal</span>) directly onto your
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
                    ? "border-emerald-500/60 bg-emerald-500/10"
                    : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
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
                <p className="mt-2 text-xs font-semibold text-zinc-100">
                  {app.shortName}
                </p>
                <p className="mt-0.5 text-[10px] text-zinc-500">App Menu Icon</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Fail-to-Open Toggle & Behavior */}
      <div className="space-y-3 rounded-2xl border border-zinc-800/90 bg-zinc-950/85 p-4">
        <button
          type="button"
          onClick={() =>
            updateShortcut({ failToOpenEnabled: !shortcut.failToOpenEnabled })
          }
          className="flex w-full items-start justify-between gap-3 text-left"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="text-sm font-semibold text-zinc-100">
                Fail-to-Open Retry Confirmation
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">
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
            <span className="text-[11px] font-medium text-zinc-400">
              Who Calls You
            </span>
            <select
              value={shortcut.defaultPersonaId}
              onChange={(e) =>
                updateShortcut({ defaultPersonaId: e.target.value })
              }
              className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
            >
              {config.personas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayName} ({p.relationLabel})
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] font-medium text-zinc-400">
              When Triggered
            </span>
            <select
              value={shortcut.triggerTiming}
              onChange={(e) =>
                updateShortcut({
                  triggerTiming: e.target.value as DisguiseTriggerTiming,
                })
              }
              className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
            >
              <option value="random_1_10s">Ring in 1–10s (Random)</option>
              <option value="instant">Start Call Instantly</option>
            </select>
          </label>
        </div>

        {/* Visual Mini Preview */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>How your phone menu shortcut works</span>
          </div>
          <ol className="mt-2 space-y-1 text-[11px] text-zinc-400">
            <li>
              1. Open <code className="text-zinc-200">{activeMeta.routePath}</code> in
              Android Chrome &amp; tap <strong className="text-zinc-200">Add to Home screen</strong>.
            </li>
            <li>
              2. Your phone now shows an icon named{" "}
              <strong className="text-zinc-200">{activeMeta.appName}</strong> completely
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
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
          >
            Open &amp; Test {activeMeta.appName}
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => onSave(config)}
            disabled={isSaving}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
