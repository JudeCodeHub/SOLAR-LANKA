"use client";

import Link from "next/link";

import { SiteVisitStatusBadge } from "@/components/dashboard/SiteVisitStatusBadge";
import { OUTCOMES, visitLabel } from "@/components/dashboard/site-visits/labels";
import { slotLabel } from "@/components/dashboard/site-visits/time";
import type { SiteVisit } from "@/lib/api/site-visits";

export function StepVisits({ visits }: { visits: SiteVisit[] }) {
  if (visits.length === 0) return null;

  return (
    <section className="border-t border-gray-100 py-5">
      <div className="flex items-center gap-3">
        <h3 className="mr-auto text-sm font-semibold text-gray-900">Site visits</h3>
        <Link href="/dashboard/site-visits" className="text-xs font-semibold text-orange-700 underline-offset-4 hover:underline">
          Open calendar
        </Link>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {visits.map((visit) => (
          <li key={visit.id} className="flex flex-wrap items-center gap-2 text-sm text-gray-800">
            <SiteVisitStatusBadge status={visit.status} />
            <span className="font-medium">{visitLabel(visit)}</span>
            {visit.confirmedStartsAt && slotLabel(visit.confirmedStartsAt, visit.confirmedEndsAt!)}
            {visit.outcome && <span className="text-gray-500">· {OUTCOMES[visit.outcome]}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
