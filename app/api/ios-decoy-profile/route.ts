import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type DecoyKey = "calculator" | "journal" | "notes";

const DECOY_PROFILES: Record<
  DecoyKey,
  {
    label: string;
    iconFile: string;
    routeSlug: string;
    payloadUuid: string;
    clipUuid: string;
    identifier: string;
  }
> = {
  calculator: {
    label: "Calculator",
    iconFile: "calc-192.png",
    routeSlug: "calculator",
    payloadUuid: "6D7F8E1A-4C2B-4B9E-9A11-100000000001",
    clipUuid: "6D7F8E1A-4C2B-4B9E-9A11-200000000001",
    identifier: "com.shiveshrane.saathcall.decoy.calculator",
  },
  journal: {
    label: "Journal",
    iconFile: "journal-192.png",
    routeSlug: "journal",
    payloadUuid: "6D7F8E1A-4C2B-4B9E-9A11-100000000002",
    clipUuid: "6D7F8E1A-4C2B-4B9E-9A11-200000000002",
    identifier: "com.shiveshrane.saathcall.decoy.journal",
  },
  notes: {
    label: "Notes",
    iconFile: "notes-192.png",
    routeSlug: "notes",
    payloadUuid: "6D7F8E1A-4C2B-4B9E-9A11-100000000003",
    clipUuid: "6D7F8E1A-4C2B-4B9E-9A11-200000000003",
    identifier: "com.shiveshrane.saathcall.decoy.notes",
  },
};

function resolveDecoy(raw: string | null): DecoyKey {
  const clean = (raw || "").trim().toLowerCase();
  if (clean === "journal") return "journal";
  if (clean === "notes") return "notes";
  return "calculator";
}

function loadIconBase64(filename: string): string {
  try {
    const iconPath = path.join(process.cwd(), "public", "icons", filename);
    return fs.readFileSync(iconPath).toString("base64");
  } catch {
    return "";
  }
}

function resolveOrigin(req: NextRequest): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, "");
  const proto = req.headers.get("x-forwarded-proto") || "https";
  const host = req.headers.get("host") || "saath-call.vercel.app";
  return `${proto}://${host}`;
}

/**
 * Generates an installable iOS `.mobileconfig` WebClip profile with the real
 * Calculator / Journal / Notes icon embedded so iPhone users can drop the decoy
 * icon straight onto their Home Screen in 2 taps — zero Apple Shortcuts typing!
 */
export async function GET(req: NextRequest) {
  const key = resolveDecoy(req.nextUrl.searchParams.get("app"));
  const meta = DECOY_PROFILES[key];
  const origin = resolveOrigin(req);
  const targetUrl = `${origin}/disguise/${meta.routeSlug}`;
  const iconBase64 = loadIconBase64(meta.iconFile);

  const iconBlock = iconBase64
    ? `      <key>Icon</key>\n      <data>${iconBase64}</data>\n`
    : "";

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>FullScreen</key>
      <true/>
${iconBlock}      <key>IgnoreManifestScope</key>
      <false/>
      <key>IsRemovable</key>
      <true/>
      <key>Label</key>
      <string>${meta.label}</string>
      <key>PayloadDescription</key>
      <string>Adds the ${meta.label} Home Screen icon.</string>
      <key>PayloadDisplayName</key>
      <string>${meta.label} Icon</string>
      <key>PayloadIdentifier</key>
      <string>${meta.identifier}.webclip</string>
      <key>PayloadType</key>
      <string>com.apple.webClip.managed</string>
      <key>PayloadUUID</key>
      <string>${meta.clipUuid}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>Precomposed</key>
      <true/>
      <key>URL</key>
      <string>${targetUrl}</string>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>Installs a standalone ${meta.label} Home Screen icon.</string>
  <key>PayloadDisplayName</key>
  <string>${meta.label}</string>
  <key>PayloadIdentifier</key>
  <string>${meta.identifier}</string>
  <key>PayloadOrganization</key>
  <string>${meta.label}</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${meta.payloadUuid}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/x-apple-aspen-config; charset=utf-8",
      "Content-Disposition": `attachment; filename="${meta.routeSlug}.mobileconfig"`,
      "Cache-Control": "no-store",
    },
  });
}
