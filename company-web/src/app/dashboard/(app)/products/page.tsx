"use client";

import { Package } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ApiError } from "@/lib/api/client";
import { listProducts, type Product } from "@/lib/api/products";
import { getAuthToken } from "@/lib/auth-client";

export default function ProductsPage() {
  const { company } = useDashboard();
  const [items, setItems] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    async function load() {
      setError(null);
      try {
        const page = await listProducts(company!.id, getAuthToken(), { limit: 50 });
        if (!cancelled) setItems(page.items);
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load products.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [company]);

  if (!company || items === null) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  const visible = items.filter((p) => (showArchived ? p.isArchived : !p.isArchived));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold text-gray-900">Products</h1>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="text-xs font-medium text-gray-500 underline hover:text-gray-800"
          >
            {showArchived ? "Show active" : "Show archived"}
          </button>
          <Link
            href="/dashboard/products/new"
            className="rounded-full px-4 py-2 text-sm font-semibold text-white"
            style={{ backgroundColor: "var(--brand-orange)" }}
          >
            Add product
          </Link>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="flex min-h-[20rem] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-amber-200 bg-white/60 px-6 py-16 text-center">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full"
            style={{ backgroundColor: "color-mix(in srgb, var(--brand-orange) 15%, white)" }}
          >
            <Package className="h-7 w-7" style={{ color: "var(--brand-orange)" }} />
          </div>
          <div>
            <h2 className="mb-1.5 text-lg font-semibold text-gray-900">
              {showArchived ? "No archived products" : "No products yet"}
            </h2>
            {!showArchived && (
              <p className="mx-auto max-w-md text-sm text-gray-600">
                List your own panels and inverters so customers can see what you offer.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((product) => (
            <Link
              key={product.id}
              href={product.isArchived ? "#" : `/dashboard/products/${product.id}/edit`}
              className={`flex flex-col gap-2 rounded-2xl border border-white bg-white/90 p-5 shadow-sm transition-colors ${product.isArchived ? "pointer-events-none opacity-60" : "hover:border-amber-200"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-gray-900">
                  {product.brand} {product.model}
                </p>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-gray-600">
                  {product.kind}
                </span>
              </div>
              {product.indicativePrice && (
                <p className="text-xs text-gray-600">
                  {product.currency} {Number(product.indicativePrice).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  {product.isDemoPrice && " (placeholder)"}
                </p>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
