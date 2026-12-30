"use client";

import { useEffect, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ProductEditor } from "@/components/dashboard/products/ProductEditor";
import { ApiError } from "@/lib/api/client";
import { getProduct, type Product } from "@/lib/api/products";
import { getAuthToken } from "@/lib/auth-client";

export function ProductEditClient({ productId }: { productId: string }) {
  const { company } = useDashboard();
  const [product, setProduct] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    getProduct(company.id, productId, getAuthToken())
      .then((detail) => {
        if (!cancelled) setProduct(detail);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load this product.");
      });
    return () => {
      cancelled = true;
    };
  }, [company, productId]);

  if (!company || !product || product.id !== productId) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  return <ProductEditor key={product.id} companyId={company.id} initial={product} />;
}
