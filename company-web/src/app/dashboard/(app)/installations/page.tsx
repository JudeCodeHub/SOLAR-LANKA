"use client";

import { Wrench } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ApiError } from "@/lib/api/client";
import { listInstallations, type InstallationListItem } from "@/lib/api/installations";
import { getAuthToken } from "@/lib/auth-client";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function InstallationsPage() {
  const { company } = useDashboard();
  const [items, setItems] = useState<InstallationListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    async function load() {
      setError(null);
      try {
        const page = await listInstallations(company!.id, getAuthToken(), { limit: 50 });
        if (!cancelled) setItems(page.items);
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load installations.");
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
          <Wrench className="h-7 w-7" style={{ color: "var(--brand-orange)" }} />
        </div>
        <div>
          <h1 className="mb-1.5 text-xl font-semibold text-gray-900">No installations yet</h1>
          <p className="mx-auto max-w-md text-sm text-gray-600">
            Once a customer accepts one of your offers, the job shows up here as an installation to track.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-gray-900">Installations</h1>
      <div className="flex flex-col gap-3">
        {items.map((item) => {
          const pct = item.totalMilestones === 0 ? 0 : Math.round((item.completedMilestones / item.totalMilestones) * 100);
          return (
            <Link
              key={item.id}
              href={`/dashboard/installations/${item.id}`}
              className="flex flex-col gap-3 rounded-2xl border border-white bg-white/90 p-5 shadow-sm transition-colors hover:border-amber-200"
            >
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm font-semibold text-gray-900">
                  Installation started {formatDate(item.createdAt)}
                </p>
                <span className="text-xs font-semibold text-gray-600">
                  {item.completedMilestones}/{item.totalMilestones} milestones
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, backgroundColor: "var(--brand-orange)" }}
                />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
