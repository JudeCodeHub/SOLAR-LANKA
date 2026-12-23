"use client";

import { FileText } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { OfferStatusBadge } from "@/components/dashboard/OfferStatusBadge";
import { ApiError } from "@/lib/api/client";
import { listCompanyQuotations, type QuotationListItem } from "@/lib/api/quotations";
import { getAuthToken } from "@/lib/auth-client";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatTotal(total: string | null, currency: string | null) {
  if (!total) return "—";
  return `${currency ?? "LKR"} ${Number(total).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
}

export default function OffersPage() {
  const { company } = useDashboard();
  const [items, setItems] = useState<QuotationListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    async function load() {
      setError(null);
      try {
        const page = await listCompanyQuotations(company!.id, getAuthToken(), { limit: 50 });
        if (!cancelled) setItems(page.items);
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load offers.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [company]);

  if (!company || items === null) {
    if (error) {
      return <p className="text-sm text-red-600">{error}</p>;
    }
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  if (items.length === 0) {
    return (
      <div className="flex min-h-[28rem] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-amber-200 bg-white/60 px-6 py-16 text-center">
        <div
          className="flex h-14 w-14 items-center justify-center rounded-full"
          style={{ backgroundColor: "color-mix(in srgb, var(--brand-orange) 15%, white)" }}
        >
          <FileText className="h-7 w-7" style={{ color: "var(--brand-orange)" }} />
        </div>
        <div>
          <h1 className="mb-1.5 text-xl font-semibold text-gray-900">No offers yet</h1>
          <p className="mx-auto max-w-md text-sm text-gray-600">
            Start a quotation draft from an enquiry and it will show up here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-gray-900">Offers</h1>
      <div className="flex flex-col gap-3">
        {items.map((item) => (
          <Link
            key={item.quotationId}
            href={`/dashboard/enquiries/${item.deliveryId}`}
            className="flex items-center justify-between gap-4 rounded-2xl border border-white bg-white/90 p-5 shadow-sm transition-colors hover:border-amber-200"
          >
            <div>
              <p className="text-sm font-semibold text-gray-900">{item.district}</p>
              <p className="mt-1 text-xs text-gray-500">
                Revision {item.revisionNumber ?? "—"} · {formatTotal(item.total, item.currency)} · Created{" "}
                {formatDate(item.createdAt)}
              </p>
            </div>
            <OfferStatusBadge status={item.status} />
          </Link>
        ))}
      </div>
    </div>
  );
}
