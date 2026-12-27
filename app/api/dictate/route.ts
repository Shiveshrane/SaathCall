import { NextRequest, NextResponse } from "next/server";
import { isSarvamConfigured, sarvamDictateIncident } from "@/lib/sarvam";
import type { SupportedLanguage, VoiceIncidentReport } from "@/lib/types";

export const dynamic = "force-dynamic";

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
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data" }, { status: 400 });
  }

  const language =
    (typeof form.get("languageCode") === "string"
      ? (form.get("languageCode") as SupportedLanguage)
      : "hi-IN") || "hi-IN";
  const isMock = String(form.get("mock") || "") === "true";

  if (isMock || !isSarvamConfigured()) {
    return NextResponse.json(
      { report: buildMockIncidentReport(language), mode: "mock" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  const file = form.get("file");
  if (!(file instanceof Blob) || file.size === 0) {
    return NextResponse.json(
      { error: "Audio recording is required." },
      { status: 400 },
    );
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      { error: "Audio clip is too large (keep under 30 seconds)." },
      { status: 413 },
    );
  }

  const filename = file instanceof File && file.name ? file.name : "incident.wav";

  try {
    const report = await sarvamDictateIncident({
      audioBlob: file,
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
