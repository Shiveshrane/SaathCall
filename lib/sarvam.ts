import type {
  ChatTurn,
  PersonaConfig,
  PrismScore,
  ScannedRideInfo,
  SupportedLanguage,
  VoiceGender,
  VoiceIncidentReport,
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
    case "gu-IN":
      return "natural Gujarati (everyday spoken Gujarati)";
    case "bn-IN":
      return "natural Bengali (everyday spoken Bengali)";
    case "ta-IN":
      return "natural Tamil (everyday spoken Tamil)";
    case "te-IN":
      return "natural Telugu (everyday spoken Telugu)";
    case "kn-IN":
      return "natural Kannada (everyday spoken Kannada)";
    case "ml-IN":
      return "natural Malayalam (everyday spoken Malayalam)";
    case "pa-IN":
      return "natural Punjabi (everyday spoken Punjabi)";
    case "or-IN":
      return "natural Odia (everyday spoken Odia)";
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

/* ============================================================================
 * 5. Sarvam Mayura / Translate — POST /translate (mayura:v1 + sarvam-translate:v1 fallback)
 * ========================================================================== */
export async function sarvamTranslate(params: {
  text: string;
  targetLanguage: SupportedLanguage;
  sourceLanguage?: SupportedLanguage | "auto";
  mode?: "modern-colloquial" | "formal" | "code-mixed";
}): Promise<{ translatedText: string; modelUsed: string }> {
  const clean = params.text.trim();
  if (!clean) return { translatedText: "", modelUsed: "noop" };
  if (params.sourceLanguage && params.sourceLanguage === params.targetLanguage) {
    return { translatedText: clean, modelUsed: "noop" };
  }

  const apiKey = getSarvamApiKey();
  if (!apiKey) throw new Error("SARVAM_API_KEY is not configured");

  const attempt = async (
    model: "mayura:v1" | "sarvam-translate:v1",
    mode: string,
  ) => {
    const body: Record<string, unknown> = {
      input: clean.slice(0, model === "mayura:v1" ? 950 : 1900),
      source_language_code:
        model === "mayura:v1"
          ? params.sourceLanguage || "en-IN"
          : params.sourceLanguage === "auto"
            ? "en-IN"
            : params.sourceLanguage || "en-IN",
      target_language_code: params.targetLanguage,
      model,
      mode,
    };

    return fetchWithTimeout(`${SARVAM_BASE_URL}/translate`, {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  };

  let modelUsed = "mayura:v1";
  let res = await attempt("mayura:v1", params.mode || "modern-colloquial");

  if (!res.ok && (res.status === 400 || res.status === 422)) {
    modelUsed = "sarvam-translate:v1";
    res = await attempt("sarvam-translate:v1", "formal");
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Sarvam Translate failed (HTTP ${res.status}): ${errText.slice(0, 220)}`);
  }

  const data = (await res.json()) as { translated_text?: string };
  return {
    translatedText: (data.translated_text || "").trim() || clean,
    modelUsed,
  };
}

/* ============================================================================
 * 6. Sarvam Document AI — /doc-ai/v1/job/{extract,parse} + Sarvam Vision fallback
 *    Extracts vehicle plate, driver name & route from Uber/Ola/auto photos.
 *    Image bytes are processed in-memory and NEVER stored on disk/Redis.
 * ========================================================================== */
function extractRideFieldsFromText(rawText: string): {
  vehicleNumber: string;
  driverName: string;
  vehicleType: string;
  pickupLocation: string;
  dropLocation: string;
} {
  // Collapse escaped newlines/tabs/dots from JSON or 2-line Indian plates (e.g. "MH 01\nDR 4829")
  const normalized = rawText
    .replace(/\\n|\\r|\\t/g, " ")
    .replace(/[\r\n\t]+/g, " ");

  // Match standard Indian license plates (1-line or 2-line) e.g. MH 01 DR 4829, GA 08 S 1234, DL 3C AB 4321
  const plateMatch = normalized.match(
    /\b([A-Z]{2})[\s.\-]*(\d{1,2})[\s.\-]*([A-Z]{1,3})[\s.\-]*(\d{3,4})\b/i,
  );
  // Also match Bharat-series plates e.g. 22 BH 1234 AB
  const bhMatch = normalized.match(
    /\b(\d{2})[\s.\-]*(BH)[\s.\-]*(\d{4})[\s.\-]*([A-Z]{1,2})\b/i,
  );

  const vehicleNumber = plateMatch
    ? `${plateMatch[1]} ${plateMatch[2]} ${plateMatch[3]} ${plateMatch[4]}`.toUpperCase()
    : bhMatch
      ? `${bhMatch[1]} ${bhMatch[2]} ${bhMatch[3]} ${bhMatch[4]}`.toUpperCase()
      : "";

  const serviceMatch = normalized.match(
    /\b(Uber\s*\w*|Ola\s*\w*|Rapido\s*\w*|Auto\s*Rickshaw|Auto|Cab|Sedan|Mini|Premier|Prime|WagonR|Dzire|Swift|Ertiga|Innova|Eeco|Bajaj|Piaggio)\b/i,
  );
  const vehicleType = serviceMatch ? serviceMatch[0].trim() : "";

  const driverMatch = normalized.match(
    /(?:driver|partner|captain)\s*[:\-]?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i,
  );
  const driverName = driverMatch ? driverMatch[1].trim() : "";

  return {
    vehicleNumber,
    driverName,
    vehicleType,
    pickupLocation: "",
    dropLocation: "",
  };
}

function readStringField(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim()) return val.trim();
    if (val && typeof val === "object" && "value" in val) {
      const nested = (val as { value?: unknown }).value;
      if (typeof nested === "string" && nested.trim()) return nested.trim();
    }
  }
  return "";
}

function collectTextFromDocuments(payload: Record<string, unknown>): string {
  const parts: string[] = [];
  const walk = (node: unknown, depth = 0) => {
    if (depth > 8 || node == null) return;
    if (typeof node === "string") {
      if (node.trim()) parts.push(node.trim());
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
      return;
    }
    if (typeof node === "object") {
      const rec = node as Record<string, unknown>;
      for (const k of ["text", "markdown", "content", "value", "raw_text"]) {
        if (typeof rec[k] === "string" && (rec[k] as string).trim()) {
          parts.push((rec[k] as string).trim());
        }
      }
      for (const k of ["documents", "pages", "blocks", "lines", "result", "extracted_data"]) {
        if (rec[k] !== undefined) walk(rec[k], depth + 1);
      }
    }
  };
  walk(payload);
  return parts.join("\n");
}

async function pollDocAiJob(
  jobId: string,
  apiKey: string,
): Promise<Record<string, unknown>> {
  for (let i = 0; i < 12; i += 1) {
    await new Promise((r) => setTimeout(r, 1400));
    const statusRes = await fetchWithTimeout(
      `${SARVAM_BASE_URL}/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`,
      {
        method: "GET",
        headers: { "api-subscription-key": apiKey },
      },
      10_000,
    );
    if (!statusRes.ok) continue;
    const statusData = (await statusRes.json().catch(() => ({}))) as {
      status?: string;
      state?: string;
      error?: string;
    };
    const st = String(statusData.status || statusData.state || "").toLowerCase();
    if (
      st === "completed" ||
      st === "partially_completed" ||
      st === "succeeded" ||
      st === "done" ||
      st === "success"
    ) {
      const resultsRes = await fetchWithTimeout(
        `${SARVAM_BASE_URL}/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`,
        {
          method: "GET",
          headers: { "api-subscription-key": apiKey },
        },
        12_000,
      );
      if (resultsRes.ok) {
        return (await resultsRes.json().catch(() => ({}))) as Record<string, unknown>;
      }
      break;
    }
    if (st === "failed" || st === "error") {
      throw new Error(statusData.error || "Document AI job failed");
    }
  }
  throw new Error("Document AI job timed out");
}

async function trySarvamVisionExtract(params: {
  base64: string;
  mime: string;
  apiKey: string;
}): Promise<Record<string, unknown> | null> {
  const dataUri = `data:${params.mime};base64,${params.base64}`;
  const prompt = [
    "You are a safety assistant analyzing a photo of an Indian cab, auto-rickshaw, car, bike, or Uber/Ola/Rapido ride screenshot.",
    "1) Read ANY vehicle registration / license plate number visible (even if split across 2 lines, e.g. MH 01 DR 4829, GA 08 AB 1234, KA 05 MN 9988, DL 3C AB 4321).",
    "2) Identify the vehicle concisely in vehicle_type (color + make/model + body style, e.g. 'White Maruti Dzire Sedan', 'Black & Yellow Bajaj Auto-Rickshaw', 'Silver Hyundai i20 Hatchback').",
    "3) Give a rich, practical 1-2 sentence safety description in vehicle_description: exact color, vehicle body type/model if recognizable, plate color (yellow commercial / white private / green EV), roof/tarp color, visible stickers, decals, dents, bumper/rack details, or cab branding.",
    "Return ONLY valid JSON with these exact keys (use empty string if not visible):",
    '{"vehicle_number":"","vehicle_type":"","vehicle_description":"","driver_name":"","pickup_location":"","drop_location":""}',
  ].join(" ");

  const endpoints = [
    { url: `${SARVAM_BASE_URL}/v2/chat/completions`, model: "sarvam-vision-v1" },
    { url: `${SARVAM_BASE_URL}/v1/chat/completions`, model: "sarvam-vision-v1" },
  ];

  for (const ep of endpoints) {
    try {
      const res = await fetchWithTimeout(
        ep.url,
        {
          method: "POST",
          headers: {
            "api-subscription-key": params.apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: ep.model,
            temperature: 0.1,
            max_tokens: 340,
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: prompt },
                  { type: "image_url", image_url: { url: dataUri } },
                ],
              },
            ],
          }),
        },
        16_000,
      );
      if (!res.ok) continue;
      const data = (await res.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const raw = data.choices?.[0]?.message?.content?.trim() || "";
      if (!raw) continue;
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          return JSON.parse(jsonMatch[0]) as Record<string, unknown>;
        } catch {
          return { text: raw };
        }
      }
      return { text: raw };
    } catch {
      // try next endpoint
    }
  }
  return null;
}

export async function sarvamDocumentScan(params: {
  fileBlob: Blob;
  filename: string;
  language?: SupportedLanguage;
}): Promise<ScannedRideInfo> {
  const apiKey = getSarvamApiKey();
  if (!apiKey) throw new Error("SARVAM_API_KEY is not configured");

  const now = new Date().toISOString();
  const bytes = await params.fileBlob.arrayBuffer();
  const mime = (params.fileBlob.type || "image/jpeg").split(";")[0].trim() || "image/jpeg";
  const cleanBlob = new Blob([bytes], { type: mime });
  const base64 = Buffer.from(bytes).toString("base64");

  // Standard JSON Schema format required by Sarvam /doc-ai/v1/job/extract
  const extractSchema = JSON.stringify({
    type: "object",
    properties: {
      vehicle_number: {
        type: "string",
        description:
          "Indian vehicle license plate or registration number (may be 1 or 2 lines, e.g. MH 01 AB 1234 or GA 08 C 4321)",
      },
      driver_name: {
        type: "string",
        description: "Driver or captain name if visible",
      },
      vehicle_type: {
        type: "string",
        description:
          "Vehicle color, make/model, and type (e.g. White Maruti Dzire Sedan, Black & Yellow Auto-Rickshaw, Uber Go)",
      },
      vehicle_description: {
        type: "string",
        description:
          "Detailed visual description of the vehicle: color, body style, yellow/white/green plate, stickers, roof color, distinguishing features",
      },
      pickup_location: {
        type: "string",
        description: "Pickup address if shown",
      },
      drop_location: {
        type: "string",
        description: "Destination or drop address if shown",
      },
    },
  });

  // Try /doc-ai/v1/job/extract first; fall back to /doc-ai/v1/job/parse if rejected
  const submitForm = (mode: "extract" | "parse") => {
    const form = new FormData();
    form.append("file", cleanBlob, params.filename || "ride.jpg");
    form.append("language", params.language || "en-IN");
    if (mode === "extract") {
      form.append("schema", extractSchema);
    } else {
      form.append("output_format", "md");
    }
    return fetchWithTimeout(
      `${SARVAM_BASE_URL}/doc-ai/v1/job/${mode}`,
      {
        method: "POST",
        headers: { "api-subscription-key": apiKey },
        body: form,
      },
      15_000,
    );
  };

  // Run Document AI OCR/Extract AND Sarvam Vision visual analysis in parallel
  // so we capture both crisp plate text and rich visual vehicle appearance!
  const docAiPromise = (async (): Promise<{
    payload: Record<string, unknown>;
    ok: boolean;
  }> => {
    try {
      let res = await submitForm("extract");
      if (!res.ok && (res.status === 400 || res.status === 422 || res.status === 404)) {
        res = await submitForm("parse");
      }
      if (!res.ok) return { payload: {}, ok: false };
      const submitted = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const jobId =
        typeof submitted.job_id === "string"
          ? submitted.job_id
          : typeof submitted.id === "string"
            ? submitted.id
            : "";
      const payload = jobId ? await pollDocAiJob(jobId, apiKey) : submitted;
      return { payload, ok: true };
    } catch (err) {
      console.warn("[sarvamDocumentScan] Document AI job fallback:", err);
      return { payload: {}, ok: false };
    }
  })();

  const visionPromise = trySarvamVisionExtract({ base64, mime, apiKey });
  const [{ payload: resultPayload, ok: docAiSucceeded }, visionObj] =
    await Promise.all([docAiPromise, visionPromise]);

  // Normalize extracted fields from Sarvam's official `result` object or nested documents
  const candidateObj =
    (resultPayload.result as Record<string, unknown> | undefined) ??
    (resultPayload.extracted_data as Record<string, unknown> | undefined) ??
    (resultPayload.fields as Record<string, unknown> | undefined) ??
    (resultPayload.data as Record<string, unknown> | undefined) ??
    resultPayload;

  const collectedDocText = collectTextFromDocuments(resultPayload);
  const combinedText = `${collectedDocText}\n${JSON.stringify(resultPayload)}`;
  const regexFallback = extractRideFieldsFromText(combinedText);
  const visionRegex = visionObj
    ? extractRideFieldsFromText(JSON.stringify(visionObj))
    : null;

  const vehicleNumber =
    readStringField(candidateObj, ["vehicle_number", "vehicleNumber", "plate", "registration_number"]) ||
    (visionObj
      ? readStringField(visionObj, ["vehicle_number", "vehicleNumber", "plate"])
      : "") ||
    regexFallback.vehicleNumber ||
    visionRegex?.vehicleNumber ||
    "";

  const driverName =
    readStringField(candidateObj, ["driver_name", "driverName", "captain_name"]) ||
    (visionObj ? readStringField(visionObj, ["driver_name", "driverName"]) : "") ||
    regexFallback.driverName ||
    visionRegex?.driverName ||
    "";

  const docVehicleType =
    readStringField(candidateObj, ["vehicle_type", "vehicleType", "service_or_vehicle_type", "car_model"]) ||
    regexFallback.vehicleType;
  const visionVehicleType = visionObj
    ? readStringField(visionObj, ["vehicle_type", "vehicleType"]) ||
      visionRegex?.vehicleType ||
      ""
    : "";
  // Prefer whichever vehicleType is more descriptive (e.g. "White Maruti Dzire Sedan" over "Auto")
  const vehicleType =
    visionVehicleType.length >= docVehicleType.length
      ? visionVehicleType || docVehicleType
      : docVehicleType;

  const docVehicleDesc = readStringField(candidateObj, [
    "vehicle_description",
    "vehicleDescription",
    "description",
  ]);
  const visionVehicleDesc = visionObj
    ? readStringField(visionObj, [
        "vehicle_description",
        "vehicleDescription",
        "description",
        "text",
      ])
    : "";
  const vehicleDescription =
    visionVehicleDesc.length >= docVehicleDesc.length
      ? visionVehicleDesc || docVehicleDesc
      : docVehicleDesc;

  const pickupLocation =
    readStringField(candidateObj, ["pickup_location", "pickupLocation", "pickup"]) ||
    (visionObj
      ? readStringField(visionObj, ["pickup_location", "pickupLocation"])
      : "") ||
    regexFallback.pickupLocation;

  const dropLocation =
    readStringField(candidateObj, ["drop_location", "dropLocation", "destination"]) ||
    (visionObj
      ? readStringField(visionObj, ["drop_location", "dropLocation"])
      : "") ||
    regexFallback.dropLocation;

  if (!docAiSucceeded && !visionObj) {
    throw new Error("Sarvam Document AI could not read this image. Try a clearer photo.");
  }

  const rawSummary =
    collectedDocText.slice(0, 300) ||
    (typeof resultPayload.markdown === "string"
      ? resultPayload.markdown.slice(0, 300)
      : undefined);

  return {
    vehicleNumber: vehicleNumber || "Not clearly visible",
    driverName: driverName || "Not listed",
    vehicleType: vehicleType || "Cab / Auto",
    ...(vehicleDescription ? { vehicleDescription } : {}),
    pickupLocation,
    dropLocation,
    rawSummary,
    source: "document-ai",
    scannedAt: now,
  };
}

/* ============================================================================
 * 7. Sarvam Dictate — POST /v2/dictate (with Saaras + Sarvam 105B fallback)
 *    Converts post-ride Hinglish/regional voice notes into clean 112-ready reports.
 * ========================================================================== */
async function structureIncidentWithSarvam105B(
  rawTranscript: string,
  apiKey: string,
): Promise<Record<string, unknown> | null> {
  if (!rawTranscript.trim()) return null;

  const systemPrompt = [
    "You are a safety incident log extractor for Indian commuters.",
    "The user recorded a spoken voice note in English, Hinglish, Hindi, Marathi, or another Indian language (sometimes transcribed in Devanagari or regional script).",
    "Convert it into clean English and extract every concrete detail accurately.",
    "STRICT EXTRACTION RULES:",
    "- summary: Clear 1-2 sentence factual incident summary in clean English (never Devanagari).",
    "- vehicle_or_plate: Extract ANY license plate (convert spoken letters/numbers or Devanagari like 'एम एच 01' or 'M H zero one D R 4829' into uppercase alphanumeric format like 'MH 01 DR 4829') AND/OR vehicle color/type (e.g. 'MH 01 DR 4829 • White Auto/Cab'). Use empty string ONLY if truly no vehicle/plate was mentioned.",
    "- location_mentioned: Extract EVERY route, road, highway, junction, area, pickup, drop, or landmark mentioned (in clean English spelling). Use empty string ONLY if none was mentioned.",
    "- time_mentioned: Extract any time mentioned (e.g. '11:30 PM', '10 minutes ago'), or empty string.",
    "- severity: 'HIGH' (threat, detour, unsafe driver, harassment, refusal to stop), 'MEDIUM' (uncomfortable/suspicious), or 'LOW' (minor note).",
    "- police_112_message: Concise structured 112/family message in English including severity, vehicle/plate, route/area, and summary.",
    'Return STRICT JSON ONLY with keys: {"summary":"","vehicle_or_plate":"","location_mentioned":"","time_mentioned":"","severity":"MEDIUM","police_112_message":""}. No markdown fences.',
  ].join("\n");

  const attempts = [
    {
      url: `${SARVAM_BASE_URL}/v2/chat/completions`,
      model: "sarvam-105b-conversations",
    },
    {
      url: `${SARVAM_BASE_URL}/v1/chat/completions`,
      model: "sarvam-m",
    },
  ];

  for (const attempt of attempts) {
    try {
      const res = await fetchWithTimeout(
        attempt.url,
        {
          method: "POST",
          headers: {
            "api-subscription-key": apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: attempt.model,
            temperature: 0.1,
            max_tokens: 340,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: rawTranscript },
            ],
          }),
        },
        14_000,
      );
      if (!res.ok) continue;
      const data = (await res.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content?.trim() || "";
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) continue;
      return JSON.parse(jsonMatch[0]) as Record<string, unknown>;
    } catch {
      // try next attempt
    }
  }
  return null;
}

export async function sarvamDictateIncident(params: {
  audioBlob: Blob;
  filename: string;
  languageCode?: SupportedLanguage;
}): Promise<VoiceIncidentReport> {
  const apiKey = getSarvamApiKey();
  if (!apiKey) throw new Error("SARVAM_API_KEY is not configured");

  const rawMime =
    (params.audioBlob.type || "audio/mp4").split(";")[0].trim() || "audio/mp4";
  const bytes = await params.audioBlob.arrayBuffer();
  const cleanBlob = new Blob([bytes], { type: rawMime });
  const lang = params.languageCode || "hi-IN";

  const callDictate = (withFormatting: boolean) => {
    const form = new FormData();
    form.append("file", cleanBlob, params.filename || "incident.m4a");
    // Use "auto" so speaking English stays in Latin script instead of being
    // forced into Devanagari when the user's app default language is hi-IN!
    form.append("language_code", "auto");
    if (withFormatting) {
      form.append(
        "style",
        JSON.stringify({
          preset: "clean",
          rules:
            "Write in clean English/Roman script. Format Indian vehicle registration numbers in uppercase Latin alphanumeric form (e.g. MH 01 DR 4829, GA 08 S 1234). Keep road, route, area, and landmark names accurate.",
        }),
      );
      form.append(
        "output_rules",
        "Write a clean English transcript preserving exact vehicle registration numbers (uppercase letters and digits), vehicle color/type, and exact road/route/area/landmark names.",
      );
    }
    return fetchWithTimeout(
      `${SARVAM_BASE_URL}/v2/dictate`,
      {
        method: "POST",
        headers: { "api-subscription-key": apiKey },
        body: form,
      },
      20_000,
    );
  };

  let data: Record<string, unknown> = {};
  let rawTranscript = "";

  // Attempt 1: /v2/dictate with style + plain-text output_rules
  let res = await callDictate(true);
  // Attempt 2: /v2/dictate minimal (file + language_code only) if formatting params rejected
  if (!res.ok && (res.status === 400 || res.status === 422)) {
    res = await callDictate(false);
  }

  if (res.ok) {
    data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    rawTranscript = String(
      data.transcript ?? data.text ?? data.dictated_text ?? data.output ?? "",
    ).trim();
  } else {
    // Attempt 3: Fall back cleanly to Saaras STT with auto-detect ("unknown")
    try {
      const stt = await sarvamStt({
        audioBlob: cleanBlob,
        filename: params.filename || "incident.m4a",
        languageCode: "unknown",
      });
      rawTranscript = (stt.transcript || "").trim();
    } catch (sttErr) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `Sarvam Dictate failed (HTTP ${res.status}): ${errText.slice(0, 160) || (sttErr instanceof Error ? sttErr.message : "")}`,
      );
    }
  }

  if (!rawTranscript) {
    throw new Error("Could not hear speech in recording. Try speaking closer to the mic.");
  }

  // Always extract clean English summary, vehicle/plate, route/area & severity via Sarvam 105B
  const parsed =
    (await structureIncidentWithSarvam105B(rawTranscript, apiKey)) ?? {};

  const plateFallback = extractRideFieldsFromText(rawTranscript).vehicleNumber;
  const summary =
    readStringField(parsed, ["summary"]) ||
    rawTranscript ||
    "Voice incident note recorded.";
  const vehicleOrPlate =
    readStringField(parsed, ["vehicle_or_plate", "vehicleOrPlate"]) ||
    plateFallback ||
    "Not mentioned";
  const locationMentioned =
    readStringField(parsed, ["location_mentioned", "locationMentioned"]) ||
    "Not mentioned";
  const timeMentioned =
    readStringField(parsed, ["time_mentioned", "timeMentioned"]) ||
    new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  const sevRaw = readStringField(parsed, ["severity"]).toUpperCase();
  const severity: "LOW" | "MEDIUM" | "HIGH" =
    sevRaw === "HIGH" || sevRaw === "LOW" ? sevRaw : "MEDIUM";
  const police112Message =
    readStringField(parsed, ["police_112_message", "police112Message"]) ||
    `SaathCall Incident Log (${severity}): ${summary}${
      vehicleOrPlate !== "Not mentioned" ? ` | Vehicle: ${vehicleOrPlate}` : ""
    }${locationMentioned !== "Not mentioned" ? ` | Area: ${locationMentioned}` : ""}`;

  return {
    id: `inc-${Date.now()}`,
    createdAt: new Date().toISOString(),
    language: lang,
    rawTranscript: rawTranscript || summary,
    summary,
    vehicleOrPlate,
    locationMentioned,
    timeMentioned,
    severity,
    police112Message,
    source: "dictate",
  };
}
