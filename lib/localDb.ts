"use client";

import { createDefaultCircleConfig } from "@/lib/mockData";
import type { FamilyContact, RiderCircleConfig } from "@/lib/types";

const DB_NAME = "saathcall_device_db";
const DB_VERSION = 1;
const PROFILE_STORE = "profile";
const CONTACTS_STORE = "contacts";
const PROFILE_KEY = "primary";
const LEGACY_LOCALSTORAGE_KEY = "saathcall:circle:v1";

export type LocalDbBackend = "indexeddb" | "localstorage";

type StoredProfile = Omit<RiderCircleConfig, "contacts">;

function normalizeLocalCode(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned.slice(0, 40) || "ananya-9482";
}

function openDeviceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROFILE_STORE)) {
        db.createObjectStore(PROFILE_STORE);
      }
      if (!db.objectStoreNames.contains(CONTACTS_STORE)) {
        db.createObjectStore(CONTACTS_STORE, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
  });
}

function sanitizeConfig(input: RiderCircleConfig): RiderCircleConfig {
  const defaults = createDefaultCircleConfig();
  return {
    ...defaults,
    ...input,
    circleCode: normalizeLocalCode(input.circleCode || defaults.circleCode),
    riderName: input.riderName.trim() || defaults.riderName,
    riderPhone: (input.riderPhone || "").trim(),
    catchphrase: input.catchphrase.trim() || defaults.catchphrase,
    safeEndPin: /^\d{4}$/.test(input.safeEndPin.trim())
      ? input.safeEndPin.trim()
      : defaults.safeEndPin,
    cabDetails: (input.cabDetails || "").trim(),
    destination: (input.destination || "").trim(),
    contacts: Array.isArray(input.contacts)
      ? input.contacts.map((c, idx) => ({
          id: c.id?.trim() || `contact-${idx + 1}`,
          name: c.name?.trim() || "",
          relation: c.relation?.trim() || "Family",
          whatsappNumber: c.whatsappNumber?.trim() || "",
          preferredLanguage: c.preferredLanguage || input.preferredLanguage || "hi-IN",
        }))
      : defaults.contacts,
    updatedAt: new Date().toISOString(),
  };
}

function readLocalStorageFallback(): RiderCircleConfig | null {
  try {
    const raw = window.localStorage.getItem(LEGACY_LOCALSTORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RiderCircleConfig>;
    const defaults = createDefaultCircleConfig();
    return {
      ...defaults,
      ...parsed,
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : defaults.contacts,
    };
  } catch {
    return null;
  }
}

function writeLocalStorageFallback(config: RiderCircleConfig): void {
  try {
    window.localStorage.setItem(LEGACY_LOCALSTORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

/**
 * Loads the rider's Safety Circle (contacts, phone numbers, catchphrase, PIN)
 * strictly from the mobile device's local IndexedDB database.
 * Never makes any network request.
 */
export async function loadLocalCircleConfig(): Promise<{
  config: RiderCircleConfig;
  backend: LocalDbBackend;
}> {
  try {
    const db = await openDeviceDb();
    const result = await new Promise<{
      profile: StoredProfile | undefined;
      contacts: FamilyContact[];
    }>((resolve, reject) => {
      const tx = db.transaction([PROFILE_STORE, CONTACTS_STORE], "readonly");
      const profileReq = tx.objectStore(PROFILE_STORE).get(PROFILE_KEY);
      const contactsReq = tx.objectStore(CONTACTS_STORE).getAll();

      tx.oncomplete = () => {
        resolve({
          profile: profileReq.result as StoredProfile | undefined,
          contacts: (contactsReq.result as FamilyContact[]) ?? [],
        });
      };
      tx.onerror = () => reject(tx.error ?? new Error("Failed reading IndexedDB"));
    });
    db.close();

    if (result.profile) {
      return {
        config: {
          ...createDefaultCircleConfig(),
          ...result.profile,
          contacts: result.contacts,
        },
        backend: "indexeddb",
      };
    }

    // First run on this device: seed IndexedDB from any existing localStorage or defaults
    const seed = sanitizeConfig(readLocalStorageFallback() ?? createDefaultCircleConfig());
    await saveLocalCircleConfig(seed);
    return { config: seed, backend: "indexeddb" };
  } catch {
    const fallback = readLocalStorageFallback() ?? createDefaultCircleConfig();
    return { config: fallback, backend: "localstorage" };
  }
}

/**
 * Persists the rider's Safety Circle (contacts, phone numbers, catchphrase, PIN)
 * strictly on-device in IndexedDB (installed with the PWA).
 * Never sends personal contacts, catchphrase, or PIN to any server.
 */
export async function saveLocalCircleConfig(
  rawConfig: RiderCircleConfig,
): Promise<{ config: RiderCircleConfig; backend: LocalDbBackend }> {
  const config = sanitizeConfig(rawConfig);
  writeLocalStorageFallback(config);

  try {
    const db = await openDeviceDb();
    const { contacts, ...profile } = config;

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([PROFILE_STORE, CONTACTS_STORE], "readwrite");
      tx.objectStore(PROFILE_STORE).put(profile satisfies StoredProfile, PROFILE_KEY);

      const contactsStore = tx.objectStore(CONTACTS_STORE);
      contactsStore.clear();
      for (const contact of contacts) {
        contactsStore.put(contact);
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed writing IndexedDB"));
    });

    db.close();
    return { config, backend: "indexeddb" };
  } catch {
    return { config, backend: "localstorage" };
  }
}

export async function clearLocalDeviceDb(): Promise<void> {
  try {
    window.localStorage.removeItem(LEGACY_LOCALSTORAGE_KEY);
  } catch {
    // ignore
  }
  try {
    const db = await openDeviceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([PROFILE_STORE, CONTACTS_STORE], "readwrite");
      tx.objectStore(PROFILE_STORE).clear();
      tx.objectStore(CONTACTS_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}
