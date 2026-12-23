export const instant = false;

import { ProductEditClient } from "@/components/dashboard/ProductEditClient";

export default async function ProductEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProductEditClient productId={id} />;
}
