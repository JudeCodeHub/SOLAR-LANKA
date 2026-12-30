"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ProductForm } from "@/components/dashboard/ProductForm";
import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { ApiError } from "@/lib/api/client";
import { archiveProduct, getProduct, type Product } from "@/lib/api/products";
import { getAuthToken } from "@/lib/auth-client";

export function ProductEditClient({ productId }: { productId: string }) {
  const { company } = useDashboard();
  const confirm = useConfirm();
  const [product, setProduct] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    async function load() {
      setError(null);
      try {
        const detail = await getProduct(company!.id, productId, getAuthToken());
        if (!cancelled) setProduct(detail);
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load this product.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [company, productId, reloadKey]);

  async function handleArchive() {
    if (!company) return;
    const confirmed = await confirm({ title: "Archive this product?", message: "This action cannot be reversed.", action: "Archive" });
    if (!confirmed) return;
    try {
      await archiveProduct(company.id, productId, getAuthToken());
      toast.success("Product archived");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not archive this product.");
    }
  }

  if (!company || !product) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/dashboard/products"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to products
        </Link>
        {!product.isArchived && (
          <button
            type="button"
            onClick={handleArchive}
            className="rounded-full border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 hover:border-red-200 hover:text-red-600"
          >
            Archive
          </button>
        )}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {product.isArchived && (
        <p className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
          This product is archived and no longer shown to customers.
        </p>
      )}

      <h1 className="text-xl font-semibold text-gray-900">
        {product.brand} {product.model}
      </h1>

      <ProductForm companyId={company.id} product={product} onSaved={setProduct} />
    </div>
  );
}
