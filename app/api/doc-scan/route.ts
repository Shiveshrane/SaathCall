import { NextRequest, NextResponse } from "next/server";
import { isSarvamConfigured, sarvamDocumentScan } from "@/lib/sarvam";
import type { ScannedRideInfo, SupportedLanguage } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_FILE_BYTES = 6 * 1024 * 1024; // 6 MB

function buildMockRideScan(): ScannedRideInfo {
  return {
    vehicleNumber: "MH 01 DR 4829",
    driverName: "Suresh Yadav",
    vehicleType: "Uber Go • White Maruti Dzire Sedan",
    vehicleDescription:
      "White Maruti Suzuki Dzire sedan with yellow commercial license plate and Uber Go booking details.",
    pickupLocation: "G Block, Bandra Kurla Complex",
    dropLocation: "16th Road, Bandra West, Mumbai",
    source: "mock",
    scannedAt: new Date().toISOString(),
  };
}

export async function POST(request: NextRequest) {
  const contentType = (request.headers.get("content-type") || "").toLowerCase();

  let isMock = false;
  let language: SupportedLanguage = "en-IN";
  let fileBlob: Blob | null = null;
  let filename = "ride-screenshot.jpg";

  if (contentType.includes("application/json")) {
    let body: {
      imageBase64?: string;
      mimeType?: string;
      filename?: string;
      language?: SupportedLanguage;
      mock?: boolean | string;
    };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }
    isMock = body.mock === true || body.mock === "true";
    if (typeof body.language === "string" && body.language) {
      language = body.language as SupportedLanguage;
    }
    if (body.filename) filename = body.filename;

    if (!isMock && isSarvamConfigured()) {
      const b64 = (body.imageBase64 || "").replace(/^data:[^;]+;base64,/, "").trim();
      if (!b64) {
        return NextResponse.json(
          { error: "Please attach a ride screenshot or vehicle plate photo." },
          { status: 400 },
        );
      }
      const bytes = Buffer.from(b64, "base64");
      const mime = (body.mimeType || "image/jpeg").split(";")[0].trim();
      fileBlob = new Blob([bytes], { type: mime });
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

    isMock = String(form.get("mock") || "") === "true";
    if (typeof form.get("language") === "string" && form.get("language")) {
      language = form.get("language") as SupportedLanguage;
    }

    const file = form.get("file");
    if (file instanceof Blob) {
      fileBlob = file;
      if (file instanceof File && file.name) filename = file.name;
    }
  }

  if (isMock || !isSarvamConfigured()) {
    return NextResponse.json(
      { ride: buildMockRideScan(), mode: "mock" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!fileBlob || fileBlob.size === 0) {
    return NextResponse.json(
      { error: "Please attach a ride screenshot or vehicle plate photo." },
      { status: 400 },
    );
  }
  if (fileBlob.size > MAX_FILE_BYTES) {
    return NextResponse.json(
      { error: "Image is too large (max 6 MB)." },
      { status: 413 },
    );
  }

  try {
    const ride = await sarvamDocumentScan({
      fileBlob,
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
