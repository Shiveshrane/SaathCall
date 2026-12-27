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

  const rawMime = (params.audioBlob.type || "audio/webm").split(";")[0].trim() || "audio/webm";
  const bytes = await params.audioBlob.arrayBuffer();
  const cleanBlob = new Blob([bytes], { type: rawMime });
  const ext = rawMime.includes("wav")
    ? "wav"
    : rawMime.includes("mpeg") || rawMime.includes("mp3")
      ? "mp3"
      : rawMime.includes("mp4")
        ? "mp4"
        : rawMime.includes("ogg")
          ? "ogg"
          : "webm";

  const form = new FormData();
  form.append("file", cleanBlob, params.filename || `clip.${ext}`);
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
    `- NEVER mention AI, bots, assistants, emergency, SOS, police, alerts, GPS, live location, tracking, or cab/auto numbers (someone nearby might overhear the phone).`,
    `- Do not use bullet points, asterisks, emojis, or stage directions — only spoken dialogue.`,
    params.covertSosActive
      ? `- COVERT CALM MODE: Sound 100% ordinary, warm, and unhurried — NEVER mention tracking, location, or cab numbers. Casually mention you and another family member are waiting right outside the gate/home and keep talking normally until they arrive. Example tone: "${params.persona.covertReassuranceLine}"`
      : `- Keep a casual everyday family check-in tone asking how far ${params.riderName} is and talking about dinner or waiting at home.`,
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

  const state = [
    `Context: Rider "${params.riderName}" is on a decoy family phone call during a commute in India.`,
    `Configured secret innocent-sounding SOS catchphrases:`,
    phraseList || '1. "blue file bag mein hai"',
    ``,
    `What the rider just spoke (transcribed via codemix STT; may contain Hinglish, Devanagari, phonetic spelling errors, or slight paraphrasing):`,
    `"${params.transcript.slice(0, 450)}"`,
  ].join("\n");

  // Official Sarvam Prism Decisions API (/v2/systemone): state + questions (NO messages/temperature/max_tokens/stream)
  const res = await fetchWithTimeout(`${SARVAM_BASE_URL}/v2/systemone`, {
    method: "POST",
    headers: {
      "api-subscription-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "sarvam-prism",
      state,
      questions: {
        safe_phrase_triggered: {
          type: "noul",
          instructions:
            "Did the rider speak any of the configured secret catchphrases (including phonetic STT mistakes, Hinglish/Devanagari script differences, or close paraphrases)?",
        },
        distress_probability: {
          type: "noul",
          instructions:
            "Is the rider expressing covert distress, fear, an unsafe driver/route deviation, or subtly asking family to watch their location or stay on the line?",
        },
        urgency_level: {
          type: "score",
          instructions:
            "Rate the overall safety urgency from routine check-in to immediate emergency.",
          criteria: [
            "completely routine normal check-in",
            "minor commute delay",
            "mild unease or caution",
            "concerning situation needing close watch",
            "immediate covert emergency or catchphrase triggered",
          ],
        },
      },
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Sarvam Prism failed (HTTP ${res.status}): ${text.slice(0, 280)}`);
  }

  const raw = (await res.json()) as {
    answers?: Record<
      string,
      {
        noul?: number;
        score?: number;
        expected_score?: number;
        probabilities?: Record<string, number> | number[];
      }
    >;
  };
  const now = new Date().toISOString();
  const answers = raw.answers ?? {};

  const safePhraseTriggered = clamp01(answers.safe_phrase_triggered?.noul ?? 0);
  const distressProbability = clamp01(answers.distress_probability?.noul ?? 0);

  // Convert 5-level score answer (0..4 or 1..5 or probabilities) into 0..10 urgency scale
  let urgencyLevel = clamp10(Math.max(safePhraseTriggered, distressProbability) * 10);
  const urgAns = answers.urgency_level;
  if (urgAns) {
    if (typeof urgAns.expected_score === "number" && Number.isFinite(urgAns.expected_score)) {
      urgencyLevel = clamp10((urgAns.expected_score / 4) * 10);
    } else if (typeof urgAns.score === "number" && Number.isFinite(urgAns.score)) {
      const scaled = urgAns.score <= 1 ? urgAns.score * 10 : (urgAns.score / 5) * 10;
      urgencyLevel = clamp10(scaled);
    } else if (Array.isArray(urgAns.probabilities) && urgAns.probabilities.length > 1) {
      const len = urgAns.probabilities.length;
      const weighted = urgAns.probabilities.reduce(
        (acc, p, idx) => acc + (Number(p) || 0) * (idx / (len - 1)),
        0,
      );
      urgencyLevel = clamp10(weighted * 10);
    }
  }

  const triggered = safePhraseTriggered >= 0.7 || distressProbability >= 0.75;

  let matchedReason: string | null = null;
  if (safePhraseTriggered >= 0.7) {
    matchedReason = `Sarvam Prism: Secret catchphrase detected (${Math.round(
      safePhraseTriggered * 100,
    )}%)`;
  } else if (distressProbability >= 0.75) {
    matchedReason = `Sarvam Prism: Covert distress detected (${Math.round(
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
