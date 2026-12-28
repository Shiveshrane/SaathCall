import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const UPSTREAM_BASE = "https://apps.sarvam.ai/api/app-runtime/";

function getConfiguredAgent() {
  const apiKey =
    process.env.SARVAM_VOICE_AGENT_API_KEY?.trim() ||
    process.env.SARVAM_API_KEY?.trim() ||
    "";
  const orgId = process.env.SARVAM_AGENT_ORG_ID?.trim() || "";
  const workspaceId = process.env.SARVAM_AGENT_WORKSPACE_ID?.trim() || "";
  const allowedAppIds = Array.from(
    new Set(
      [
        process.env.SARVAM_AGENT_APP_ID?.trim(),
        process.env.SARVAM_AGENT_APP_ID_MALE?.trim(),
        process.env.SARVAM_AGENT_APP_ID_FEMALE?.trim(),
      ].filter((id): id is string => Boolean(id)),
    ),
  );
  return { apiKey, orgId, workspaceId, allowedAppIds };
}

/**
 * Strictly allow ONLY the SDK's signed WebSocket URL handshake path for the
 * configured org/workspace/app(s) so this route can never act as an open proxy.
 */
function isAllowedSignedUrlPath(
  segments: string[],
  orgId: string,
  workspaceId: string,
  allowedAppIds: string[],
): boolean {
  if (segments.length !== 7) return false;
  return (
    segments[0] === "orgs" &&
    segments[1] === orgId &&
    segments[2] === "workspaces" &&
    segments[3] === workspaceId &&
    segments[4] === "apps" &&
    allowedAppIds.includes(segments[5]) &&
    segments[6] === "url"
  );
}

async function handleProxy(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  // Zero-cost Vercel serverless warmup ping (never contacts Sarvam upstream)
  if (req.nextUrl.searchParams.get("warm") === "1") {
    return new NextResponse(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const { apiKey, orgId, workspaceId, allowedAppIds } = getConfiguredAgent();
  if (!apiKey || !orgId || !workspaceId || allowedAppIds.length === 0) {
    return NextResponse.json(
      { error: "Sarvam Voice Agent environment variables are not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { path } = await context.params;
  if (
    !Array.isArray(path) ||
    !isAllowedSignedUrlPath(path, orgId, workspaceId, allowedAppIds)
  ) {
    return NextResponse.json(
      { error: "Disallowed voice-agent proxy path." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const encodedPath = path.map((seg) => encodeURIComponent(seg)).join("/");
  const upstreamUrl = new URL(encodedPath, UPSTREAM_BASE);

  // Forward only safe SDK handshake query parameters
  const allowedParams = ["interaction_type", "version"];
  for (const key of allowedParams) {
    const val = req.nextUrl.searchParams.get(key);
    if (val !== null && val.trim() !== "") {
      upstreamUrl.searchParams.set(key, val.trim());
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const upstreamRes = await fetch(upstreamUrl.toString(), {
      method: req.method,
      headers: {
        "X-API-Key": apiKey,
        Accept: "application/json",
      },
      body:
        req.method === "POST"
          ? await req.text()
          : undefined,
      cache: "no-store",
      signal: controller.signal,
    });

    const text = await upstreamRes.text();
    const contentType =
      upstreamRes.headers.get("content-type") || "application/json";

    return new NextResponse(text, {
      status: upstreamRes.status,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Upstream signed URL request failed";
    return NextResponse.json(
      { error: message },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return handleProxy(req, context);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return handleProxy(req, context);
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      Allow: "GET, POST, OPTIONS",
      "Cache-Control": "no-store",
    },
  });
}
