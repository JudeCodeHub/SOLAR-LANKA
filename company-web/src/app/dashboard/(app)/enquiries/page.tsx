"use client";

import { Inbox } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { EnquiryStatusBadge } from "@/components/dashboard/EnquiryStatusBadge";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ApiError } from "@/lib/api/client";
import { listEnquiries, type EnquiryListItem } from "@/lib/api/enquiries";
import { getAuthToken } from "@/lib/auth-client";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function EnquiriesPage() {
  const { company } = useDashboard();
  const [items, setItems] = useState<EnquiryListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    async function load() {
      setError(null);
      try {
        const page = await listEnquiries(company!.id, getAuthToken(), { limit: 50 });
        if (!cancelled) setItems(page.items);
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load enquiries.");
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
          <Inbox className="h-7 w-7" style={{ color: "var(--brand-orange)" }} />
        </div>
        <div>
          <h1 className="mb-1.5 text-xl font-semibold text-gray-900">No enquiries yet</h1>
          <p className="mx-auto max-w-md text-sm text-gray-600">
            Customer enquiries addressed to {company.name} will show up here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-gray-900">Enquiries</h1>
      <div className="flex flex-col gap-3">
        {items.map((item) => (
          <Link
            key={item.id}
            href={`/dashboard/enquiries/${item.id}`}
            className="flex items-center justify-between gap-4 rounded-2xl border border-white bg-white/90 p-5 shadow-sm transition-colors hover:border-amber-200"
          >
            <div>
              <p className="text-sm font-semibold text-gray-900">{item.district}</p>
              <p className="mt-1 text-xs text-gray-500">Received {formatDate(item.createdAt)}</p>
            </div>
            <EnquiryStatusBadge status={item.status} />
          </Link>
        ))}
      </div>
    </div>
  );
}
