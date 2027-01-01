import Link from "next/link";

import { formatLkr } from "@/components/dashboard/quotation/quotation-draft";
import { MILESTONE_LABELS } from "@/lib/api/installations";
import type { Overview } from "@/lib/api/overview";

import { brand, dateText, dayOf, focus, heading, nameOf, rule, textLink, timeOf } from "./shared";

const JOBS_SHOWN = 6;

/** One dot for each step of a job, joined as far as the work has reached. */
function Track({ completed, total }: { completed: number; total: number }) {
  return (
    <span aria-hidden className="flex flex-1 items-center">
      {Array.from({ length: total }, (_, index) => (
        <span key={index} className={`flex items-center ${index ? "flex-1" : ""}`}>
          {index > 0 && <span className={`h-0.5 flex-1 ${index <= completed ? "" : "bg-[#e5dacd]"}`} style={index <= completed ? brand : undefined} />}
          {/* The filled dots are the steps done; the ringed one is the step in hand. */}
          <span className={`h-3 w-3 shrink-0 rounded-full ${index < completed ? "" : index === completed ? "border-2 border-[var(--brand-orange)] bg-white" : "bg-[#e5dacd]"}`} style={index < completed ? brand : undefined} />
        </span>
      ))}
    </span>
  );
}

const EVENTS: Record<Overview["activity"][number]["kind"], string> = {
  enquiry: "Enquiry received",
  quotation: "Quotation issued",
  accepted: "Quotation accepted",
  payment: "Payment received",
  step: "Step completed",
};

function when(at: string, now: number) {
  const day = dayOf(at);
  if (day === dayOf(now)) return timeOf(at);
  if (day === dayOf(now - 86_400_000)) return "Yesterday";
  return dateText(day, { month: "short", day: "numeric" });
}

export function Jobs({ jobs, activity, now }: { jobs: Overview["inProgress"]; activity: Overview["activity"]; now: number }) {
  return (
    <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-14">
      <section aria-labelledby="jobs">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="jobs" className={heading}>
            Jobs in progress
          </h2>
          <Link href="/dashboard/installations" className={textLink}>
            View all
          </Link>
        </div>
        {jobs.length === 0 ? (
          <p className="mt-3 text-sm text-gray-700">No jobs in progress</p>
        ) : (
          <ul className="mt-2">
            {jobs.slice(0, JOBS_SHOWN).map((job) => (
              <li key={job.installationId} className={rule}>
                <Link href={`/dashboard/installations/${job.installationId}`} className={`group grid grid-cols-1 items-center gap-x-6 gap-y-2 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_10rem] ${focus}`}>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-gray-900 group-hover:text-orange-700">{nameOf(job.customerName)}</span>
                    <span className="block truncate text-xs text-gray-600">{[job.district, job.capacityKwp && `${Number(job.capacityKwp)} kWp`].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="flex items-center">
                    <Track completed={job.completed} total={job.total} />
                    <span className="sr-only">
                      {job.completed} of {job.total} steps completed
                    </span>
                  </span>
                  <span className="text-sm text-gray-800 sm:text-right">
                    <span className="block truncate">{MILESTONE_LABELS[job.currentKind]}</span>
                    {job.delayed && <span className="block text-xs font-semibold text-red-700">Delayed</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="activity">
        <h2 id="activity" className={heading}>
          Recent activity
        </h2>
        {activity.length === 0 ? (
          <p className="mt-3 text-sm text-gray-700">No activity yet</p>
        ) : (
          <ol className="mt-4">
            {activity.map((item, index) => (
              <li key={`${item.at}-${index}`} className="relative border-l-2 border-[#eadfd3] pb-5 pl-5 last:border-transparent last:pb-0">
                <span aria-hidden className="absolute top-1.5 -left-[6px] h-2.5 w-2.5 rounded-full" style={brand} />
                <Link href={`/dashboard/${item.href}`} className={`group block ${focus}`}>
                  <span className="block text-xs text-gray-600">{when(item.at, now)}</span>
                  <span className="block text-sm font-semibold text-gray-900 group-hover:text-orange-700">{item.step ? `${MILESTONE_LABELS[item.step]} completed` : EVENTS[item.kind]}</span>
                  <span className="block truncate text-sm text-gray-700">{[nameOf(item.customerName), item.amount !== null && `LKR ${formatLkr(item.amount)}`].filter(Boolean).join(" · ")}</span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
