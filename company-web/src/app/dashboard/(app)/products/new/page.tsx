"use client";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ProductEditor } from "@/components/dashboard/products/ProductEditor";

export default function NewProductPage() {
  const { company } = useDashboard();
  if (!company) return <p className="text-sm text-gray-500">Loading...</p>;
  return <ProductEditor companyId={company.id} initial={null} />;
}
