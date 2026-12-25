import { NextRequest, NextResponse } from "next/server";
import {
  getSosSession,
  hashWhatsAppAddress,
  normalizeCircleCode,
  saveSosSession,
  saveWhatsAppReplyTarget,
} from "@/lib/store";
import type { FamilyContact, TelemetryPoint } from "@/lib/types";

export const dynamic = "force-dynamic";

interface AlertNotifyBody {
  circleCode?: string;
  riderName?: string;
  triggerReason?: string;
  location?: TelemetryPoint | null;
  contacts?: FamilyContact[];
  appUrl?: string;
  isTest?: boolean;
}

function getAppUrl(request: NextRequest, bodyUrl?: string): string {
  const fromBody = bodyUrl?.trim();
  if (fromBody && /^https?:\/\//i.test(fromBody)) {
    return fromBody.replace(/\/+$/, "");
  }
  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, "");
  const host = request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || "https";
  if (host) return `${proto}://${host}`;
  return "http://localhost:3000";
}

function normalizeE164(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "");
  const normalized = digits.startsWith("+") ? digits : digits ? `+${digits}` : "";
  if (normalized.length < 10) return null;
  return normalized;
}

function buildAlertText(params: {
  riderName: string;
  circleCode: string;
  triggerReason: string;
  location: TelemetryPoint | null;
  appUrl: string;
  isTest?: boolean;
}): string {
  const trackUrl = `${params.appUrl}/family/${params.circleCode}`;
  if (params.isTest) {
    return [
      `SaathCall Test Alert — Connected!`,
      `You will receive covert live tracking alerts for ${params.riderName} here.`,
      `Live Map: ${trackUrl}`,
    ].join("\n");
  }

  const mapsLine = params.location
    ? `https://www.google.com/maps?q=${params.location.lat.toFixed(5)},${params.location.lng.toFixed(5)}`
    : "Acquiring live GPS...";
  const addressLine = params.location?.address
    ? `\nArea: ${params.location.address}`
    : "";
  const batteryLine =
    params.location && params.location.batteryPct !== null
      ? ` | Battery: ${params.location.batteryPct}%`
      : "";

  return [
    `SaathCall Alert — Open and check for ${params.riderName}`,
    `Live location active. Do NOT call loudly or mention SOS.`,
    `Status: ${params.triggerReason}${addressLine}${batteryLine}`,
    `Live Map: ${trackUrl}`,
    `Maps Pin: ${mapsLine}`,
    `Reply SAFE to stop live tracking.`,
  ].join("\n");
}

/**
 * Fires automated family SOS alerts via Twilio SMS (primary — 100 free trial SMS,
 * full custom text & clickable live map URL) or Twilio WhatsApp (when ContentSid is set).
 * Falls back to rich preview + 1-tap wa.me links when Twilio keys are unset.
 * Privacy rule: raw contact phone numbers are NEVER stored in Redis.
 */
export async function POST(request: NextRequest) {
  let body: AlertNotifyBody;
  try {
    body = (await request.json()) as AlertNotifyBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const rawCode = typeof body.circleCode === "string" ? body.circleCode.trim() : "";
  if (!rawCode) {
    return NextResponse.json({ error: "circleCode is required" }, { status: 400 });
  }

  const circleCode = normalizeCircleCode(rawCode);
  const riderName = body.riderName?.trim() || "Rider";
  const triggerReason = body.triggerReason?.trim() || "Covert SOS activated";
  const location = body.location ?? null;
  const appUrl = getAppUrl(request, body.appUrl);
  const isTest = Boolean(body.isTest);
  const trackUrl = `${appUrl}/family/${circleCode}`;

  const previewText = buildAlertText({
    riderName,
    circleCode,
    triggerReason,
    location,
    appUrl,
    isTest,
  });

  const contacts = Array.isArray(body.contacts) ? body.contacts : [];
  const waMeLinks = contacts
    .map((c) => {
      const digits = (c.whatsappNumber || "").replace(/\D/g, "");
      if (digits.length < 10) return null;
      return {
        name: c.name || "Family",
        relation: c.relation || "Family",
        url: `https://wa.me/${digits}?text=${encodeURIComponent(previewText)}`,
      };
    })
    .filter((item): item is { name: string; relation: string; url: string } => item !== null);

  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const smsFrom = process.env.TWILIO_SMS_FROM?.trim();
  const whatsappFrom =
    process.env.TWILIO_WHATSAPP_FROM?.trim() || "whatsapp:+17372508034";
  const whatsappContentSid = process.env.TWILIO_WHATSAPP_CONTENT_SID?.trim();

  let mode: "twilio" | "preview" = "preview";
  let channel: "sms" | "whatsapp" | "preview" = "preview";
  let dispatchedCount = 0;
  const errors: string[] = [];

  if (accountSid && authToken && contacts.length > 0) {
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
      accountSid,
    )}/Messages.json`;
    const authHeader = `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString(
      "base64",
    )}`;

    if (smsFrom) {
      // Primary production-grade channel: Twilio SMS (full custom text + live URL)
      mode = "twilio";
      channel = "sms";
      await Promise.all(
        contacts.map(async (contact) => {
          const to = normalizeE164(contact.whatsappNumber || "");
          if (!to) return;
          try {
            const form = new URLSearchParams({
              From: smsFrom,
              To: to,
              Body: previewText,
            });
            const res = await fetch(endpoint, {
              method: "POST",
              headers: {
                Authorization: authHeader,
                "Content-Type": "application/x-www-form-urlencoded",
              },
              body: form.toString(),
            });
            if (res.ok) {
              dispatchedCount += 1;
              await saveWhatsAppReplyTarget(hashWhatsAppAddress(to), circleCode);
            } else {
              const errJson = (await res.json().catch(() => ({}))) as {
                message?: string;
              };
              errors.push(
                `${contact.relation || contact.name || "Contact"}: ${
                  errJson.message || `HTTP ${res.status}`
                }`,
              );
            }
          } catch (err) {
            errors.push(
              `${contact.relation || "Contact"}: ${
                err instanceof Error ? err.message : "Network error"
              }`,
            );
          }
        }),
      );
    } else if (whatsappContentSid) {
      mode = "twilio";
      channel = "whatsapp";
      await Promise.all(
        contacts.map(async (contact) => {
          const e164 = normalizeE164(contact.whatsappNumber || "");
          if (!e164) return;
          const to = `whatsapp:${e164}`;
          try {
            const form = new URLSearchParams({
              From: whatsappFrom,
              To: to,
              ContentSid: whatsappContentSid,
              ContentVariables: JSON.stringify({
                "1": `${riderName} — ${trackUrl}`,
                "2": isTest
                  ? "SaathCall Test Connected"
                  : location?.address || triggerReason,
              }),
            });
            const res = await fetch(endpoint, {
              method: "POST",
              headers: {
                Authorization: authHeader,
                "Content-Type": "application/x-www-form-urlencoded",
              },
              body: form.toString(),
            });
            if (res.ok) {
              dispatchedCount += 1;
              await saveWhatsAppReplyTarget(hashWhatsAppAddress(to), circleCode);
            } else {
              const errJson = (await res.json().catch(() => ({}))) as {
                message?: string;
              };
              errors.push(
                `${contact.relation || contact.name || "Contact"}: ${
                  errJson.message || `HTTP ${res.status}`
                }`,
              );
            }
          } catch (err) {
            errors.push(
              `${contact.relation || "Contact"}: ${
                err instanceof Error ? err.message : "Network error"
              }`,
            );
          }
        }),
      );
    } else {
      errors.push(
        "Add TWILIO_SMS_FROM (your free Twilio phone number) in Vercel Environment Variables and Redeploy.",
      );
    }
  }

  if (!isTest) {
    const { session } = await getSosSession(circleCode);
    if (session) {
      const now = new Date().toISOString();
      const channelLabel = channel === "sms" ? "SMS" : "WhatsApp";
      const updated = {
        ...session,
        whatsappDispatched: mode === "twilio" && dispatchedCount > 0,
        whatsappPreviewText: previewText,
        timeline: [
          {
            id: `evt-alert-${Date.now()}`,
            type: "WHATSAPP_ALERT" as const,
            title:
              mode === "twilio" && dispatchedCount > 0
                ? `${channelLabel} SOS Alert Sent (${dispatchedCount} contact${dispatchedCount > 1 ? "s" : ""})`
                : "SOS Alert Ready (Preview Mode)",
            detail:
              mode === "twilio" && dispatchedCount > 0
                ? `Automated ${channelLabel} alert with live map link delivered.`
                : errors[0] || "Alert preview generated on dashboard.",
            timestamp: now,
          },
          ...session.timeline,
        ].slice(0, 100),
        updatedAt: now,
      };
      await saveSosSession(updated);
    }
  }

  return NextResponse.json(
    {
      mode,
      channel,
      dispatchedCount,
      errors,
      previewText,
      waMeLinks,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
