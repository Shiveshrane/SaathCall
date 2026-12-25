import FamilyDashboardClient from "@/components/FamilyDashboardClient";
import { normalizeCircleCode } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function FamilyTrackingPage(props: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await props.params;
  const normalized = normalizeCircleCode(code);
  return <FamilyDashboardClient circleCode={normalized} />;
}
