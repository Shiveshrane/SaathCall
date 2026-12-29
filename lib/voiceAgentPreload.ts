"use client";

export interface VoiceAgentConfigResponse {
  enabled: boolean;
  orgId?: string;
  workspaceId?: string;
  appId?: string;
  maleAppId?: string;
  femaleAppId?: string;
  version?: number;
}

export interface PrefetchedSignedUrl {
  appId: string;
  url: string;
  reference_id: string;
  fetchedAt: number;
}

type VoiceAgentSdkModule = typeof import("@sarvam/voice-agents-sdk/browser");

let cachedConfigPromise: Promise<VoiceAgentConfigResponse | null> | null = null;
let cachedSdkPromise: Promise<VoiceAgentSdkModule> | null = null;
let proxyWarmed = false;

// Single-use prefetched signed WebSocket URL (valid briefly, zero billing until WS connects)
let prefetchedUrlPromise: Promise<PrefetchedSignedUrl | null> | null = null;
let prefetchedUrlData: PrefetchedSignedUrl | null = null;

// Pre-unlocked audio playback context + mic stream acquired inside the user tap gesture
let primedPlaybackCtx: AudioContext | null = null;
let primedMicPromise: Promise<MediaStream | null> | null = null;

const SIGNED_URL_MAX_AGE_MS = 25_000;

export function getPreloadedVoiceAgentConfig(): Promise<VoiceAgentConfigResponse | null> {
  if (!cachedConfigPromise) {
    cachedConfigPromise = fetch("/api/voice-agent/config", {
      cache: "no-store",
    })
      .then((res) =>
        res.ok ? (res.json() as Promise<VoiceAgentConfigResponse>) : null,
      )
      .catch(() => null);
  }
  return cachedConfigPromise;
}

export function getPreloadedVoiceAgentSdk(): Promise<VoiceAgentSdkModule> {
  if (!cachedSdkPromise) {
    cachedSdkPromise = import("@sarvam/voice-agents-sdk/browser");
  }
  return cachedSdkPromise;
}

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

/**
 * Prefetches a single-use signed WebSocket URL (0 credits — Sarvam only bills once
 * a WebSocket actually connects) for the matching male/female agent App ID.
 */
export function prefetchVoiceAgentSignedUrl(
  voiceGender?: "male" | "female",
): void {
  if (typeof window === "undefined") return;
  const desiredGender = voiceGender || "male";

  // If we already have a fresh prefetched URL for a DIFFERENT gender, discard it
  if (prefetchedUrlPromise) return;

  prefetchedUrlPromise = (async () => {
    try {
      const cfg = await getPreloadedVoiceAgentConfig();
      if (!cfg?.enabled || !cfg.orgId || !cfg.workspaceId || !cfg.appId) {
        return null;
      }
      const targetAppId =
        desiredGender === "female"
          ? cfg.femaleAppId || cfg.appId
          : cfg.maleAppId || cfg.appId;

      if (
        prefetchedUrlData &&
        prefetchedUrlData.appId === targetAppId &&
        Date.now() - prefetchedUrlData.fetchedAt < SIGNED_URL_MAX_AGE_MS
      ) {
        return prefetchedUrlData;
      }

      let reqUrl = `/api/voice-agent/orgs/${encodeURIComponent(
        cfg.orgId,
      )}/workspaces/${encodeURIComponent(
        cfg.workspaceId,
      )}/apps/${encodeURIComponent(targetAppId)}/url?interaction_type=call`;
      if (cfg.version !== undefined) {
        reqUrl += `&version=${encodeURIComponent(String(cfg.version))}`;
      }
      const res = await fetch(reqUrl, { method: "GET", cache: "no-store" });
      if (!res.ok) return null;
      const data = (await res.json()) as { url?: string; reference_id?: string };
      if (!data.url || !data.reference_id) return null;
      const item: PrefetchedSignedUrl = {
        appId: targetAppId,
        url: data.url,
        reference_id: data.reference_id,
        fetchedAt: Date.now(),
      };
      prefetchedUrlData = item;
      return item;
    } catch {
      return null;
    } finally {
      prefetchedUrlPromise = null;
    }
  })();
}

/**
 * Consumes a fresh single-use prefetched signed URL ONLY if it matches expectedAppId
 * (prevents a prefetched male URL from ever hijacking a female call or vice versa).
 */
export async function consumePrefetchedSignedUrl(
  expectedAppId?: string,
): Promise<PrefetchedSignedUrl | null> {
  if (prefetchedUrlPromise) {
    await prefetchedUrlPromise.catch(() => null);
  }
  const item = prefetchedUrlData;
  prefetchedUrlData = null;
  if (!item || Date.now() - item.fetchedAt >= SIGNED_URL_MAX_AGE_MS) {
    return null;
  }
  if (expectedAppId && item.appId !== expectedAppId) {
    return null;
  }
  return item;
}

/**
 * MUST be called synchronously inside the Call Now / Accept click handler!
 * 1) Creates & resumes playback AudioContext INSIDE the user gesture (prevents Android
 *    Chrome from suspending & dropping the agent's initial "Hello" audio!)
 * 2) Starts getUserMedia in parallel with the signed URL / WebSocket handshake
 * 3) Kicks off signed URL prefetch immediately for the caller's voiceGender
 */
export function primeCallStartOnGesture(
  mockMode: boolean,
  voiceGender?: "male" | "female",
): void {
  if (typeof window === "undefined" || mockMode) return;

  prefetchVoiceAgentSignedUrl(voiceGender);

  // 1. Unlock AudioContext synchronously inside click gesture
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtx) {
      if (!primedPlaybackCtx || primedPlaybackCtx.state === "closed") {
        primedPlaybackCtx = new AudioCtx();
      }
      if (primedPlaybackCtx.state === "suspended") {
        primedPlaybackCtx.resume().catch(() => {});
      }
    }
  } catch {
    // ignore
  }

  // 2. Start mic acquisition in parallel (skip sampleRate: 16000 constraint that triggers slow Android retries)
  if (!primedMicPromise && navigator.mediaDevices?.getUserMedia) {
    primedMicPromise = navigator.mediaDevices
      .getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      .catch(() =>
        navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null),
      );
  }
}

export function consumePrimedPlaybackContext(): AudioContext | null {
  const ctx = primedPlaybackCtx;
  primedPlaybackCtx = null;
  if (ctx && ctx.state === "closed") return null;
  return ctx;
}

export async function consumePrimedMicStream(): Promise<MediaStream | null> {
  const p = primedMicPromise;
  primedMicPromise = null;
  if (!p) return null;
  return p.catch(() => null);
}
