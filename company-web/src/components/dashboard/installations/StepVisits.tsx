"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { SiteVisitStatusBadge } from "@/components/dashboard/SiteVisitStatusBadge";
import { OUTCOMES, PURPOSE_STEP, PURPOSES } from "@/components/dashboard/site-visits/labels";
import { slotLabel } from "@/components/dashboard/site-visits/time";
import type { MilestoneKind } from "@/lib/api/installations";
import { listInstallationVisits, type SiteVisit, type VisitPurpose } from "@/lib/api/site-visits";
import { getAuthToken } from "@/lib/auth-client";

export function StepVisits({ companyId, installationId, kind }: { companyId: string; installationId: string; kind: MilestoneKind }) {
  const [visits, setVisits] = useState<SiteVisit[]>([]);
  const purpose = (Object.keys(PURPOSE_STEP) as VisitPurpose[]).find((key) => PURPOSE_STEP[key] === kind);

  useEffect(() => {
    if (!purpose) return;
    let cancelled = false;
    listInstallationVisits(companyId, installationId, getAuthToken())
      .then((rows) => {
        if (!cancelled) setVisits(rows.filter((visit) => visit.purpose === purpose && visit.status !== "cancelled"));
      })
      // The step is usable without this list.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [companyId, installationId, purpose]);

  if (!purpose || visits.length === 0) return null;

  return (
    <section className="border-t border-gray-100 py-5">
      <div className="flex items-center gap-3">
        <h3 className="mr-auto text-sm font-semibold text-gray-900">{PURPOSES[purpose].label} visits</h3>
        <Link href="/dashboard/site-visits" className="text-xs font-semibold text-orange-700 underline-offset-4 hover:underline">
          Open calendar
        </Link>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {visits.map((visit) => (
          <li key={visit.id} className="flex flex-wrap items-center gap-2 text-sm text-gray-800">
            <SiteVisitStatusBadge status={visit.status} />
            {visit.confirmedStartsAt ? slotLabel(visit.confirmedStartsAt, visit.confirmedEndsAt!) : "Time not yet agreed"}
            {visit.outcome && <span className="text-gray-500">· {OUTCOMES[visit.outcome]}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
