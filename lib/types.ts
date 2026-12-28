export type SupportedLanguage =
  | "hi-IN"
  | "mr-IN"
  | "en-IN"
  | "gu-IN"
  | "bn-IN"
  | "ta-IN"
  | "te-IN"
  | "kn-IN"
  | "ml-IN"
  | "pa-IN"
  | "or-IN";

export type PersonaId = string;

export type VoiceGender = "male" | "female";

export interface PersonaConfig {
  id: PersonaId;
  displayName: string;
  relationLabel: string;
  phoneDisplay: string;
  avatarBg: string;
  language: SupportedLanguage;
  voiceGender?: VoiceGender;
  openingLine: string;
  covertReassuranceLine: string;
  isBailoutPreset?: boolean;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export type DisguiseAppId = "calculator" | "notes" | "journal";

export type DisguiseTriggerTiming = "random_1_10s" | "instant";

export interface DisguiseShortcutConfig {
  appId: DisguiseAppId;
  failToOpenEnabled: boolean;
  defaultPersonaId: PersonaId;
  triggerTiming: DisguiseTriggerTiming;
}

export type AppScreenMode =
  | "IDLE_SETUP"
  | "DECOY_CRASH"
  | "DISGUISED_OR_ARMED"
  | "INCOMING_DECOY_RING"
  | "ACTIVE_DECOY_CALL"
  | "STANDBY_GUARD";

export type SosStatus = "IDLE" | "COVERT_SOS_LIVE" | "SAFE_ENDED";

export type AnomalyType =
  | "MOVING_NORMAL"
  | "HIGHWAY_SPEED"
  | "SUDDEN_STOP"
  | "ROUTE_DEVIATION"
  | "LOW_BATTERY";

export interface FamilyContact {
  id: string;
  name: string;
  relation: string;
  whatsappNumber: string;
  telegramChatId?: string;
  preferredLanguage: SupportedLanguage;
}

export interface RiderCircleConfig {
  circleCode: string;
  riderName: string;
  riderPhone: string;
  /** Minimum 2 secret innocent-sounding catchphrases */
  catchphrases: string[];
  safeEndPin: string;
  cabDetails: string;
  destination: string;
  preferredLanguage: SupportedLanguage;
  standbyAutoRing: boolean;
  mockMode: boolean;
  contacts: FamilyContact[];
  personas: PersonaConfig[];
  disguiseShortcut: DisguiseShortcutConfig;
  updatedAt: string;
}

export interface TelemetryPoint {
  lat: number;
  lng: number;
  speedKmh: number;
  heading: number;
  accuracy: number;
  batteryPct: number | null;
  timestamp: string;
  address?: string;
}

export interface PrismScore {
  safePhraseTriggered: number;
  distressProbability: number;
  urgencyLevel: number;
  timestamp: string;
}

export type TimelineEventType =
  | "SOS_TRIGGERED"
  | "LOCATION_UPDATE"
  | "ANOMALY"
  | "TRANSCRIPT"
  | "WHATSAPP_ALERT"
  | "SAFE_ENDED"
  | "INFO";

export interface TimelineEvent {
  id: string;
  type: TimelineEventType;
  title: string;
  detail: string;
  timestamp: string;
  prism?: PrismScore;
}

export interface SosSessionState {
  circleCode: string;
  sessionId: string;
  status: SosStatus;
  triggeredAt: string | null;
  endedAt: string | null;
  triggerReason: string | null;
  activePersona: PersonaId | null;
  riderName: string;
  cabDetails: string;
  destination: string;
  currentLocation: TelemetryPoint | null;
  trail: TelemetryPoint[];
  anomalies: AnomalyType[];
  latestPrism: PrismScore | null;
  prismEscalated?: boolean;
  timeline: TimelineEvent[];
  whatsappDispatched: boolean;
  whatsappPreviewText: string | null;
  updatedAt: string;
}

export interface ScannedRideInfo {
  vehicleNumber: string;
  driverName: string;
  vehicleType: string;
  vehicleDescription?: string;
  pickupLocation: string;
  dropLocation: string;
  rawSummary?: string;
  source: "document-ai" | "mock";
  scannedAt: string;
}

export interface VoiceIncidentReport {
  id: string;
  createdAt: string;
  language: SupportedLanguage;
  rawTranscript: string;
  summary: string;
  vehicleOrPlate: string;
  locationMentioned: string;
  timeMentioned: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
  police112Message: string;
  source: "dictate" | "mock";
}

export type StorageBackend = "upstash-redis" | "local-memory";
