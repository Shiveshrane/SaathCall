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

interface TelegramUpdate {
  message?: {
    chat?: { id: number; first_name?: string };
    text?: string;
  };
  callback_query?: {
    id: string;
    data?: string;
    message?: { chat?: { id: number } };
  };
}

async function sendTelegramMessage(
  token: string,
  chatId: number | string,
  text: string,
): Promise<void> {
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  }).catch(() => {});
}

async function answerCallbackQuery(
  token: string,
  callbackId: string,
  text: string,
): Promise<void> {
  await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ callback_query_id: callbackId, text }),
  }).catch(() => {});
}

/**
 * Helper GET endpoint: visit once in browser
 *   https://saath-call.vercel.app/api/notify/telegram/webhook?setup=1
 * to register this URL as your Telegram bot's webhook automatically!
 */
export async function GET(request: NextRequest) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    return NextResponse.json(
      { ok: false, error: "TELEGRAM_BOT_TOKEN is not set in environment variables." },
      { status: 400 },
    );
  }

  const setup = request.nextUrl.searchParams.get("setup");
  if (setup === "1") {
    const host = request.headers.get("host");
    const proto = request.headers.get("x-forwarded-proto") || "https";
    const webhookUrl = `${proto}://${host}/api/notify/telegram/webhook`;

    const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: webhookUrl }),
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json({ webhookUrl, telegramResponse: data });
  }

  return NextResponse.json({
    ok: true,
    hint: "Add ?setup=1 to register this Telegram webhook automatically.",
  });
}

/**
 * Incoming Telegram webhook:
 * - /start -> Replies immediately with the user's exact numeric Telegram Chat ID!
 * - Inline "Confirm Rider Safe" button (callback_data: "safe:<code>") OR typing "SAFE"
 *   -> Marks session SAFE_ENDED in Redis so the rider's phone automatically stops GPS.
 */
export async function POST(request: NextRequest) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    return NextResponse.json({ ok: true });
  }

  const update = (await request.json().catch(() => ({}))) as TelegramUpdate;

  // 1. Handle inline "Confirm Rider Safe (Stop GPS)" button press
  if (update.callback_query) {
    const cb = update.callback_query;
    const chatId = cb.message?.chat?.id;
    const data = cb.data || "";

    if (data.startsWith("safe:")) {
      const code = normalizeCircleCode(data.slice(5));
      const { session } = await getSosSession(code);

      if (session) {
        const now = new Date().toISOString();
        await saveSosSession({
          ...session,
          status: "SAFE_ENDED",
          endedAt: now,
          timeline: [
            {
              id: `evt-tg-safe-${Date.now()}`,
              type: "SAFE_ENDED" as const,
              title: "Confirmed Safe via Telegram",
              detail:
                "Family member tapped Confirm Safe in Telegram — live GPS stopped automatically.",
              timestamp: now,
            },
            ...session.timeline,
          ].slice(0, 100),
          updatedAt: now,
        });

        await answerCallbackQuery(token, cb.id, "Rider marked safe — GPS stopped!");
        if (chatId) {
          await deleteWhatsAppReplyTarget(hashWhatsAppAddress(`tg:${chatId}`));
          await sendTelegramMessage(
            token,
            chatId,
            `Confirmed! Live GPS tracking has been stopped for ${session.riderName}. Trip data will auto-delete in 10 minutes.`,
          );
        }
      } else {
        await answerCallbackQuery(token, cb.id, "No active session found.");
      }
    } else {
      await answerCallbackQuery(token, cb.id, "OK");
    }

    return NextResponse.json({ ok: true });
  }

  // 2. Handle text messages (/start or SAFE)
  const msg = update.message;
  const chatId = msg?.chat?.id;
  const text = msg?.text?.trim() || "";

  if (!chatId) {
    return NextResponse.json({ ok: true });
  }

  if (/^\/start\b/i.test(text) || /^\/id\b/i.test(text)) {
    await sendTelegramMessage(
      token,
      chatId,
      [
        `SaathCall Bot Connected!`,
        ``,
        `Your Telegram Chat ID is:`,
        `${chatId}`,
        ``,
        `Paste this number into SaathCall (Family tab -> Telegram Chat ID) to receive instant live location alerts.`,
      ].join("\n"),
    );
    return NextResponse.json({ ok: true });
  }

  if (/\b(safe|reached|stop|confirmed|cancel)\b/i.test(text)) {
    const explicitMatch = text.match(/\bsafe\s+([a-z0-9-]{4,40})\b/i);
    const phoneHash = hashWhatsAppAddress(`tg:${chatId}`);
    let code = explicitMatch?.[1] ? normalizeCircleCode(explicitMatch[1]) : null;
    if (!code) {
      code = await getWhatsAppReplyTarget(phoneHash);
    }

    if (!code) {
      await sendTelegramMessage(
        token,
        chatId,
        `No active tracking session linked to this chat yet. Send "SAFE <map-code>" (e.g. SAFE ananya-9482) to stop tracking.`,
      );
      return NextResponse.json({ ok: true });
    }

    const { session } = await getSosSession(code);
    if (!session) {
      await sendTelegramMessage(
        token,
        chatId,
        `No active live tracking session found for ${code}.`,
      );
      return NextResponse.json({ ok: true });
    }

    const now = new Date().toISOString();
    await saveSosSession({
      ...session,
      status: "SAFE_ENDED",
      endedAt: now,
      timeline: [
        {
          id: `evt-tg-safe-${Date.now()}`,
          type: "SAFE_ENDED" as const,
          title: "Confirmed Safe via Telegram Reply",
          detail:
            "Family member replied SAFE in Telegram — live GPS stopped automatically.",
          timestamp: now,
        },
        ...session.timeline,
      ].slice(0, 100),
      updatedAt: now,
    });
    await deleteWhatsAppReplyTarget(phoneHash);
    await sendTelegramMessage(
      token,
      chatId,
      `Confirmed! Live GPS tracking has been stopped for ${session.riderName}. Trip data will auto-delete in 10 minutes.`,
    );
    return NextResponse.json({ ok: true });
  }

  await sendTelegramMessage(
    token,
    chatId,
    `Your Telegram Chat ID is: ${chatId}\nReply SAFE during an active alert to stop live GPS tracking.`,
  );
  return NextResponse.json({ ok: true });
}
