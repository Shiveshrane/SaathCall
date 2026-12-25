import { NextRequest, NextResponse } from "next/server";
import { isSarvamConfigured, sarvamStt } from "@/lib/sarvam";
import type { SupportedLanguage } from "@/lib/types";

export const dynamic = "force-dynamic";

const MAX_AUDIO_BYTES = 2 * 1024 * 1024; // 2 MB guardrail (~8s audio clip)

export async function POST(request: NextRequest) {
  if (!isSarvamConfigured()) {
    return NextResponse.json(
      { error: "SARVAM_API_KEY is not configured", code: "MISSING_API_KEY" },
      { status: 503 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data with an audio file" },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof Blob)) {
    return NextResponse.json(
      { error: "Missing audio file field" },
      { status: 400 },
    );
  }

  if (file.size === 0 || file.size > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      { error: "Audio clip must be between 1 byte and 2 MB (max 8 seconds)" },
      { status: 400 },
    );
  }

  const langRaw = formData.get("languageCode");
  const languageCode =
    typeof langRaw === "string" && langRaw.trim()
      ? (langRaw.trim() as SupportedLanguage)
      : "unknown";
  const filename =
    "name" in file && typeof file.name === "string" && file.name
      ? file.name
      : "clip.webm";

  try {
    const result = await sarvamStt({
      audioBlob: file,
      filename,
      languageCode,
    });
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[api/stt] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "STT request failed" },
      { status: 502 },
    );
  }
}
