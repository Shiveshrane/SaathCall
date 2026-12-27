import { NextRequest, NextResponse } from "next/server";
import { isSarvamConfigured, sarvamTranslate } from "@/lib/sarvam";
import type { SupportedLanguage } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_LANGS: SupportedLanguage[] = [
  "hi-IN",
  "mr-IN",
  "ta-IN",
  "te-IN",
  "kn-IN",
  "en-IN",
];

function normalizeLang(raw: unknown): SupportedLanguage {
  if (typeof raw === "string" && VALID_LANGS.includes(raw as SupportedLanguage)) {
    return raw as SupportedLanguage;
  }
  return "hi-IN";
}

export async function POST(request: NextRequest) {
  let body: {
    text?: string;
    texts?: string[];
    sourceLanguage?: SupportedLanguage | "auto";
    targetLanguage?: SupportedLanguage;
    mode?: "modern-colloquial" | "formal" | "code-mixed";
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const targetLanguage = normalizeLang(body.targetLanguage);
  const sourceLanguage =
    body.sourceLanguage === "auto"
      ? "auto"
      : body.sourceLanguage
        ? normalizeLang(body.sourceLanguage)
        : "en-IN";

  if (!isSarvamConfigured()) {
    return NextResponse.json(
      {
        translatedText: body.text || "",
        translatedTexts: Array.isArray(body.texts) ? body.texts : undefined,
        modelUsed: "fallback-unconfigured",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    if (Array.isArray(body.texts) && body.texts.length > 0) {
      const capped = body.texts.slice(0, 8);
      const results = await Promise.all(
        capped.map((t) =>
          sarvamTranslate({
            text: String(t || ""),
            sourceLanguage,
            targetLanguage,
            mode: body.mode || "modern-colloquial",
          }).catch(() => ({ translatedText: String(t || ""), modelUsed: "fallback" })),
        ),
      );
      return NextResponse.json(
        {
          translatedTexts: results.map((r) => r.translatedText),
          modelUsed: results[0]?.modelUsed || "mayura:v1",
        },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    const text = (body.text || "").trim();
    if (!text) {
      return NextResponse.json({ error: "text or texts is required" }, { status: 400 });
    }

    const result = await sarvamTranslate({
      text,
      sourceLanguage,
      targetLanguage,
      mode: body.mode || "modern-colloquial",
    });

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[api/translate] error:", err);
    return NextResponse.json(
      {
        translatedText: body.text || "",
        translatedTexts: Array.isArray(body.texts) ? body.texts : undefined,
        modelUsed: "fallback-error",
        error: err instanceof Error ? err.message : "Translation failed",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }
}
