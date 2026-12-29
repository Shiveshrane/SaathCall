import type {
  FamilyContact,
  MobileAppConfig,
  PersonaConfig,
  SupportedLanguage,
} from "../types";

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_BASE_URL || "https://saath-call.vercel.app"
).replace(/\/+$/, "");

export const TELEGRAM_BOT_USERNAME = "saathcall_alert_bot";

export const LANGUAGE_OPTIONS: Array<{
  code: SupportedLanguage;
  label: string;
  nativeLabel: string;
}> = [
  { code: "hi-IN", label: "Hindi / Hinglish", nativeLabel: "हिन्दी" },
  { code: "mr-IN", label: "Marathi", nativeLabel: "मराठी" },
  { code: "en-IN", label: "English (India)", nativeLabel: "English" },
  { code: "gu-IN", label: "Gujarati", nativeLabel: "ગુજરાતી" },
  { code: "bn-IN", label: "Bengali", nativeLabel: "বাংলা" },
  { code: "ta-IN", label: "Tamil", nativeLabel: "தமிழ்" },
  { code: "te-IN", label: "Telugu", nativeLabel: "తెలుగు" },
  { code: "kn-IN", label: "Kannada", nativeLabel: "ಕನ್ನಡ" },
  { code: "ml-IN", label: "Malayalam", nativeLabel: "മലയാളം" },
  { code: "pa-IN", label: "Punjabi", nativeLabel: "ਪੰਜਾਬੀ" },
  { code: "or-IN", label: "Odia", nativeLabel: "ଓଡ଼ିଆ" },
];

export const DEFAULT_OPENING_BY_LANG: Record<SupportedLanguage, string> = {
  "hi-IN": "Hello beta? Kahan tak pahunche?",
  "mr-IN": "हॅलो, कुठपर्यंत पोहोचलीस?",
  "en-IN": "Hey, hello? Where have you reached?",
  "gu-IN": "હેલો, ક્યાં સુધી પહોંચ્યા?",
  "bn-IN": "হ্যালো, কতদূর পৌঁছলে?",
  "ta-IN": "ஹலோ, எங்க வந்திருக்க?",
  "te-IN": "హలో, ఎక్కడి వరకు వచ్చావు?",
  "kn-IN": "ಹಲೋ, ಎಲ್ಲಿಯವರೆಗೆ ಬಂದಿದ್ದೀಯಾ?",
  "ml-IN": "ഹലോ, എവിടെ എത്തി?",
  "pa-IN": "ਹੈਲੋ, ਕਿੱਥੇ ਤੱਕ ਪਹੁੰਚੇ?",
  "or-IN": "ହ୍ୟାଲୋ, କେଉଁଠି ପହଞ୍ଚିଲ?",
};

export const AVATAR_COLORS = [
  "#7A5C3E",
  "#5E6B52",
  "#8A4F3D",
  "#8C6A2F",
  "#4F5D6B",
  "#6B5876",
];

export const DEFAULT_CATCHPHRASES = [
  "blue file bag mein hai",
  "chai thandi ho rahi hai",
];

export const DEFAULT_PERSONAS: PersonaConfig[] = [
  {
    id: "papa",
    displayName: "Papa",
    relationLabel: "Father",
    phoneDisplay: "+91 98204 ••118",
    avatarBg: "#7A5C3E",
    language: "hi-IN",
    voiceGender: "male",
    openingLine: "Hello beta?",
    covertReassuranceLine:
      "Haan beta, koi baat nahi, aaram se aao. Main aur bhaiya bahar gate par hi khade hain, phone mat rakhna.",
  },
  {
    id: "maa",
    displayName: "Maa",
    relationLabel: "Mother",
    phoneDisplay: "+91 98192 ••406",
    avatarBg: "#5E6B52",
    language: "hi-IN",
    voiceGender: "female",
    openingLine: "Hello beta?",
    covertReassuranceLine:
      "Achha beta, koi baat nahi. Khana garam hai, main aur papa bahar hi wait kar rahe hain, baat karte raho.",
  },
  {
    id: "didi",
    displayName: "Didi",
    relationLabel: "Sister",
    phoneDisplay: "+91 97691 ••824",
    avatarBg: "#8A4F3D",
    language: "en-IN",
    voiceGender: "female",
    openingLine: "Hey, hello?",
    covertReassuranceLine:
      "Haan sun, no rush, main aur Vikram niche gate pe hi khade hain. Call pe hi reh jab tak tu andar nahi aati.",
  },
  {
    id: "boss",
    displayName: "Boss",
    relationLabel: "Urgent Work",
    phoneDisplay: "+91 98201 ••900",
    avatarBg: "#4F5D6B",
    language: "en-IN",
    voiceGender: "male",
    openingLine: "Hey, sorry to call late — are you free for 5 minutes?",
    covertReassuranceLine:
      "Thanks for picking up quickly. Can you step out and check that client deck? Stay on the line while I walk you through it.",
    isBailoutPreset: true,
  },
  {
    id: "roommate",
    displayName: "Roommate",
    relationLabel: "Locked Out",
    phoneDisplay: "+91 97680 ••314",
    avatarBg: "#8C6A2F",
    language: "hi-IN",
    voiceGender: "female",
    openingLine: "Hey! Hello, sun raha hai?",
    covertReassuranceLine:
      "Yaar main ghar ke bahar khadi hoon, keys andar reh gayi. Tu kitni der mein nikal raha hai? Thoda baat karte reh.",
    isBailoutPreset: true,
  },
];

export const DEFAULT_CONTACTS: FamilyContact[] = [
  {
    id: "contact-papa",
    name: "Rajesh Sharma",
    relation: "Papa",
    whatsappNumber: "+919820400118",
    telegramChatId: "",
    preferredLanguage: "hi-IN",
  },
];

export function createDefaultMobileConfig(): MobileAppConfig {
  return {
    riderName: "Ananya",
    riderPhone: "+91 98200 11223",
    preferredLanguage: "hi-IN",
    mockMode: false,
    callMode: "safety",
    launchAsCalculator: false,
    failToOpenEnabled: true,
    triggerTiming: "random_1_10s",
    defaultPersonaId: "papa",
    catchphrases: [...DEFAULT_CATCHPHRASES],
    safeEndPin: "2580",
    contacts: DEFAULT_CONTACTS.map((c) => ({ ...c })),
    personas: DEFAULT_PERSONAS.map((p) => ({ ...p })),
    updatedAt: new Date().toISOString(),
  };
}
