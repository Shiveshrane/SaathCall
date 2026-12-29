import * as SecureStore from "expo-secure-store";
import * as SQLite from "expo-sqlite";
import {
  DEFAULT_CATCHPHRASES,
  DEFAULT_PERSONAS,
  createDefaultMobileConfig,
} from "../constants/defaults";
import type {
  FamilyContact,
  MobileAppConfig,
  PersonaConfig,
  VoiceIncidentReport,
} from "../types";

const DB_NAME = "saathcall_mobile.db";
const SECURE_PIN_KEY = "saathcall_safe_end_pin";
const SECURE_PHRASES_KEY = "saathcall_catchphrases";
const KV_PROFILE_KEY = "profile_v1";
const KV_ACTIVE_TRIP_KEY = "active_trip_state";

let dbInstance: SQLite.SQLiteDatabase | null = null;

function getDb(): SQLite.SQLiteDatabase {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabaseSync(DB_NAME);
    dbInstance.execSync(`
      CREATE TABLE IF NOT EXISTS kv_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS contacts (
        id TEXT PRIMARY KEY,
        json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS personas (
        id TEXT PRIMARY KEY,
        json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS incidents (
        id TEXT PRIMARY KEY,
        json TEXT NOT NULL
      );
    `);
  }
  return dbInstance;
}

async function readSecureString(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeSecureString(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Graceful fallback inside environments without Keychain/Keystore
  }
}

function sanitizeCatchphrases(raw: unknown): string[] {
  const out: string[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string" && item.trim()) {
        out.push(item.trim().slice(0, 120));
      }
    }
  }
  for (const fallback of DEFAULT_CATCHPHRASES) {
    if (out.length >= 2) break;
    if (!out.includes(fallback)) out.push(fallback);
  }
  return out;
}

const UNSAFE_OVERHEAR_RE =
  /live location|cab number|cab track|live pin|cab details|cab plate|track kar/i;

const LEGACY_AVATAR_MAP: Record<string, string> = {
  "#334155": "#7A5C3E",
  "#3f3f46": "#5E6B52",
  "#44403c": "#8A4F3D",
  "#065f46": "#8C6A2F",
  "#075985": "#4F5D6B",
  "#3730a3": "#6B5876",
};

function sanitizePersonas(raw: PersonaConfig[]): PersonaConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_PERSONAS.map((p) => ({ ...p }));
  }
  return raw
    .filter((p) => p && typeof p.displayName === "string" && p.displayName.trim())
    .map((p, idx) => {
      const preset = DEFAULT_PERSONAS.find((d) => d.id === p.id);
      const safeLine =
        !p.covertReassuranceLine || UNSAFE_OVERHEAR_RE.test(p.covertReassuranceLine)
          ? preset?.covertReassuranceLine ||
            "Haan beta, koi baat nahi, aaram se aao. Main bahar gate par hi khada hoon, phone mat rakhna."
          : p.covertReassuranceLine;
      return {
        ...p,
        id: p.id || `persona-${idx + 1}`,
        displayName: p.displayName.trim().slice(0, 32),
        relationLabel: (p.relationLabel || "Family").trim().slice(0, 24),
        phoneDisplay: (p.phoneDisplay || "+91 98200 ••000").trim().slice(0, 24),
        covertReassuranceLine: safeLine,
        avatarBg:
          LEGACY_AVATAR_MAP[(p.avatarBg || "").toLowerCase()] ||
          p.avatarBg ||
          "#7A5C3E",
      };
    });
}

export async function loadDeviceConfig(): Promise<MobileAppConfig> {
  const defaults = createDefaultMobileConfig();
  try {
    const db = getDb();

    const profileRow = db.getFirstSync<{ value: string }>(
      "SELECT value FROM kv_settings WHERE key = ?",
      [KV_PROFILE_KEY],
    );
    const contactRows = db.getAllSync<{ json: string }>(
      "SELECT json FROM contacts",
    );
    const personaRows = db.getAllSync<{ json: string }>(
      "SELECT json FROM personas",
    );

    const securePin = await readSecureString(SECURE_PIN_KEY);
    const securePhrasesRaw = await readSecureString(SECURE_PHRASES_KEY);

    if (!profileRow) {
      await saveDeviceConfig(defaults);
      return defaults;
    }

    const profile = JSON.parse(profileRow.value) as Partial<MobileAppConfig>;
    const contacts = contactRows
      .map((r) => {
        try {
          return JSON.parse(r.json) as FamilyContact;
        } catch {
          return null;
        }
      })
      .filter((c): c is FamilyContact => c !== null);

    const personasRaw = personaRows
      .map((r) => {
        try {
          return JSON.parse(r.json) as PersonaConfig;
        } catch {
          return null;
        }
      })
      .filter((p): p is PersonaConfig => p !== null);

    const personas = sanitizePersonas(personasRaw);

    let catchphrases = DEFAULT_CATCHPHRASES;
    if (securePhrasesRaw) {
      try {
        catchphrases = sanitizeCatchphrases(JSON.parse(securePhrasesRaw));
      } catch {
        catchphrases = [...DEFAULT_CATCHPHRASES];
      }
    }

    const pin =
      securePin && /^\d{4}$/.test(securePin.trim())
        ? securePin.trim()
        : defaults.safeEndPin;

    const defaultPersonaId = personas.some(
      (p) => p.id === profile.defaultPersonaId,
    )
      ? (profile.defaultPersonaId as string)
      : personas[0].id;

    return {
      ...defaults,
      ...profile,
      mockMode: false,
      catchphrases,
      safeEndPin: pin,
      contacts: contacts.length > 0 ? contacts : defaults.contacts,
      personas,
      defaultPersonaId,
    };
  } catch {
    return defaults;
  }
}

export async function saveDeviceConfig(
  raw: MobileAppConfig,
): Promise<MobileAppConfig> {
  const defaults = createDefaultMobileConfig();
  const personas = sanitizePersonas(raw.personas);
  const catchphrases = sanitizeCatchphrases(raw.catchphrases);
  const safeEndPin = /^\d{4}$/.test((raw.safeEndPin || "").trim())
    ? raw.safeEndPin.trim()
    : defaults.safeEndPin;

  const config: MobileAppConfig = {
    ...raw,
    mockMode: false,
    riderName: (raw.riderName || "").trim() || defaults.riderName,
    riderPhone: (raw.riderPhone || "").trim(),
    catchphrases,
    safeEndPin,
    personas,
    defaultPersonaId: personas.some((p) => p.id === raw.defaultPersonaId)
      ? raw.defaultPersonaId
      : personas[0].id,
    updatedAt: new Date().toISOString(),
  };

  // Store PIN & secret catchphrases in hardware-backed SecureStore
  await Promise.all([
    writeSecureString(SECURE_PIN_KEY, config.safeEndPin),
    writeSecureString(SECURE_PHRASES_KEY, JSON.stringify(config.catchphrases)),
  ]);

  try {
    const db = getDb();
    const {
      contacts,
      personas: personasList,
      safeEndPin: _pin,
      catchphrases: _phrases,
      ...profileOnly
    } = config;
    void _pin;
    void _phrases;

    db.withTransactionSync(() => {
      db.runSync(
        "INSERT OR REPLACE INTO kv_settings (key, value) VALUES (?, ?)",
        [KV_PROFILE_KEY, JSON.stringify(profileOnly)],
      );
      db.runSync("DELETE FROM contacts");
      for (const c of contacts) {
        db.runSync("INSERT INTO contacts (id, json) VALUES (?, ?)", [
          c.id,
          JSON.stringify(c),
        ]);
      }
      db.runSync("DELETE FROM personas");
      for (const p of personasList) {
        db.runSync("INSERT INTO personas (id, json) VALUES (?, ?)", [
          p.id,
          JSON.stringify(p),
        ]);
      }
    });
  } catch {
    // ignore SQLite write failure gracefully
  }

  return config;
}

export interface PersistedActiveTrip {
  tripCode: string;
  riderName: string;
  activePersona: string;
  startedAt: string;
  lastLat?: number;
  lastLng?: number;
  lastTimestamp?: number;
  stoppedSince?: number | null;
}

export function saveActiveTripState(trip: PersistedActiveTrip | null): void {
  try {
    const db = getDb();
    if (!trip) {
      db.runSync("DELETE FROM kv_settings WHERE key = ?", [KV_ACTIVE_TRIP_KEY]);
      return;
    }
    db.runSync(
      "INSERT OR REPLACE INTO kv_settings (key, value) VALUES (?, ?)",
      [KV_ACTIVE_TRIP_KEY, JSON.stringify(trip)],
    );
  } catch {
    // ignore
  }
}

export function loadActiveTripState(): PersistedActiveTrip | null {
  try {
    const db = getDb();
    const row = db.getFirstSync<{ value: string }>(
      "SELECT value FROM kv_settings WHERE key = ?",
      [KV_ACTIVE_TRIP_KEY],
    );
    if (!row?.value) return null;
    return JSON.parse(row.value) as PersistedActiveTrip;
  } catch {
    return null;
  }
}

export function loadIncidentReports(): VoiceIncidentReport[] {
  try {
    const db = getDb();
    const rows = db.getAllSync<{ json: string }>("SELECT json FROM incidents");
    return rows
      .map((r) => {
        try {
          return JSON.parse(r.json) as VoiceIncidentReport;
        } catch {
          return null;
        }
      })
      .filter((r): r is VoiceIncidentReport => r !== null)
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  } catch {
    return [];
  }
}

export function saveIncidentReport(
  report: VoiceIncidentReport,
): VoiceIncidentReport[] {
  try {
    const db = getDb();
    db.runSync("INSERT OR REPLACE INTO incidents (id, json) VALUES (?, ?)", [
      report.id,
      JSON.stringify(report),
    ]);
  } catch {
    // ignore
  }
  return loadIncidentReports();
}

export function deleteIncidentReport(id: string): VoiceIncidentReport[] {
  try {
    const db = getDb();
    db.runSync("DELETE FROM incidents WHERE id = ?", [id]);
  } catch {
    // ignore
  }
  return loadIncidentReports();
}

export function isOnboardingComplete(config?: MobileAppConfig): boolean {
  try {
    const db = getDb();
    const row = db.getFirstSync<{ value: string }>(
      "SELECT value FROM kv_settings WHERE key = 'onboarding_done'",
    );
    if (row?.value === "1") return true;
    // Existing users who already configured a Telegram Chat ID skip onboarding automatically
    if (
      config &&
      config.contacts.some((c) => Boolean(c.telegramChatId?.trim()))
    ) {
      db.runSync(
        "INSERT OR REPLACE INTO kv_settings (key, value) VALUES ('onboarding_done', '1')",
      );
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function markOnboardingComplete(): void {
  try {
    const db = getDb();
    db.runSync(
      "INSERT OR REPLACE INTO kv_settings (key, value) VALUES ('onboarding_done', '1')",
    );
  } catch {
    // ignore
  }
}
