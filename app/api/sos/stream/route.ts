import { NextRequest, NextResponse } from "next/server";
import { buildMockWhatsAppPreview } from "@/lib/mockData";
import {
  deleteSosSession,
  getSosSession,
  normalizeCircleCode,
  saveSosSession,
} from "@/lib/store";
import type {
  AnomalyType,
  PersonaId,
  PrismScore,
  RiderCircleConfig,
  SosSessionState,
  SosStatus,
  TelemetryPoint,
  TimelineEvent,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const MAX_TRAIL_POINTS = 200;
const MAX_TIMELINE_EVENTS = 100;

type StreamAction =
  | "START_SOS"
  | "LOCATION_UPDATE"
  | "APPEND_EVENT"
  | "SAFE_END"
  | "RESET";

interface StreamPostBody {
  circleCode?: string;
  action?: StreamAction;
  status?: SosStatus;
  triggerReason?: string | null;
  activePersona?: PersonaId | null;
  location?: Partial<TelemetryPoint>;
  anomalies?: AnomalyType[];
  prism?: PrismScore;
  prismEscalated?: boolean;
  event?: Partial<TimelineEvent>;
  whatsappPreviewText?: string | null;
  riderSnapshot?: Partial<Pick<RiderCircleConfig, "riderName" | "cabDetails" | "destination">>;
}

function makeEventId(): string {
  return `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeEmptySession(
  circleCode: string,
  riderSnapshot?: StreamPostBody["riderSnapshot"],
): SosSessionState {
  const now = new Date().toISOString();
  return {
    circleCode,
    sessionId: `ses-${Date.now()}`,
    status: "IDLE",
    triggeredAt: null,
    endedAt: null,
    triggerReason: null,
    activePersona: null,
    riderName: riderSnapshot?.riderName?.trim() || "Rider",
    cabDetails: riderSnapshot?.cabDetails?.trim() || "",
    destination: riderSnapshot?.destination?.trim() || "",
    currentLocation: null,
    trail: [],
    anomalies: [],
    latestPrism: null,
    prismEscalated: false,
    timeline: [],
    whatsappDispatched: false,
    whatsappPreviewText: null,
    updatedAt: now,
  };
}

function appendTimeline(session: SosSessionState, event: TimelineEvent): TimelineEvent[] {
  return [event, ...session.timeline].slice(0, MAX_TIMELINE_EVENTS);
}

function getAppUrl(request: NextRequest): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (envUrl) return envUrl;
  const host = request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || "http";
  if (host) return `${proto}://${host}`;
  return "http://localhost:3000";
}

function sanitizeTelemetry(raw: Partial<TelemetryPoint>): TelemetryPoint | null {
  if (typeof raw.lat !== "number" || typeof raw.lng !== "number") return null;
  if (!Number.isFinite(raw.lat) || !Number.isFinite(raw.lng)) return null;
  return {
    lat: raw.lat,
    lng: raw.lng,
    speedKmh: typeof raw.speedKmh === "number" && Number.isFinite(raw.speedKmh) ? raw.speedKmh : 0,
    heading: typeof raw.heading === "number" && Number.isFinite(raw.heading) ? raw.heading : 0,
    accuracy: typeof raw.accuracy === "number" && Number.isFinite(raw.accuracy) ? raw.accuracy : 10,
    batteryPct:
      typeof raw.batteryPct === "number" && Number.isFinite(raw.batteryPct)
        ? Math.max(0, Math.min(100, Math.round(raw.batteryPct)))
        : null,
    timestamp: typeof raw.timestamp === "string" && raw.timestamp ? raw.timestamp : new Date().toISOString(),
    address: typeof raw.address === "string" ? raw.address.trim() : undefined,
  };
}

export async function GET(request: NextRequest) {
  const rawCode = request.nextUrl.searchParams.get("code")?.trim() ?? "";
  if (!rawCode) {
    return NextResponse.json(
      { error: "Missing required query parameter: code" },
      { status: 400 },
    );
  }

  const code = normalizeCircleCode(rawCode);
  const { session, storage } = await getSosSession(code);

  return NextResponse.json(
    {
      session,
      storage,
      serverTime: new Date().toISOString(),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  let body: StreamPostBody;
  try {
    body = (await request.json()) as StreamPostBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const rawCode = typeof body.circleCode === "string" ? body.circleCode.trim() : "";
  if (!rawCode) {
    return NextResponse.json({ error: "circleCode is required" }, { status: 400 });
  }

  const code = normalizeCircleCode(rawCode);
  const { session: existing } = await getSosSession(code);

  const now = new Date().toISOString();
  const action: StreamAction = body.action ?? "LOCATION_UPDATE";

  let session: SosSessionState = existing
    ? { ...existing }
    : makeEmptySession(code, body.riderSnapshot);

  if (body.riderSnapshot?.riderName?.trim()) {
    session.riderName = body.riderSnapshot.riderName.trim();
  }
  if (body.riderSnapshot?.cabDetails !== undefined) {
    session.cabDetails = body.riderSnapshot.cabDetails.trim();
  }
  if (body.riderSnapshot?.destination !== undefined) {
    session.destination = body.riderSnapshot.destination.trim();
  }

  if (action === "RESET") {
    const { storage } = await deleteSosSession(code);
    return NextResponse.json(
      { session: null, storage },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  // If family already confirmed the rider safe, tell the rider's phone to stop GPS immediately
  if (action === "LOCATION_UPDATE" && existing?.status === "SAFE_ENDED") {
    return NextResponse.json(
      { session: existing, storage: (await getSosSession(code)).storage, remoteSafeEnded: true },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (action === "START_SOS") {
    const wasAlreadyLive = session.status === "COVERT_SOS_LIVE";
    if (!wasAlreadyLive) {
      session.sessionId = `ses-${Date.now()}`;
      session.triggeredAt = now;
      session.endedAt = null;
    }
    session.status = "COVERT_SOS_LIVE";
    session.triggerReason =
      body.triggerReason?.trim() || session.triggerReason || "Covert catchphrase triggered";
    if (body.activePersona) {
      session.activePersona = body.activePersona;
    }

    const sanitizedLoc = body.location ? sanitizeTelemetry(body.location) : null;
    if (sanitizedLoc) {
      session.currentLocation = sanitizedLoc;
      session.trail = [...session.trail, sanitizedLoc].slice(-MAX_TRAIL_POINTS);
    }
    if (Array.isArray(body.anomalies)) {
      session.anomalies = body.anomalies;
    }
    if (body.prism) {
      session.latestPrism = body.prism;
    }

    session.whatsappPreviewText =
      body.whatsappPreviewText ??
      session.whatsappPreviewText ??
      buildMockWhatsAppPreview(
        {
          riderName: session.riderName,
          cabDetails: session.cabDetails,
          destination: session.destination,
          circleCode: code,
          triggerReason: session.triggerReason,
        },
        session.currentLocation,
        getAppUrl(request),
      );

    if (!wasAlreadyLive) {
      session.timeline = appendTimeline(session, {
        id: makeEventId(),
        type: "SOS_TRIGGERED",
        title: "Covert SOS Activated",
        detail: session.triggerReason,
        timestamp: now,
        prism: body.prism,
      });
    }
  } else if (action === "LOCATION_UPDATE") {
    if (body.status) {
      session.status = body.status;
    }
    if (body.activePersona) {
      session.activePersona = body.activePersona;
    }
    const sanitizedLoc = body.location ? sanitizeTelemetry(body.location) : null;
    if (sanitizedLoc) {
      session.currentLocation = sanitizedLoc;
      session.trail = [...session.trail, sanitizedLoc].slice(-MAX_TRAIL_POINTS);
    }
    if (Array.isArray(body.anomalies)) {
      session.anomalies = body.anomalies;
    }
    if (body.prism) {
      session.latestPrism = body.prism;
    }
    if (body.whatsappPreviewText) {
      session.whatsappPreviewText = body.whatsappPreviewText;
    }
    if (body.event?.title) {
      session.timeline = appendTimeline(session, {
        id: body.event.id || makeEventId(),
        type: body.event.type || "LOCATION_UPDATE",
        title: body.event.title,
        detail: body.event.detail || "",
        timestamp: body.event.timestamp || now,
        prism: body.event.prism,
      });
    }
  } else if (action === "APPEND_EVENT") {
    if (body.prism) {
      session.latestPrism = body.prism;
    }
    if (body.prismEscalated) {
      session.prismEscalated = true;
      session.status = "COVERT_SOS_LIVE";
      if (body.triggerReason?.trim()) {
        session.triggerReason = body.triggerReason.trim();
      }
    }
    if (body.event?.title) {
      session.timeline = appendTimeline(session, {
        id: body.event.id || makeEventId(),
        type: body.event.type || "INFO",
        title: body.event.title,
        detail: body.event.detail || "",
        timestamp: body.event.timestamp || now,
        prism: body.event.prism || body.prism,
      });
    }
  } else if (action === "SAFE_END") {
    session.status = "SAFE_ENDED";
    session.endedAt = now;
    session.timeline = appendTimeline(session, {
      id: makeEventId(),
      type: "SAFE_ENDED",
      title: "Marked Safe — Tracking Stopped",
      detail: body.event?.detail || "I am safe — tracking stopped.",
      timestamp: now,
    });
  }

  session.updatedAt = now;
  const { session: saved, storage } = await saveSosSession(session);

  return NextResponse.json(
    { session: saved, storage },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
