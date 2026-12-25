import type {
  AnomalyType,
  DisguiseAppId,
  PersonaConfig,
  RiderCircleConfig,
  SupportedLanguage,
  TelemetryPoint,
} from "@/lib/types";

export const LANGUAGE_OPTIONS: Array<{
  code: SupportedLanguage;
  label: string;
  nativeLabel: string;
}> = [
  { code: "hi-IN", label: "Hindi / Hinglish", nativeLabel: "हिन्दी" },
  { code: "en-IN", label: "English (India)", nativeLabel: "English" },
  { code: "mr-IN", label: "Marathi", nativeLabel: "मराठी" },
  { code: "ta-IN", label: "Tamil", nativeLabel: "தமிழ்" },
  { code: "te-IN", label: "Telugu", nativeLabel: "తెలుగు" },
  { code: "kn-IN", label: "Kannada", nativeLabel: "ಕನ್ನಡ" },
];

export const AVATAR_COLORS = [
  { label: "Slate", value: "bg-slate-700" },
  { label: "Zinc", value: "bg-zinc-700" },
  { label: "Stone", value: "bg-stone-700" },
  { label: "Emerald", value: "bg-emerald-800" },
  { label: "Sky", value: "bg-sky-800" },
  { label: "Indigo", value: "bg-indigo-800" },
];

export const DEFAULT_PERSONAS: PersonaConfig[] = [
  {
    id: "papa",
    displayName: "Papa",
    relationLabel: "Father",
    phoneDisplay: "+91 98204 ••118",
    avatarBg: "bg-slate-700",
    language: "hi-IN",
    voiceGender: "male",
    openingLine: "Haan beta, kahan tak pahunche? Main aur bhaiya niche hi khade hain.",
    covertReassuranceLine:
      "Theek hai beta, maine tumhara live location dekh liya aur cab number note kar liya hai. Main gate par hi hoon, call rakhna mat.",
  },
  {
    id: "maa",
    displayName: "Maa",
    relationLabel: "Mother",
    phoneDisplay: "+91 98192 ••406",
    avatarBg: "bg-zinc-700",
    language: "hi-IN",
    voiceGender: "female",
    openingLine: "Hello beta, kitni der lagegi ghar aane mein? Dinner laga diya hai.",
    covertReassuranceLine:
      "Achha beta, koi baat nahi. Papa ko maine phone de diya hai, hum dono tumhari cab track kar rahe hain aur building ke bahar aa rahe hain.",
  },
  {
    id: "didi",
    displayName: "Didi",
    relationLabel: "Sister",
    phoneDisplay: "+91 97691 ••824",
    avatarBg: "bg-stone-700",
    language: "en-IN",
    voiceGender: "female",
    openingLine: "Hey! Tu nikal gayi kya? Main aur Vikram just gate pe park kar rahe hain.",
    covertReassuranceLine:
      "Got it, sun—Vikram ne tera live pin open kar liya hai and cab details save ho gayi hain. Main line pe hi hoon jab tak tu andar nahi aati.",
  },
];

export interface DisguiseAppMeta {
  id: DisguiseAppId;
  appName: string;
  shortName: string;
  tagline: string;
  iconPath: string;
  manifestPath: string;
  routePath: string;
  accentBg: string;
  workingTriggerHint: string;
  crashErrorCode: string;
}

export const DISGUISE_APPS: Record<DisguiseAppId, DisguiseAppMeta> = {
  calculator: {
    id: "calculator",
    appName: "Calculator",
    shortName: "Calculator",
    tagline: "Looks like a standard Android calculator in your app drawer",
    iconPath: "/icons/calc-192.png",
    manifestPath: "/manifests/calculator.json",
    routePath: "/disguise/calculator",
    accentBg: "bg-orange-500/15 text-orange-300 border-orange-500/30",
    workingTriggerHint: "Tap '=' twice in a row (or enter your 4-digit PIN + '=') to trigger call",
    crashErrorCode: "ERR_CALC_INIT_04",
  },
  notes: {
    id: "notes",
    appName: "Quick Notes",
    shortName: "Notes",
    tagline: "Harmless offline notepad for checklists and reminders",
    iconPath: "/icons/notes-192.png",
    manifestPath: "/manifests/notes.json",
    routePath: "/disguise/notes",
    accentBg: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    workingTriggerHint: "Tap the 'Quick Notes' title 3 times rapidly to trigger call",
    crashErrorCode: "ERR_NOTES_DB_12",
  },
  journal: {
    id: "journal",
    appName: "Daily Journal",
    shortName: "Journal",
    tagline: "Private minimal journal that blends naturally on any phone",
    iconPath: "/icons/journal-192.png",
    manifestPath: "/manifests/journal.json",
    routePath: "/disguise/journal",
    accentBg: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    workingTriggerHint: "Tap today's date header 3 times rapidly to trigger call",
    crashErrorCode: "ERR_SYNC_CACHE_08",
  },
};

export const DISGUISE_APP_LIST: DisguiseAppMeta[] = [
  DISGUISE_APPS.calculator,
  DISGUISE_APPS.notes,
  DISGUISE_APPS.journal,
];

export const DEFAULT_CATCHPHRASES = [
  "blue file bag mein hai",
  "chai thandi ho rahi hai",
];

export function createDefaultCircleConfig(): RiderCircleConfig {
  const defaultMock = process.env.NEXT_PUBLIC_DEFAULT_MOCK !== "false";
  return {
    circleCode: "ananya-9482",
    riderName: "Ananya",
    riderPhone: "+91 98200 11223",
    catchphrases: [...DEFAULT_CATCHPHRASES],
    safeEndPin: "2580",
    cabDetails: "",
    destination: "",
    preferredLanguage: "hi-IN",
    standbyAutoRing: false,
    mockMode: defaultMock,
    contacts: [
      {
        id: "contact-papa",
        name: "Rajesh Sharma",
        relation: "Papa",
        whatsappNumber: "+919820400118",
        preferredLanguage: "hi-IN",
      },
      {
        id: "contact-didi",
        name: "Meera Sharma",
        relation: "Didi",
        whatsappNumber: "+919769100824",
        preferredLanguage: "en-IN",
      },
    ],
    personas: DEFAULT_PERSONAS.map((p) => ({ ...p })),
    disguiseShortcut: {
      appId: "calculator",
      failToOpenEnabled: true,
      defaultPersonaId: "papa",
      triggerTiming: "random_1_10s",
    },
    updatedAt: new Date().toISOString(),
  };
}

export interface SimulatedWaypoint {
  point: Omit<TelemetryPoint, "timestamp">;
  anomalies: AnomalyType[];
  note?: string;
}

/**
 * 18 realistic Mumbai GPS waypoints: BKC -> Western Express Hwy -> Bandra Reclamation -> Bandra West
 */
export const SIMULATED_CAB_ROUTE: SimulatedWaypoint[] = [
  {
    point: {
      lat: 19.0653,
      lng: 72.8687,
      speedKmh: 18,
      heading: 265,
      accuracy: 9,
      batteryPct: 68,
      address: "G Block, Bandra Kurla Complex, Mumbai",
    },
    anomalies: ["MOVING_NORMAL"],
    note: "Ride departing BKC G Block",
  },
  {
    point: {
      lat: 19.0646,
      lng: 72.8654,
      speedKmh: 28,
      heading: 260,
      accuracy: 8,
      batteryPct: 68,
      address: "One BKC Signal, Bandra East",
    },
    anomalies: ["MOVING_NORMAL"],
  },
  {
    point: {
      lat: 19.0637,
      lng: 72.8618,
      speedKmh: 36,
      heading: 256,
      accuracy: 7,
      batteryPct: 67,
      address: "BKC Connector Approach Road",
    },
    anomalies: ["MOVING_NORMAL"],
  },
  {
    point: {
      lat: 19.0626,
      lng: 72.8576,
      speedKmh: 44,
      heading: 252,
      accuracy: 6,
      batteryPct: 67,
      address: "Kalanagar Junction, Bandra East",
    },
    anomalies: ["MOVING_NORMAL"],
  },
  {
    point: {
      lat: 19.0615,
      lng: 72.8535,
      speedKmh: 62,
      heading: 248,
      accuracy: 8,
      batteryPct: 66,
      address: "Western Express Highway Flyover",
    },
    anomalies: ["HIGHWAY_SPEED"],
    note: "High speed detected on Western Express Hwy (62 km/h)",
  },
  {
    point: {
      lat: 19.0598,
      lng: 72.8495,
      speedKmh: 68,
      heading: 244,
      accuracy: 7,
      batteryPct: 66,
      address: "WEH Southbound near Bandra Court",
    },
    anomalies: ["HIGHWAY_SPEED"],
  },
  {
    point: {
      lat: 19.0574,
      lng: 72.8461,
      speedKmh: 52,
      heading: 235,
      accuracy: 8,
      batteryPct: 65,
      address: "Bandra Reclamation Flyover Ramp",
    },
    anomalies: ["MOVING_NORMAL"],
  },
  {
    point: {
      lat: 19.0548,
      lng: 72.8424,
      speedKmh: 34,
      heading: 245,
      accuracy: 9,
      batteryPct: 65,
      address: "Lilavati Service Lane, Bandra Reclamation",
    },
    anomalies: ["MOVING_NORMAL"],
  },
  {
    point: {
      lat: 19.0539,
      lng: 72.8398,
      speedKmh: 1,
      heading: 248,
      accuracy: 10,
      batteryPct: 64,
      address: "Dimly lit stretch near Reclamation Promenade",
    },
    anomalies: ["SUDDEN_STOP"],
    note: "Sudden stop detected near Reclamation Promenade",
  },
  {
    point: {
      lat: 19.0539,
      lng: 72.8397,
      speedKmh: 0,
      heading: 248,
      accuracy: 8,
      batteryPct: 64,
      address: "Reclamation Promenade Side Road, Bandra West",
    },
    anomalies: ["SUDDEN_STOP"],
    note: "Vehicle stationary (0 km/h) — monitoring closely",
  },
  {
    point: {
      lat: 19.0531,
      lng: 72.8371,
      speedKmh: 24,
      heading: 255,
      accuracy: 7,
      batteryPct: 63,
      address: "KC Marg, Bandra West",
    },
    anomalies: ["MOVING_NORMAL"],
    note: "Vehicle resumed moving along KC Marg",
  },
  {
    point: {
      lat: 19.0543,
      lng: 72.8342,
      speedKmh: 29,
      heading: 290,
      accuracy: 6,
      batteryPct: 63,
      address: "Chapel Road Crossing, Bandra West",
    },
    anomalies: ["ROUTE_DEVIATION"],
    note: "Minor route deviation detected off primary path",
  },
  {
    point: {
      lat: 19.0566,
      lng: 72.8319,
      speedKmh: 26,
      heading: 315,
      accuracy: 6,
      batteryPct: 62,
      address: "Hill Road, near St. Peter's Church",
    },
    anomalies: ["MOVING_NORMAL"],
  },
  {
    point: {
      lat: 19.0589,
      lng: 72.8304,
      speedKmh: 22,
      heading: 330,
      accuracy: 7,
      batteryPct: 62,
      address: "Hill Road Market, Bandra West",
    },
    anomalies: ["MOVING_NORMAL"],
  },
  {
    point: {
      lat: 19.0609,
      lng: 72.8295,
      speedKmh: 19,
      heading: 342,
      accuracy: 6,
      batteryPct: 61,
      address: "Linking Road Signal, Bandra West",
    },
    anomalies: ["MOVING_NORMAL"],
  },
  {
    point: {
      lat: 19.0628,
      lng: 72.8287,
      speedKmh: 16,
      heading: 350,
      accuracy: 5,
      batteryPct: 61,
      address: "Pali Naka Approach, Bandra West",
    },
    anomalies: ["MOVING_NORMAL"],
  },
  {
    point: {
      lat: 19.0642,
      lng: 72.8282,
      speedKmh: 11,
      heading: 355,
      accuracy: 5,
      batteryPct: 14,
      address: "16th Road Corner, Bandra West",
    },
    anomalies: ["LOW_BATTERY"],
    note: "Simulated low battery alert (14%)",
  },
  {
    point: {
      lat: 19.0651,
      lng: 72.8279,
      speedKmh: 6,
      heading: 0,
      accuracy: 4,
      batteryPct: 14,
      address: "Destination Gate — Bandra West, Mumbai",
    },
    anomalies: ["LOW_BATTERY"],
    note: "Reached destination zone (awaiting Safe-End PIN)",
  },
];

export function buildMockWhatsAppPreview(
  details: {
    riderName: string;
    cabDetails: string;
    destination: string;
    circleCode: string;
    triggerReason?: string | null;
  },
  location: TelemetryPoint | null,
  appUrl: string,
): string {
  const cleanUrl = appUrl.replace(/\/+$/, "");
  const mapsLine = location
    ? `https://www.google.com/maps?q=${location.lat.toFixed(5)},${location.lng.toFixed(5)}`
    : "Acquiring GPS pin...";
  const trackUrl = `${cleanUrl}/family/${details.circleCode}`;
  const lines = [
    `SaathCall Alert — Open and check for ${details.riderName}`,
    `Live location is active. Do NOT call loudly or mention SOS.`,
  ];
  if (details.cabDetails?.trim()) {
    lines.push(`Cab: ${details.cabDetails.trim()}`);
  }
  if (details.destination?.trim()) {
    lines.push(`Heading to: ${details.destination.trim()}`);
  }
  if (details.triggerReason) {
    lines.push(`Trigger: ${details.triggerReason}`);
  }
  if (location?.address) {
    lines.push(`Area: ${location.address}`);
  }
  lines.push(``, `Live Tracking: ${trackUrl}`, `Google Maps: ${mapsLine}`);
  return lines.join("\n");
}
