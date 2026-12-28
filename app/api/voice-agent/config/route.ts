import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function readVoiceAgentEnv() {
  const apiKey =
    process.env.SARVAM_VOICE_AGENT_API_KEY?.trim() ||
    process.env.SARVAM_API_KEY?.trim() ||
    "";
  const orgId = process.env.SARVAM_AGENT_ORG_ID?.trim() || "";
  const workspaceId = process.env.SARVAM_AGENT_WORKSPACE_ID?.trim() || "";
  const defaultAppId = process.env.SARVAM_AGENT_APP_ID?.trim() || "";
  const maleAppId =
    process.env.SARVAM_AGENT_APP_ID_MALE?.trim() || defaultAppId;
  const femaleAppId =
    process.env.SARVAM_AGENT_APP_ID_FEMALE?.trim() || defaultAppId;
  const appId = defaultAppId || maleAppId || femaleAppId;
  const versionRaw = process.env.SARVAM_AGENT_VERSION?.trim() || "";
  const versionNum = versionRaw ? Number(versionRaw) : undefined;
  const version =
    versionNum !== undefined && Number.isFinite(versionNum) && versionNum > 0
      ? versionNum
      : undefined;

  const enabled = Boolean(apiKey && orgId && workspaceId && appId);
  return {
    enabled,
    orgId,
    workspaceId,
    appId,
    maleAppId,
    femaleAppId,
    version,
  };
}

export async function GET() {
  const {
    enabled,
    orgId,
    workspaceId,
    appId,
    maleAppId,
    femaleAppId,
    version,
  } = readVoiceAgentEnv();

  if (!enabled) {
    return NextResponse.json(
      { enabled: false },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      enabled: true,
      orgId,
      workspaceId,
      appId,
      maleAppId,
      femaleAppId,
      ...(version !== undefined ? { version } : {}),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
