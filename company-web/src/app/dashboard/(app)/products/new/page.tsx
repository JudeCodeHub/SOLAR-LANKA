"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ProductForm } from "@/components/dashboard/ProductForm";

export default function NewProductPage() {
  const { company } = useDashboard();
  const router = useRouter();

  if (!company) return <p className="text-sm text-gray-500">Loading...</p>;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/dashboard/products"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to products
      </Link>
      <h1 className="text-xl font-semibold text-gray-900">Add a product</h1>
      <ProductForm
        companyId={company.id}
        onSaved={(product) => router.push(`/dashboard/products/${product.id}/edit`)}
      />
    </div>
  );
}
