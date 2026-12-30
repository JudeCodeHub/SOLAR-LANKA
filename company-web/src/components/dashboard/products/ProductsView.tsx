"use client";

import { Archive, ListFilter, Package, PanelTop, Plus, Search, Zap } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { FilterDropdown } from "@/components/dashboard/FilterDropdown";
import { ApiError } from "@/lib/api/client";
import { archiveProduct, deleteProduct, listProducts, type Product, type ProductKind } from "@/lib/api/products";
import { getAuthToken } from "@/lib/auth-client";

import { ProductTable } from "./ProductTable";

type Filter = ProductKind | "all" | "archived";

const FILTERS = [
  { value: "all", label: "All", Icon: ListFilter },
  { value: "panel", label: "Solar panels", Icon: PanelTop },
  { value: "inverter", label: "Inverters", Icon: Zap },
  { value: "archived", label: "Archived", Icon: Archive },
] as const;

async function listAll(companyId: string) {
  const items: Product[] = [];
  for (;;) {
    const page = await listProducts(companyId, getAuthToken(), { limit: 100, offset: items.length });
    items.push(...page.items);
    if (page.items.length === 0 || items.length >= page.total) return items;
  }
}

export function ProductsView() {
  const { company } = useDashboard();
  const confirm = useConfirm();
  const [reloadKey, setReloadKey] = useState(0);
  const [items, setItems] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    listAll(company.id)
      .then((result) => {
        if (cancelled) return;
        setItems(result);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load products.");
      });
    return () => {
      cancelled = true;
    };
  }, [company, reloadKey]);

  async function archive(product: Product) {
    const approved = await confirm({ title: "Archive product?", message: `"${product.brand} ${product.model}" will no longer be offered. This action cannot be reversed.`, action: "Archive" });
    if (!approved) return;
    try {
      await archiveProduct(company!.id, product.id, getAuthToken());
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not archive the product.");
    }
  }

  async function remove(product: Product) {
    const approved = await confirm({ title: "Delete product?", message: `"${product.brand} ${product.model}" will be permanently deleted.`, action: "Delete" });
    if (!approved) return;
    setError(null);
    try {
      await deleteProduct(company!.id, product.id, getAuthToken());
      toast.success("Product deleted");
      setReloadKey((k) => k + 1);
    } catch (err) {
      // Shown where the person is looking; the page may be scrolled past its heading.
      toast.error(err instanceof ApiError ? err.message : "Could not delete the product.");
    }
  }

  if (!company || items === null) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  const needle = query.trim().toLowerCase();
  // Archived products are kept out of the way until asked for.
  const visible = items.filter(
    (p) =>
      (filter === "archived" ? p.isArchived : !p.isArchived && (filter === "all" || p.kind === filter)) &&
      `${p.brand} ${p.model}`.toLowerCase().includes(needle),
  );
  const add = (
    <Link
      href="/dashboard/products/new"
      className="flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm"
      style={{ backgroundColor: "var(--brand-orange)" }}
    >
      <Plus className="h-4 w-4" />
      Add product
    </Link>
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-semibold text-gray-900">Products</h1>
        {items.length > 0 && (
          <>
            <label className="flex w-64 items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 focus-within:border-orange-400">
              <Search className="h-4 w-4 text-gray-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by brand or model"
                aria-label="Search products"
                className="w-full bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
              />
            </label>
            <FilterDropdown<Filter> heading="Type" options={FILTERS} value={filter} onChange={setFilter} />
            {add}
          </>
        )}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {items.length === 0 ? (
        <div className="flex min-h-[24rem] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-amber-200 bg-white/60 px-6 py-16 text-center">
          <Package className="h-10 w-10" style={{ color: "var(--brand-orange)" }} />
          <h2 className="text-lg font-semibold text-gray-900">No products</h2>
          {add}
        </div>
      ) : visible.length === 0 ? (
        <p className="rounded-xl border border-gray-200 bg-white py-12 text-center text-sm text-gray-500">No matching products.</p>
      ) : (
        <ProductTable products={visible} onArchive={(p) => void archive(p)} onDelete={(p) => void remove(p)} />
      )}
    </div>
  );
}
