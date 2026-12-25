import DisguiseAppShell from "@/components/DisguiseAppShell";
import type { DisguiseAppId } from "@/lib/types";

export function generateStaticParams(): Array<{ app: DisguiseAppId }> {
  return [{ app: "calculator" }, { app: "notes" }, { app: "journal" }];
}

function resolveAppId(raw: string): DisguiseAppId {
  if (raw === "notes" || raw === "journal" || raw === "calculator") {
    return raw;
  }
  return "calculator";
}

export default async function DisguiseAppPage(props: {
  params: Promise<{ app: string }>;
}) {
  const { app } = await props.params;
  const appId = resolveAppId(app);

  return <DisguiseAppShell appId={appId} />;
}
