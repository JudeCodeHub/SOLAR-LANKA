export const instant = false;

import { EnquiryDetailClient } from "@/components/dashboard/EnquiryDetailClient";

export default async function EnquiryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EnquiryDetailClient key={id} deliveryId={id} />;
}
