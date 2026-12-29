"use client";

import {
  DEFAULT_CATCHPHRASES,
  DEFAULT_PERSONAS,
  createDefaultCircleConfig,
} from "@/lib/mockData";
import type {
  DisguiseAppId,
  FamilyContact,
  PersonaConfig,
  RiderCircleConfig,
  VoiceIncidentReport,
} from "@/lib/types";

const DB_NAME = "saathcall_device_db";
const DB_VERSION = 3;
const PROFILE_STORE = "profile";
const CONTACTS_STORE = "contacts";
const PERSONAS_STORE = "personas";
const INCIDENTS_STORE = "incidents";
const PROFILE_KEY = "primary";
const LEGACY_LOCALSTORAGE_KEY = "saathcall:circle:v1";
const INCIDENTS_LOCALSTORAGE_KEY = "saathcall:incidents:v1";

export type LocalDbBackend = "indexeddb" | "localstorage";

type StoredProfile = Omit<RiderCircleConfig, "contacts" | "personas"> & {
  /** Legacy v1 field kept only for seamless migration */
  catchphrase?: string;
};

const VALID_APPS: DisguiseAppId[] = ["calculator", "notes", "journal"];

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
      if (!db.objectStoreNames.contains(PERSONAS_STORE)) {
        db.createObjectStore(PERSONAS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(INCIDENTS_STORE)) {
        db.createObjectStore(INCIDENTS_STORE, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
  });
}

function normalizeCatchphrases(
  list: unknown,
  legacySingle?: unknown,
): string[] {
  const items: string[] = [];
  if (Array.isArray(list)) {
    for (const entry of list) {
      if (typeof entry === "string" && entry.trim()) {
        items.push(entry.trim().slice(0, 120));
      }
    }
  } else if (typeof legacySingle === "string" && legacySingle.trim()) {
    items.push(legacySingle.trim().slice(0, 120));
  }

  for (const fallback of DEFAULT_CATCHPHRASES) {
    if (items.length >= 2) break;
    if (!items.includes(fallback)) items.push(fallback);
  }
  return items;
}

const SAFE_NATURAL_REASSURANCE =
  "Haan beta, koi baat nahi, aaram se aao. Main aur bhaiya bahar gate par hi khade hain, phone mat rakhna.";

const UNSAFE_OVERHEAR_RE =
  /live location|cab number|cab track|live pin|cab details|cab plate|track kar/i;

function sanitizeReassuranceLine(
  raw: string | undefined,
  personaId: string | undefined,
): string {
  const trimmed = (raw || "").trim();
  const preset = DEFAULT_PERSONAS.find((p) => p.id === personaId);
  if (!trimmed || UNSAFE_OVERHEAR_RE.test(trimmed)) {
    return preset?.covertReassuranceLine ?? SAFE_NATURAL_REASSURANCE;
  }
  return trimmed;
}

const LEGACY_WEB_AVATAR_MAP: Record<string, string> = {
  "bg-slate-700": "bg-[#7A5C3E]",
  "bg-zinc-700": "bg-[#5E6B52]",
  "bg-stone-700": "bg-[#8A4F3D]",
  "bg-emerald-800": "bg-[#8C6A2F]",
  "bg-sky-800": "bg-[#4F5D6B]",
  "bg-indigo-800": "bg-[#6B5876]",
};

function normalizePersonas(list: unknown): PersonaConfig[] {
  if (!Array.isArray(list) || list.length === 0) {
    return DEFAULT_PERSONAS.map((p) => ({ ...p }));
  }
  const cleaned: PersonaConfig[] = [];
  for (let idx = 0; idx < list.length; idx += 1) {
    const obj = (list[idx] ?? {}) as Partial<PersonaConfig>;
    const displayName = (obj.displayName || "").trim();
    if (!displayName) continue;
    const id = obj.id?.trim() || `persona-${idx + 1}`;
    const preset = DEFAULT_PERSONAS.find((d) => d.id === id);
    const rawBg = obj.avatarBg || "bg-[#7A5C3E]";
    cleaned.push({
      id,
      displayName: displayName.slice(0, 32),
      relationLabel: (obj.relationLabel || "Family").trim().slice(0, 24),
      phoneDisplay: (obj.phoneDisplay || "+91 98200 ••000").trim().slice(0, 24),
      avatarBg: LEGACY_WEB_AVATAR_MAP[rawBg] || rawBg,
      language: obj.language || "hi-IN",
      voiceGender:
        obj.voiceGender === "male" || obj.voiceGender === "female"
          ? obj.voiceGender
          : obj.id === "papa" || obj.id === "boss"
            ? "male"
            : "female",
      openingLine:
        (obj.openingLine || "").trim() || `Hello beta?`,
      covertReassuranceLine: sanitizeReassuranceLine(
        obj.covertReassuranceLine,
        id,
      ),
      isBailoutPreset:
        typeof obj.isBailoutPreset === "boolean"
          ? obj.isBailoutPreset
          : Boolean(preset?.isBailoutPreset),
    });
  }

  return cleaned.length > 0 ? cleaned : DEFAULT_PERSONAS.map((p) => ({ ...p }));
}

function sanitizeConfig(
  input: Partial<RiderCircleConfig> & { catchphrase?: string },
): RiderCircleConfig {
  const defaults = createDefaultCircleConfig();
  const personas = normalizePersonas(input.personas);
  const rawShortcut = input.disguiseShortcut ?? defaults.disguiseShortcut;
  const appId = VALID_APPS.includes(rawShortcut.appId)
    ? rawShortcut.appId
    : defaults.disguiseShortcut.appId;
  const defaultPersonaId = personas.some((p) => p.id === rawShortcut.defaultPersonaId)
    ? rawShortcut.defaultPersonaId
    : personas[0].id;

  return {
    ...defaults,
    ...input,
    mockMode: false,
    circleCode: normalizeLocalCode(input.circleCode || defaults.circleCode),
    riderName: (input.riderName || "").trim() || defaults.riderName,
    riderPhone: (input.riderPhone || "").trim(),
    catchphrases: normalizeCatchphrases(input.catchphrases, input.catchphrase),
    safeEndPin: /^\d{4}$/.test((input.safeEndPin || "").trim())
      ? (input.safeEndPin || "").trim()
      : defaults.safeEndPin,
    cabDetails: (input.cabDetails || "").trim(),
    destination: (input.destination || "").trim(),
    contacts: Array.isArray(input.contacts)
      ? input.contacts.map((c, idx) => ({
          id: c.id?.trim() || `contact-${idx + 1}`,
          name: c.name?.trim() || "",
          relation: c.relation?.trim() || "Family",
          whatsappNumber: c.whatsappNumber?.trim() || "",
          telegramChatId: (c.telegramChatId || "").trim(),
          preferredLanguage: c.preferredLanguage || input.preferredLanguage || "hi-IN",
        }))
      : defaults.contacts,
    personas,
    disguiseShortcut: {
      appId,
      failToOpenEnabled:
        rawShortcut.failToOpenEnabled !== undefined
          ? Boolean(rawShortcut.failToOpenEnabled)
          : true,
      defaultPersonaId,
      triggerTiming:
        rawShortcut.triggerTiming === "instant" ? "instant" : "random_1_10s",
    },
    updatedAt: new Date().toISOString(),
  };
}

function readLocalStorageFallback(): RiderCircleConfig | null {
  try {
    const raw = window.localStorage.getItem(LEGACY_LOCALSTORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RiderCircleConfig> & {
      catchphrase?: string;
    };
    return sanitizeConfig(parsed);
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
 * Loads the rider's Safety Circle (contacts, personas, catchphrases, PIN, disguise shortcut)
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
      personas: PersonaConfig[];
    }>((resolve, reject) => {
      const tx = db.transaction(
        [PROFILE_STORE, CONTACTS_STORE, PERSONAS_STORE],
        "readonly",
      );
      const profileReq = tx.objectStore(PROFILE_STORE).get(PROFILE_KEY);
      const contactsReq = tx.objectStore(CONTACTS_STORE).getAll();
      const personasReq = tx.objectStore(PERSONAS_STORE).getAll();

      tx.oncomplete = () => {
        resolve({
          profile: profileReq.result as StoredProfile | undefined,
          contacts: (contactsReq.result as FamilyContact[]) ?? [],
          personas: (personasReq.result as PersonaConfig[]) ?? [],
        });
      };
      tx.onerror = () => reject(tx.error ?? new Error("Failed reading IndexedDB"));
    });
    db.close();

    if (result.profile) {
      const hydrated = sanitizeConfig({
        ...result.profile,
        contacts: result.contacts,
        personas: result.personas.length > 0 ? result.personas : undefined,
      });
      return { config: hydrated, backend: "indexeddb" };
    }

    const seed = sanitizeConfig(readLocalStorageFallback() ?? createDefaultCircleConfig());
    await saveLocalCircleConfig(seed);
    return { config: seed, backend: "indexeddb" };
  } catch {
    const fallback = readLocalStorageFallback() ?? createDefaultCircleConfig();
    return { config: fallback, backend: "localstorage" };
  }
}

/**
 * Persists the rider's Safety Circle strictly on-device in IndexedDB.
 * Never sends contacts, personas, catchphrases, or PIN to any server.
 */
export async function saveLocalCircleConfig(
  rawConfig: RiderCircleConfig,
): Promise<{ config: RiderCircleConfig; backend: LocalDbBackend }> {
  const config = sanitizeConfig(rawConfig);
  writeLocalStorageFallback(config);

  try {
    const db = await openDeviceDb();
    const { contacts, personas, ...profile } = config;

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [PROFILE_STORE, CONTACTS_STORE, PERSONAS_STORE],
        "readwrite",
      );
      tx.objectStore(PROFILE_STORE).put(profile satisfies StoredProfile, PROFILE_KEY);

      const contactsStore = tx.objectStore(CONTACTS_STORE);
      contactsStore.clear();
      for (const contact of contacts) {
        contactsStore.put(contact);
      }

      const personasStore = tx.objectStore(PERSONAS_STORE);
      personasStore.clear();
      for (const persona of personas) {
        personasStore.put(persona);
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

/* ============================================================================
 * On-Device Voice Incident Reports (IndexedDB v3 + localStorage fallback)
 * Strictly stored on the rider's own device — never uploaded to any server DB.
 * ========================================================================== */
function readIncidentsFallback(): VoiceIncidentReport[] {
  try {
    const raw = window.localStorage.getItem(INCIDENTS_LOCALSTORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VoiceIncidentReport[]) : [];
  } catch {
    return [];
  }
}

function writeIncidentsFallback(reports: VoiceIncidentReport[]): void {
  try {
    window.localStorage.setItem(
      INCIDENTS_LOCALSTORAGE_KEY,
      JSON.stringify(reports.slice(0, 30)),
    );
  } catch {
    // ignore quota errors
  }
}

export async function loadLocalIncidentReports(): Promise<VoiceIncidentReport[]> {
  try {
    const db = await openDeviceDb();
    const list = await new Promise<VoiceIncidentReport[]>((resolve, reject) => {
      const tx = db.transaction([INCIDENTS_STORE], "readonly");
      const req = tx.objectStore(INCIDENTS_STORE).getAll();
      tx.oncomplete = () => resolve((req.result as VoiceIncidentReport[]) ?? []);
      tx.onerror = () => reject(tx.error ?? new Error("Failed reading incidents"));
    });
    db.close();
    return list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  } catch {
    return readIncidentsFallback().sort((a, b) =>
      (b.createdAt || "").localeCompare(a.createdAt || ""),
    );
  }
}

export async function saveLocalIncidentReport(
  report: VoiceIncidentReport,
): Promise<VoiceIncidentReport[]> {
  const existing = readIncidentsFallback().filter((r) => r.id !== report.id);
  writeIncidentsFallback([report, ...existing]);

  try {
    const db = await openDeviceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([INCIDENTS_STORE], "readwrite");
      tx.objectStore(INCIDENTS_STORE).put(report);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed saving incident"));
    });
    db.close();
  } catch {
    // localStorage fallback already updated
  }
  return loadLocalIncidentReports();
}

export async function deleteLocalIncidentReport(
  id: string,
): Promise<VoiceIncidentReport[]> {
  const remaining = readIncidentsFallback().filter((r) => r.id !== id);
  writeIncidentsFallback(remaining);

  try {
    const db = await openDeviceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([INCIDENTS_STORE], "readwrite");
      tx.objectStore(INCIDENTS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed deleting incident"));
    });
    db.close();
  } catch {
    // localStorage fallback already updated
  }
  return loadLocalIncidentReports();
}
