export type SupportedLanguage =
  | "hi-IN"
  | "en-IN"
  | "mr-IN"
  | "gu-IN"
  | "bn-IN"
  | "ta-IN"
  | "te-IN"
  | "kn-IN"
  | "ml-IN"
  | "pa-IN"
  | "or-IN";

export type VoiceGender = "male" | "female";

export type CallSafetyMode = "safety" | "bailout";

export type DisguiseTriggerTiming = "random_1_10s" | "instant";

export type DecoyAppPreset = "Calculator" | "Journal" | "Notes";

export type AppScreen =
  | "ONBOARDING"
  | "MAIN_TABS"
  | "DECOY_CRASH"
  | "DECOY_CLOSED"
  | "CALCULATOR"
  | "INCOMING_CALL"
  | "ACTIVE_CALL";

export type MainTab = "home" | "family" | "personas";

export type AnomalyType =
  | "MOVING_NORMAL"
  | "HIGHWAY_SPEED"
  | "SUDDEN_STOP"
  | "ROUTE_DEVIATION"
  | "LOW_BATTERY";

export interface PersonaConfig {
  id: string;
  displayName: string;
  relationLabel: string;
  phoneDisplay: string;
  avatarBg: string;
  language: SupportedLanguage;
  voiceGender: VoiceGender;
  openingLine: string;
  covertReassuranceLine: string;
  isBailoutPreset?: boolean;
}

export interface FamilyContact {
  id: string;
  name: string;
  relation: string;
  whatsappNumber: string;
  telegramChatId: string;
  preferredLanguage: SupportedLanguage;
}

export interface MobileAppConfig {
  riderName: string;
  riderPhone: string;
  preferredLanguage: SupportedLanguage;
  mockMode: boolean;
  callMode: CallSafetyMode;
  launchAsCalculator: boolean;
  failToOpenEnabled: boolean;
  triggerTiming: DisguiseTriggerTiming;
  defaultPersonaId: string;
  /** Hardware-encrypted via expo-secure-store (never uploaded) */
  catchphrases: string[];
  /** Hardware-encrypted via expo-secure-store (never uploaded) */
  safeEndPin: string;
  contacts: FamilyContact[];
  personas: PersonaConfig[];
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

export interface TurnAnalysisPayload {
  transcript: string;
  reply: string;
  prism: PrismScore;
  triggered: boolean;
  matchedReason: string | null;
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
