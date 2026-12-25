import { NextRequest, NextResponse } from "next/server";
import {
  deleteWhatsAppReplyTarget,
  getSosSession,
  getWhatsAppReplyTarget,
  hashWhatsAppAddress,
  normalizeCircleCode,
  saveSosSession,
} from "@/lib/store";

export const dynamic = "force-dynamic";

function twimlReply(message: string): NextResponse {
  const escaped = message
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escaped}</Message></Response>`;
  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "text/xml; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Twilio incoming WhatsApp webhook.
 * Configure in Twilio Console -> WhatsApp Sandbox Settings -> "When a message comes in":
 *   https://saath-call.vercel.app/api/notify/whatsapp/webhook  (HTTP POST)
 *
 * When a family member replies "SAFE" (or "SAFE <circleCode>"), this marks the active
 * session SAFE_ENDED in Redis so the rider's phone automatically stops GPS tracking.
 */
export async function POST(request: NextRequest) {
  let from = "";
  let bodyText = "";

  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const raw = await request.text();
    const params = new URLSearchParams(raw);
    from = params.get("From")?.trim() || "";
    bodyText = params.get("Body")?.trim() || "";
  } else {
    const json = (await request.json().catch(() => ({}))) as {
      From?: string;
      Body?: string;
    };
    from = json.From?.trim() || "";
    bodyText = json.Body?.trim() || "";
  }

  const lower = bodyText.toLowerCase();
  const isSafeCommand =
    /\b(safe|reached|stop|confirmed|all\s*clear|cancel)\b/i.test(lower);

  if (!isSafeCommand) {
    return twimlReply(
      "SaathCall: Reply SAFE once your family member is safe to automatically stop live GPS tracking.",
    );
  }

  // Try explicit code in message (e.g. "SAFE ananya-9482"), else resolve via SHA-256 hash of sender
  const explicitMatch = bodyText.match(/\bsafe\s+([a-z0-9-]{4,40})\b/i);
  const phoneHash = from ? hashWhatsAppAddress(from) : "";
  let circleCode = explicitMatch?.[1]
    ? normalizeCircleCode(explicitMatch[1])
    : null;

  if (!circleCode && phoneHash) {
    circleCode = await getWhatsAppReplyTarget(phoneHash);
  }

  if (!circleCode) {
    return twimlReply(
      "SaathCall: No active tracking link found for this chat. Reply SAFE <map-code> (e.g. SAFE ananya-9482) to stop tracking.",
    );
  }

  const { session } = await getSosSession(circleCode);
  if (!session) {
    return twimlReply(
      `SaathCall: No active live tracking session found for ${circleCode}.`,
    );
  }

  const now = new Date().toISOString();
  await saveSosSession({
    ...session,
    status: "SAFE_ENDED",
    endedAt: now,
    timeline: [
      {
        id: `evt-wa-safe-${Date.now()}`,
        type: "SAFE_ENDED" as const,
        title: "Confirmed Safe via WhatsApp Reply",
        detail: "Family member replied SAFE on WhatsApp — live GPS stopped automatically.",
        timestamp: now,
      },
      ...session.timeline,
    ].slice(0, 100),
    updatedAt: now,
  });

  if (phoneHash) {
    await deleteWhatsAppReplyTarget(phoneHash);
  }

  return twimlReply(
    `Confirmed! Live GPS tracking has been stopped for ${session.riderName}. Trip data will auto-delete in 10 minutes.`,
  );
}
