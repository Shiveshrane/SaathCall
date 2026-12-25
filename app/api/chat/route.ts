import { NextRequest, NextResponse } from "next/server";
import {
  isSarvamConfigured,
  sarvamDecoyChat,
  sarvamTranslateBriefing,
} from "@/lib/sarvam";
import type { ChatTurn, PersonaConfig, SupportedLanguage } from "@/lib/types";

export const dynamic = "force-dynamic";

interface ChatRequestBody {
  mode?: "decoy_turn" | "briefing_translate";
  riderName?: string;
  persona?: Pick<
    PersonaConfig,
    "displayName" | "relationLabel" | "language" | "covertReassuranceLine"
  >;
  turns?: ChatTurn[];
  latestUserTranscript?: string;
  covertSosActive?: boolean;
  summaryText?: string;
  targetLanguage?: SupportedLanguage;
}

export async function POST(request: NextRequest) {
  if (!isSarvamConfigured()) {
    return NextResponse.json(
      { error: "SARVAM_API_KEY is not configured", code: "MISSING_API_KEY" },
      { status: 503 },
    );
  }

  let body: ChatRequestBody;
  try {
    body = (await request.json()) as ChatRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    if (body.mode === "briefing_translate") {
      const summaryText = body.summaryText?.trim() || "";
      const targetLanguage = body.targetLanguage || "hi-IN";
      if (!summaryText) {
        return NextResponse.json(
          { error: "summaryText is required" },
          { status: 400 },
        );
      }
      const res = await sarvamTranslateBriefing({ summaryText, targetLanguage });
      return NextResponse.json(res, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const latestUserTranscript = body.latestUserTranscript?.trim() || "";
    if (!latestUserTranscript) {
      return NextResponse.json(
        { error: "latestUserTranscript is required" },
        { status: 400 },
      );
    }

    const persona = body.persona ?? {
      displayName: "Papa",
      relationLabel: "Father",
      language: "hi-IN" as SupportedLanguage,
      covertReassuranceLine:
        "Theek hai beta, maine tumhara live location dekh liya hai. Main gate par hi hoon.",
    };

    const result = await sarvamDecoyChat({
      riderName: body.riderName?.trim() || "Beta",
      persona,
      turns: Array.isArray(body.turns) ? body.turns : [],
      latestUserTranscript,
      covertSosActive: Boolean(body.covertSosActive),
    });

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[api/chat] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Chat request failed" },
      { status: 502 },
    );
  }
}
