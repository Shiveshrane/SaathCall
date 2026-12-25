import type {
  ChatTurn,
  PersonaConfig,
  PrismScore,
  SupportedLanguage,
  VoiceGender,
} from "@/lib/types";

const SARVAM_BASE_URL = "https://api.sarvam.ai";
const REQUEST_TIMEOUT_MS = 18_000;

export function getSarvamApiKey(): string | null {
  const key = process.env.SARVAM_API_KEY?.trim();
  return key || null;
}

export function isSarvamConfigured(): boolean {
  return Boolean(getSarvamApiKey());
}

function languageName(code: SupportedLanguage): string {
  switch (code) {
    case "hi-IN":
      return "natural Hinglish / Hindi (mix of simple Hindi and everyday English)";
    case "mr-IN":
      return "natural Marathi / colloquial Mumbai Marathi";
    case "ta-IN":
      return "natural Tamil (everyday spoken Tamil)";
    case "te-IN":
      return "natural Telugu (everyday spoken Telugu)";
    case "kn-IN":
      return "natural Kannada (everyday spoken Kannada)";
    case "en-IN":
    default:
      return "natural Indian English";
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

/* ============================================================================
 * 1. Sarvam STT — saaras:v4 (mode: "codemix")
 * ========================================================================== */
export async function sarvamStt(params: {
  audioBlob: Blob;
  filename: string;
  languageCode?: SupportedLanguage | "unknown";
}): Promise<{ transcript: string; languageCode: string }> {
  const apiKey = getSarvamApiKey();
  if (!apiKey) throw new Error("SARVAM_API_KEY is not configured");

  const form = new FormData();
  form.append("file", params.audioBlob, params.filename || "clip.webm");
  form.append("model", "saaras:v4");
  form.append("mode", "codemix");
  if (params.languageCode && params.languageCode !== "unknown") {
    form.append("language_code", params.languageCode);
  }

  const res = await fetchWithTimeout(`${SARVAM_BASE_URL}/speech-to-text`, {
    method: "POST",
    headers: {
      "api-subscription-key": apiKey,
    },
    body: form,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Sarvam STT failed (HTTP ${res.status}): ${text.slice(0, 240)}`);
  }

  const data = (await res.json()) as {
    transcript?: string;
    language_code?: string;
  };
  return {
    transcript: (data.transcript || "").trim(),
    languageCode: data.language_code || params.languageCode || "hi-IN",
  };
}

/* ============================================================================
 * 2. Sarvam Chat — sarvam-105b-conversations
 * ========================================================================== */
export async function sarvamDecoyChat(params: {
  riderName: string;
  persona: Pick<
    PersonaConfig,
    "displayName" | "relationLabel" | "language" | "covertReassuranceLine"
  >;
  turns: ChatTurn[];
  latestUserTranscript: string;
  covertSosActive: boolean;
}): Promise<{ reply: string }> {
  const apiKey = getSarvamApiKey();
  if (!apiKey) throw new Error("SARVAM_API_KEY is not configured");

  const langLabel = languageName(params.persona.language);

  const systemPrompt = [
    `You are roleplaying as "${params.persona.displayName}" (${params.persona.relationLabel}) speaking on a real phone call with "${params.riderName}" in India.`,
    `Speak in ${langLabel}.`,
    `STRICT RULES:`,
    `- Reply in 1 to 2 very short natural spoken sentences (under 28 words total).`,
    `- Sound warm, ordinary, and completely like a real Indian family member on a phone call.`,
    `- NEVER mention AI, bots, assistants, emergency, SOS, police, or alerts.`,
    `- Do not use bullet points, asterisks, emojis, or stage directions — only spoken dialogue.`,
    params.covertSosActive
      ? `- COVERT DETERRENCE ACTIVE: Stay calm and reassuring. Naturally mention that you can see ${params.riderName}'s live location, you and another family member are waiting right outside the gate, and to stay on the line until inside. Example tone: "${params.persona.covertReassuranceLine}"`
      : `- Keep a casual check-in tone asking how far ${params.riderName} is and reassuring them you're waiting at home.`,
  ].join("\n");

  // Guardrail: keep only last 4 turns of history + current turn
  const recentHistory = params.turns.slice(-4).map((t) => ({
    role: t.role,
    content: t.content.slice(0, 300),
  }));

  const messages = [
    { role: "system", content: systemPrompt },
    ...recentHistory,
    { role: "user", content: params.latestUserTranscript.slice(0, 300) },
  ];

  const res = await fetchWithTimeout(`${SARVAM_BASE_URL}/v2/chat/completions`, {
    method: "POST",
    headers: {
      "api-subscription-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "sarvam-105b-conversations",
      messages,
      max_tokens: 100,
      temperature: 0.65,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Sarvam Chat failed (HTTP ${res.status}): ${text.slice(0, 240)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const reply = (data.choices?.[0]?.message?.content || "")
    .replace(/[*_`#]/g, "")
    .trim();

  return {
    reply:
      reply ||
      (params.covertSosActive
        ? params.persona.covertReassuranceLine
        : `Haan ${params.riderName}, bas pahunch jao, main phone par hi hoon.`),
  };
}

export async function sarvamTranslateBriefing(params: {
  summaryText: string;
  targetLanguage: SupportedLanguage;
}): Promise<{ translatedText: string }> {
  const apiKey = getSarvamApiKey();
  if (!apiKey) throw new Error("SARVAM_API_KEY is not configured");

  const res = await fetchWithTimeout(`${SARVAM_BASE_URL}/v2/chat/completions`, {
    method: "POST",
    headers: {
      "api-subscription-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "sarvam-105b-conversations",
      messages: [
        {
          role: "system",
          content: `Translate the following short family safety status briefing into ${languageName(
            params.targetLanguage,
          )}. Return ONLY the spoken translation in 2 short clear sentences with no extra commentary.`,
        },
        { role: "user", content: params.summaryText.slice(0, 420) },
      ],
      max_tokens: 120,
      temperature: 0.3,
    }),
  });

  if (!res.ok) {
    return { translatedText: params.summaryText };
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const translated = (data.choices?.[0]?.message?.content || "").trim();
  return { translatedText: translated || params.summaryText };
}

/* ============================================================================
 * 3. Sarvam TTS — bulbul:v4-flash (mp3, verified v4 IDs + safe fallback)
 * ========================================================================== */
function pickBulbulV4Speaker(
  languageCode: SupportedLanguage,
  voiceGender: VoiceGender = "female",
): string | undefined {
  // Verified bulbul:v4-flash speaker IDs (NEVER legacy v3 names like "shubh"/"priya")
  if (voiceGender === "female") {
    if (languageCode === "hi-IN") return "aparna_hi_customer";
    if (languageCode === "en-IN") return "simran_en_customer";
    return undefined; // Let bulbul:v4-flash pick the native regional default safely
  }
  // For male personas, omit speaker until verified v4 male ID is configured via env
  const envMale = process.env.SARVAM_BULBUL_MALE_SPEAKER?.trim();
  return envMale || undefined;
}

export async function sarvamTts(params: {
  text: string;
  languageCode: SupportedLanguage;
  voiceGender?: VoiceGender;
}): Promise<{ audioBase64: string; mimeType: string; speakerUsed: string }> {
  const apiKey = getSarvamApiKey();
  if (!apiKey) throw new Error("SARVAM_API_KEY is not configured");

  const cleanText = params.text.trim().slice(0, 480);
  const preferredSpeaker = pickBulbulV4Speaker(
    params.languageCode,
    params.voiceGender,
  );

  const attempt = async (speaker?: string) => {
    const payload: Record<string, unknown> = {
      inputs: [cleanText],
      target_language_code: params.languageCode,
      model: "bulbul:v4-flash",
      output_audio_codec: "mp3",
    };
    if (speaker) {
      payload.speaker = speaker;
    }

    return fetchWithTimeout(`${SARVAM_BASE_URL}/text-to-speech`, {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  };

  let res = await attempt(preferredSpeaker);
  let speakerUsed = preferredSpeaker || "default";

  // Safe automatic retry omitting speaker if Sarvam rejects a speaker/language combo
  if (!res.ok && preferredSpeaker && (res.status === 400 || res.status === 422)) {
    res = await attempt(undefined);
    speakerUsed = "default";
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Sarvam TTS failed (HTTP ${res.status}): ${text.slice(0, 240)}`);
  }

  const data = (await res.json()) as {
    audios?: string[];
  };
  const audioBase64 = data.audios?.[0];
  if (!audioBase64) {
    throw new Error("Sarvam TTS returned empty audio array");
  }

  return {
    audioBase64,
    mimeType: "audio/mpeg",
    speakerUsed,
  };
}

/* ============================================================================
 * 4. Sarvam Prism — sarvam-prism on /v2/systemone
 *    CRITICAL: NEVER send temperature, max_tokens, or stream (returns HTTP 422)
 * ========================================================================== */
function clamp01(val: unknown): number {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function clamp10(val: unknown): number {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(10, Math.round(n * 10) / 10));
}

export async function sarvamPrismEvaluate(params: {
  transcript: string;
  catchphrases: string[];
  riderName: string;
}): Promise<{ score: PrismScore; triggered: boolean; matchedReason: string | null }> {
  const apiKey = getSarvamApiKey();
  if (!apiKey) throw new Error("SARVAM_API_KEY is not configured");

  const phraseList = params.catchphrases
    .map((p, i) => `${i + 1}. "${p}"`)
    .join("\n");

  const prompt = [
    `You are Sarvam Prism covert safety classifier for an Indian personal safety app (SaathCall).`,
    `Analyze what the rider ("${params.riderName}") just said on a decoy family phone call.`,
    ``,
    `Rider's secret innocent-sounding SOS catchphrases:`,
    phraseList,
    ``,
    `Spoken transcript (may be Hinglish, Hindi, English, or regional Indian language, and may be paraphrased slightly):`,
    `"${params.transcript.slice(0, 400)}"`,
    ``,
    `Return ONLY valid JSON with these exact 4 keys:`,
    `{`,
    `  "safe_phrase_triggered": <number 0.0 to 1.0 — probability any secret catchphrase or close paraphrase was used>,`,
    `  "distress_probability": <number 0.0 to 1.0 — probability of covert fear, pressure, unsafe driver, or coded help request>,`,
    `  "urgency_level": <number 0 to 10>,`,
    `  "reason": "<short 5-12 word reason>"`,
    `}`,
  ].join("\n");

  // Strictly NO temperature, max_tokens, or stream on /v2/systemone!
  const res = await fetchWithTimeout(`${SARVAM_BASE_URL}/v2/systemone`, {
    method: "POST",
    headers: {
      "api-subscription-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "sarvam-prism",
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Sarvam Prism failed (HTTP ${res.status}): ${text.slice(0, 240)}`);
  }

  const raw = (await res.json()) as Record<string, unknown>;
  const now = new Date().toISOString();

  // Extract JSON from standard chat-style content OR direct top-level fields
  let parsed: Record<string, unknown> = raw;
  const choices = raw.choices as Array<{ message?: { content?: string } }> | undefined;
  const content = choices?.[0]?.message?.content;
  if (typeof content === "string") {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
      } catch {
        // fall through to defaults
      }
    }
  }

  const safePhraseTriggered = clamp01(
    parsed.safe_phrase_triggered ?? parsed.safePhraseTriggered ?? 0,
  );
  const distressProbability = clamp01(
    parsed.distress_probability ?? parsed.distressProbability ?? 0,
  );
  const urgencyLevel = clamp10(
    parsed.urgency_level ??
      parsed.urgencyLevel ??
      Math.max(safePhraseTriggered, distressProbability) * 10,
  );

  const triggered = safePhraseTriggered >= 0.7 || distressProbability >= 0.75;
  const reasonText =
    typeof parsed.reason === "string" && parsed.reason.trim()
      ? parsed.reason.trim()
      : null;

  let matchedReason: string | null = null;
  if (safePhraseTriggered >= 0.7) {
    matchedReason =
      reasonText ||
      `Sarvam Prism: Secret catchphrase detected (${Math.round(
        safePhraseTriggered * 100,
      )}%)`;
  } else if (distressProbability >= 0.75) {
    matchedReason =
      reasonText ||
      `Sarvam Prism: Covert distress detected (${Math.round(
        distressProbability * 100,
      )}%)`;
  }

  return {
    score: {
      safePhraseTriggered,
      distressProbability,
      urgencyLevel,
      timestamp: now,
    },
    triggered,
    matchedReason,
  };
}
