export const instant = false;

import { InstallationDetailClient } from "@/components/dashboard/installations/InstallationDetailClient";

export default async function InstallationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <InstallationDetailClient installationId={id} />;
}
