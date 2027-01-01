import Link from "next/link";

import { visitLabel } from "@/components/dashboard/site-visits/labels";
import type { Overview } from "@/lib/api/overview";

import { dayName, focus, heading, nameOf, rule, timeOf } from "./shared";

export function NextVisit({ visits, today }: { visits: Overview["upcoming"]; today: string }) {
  const [next, ...later] = visits;

  if (!next) {
    return (
      <section aria-label="Next visit">
        <h2 className={heading}>Next visit</h2>
        <p className="mt-1 text-2xl font-semibold tracking-tight text-gray-900">No visits booked</p>
      </section>
    );
  }

  return (
    <section aria-label="Upcoming visits" className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-14">
      <Link href="/dashboard/site-visits" className={`group block rounded-lg ${focus}`}>
        <h2 className={heading}>Next visit</h2>
        <p className="mt-1 text-3xl font-semibold tracking-tight text-gray-900 group-hover:text-orange-700 sm:text-4xl">
          {dayName(next.date, today)}, {timeOf(next.startsAt)}
        </p>
        <p className="mt-2 text-lg text-gray-900">
          {[visitLabel(next), nameOf(next.customerName), next.district].filter(Boolean).join(" · ")}
        </p>
        {next.technicianName && <p className="text-sm text-gray-600">Technician: {next.technicianName}</p>}
      </Link>
      {later.length > 0 && (
        <div>
          <p className="text-sm text-gray-600">After that</p>
          <ul>
            {later.map((visit) => (
              <li key={visit.visitId} className={rule}>
                <Link href="/dashboard/site-visits" className={`flex flex-wrap items-baseline gap-x-4 py-3 text-sm hover:text-orange-700 ${focus}`}>
                  <span className="w-44 font-semibold text-gray-900">
                    {dayName(visit.date, today)}, {timeOf(visit.startsAt)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-gray-700">{[visitLabel(visit), nameOf(visit.customerName), visit.district].filter(Boolean).join(" · ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
