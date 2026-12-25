import DisguiseAppShell from "@/components/DisguiseAppShell";
import type { DisguiseAppId } from "@/lib/types";

export const dynamic = "force-dynamic";

function resolveAppId(raw: string): DisguiseAppId {
  if (raw === "notes" || raw === "journal" || raw === "calculator") {
    return raw;
  }
  return "calculator";
}

export default async function DisguiseAppPage(props: {
  params: Promise<{ app: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const [{ app }, { mode }] = await Promise.all([props.params, props.searchParams]);
  const appId = resolveAppId(app);
  const modeOverride = mode === "fail" || mode === "app" ? mode : undefined;

  return <DisguiseAppShell appId={appId} modeOverride={modeOverride} />;
}
