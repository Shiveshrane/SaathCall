import crypto from "crypto";
import type { SosSessionState, StorageBackend } from "@/lib/types";

const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours while active
const SAFE_ENDED_TTL_SECONDS = 60 * 10; // Auto-delete 10 min after Safe-End

interface MemoryStoreEntry {
  value: string;
  expiresAt: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __saathCallStore: Map<string, MemoryStoreEntry> | undefined;
}

function getMemoryStore(): Map<string, MemoryStoreEntry> {
  if (!globalThis.__saathCallStore) {
    globalThis.__saathCallStore = new Map<string, MemoryStoreEntry>();
  }
  return globalThis.__saathCallStore;
}

function getRedisUrl(): string | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  return url ? url.replace(/\/+$/, "") : null;
}

function getRedisToken(): string | null {
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  return token || null;
}

export function isRedisConfigured(): boolean {
  return Boolean(getRedisUrl() && getRedisToken());
}

export function getActiveStorageBackend(): StorageBackend {
  return isRedisConfigured() ? "upstash-redis" : "local-memory";
}

export function normalizeCircleCode(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned.slice(0, 40) || "ananya-9482";
}

async function redisCommand(args: Array<string | number>): Promise<unknown> {
  const url = getRedisUrl();
  const token = getRedisToken();
  if (!url || !token) {
    throw new Error("Upstash Redis env vars are not configured");
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Upstash Redis error: HTTP ${res.status}`);
  }

  const data = (await res.json()) as { result?: unknown; error?: string };
  if (data.error) {
    throw new Error(`Upstash Redis command error: ${data.error}`);
  }
  return data.result;
}

function memoryGet(key: string): string | null {
  const store = getMemoryStore();
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

function memorySet(key: string, value: string, ttlSeconds: number): void {
  const store = getMemoryStore();
  store.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

async function getRaw(key: string): Promise<{ value: string | null; storage: StorageBackend }> {
  if (isRedisConfigured()) {
    try {
      const result = await redisCommand(["GET", key]);
      return {
        value: typeof result === "string" ? result : null,
        storage: "upstash-redis",
      };
    } catch (err) {
      console.warn("[store] Falling back to local memory on GET:", err);
    }
  }
  return {
    value: memoryGet(key),
    storage: "local-memory",
  };
}

async function setRaw(
  key: string,
  value: string,
  ttlSeconds: number,
): Promise<StorageBackend> {
  if (isRedisConfigured()) {
    try {
      await redisCommand(["SET", key, value, "EX", ttlSeconds]);
      return "upstash-redis";
    } catch (err) {
      console.warn("[store] Falling back to local memory on SET:", err);
    }
  }
  memorySet(key, value, ttlSeconds);
  return "local-memory";
}

async function deleteRaw(key: string): Promise<StorageBackend> {
  if (isRedisConfigured()) {
    try {
      await redisCommand(["DEL", key]);
      return "upstash-redis";
    } catch (err) {
      console.warn("[store] Falling back to local memory on DEL:", err);
    }
  }
  getMemoryStore().delete(key);
  return "local-memory";
}

function sosKey(code: string): string {
  return `saathcall:sos:${normalizeCircleCode(code)}`;
}

/**
 * Ephemeral live SOS tracking relay only.
 * Personal family contacts, phone numbers, catchphrase, and Safe-End PIN
 * are NEVER stored here — they stay strictly on-device in lib/localDb.ts.
 */
export async function getSosSession(
  code: string,
): Promise<{ session: SosSessionState | null; storage: StorageBackend }> {
  const { value, storage } = await getRaw(sosKey(code));
  if (!value) return { session: null, storage };
  try {
    return { session: JSON.parse(value) as SosSessionState, storage };
  } catch {
    return { session: null, storage };
  }
}

export async function saveSosSession(
  session: SosSessionState,
): Promise<{ session: SosSessionState; storage: StorageBackend }> {
  const normalized: SosSessionState = {
    ...session,
    circleCode: normalizeCircleCode(session.circleCode),
    updatedAt: new Date().toISOString(),
  };
  const ttl =
    normalized.status === "SAFE_ENDED"
      ? SAFE_ENDED_TTL_SECONDS
      : SESSION_TTL_SECONDS;
  const storage = await setRaw(
    sosKey(normalized.circleCode),
    JSON.stringify(normalized),
    ttl,
  );
  return { session: normalized, storage };
}

export async function deleteSosSession(
  code: string,
): Promise<{ storage: StorageBackend }> {
  const storage = await deleteRaw(sosKey(code));
  return { storage };
}

function waHashKey(phoneHash: string): string {
  return `saathcall:wahash:${phoneHash}`;
}

export function hashWhatsAppAddress(address: string): string {
  const clean = address.trim().toLowerCase().replace(/\s+/g, "");
  return crypto.createHash("sha256").update(clean).digest("hex").slice(0, 32);
}

/**
 * Maps a one-way SHA-256 hash of a notified WhatsApp number to the active circleCode
 * so a family member can reply "SAFE" without typing a code — zero raw phone numbers stored.
 */
export async function saveWhatsAppReplyTarget(
  phoneHash: string,
  circleCode: string,
): Promise<void> {
  await setRaw(waHashKey(phoneHash), normalizeCircleCode(circleCode), SESSION_TTL_SECONDS);
}

export async function getWhatsAppReplyTarget(
  phoneHash: string,
): Promise<string | null> {
  const { value } = await getRaw(waHashKey(phoneHash));
  return value ? normalizeCircleCode(value) : null;
}

export async function deleteWhatsAppReplyTarget(phoneHash: string): Promise<void> {
  await deleteRaw(waHashKey(phoneHash));
}
