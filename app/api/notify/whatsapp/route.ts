import { NextRequest, NextResponse } from "next/server";
import { isSarvamConfigured, sarvamTranslate } from "@/lib/sarvam";
import {
  getSosSession,
  hashWhatsAppAddress,
  normalizeCircleCode,
  saveSosSession,
  saveWhatsAppReplyTarget,
} from "@/lib/store";
import type {
  FamilyContact,
  PrismScore,
  ScannedRideInfo,
  SupportedLanguage,
  TelemetryPoint,
} from "@/lib/types";

export const dynamic = "force-dynamic";

interface AlertNotifyBody {
  circleCode?: string;
  riderName?: string;
  triggerReason?: string;
  location?: TelemetryPoint | null;
  contacts?: FamilyContact[];
  appUrl?: string;
  isTest?: boolean;
  urgency?: "NORMAL" | "HIGH";
  prism?: PrismScore | null;
  rideInfo?: ScannedRideInfo | null;
  mockMode?: boolean;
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

function buildAlertParts(params: {
  riderName: string;
  circleCode: string;
  triggerReason: string;
  location: TelemetryPoint | null;
  appUrl: string;
  isTest?: boolean;
  urgency?: "NORMAL" | "HIGH";
  prism?: PrismScore | null;
  rideInfo?: ScannedRideInfo | null;
}): { bodyText: string; linksBlock: string; fullText: string } {
  const trackUrl = `${params.appUrl}/family/${params.circleCode}`;
  if (params.isTest) {
    const bodyText = [
      `SaathCall Test Alert — Connected!`,
      `This chat will receive instant covert safety alerts for ${params.riderName}.`,
    ].join("\n");
    const linksBlock = `Live Map: ${trackUrl}`;
    return { bodyText, linksBlock, fullText: `${bodyText}\n\n${linksBlock}` };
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
  const rideLine = params.rideInfo
    ? `\nRide: ${[
        params.rideInfo.vehicleNumber,
        params.rideInfo.driverName !== "Not listed" ? params.rideInfo.driverName : "",
        params.rideInfo.vehicleType,
      ]
        .filter(Boolean)
        .join(" • ")}${
        params.rideInfo.vehicleDescription
          ? `\nVehicle Visuals: ${params.rideInfo.vehicleDescription}`
          : ""
      }`
    : "";
  const prismLine = params.prism
    ? `\nSarvam Prism: Phrase ${Math.round(
        params.prism.safePhraseTriggered * 100,
      )}% | Distress ${Math.round(
        params.prism.distressProbability * 100,
      )}% | Urgency ${params.prism.urgencyLevel}/10`
    : "";

  const header =
    params.urgency === "HIGH"
      ? `URGENT SaathCall SOS — ${params.riderName} Needs Immediate Check!`
      : `SaathCall Alert — Open and check for ${params.riderName}`;

  const bodyText = [
    header,
    `Live location is active. Do NOT call loudly or mention SOS.`,
    `Status: ${params.triggerReason}${rideLine}${prismLine}${addressLine}${batteryLine}`,
  ].join("\n");

  const isOneTimeLink = params.circleCode.startsWith("trip-");
  const linksBlock = [
    isOneTimeLink
      ? `One-Time Live Map (This Trip Only — Auto-Deletes After Safe-End): ${trackUrl}`
      : `Open Live Map: ${trackUrl}`,
    `Google Maps Pin: ${mapsLine}`,
  ].join("\n");

  return {
    bodyText,
    linksBlock,
    fullText: `${bodyText}\n\n${linksBlock}`,
  };
}

/**
 * Fires automated family SOS alerts via Telegram Bot API (100% free, instant push,
 * interactive "Confirm Rider Safe" button, custom text & clickable live map URL).
 * Also keeps rich alert preview + 1-tap wa.me links as fallback.
 * Privacy rule: raw contact phone numbers and Telegram IDs are NEVER stored in Redis.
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
  const mapsUrl = location
    ? `https://www.google.com/maps?q=${location.lat.toFixed(5)},${location.lng.toFixed(5)}`
    : null;

  const alertParts = buildAlertParts({
    riderName,
    circleCode,
    triggerReason,
    location,
    appUrl,
    isTest,
    urgency: body.urgency,
    prism: body.prism,
    rideInfo: body.rideInfo ?? null,
  });
  const previewText = alertParts.fullText;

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

  const telegramToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const defaultTelegramChatId = process.env.TELEGRAM_DEFAULT_CHAT_ID?.trim();

  // Map each unique Telegram chat ID -> that family member's preferred language
  const chatLangMap = new Map<string, SupportedLanguage>();
  for (const c of contacts) {
    const cid = (c.telegramChatId || "").trim();
    if (/^-?\d{5,20}$/.test(cid) && !chatLangMap.has(cid)) {
      chatLangMap.set(cid, c.preferredLanguage || "en-IN");
    }
  }
  if (
    defaultTelegramChatId &&
    /^-?\d{5,20}$/.test(defaultTelegramChatId) &&
    !chatLangMap.has(defaultTelegramChatId)
  ) {
    chatLangMap.set(defaultTelegramChatId, "en-IN");
  }
  const targetEntries = Array.from(chatLangMap.entries());

  // Translate alert body once per unique non-English family language via Sarvam Mayura (mayura:v1)
  const translatedByLang = new Map<SupportedLanguage, string>();
  translatedByLang.set("en-IN", alertParts.fullText);

  const allowLiveTranslate =
    !body.mockMode &&
    isSarvamConfigured() &&
    process.env.NEXT_PUBLIC_DEFAULT_MOCK !== "force-mock";

  if (telegramToken && targetEntries.length > 0 && allowLiveTranslate) {
    const uniqueNonEn = Array.from(
      new Set(targetEntries.map(([, lang]) => lang).filter((l) => l !== "en-IN")),
    );
    await Promise.all(
      uniqueNonEn.map(async (lang) => {
        try {
          const { translatedText } = await sarvamTranslate({
            text: alertParts.bodyText,
            sourceLanguage: "en-IN",
            targetLanguage: lang,
            mode: "modern-colloquial",
          });
          translatedByLang.set(
            lang,
            `${translatedText}\n\n${alertParts.linksBlock}`,
          );
        } catch {
          translatedByLang.set(lang, alertParts.fullText);
        }
      }),
    );
  }

  let mode: "telegram" | "preview" = "preview";
  let channel: "telegram" | "preview" = "preview";
  let dispatchedCount = 0;
  const errors: string[] = [];

  if (telegramToken && targetEntries.length > 0) {
    mode = "telegram";
    channel = "telegram";
    const tgEndpoint = `https://api.telegram.org/bot${telegramToken}/sendMessage`;

    const inlineKeyboard: Array<
      Array<{ text: string; url?: string; callback_data?: string }>
    > = [[{ text: "Open Live Moving Map", url: trackUrl }]];

    if (mapsUrl) {
      inlineKeyboard.push([{ text: "Open Google Maps Pin", url: mapsUrl }]);
    }
    if (!isTest) {
      inlineKeyboard.push([
        {
          text: "Confirm Rider Safe (Stop GPS)",
          callback_data: `safe:${circleCode}`,
        },
      ]);
    }

    await Promise.all(
      targetEntries.map(async ([chatId, preferredLang]) => {
        const messageText =
          translatedByLang.get(preferredLang) ?? alertParts.fullText;
        try {
          const res = await fetch(tgEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: chatId,
              text: messageText,
              disable_web_page_preview: false,
              reply_markup: {
                inline_keyboard: inlineKeyboard,
              },
            }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            description?: string;
          };
          if (res.ok && data.ok) {
            dispatchedCount += 1;
            await saveWhatsAppReplyTarget(
              hashWhatsAppAddress(`tg:${chatId}`),
              circleCode,
            );
          } else {
            errors.push(
              `Telegram (${chatId}): ${data.description || `HTTP ${res.status}`}`,
            );
          }
        } catch (err) {
          errors.push(
            `Telegram (${chatId}): ${
              err instanceof Error ? err.message : "Network error"
            }`,
          );
        }
      }),
    );
  } else if (telegramToken && targetEntries.length === 0) {
    errors.push(
      "Add a Telegram Chat ID on a family member (or set TELEGRAM_DEFAULT_CHAT_ID in Vercel).",
    );
  }

  if (!isTest) {
    const { session } = await getSosSession(circleCode);
    if (session) {
      const now = new Date().toISOString();
      const updated = {
        ...session,
        whatsappDispatched: mode === "telegram" && dispatchedCount > 0,
        whatsappPreviewText: previewText,
        timeline: [
          {
            id: `evt-alert-${Date.now()}`,
            type: "WHATSAPP_ALERT" as const,
            title:
              mode === "telegram" && dispatchedCount > 0
                ? `Telegram SOS Alert Sent (${dispatchedCount} chat${dispatchedCount > 1 ? "s" : ""})`
                : "SOS Alert Ready (Preview Mode)",
            detail:
              mode === "telegram" && dispatchedCount > 0
                ? "Instant push alert with Live Map & Confirm Safe button delivered."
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
