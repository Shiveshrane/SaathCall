import { NextRequest, NextResponse } from "next/server";
import { isSarvamConfigured, sarvamPrismEvaluate } from "@/lib/sarvam";

export const dynamic = "force-dynamic";

interface PrismRequestBody {
  transcript?: string;
  catchphrases?: string[];
  riderName?: string;
}

export async function POST(request: NextRequest) {
  if (!isSarvamConfigured()) {
    return NextResponse.json(
      { error: "SARVAM_API_KEY is not configured", code: "MISSING_API_KEY" },
      { status: 503 },
    );
  }

  let body: PrismRequestBody;
  try {
    body = (await request.json()) as PrismRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const transcript = body.transcript?.trim() || "";
  if (!transcript) {
    return NextResponse.json(
      { error: "transcript is required" },
      { status: 400 },
    );
  }

  const catchphrases = Array.isArray(body.catchphrases)
    ? body.catchphrases.map((c) => String(c).trim()).filter(Boolean)
    : [];

  try {
    const result = await sarvamPrismEvaluate({
      transcript,
      catchphrases,
      riderName: body.riderName?.trim() || "Rider",
    });
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[api/prism] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Prism evaluation failed" },
      { status: 502 },
    );
  }
}
