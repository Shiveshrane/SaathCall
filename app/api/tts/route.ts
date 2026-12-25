import { NextRequest, NextResponse } from "next/server";
import { isSarvamConfigured, sarvamTts } from "@/lib/sarvam";
import type { SupportedLanguage, VoiceGender } from "@/lib/types";

export const dynamic = "force-dynamic";

interface TtsRequestBody {
  text?: string;
  languageCode?: SupportedLanguage;
  voiceGender?: VoiceGender;
}

export async function POST(request: NextRequest) {
  if (!isSarvamConfigured()) {
    return NextResponse.json(
      { error: "SARVAM_API_KEY is not configured", code: "MISSING_API_KEY" },
      { status: 503 },
    );
  }

  let body: TtsRequestBody;
  try {
    body = (await request.json()) as TtsRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const text = body.text?.trim() || "";
  if (!text) {
    return NextResponse.json({ error: "text is required" }, { status: 400 });
  }

  try {
    const result = await sarvamTts({
      text,
      languageCode: body.languageCode || "hi-IN",
      voiceGender: body.voiceGender || "female",
    });
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[api/tts] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "TTS request failed" },
      { status: 502 },
    );
  }
}
