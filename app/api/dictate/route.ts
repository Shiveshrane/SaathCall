import { NextRequest, NextResponse } from "next/server";
import { isSarvamConfigured, sarvamDictateIncident } from "@/lib/sarvam";
import type { SupportedLanguage, VoiceIncidentReport } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB (~30s WAV/WebM)

function buildMockIncidentReport(language: SupportedLanguage): VoiceIncidentReport {
  const now = new Date();
  const timeStr = now.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return {
    id: `inc-${Date.now()}`,
    createdAt: now.toISOString(),
    language,
    rawTranscript:
      "Driver ne Western Express Highway pe wrong service lane le liya tha, cab number MH 01 DR 4829, maine Papa ka call kiya aur Bandra Reclamation signal pe utar gayi.",
    summary:
      "Cab driver took an unscheduled detour onto a dimly lit service lane off Western Express Highway. Rider initiated a covert decoy call and safely exited near Bandra Reclamation signal.",
    vehicleOrPlate: "MH 01 DR 4829 (White Maruti Dzire)",
    locationMentioned: "Western Express Highway / Bandra Reclamation Signal",
    timeMentioned: timeStr,
    severity: "HIGH",
    police112Message: `SaathCall Incident Report (HIGH) • ${timeStr} • Vehicle: MH 01 DR 4829 • Area: Western Express Highway / Bandra Reclamation Signal • Summary: Driver took an unscheduled detour onto a dark service lane; rider exited safely at signal.`,
    source: "mock",
  };
}

export async function POST(request: NextRequest) {
  const contentType = (request.headers.get("content-type") || "").toLowerCase();

  let language: SupportedLanguage = "hi-IN";
  let isMock = false;
  let audioBlob: Blob | null = null;
  let filename = "incident.wav";

  if (contentType.includes("application/json")) {
    let body: {
      audioBase64?: string;
      mimeType?: string;
      filename?: string;
      languageCode?: SupportedLanguage;
      mock?: boolean | string;
    };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }
    if (typeof body.languageCode === "string" && body.languageCode) {
      language = body.languageCode as SupportedLanguage;
    }
    isMock = body.mock === true || body.mock === "true";
    if (body.filename) filename = body.filename;

    if (!isMock && isSarvamConfigured()) {
      const b64 = (body.audioBase64 || "").replace(/^data:[^;]+;base64,/, "").trim();
      if (!b64) {
        return NextResponse.json(
          { error: "Audio recording is required." },
          { status: 400 },
        );
      }
      const bytes = Buffer.from(b64, "base64");
      const mime = (body.mimeType || "audio/mp4").split(";")[0].trim();
      audioBlob = new Blob([bytes], { type: mime });
    }
  } else {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Expected multipart/form-data or application/json" },
        { status: 400 },
      );
    }

    if (typeof form.get("languageCode") === "string" && form.get("languageCode")) {
      language = form.get("languageCode") as SupportedLanguage;
    }
    isMock = String(form.get("mock") || "") === "true";

    const file = form.get("file");
    if (file instanceof Blob) {
      audioBlob = file;
      if (file instanceof File && file.name) filename = file.name;
    }
  }

  if (isMock || !isSarvamConfigured()) {
    return NextResponse.json(
      { report: buildMockIncidentReport(language), mode: "mock" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!audioBlob || audioBlob.size === 0) {
    return NextResponse.json(
      { error: "Audio recording is required." },
      { status: 400 },
    );
  }
  if (audioBlob.size > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      { error: "Audio clip is too large (keep under 30 seconds)." },
      { status: 413 },
    );
  }

  try {
    const report = await sarvamDictateIncident({
      audioBlob,
      filename,
      languageCode: language,
    });
    return NextResponse.json(
      { report, mode: "live" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[api/dictate] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Sarvam Dictate could not process the voice report.",
      },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
