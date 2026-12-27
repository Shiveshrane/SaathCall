"use client";

export interface VoiceAgentConfigResponse {
  enabled: boolean;
  orgId?: string;
  workspaceId?: string;
  appId?: string;
  version?: number;
}

type VoiceAgentSdkModule = typeof import("@sarvam/voice-agents-sdk/browser");

let cachedConfigPromise: Promise<VoiceAgentConfigResponse | null> | null = null;
let cachedSdkPromise: Promise<VoiceAgentSdkModule> | null = null;
let proxyWarmed = false;

/**
 * Fetches and caches /api/voice-agent/config (0 Sarvam credits).
 * Calling this on Home / Disguise mount removes ~300-500ms of call-pickup latency.
 */
export function getPreloadedVoiceAgentConfig(): Promise<VoiceAgentConfigResponse | null> {
  if (!cachedConfigPromise) {
    cachedConfigPromise = fetch("/api/voice-agent/config", {
      cache: "no-store",
    })
      .then((res) => (res.ok ? (res.json() as Promise<VoiceAgentConfigResponse>) : null))
      .catch(() => null);
  }
  return cachedConfigPromise;
}

/**
 * Preloads the @sarvam/voice-agents-sdk/browser JS chunk in the background (0 credits).
 * Removes ~400-800ms of dynamic import + parse delay when the call connects.
 */
export function getPreloadedVoiceAgentSdk(): Promise<VoiceAgentSdkModule> {
  if (!cachedSdkPromise) {
    cachedSdkPromise = import("@sarvam/voice-agents-sdk/browser");
  }
  return cachedSdkPromise;
}

/**
 * Warms up:
 * 1) /api/voice-agent/config cache
 * 2) @sarvam/voice-agents-sdk/browser chunk
 * 3) Vercel serverless instance for /api/voice-agent/[...path] (?warm=1, zero upstream call / 0 credits)
 */
export function preloadVoiceAgentResources(): void {
  if (typeof window === "undefined") return;
  void getPreloadedVoiceAgentConfig().then((cfg) => {
    if (!cfg?.enabled) return;
    void getPreloadedVoiceAgentSdk().catch(() => {});
    if (!proxyWarmed) {
      proxyWarmed = true;
      fetch("/api/voice-agent/warmup?warm=1", { cache: "no-store" }).catch(() => {});
    }
  });
}
