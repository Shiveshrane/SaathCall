import { NextRequest, NextResponse } from "next/server";
import { isSarvamConfigured, sarvamDocumentScan } from "@/lib/sarvam";
import type { ScannedRideInfo, SupportedLanguage } from "@/lib/types";

export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 6 * 1024 * 1024; // 6 MB

function buildMockRideScan(): ScannedRideInfo {
  return {
    vehicleNumber: "MH 01 DR 4829",
    driverName: "Suresh Yadav",
    vehicleType: "Uber Go • White Maruti Dzire",
    pickupLocation: "G Block, Bandra Kurla Complex",
    dropLocation: "16th Road, Bandra West, Mumbai",
    source: "mock",
    scannedAt: new Date().toISOString(),
  };
}

export async function POST(request: NextRequest) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data" }, { status: 400 });
  }

  const isMock = String(form.get("mock") || "") === "true";
  if (isMock || !isSarvamConfigured()) {
    return NextResponse.json(
      { ride: buildMockRideScan(), mode: "mock" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  const file = form.get("file");
  if (!(file instanceof Blob) || file.size === 0) {
    return NextResponse.json(
      { error: "Please attach a ride screenshot or vehicle plate photo." },
      { status: 400 },
    );
  }
  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json(
      { error: "Image is too large (max 6 MB)." },
      { status: 413 },
    );
  }

  const language =
    (typeof form.get("language") === "string"
      ? (form.get("language") as SupportedLanguage)
      : "en-IN") || "en-IN";
  const filename =
    file instanceof File && file.name ? file.name : "ride-screenshot.jpg";

  try {
    const ride = await sarvamDocumentScan({
      fileBlob: file,
      filename,
      language,
    });
    return NextResponse.json(
      { ride, mode: "live" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[api/doc-scan] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Sarvam Document AI could not extract ride details.",
      },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
