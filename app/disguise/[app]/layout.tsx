import type { Metadata } from "next";
import { DISGUISE_APPS } from "@/lib/mockData";
import type { DisguiseAppId } from "@/lib/types";

function resolveAppId(raw: string): DisguiseAppId {
  if (raw === "notes" || raw === "journal" || raw === "calculator") {
    return raw;
  }
  return "calculator";
}

export async function generateMetadata(props: {
  params: Promise<{ app: string }>;
}): Promise<Metadata> {
  const { app } = await props.params;
  const meta = DISGUISE_APPS[resolveAppId(app)];

  return {
    title: meta.appName,
    description: meta.tagline,
    manifest: meta.manifestPath,
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: meta.shortName,
    },
    icons: {
      icon: [{ url: meta.iconPath, sizes: "192x192", type: "image/png" }],
      apple: [{ url: meta.iconPath, sizes: "192x192", type: "image/png" }],
    },
  };
}

export default function DisguiseAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
