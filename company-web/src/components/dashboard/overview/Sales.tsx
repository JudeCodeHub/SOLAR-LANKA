import Link from "next/link";
import { Fragment } from "react";

import { formatLkr } from "@/components/dashboard/quotation/quotation-draft";
import type { Overview } from "@/lib/api/overview";
import { DOTS, PLACES, x, y } from "@/lib/sri-lanka";

import { compact, focus, heading, nameOf, rule } from "./shared";

/** How many districts are named beside the map, which marks them all. */
const LISTED = 5;

const placeOf = (name: string) => (name in PLACES ? PLACES[name as keyof typeof PLACES] : null);

function DistrictMap({ districts }: { districts: Overview["districts"] }) {
  const most = Math.max(...districts.map((district) => district.enquiries), 1);
  return (
    <svg viewBox="0 0 400 660" aria-hidden className="h-64 w-auto shrink-0">
      {DOTS.map(([lng, lat]) => (
        <circle key={`${lng}-${lat}`} cx={x(lng)} cy={y(lat)} r="3.6" fill="#e9d5c0" />
      ))}
      {districts.map((district) => {
        const place = placeOf(district.name);
        if (!place) return null;
        const [lat, lng] = place;
        // Area, not radius, grows with the number of enquiries.
        return (
          <circle key={district.name} cx={x(lng)} cy={y(lat)} r={12 + Math.sqrt(district.enquiries / most) * 18} fill="var(--brand-orange)" opacity="0.85" stroke="#fdf6ec" strokeWidth="3">
            <title>
              {district.name}: {district.enquiries} enquiries, {district.accepted} accepted
            </title>
          </circle>
        );
      })}
    </svg>
  );
}

function Flow({ pipeline }: { pipeline: Overview["pipeline"] }) {
  const steps = [
    { label: "Enquiries", count: pipeline.enquiries, value: null },
    { label: "Quoted", count: pipeline.quoted, value: pipeline.quotedValue },
    { label: "Accepted", count: pipeline.accepted, value: pipeline.acceptedValue },
  ];
  return (
    <ol className="flex items-start">
      {steps.map((step, index) => (
        <Fragment key={step.label}>
          {index > 0 && (
            <li aria-hidden className="mx-2 mt-2 flex-1 border-b-2 border-dashed border-[#e3d3c3] pb-2 text-center text-sm font-semibold text-orange-700 sm:mx-5">
              {steps[index - 1].count ? `${Math.round((step.count / steps[index - 1].count) * 100)}%` : ""}
            </li>
          )}
          <li className="text-center">
            <span className="block text-4xl font-semibold tracking-tight text-gray-900 tabular-nums sm:text-5xl">{step.count}</span>
            <span className="block text-sm text-gray-700">{step.label}</span>
            {step.value !== null && <span className="block text-xs text-gray-600">LKR {compact(step.value)}</span>}
          </li>
        </Fragment>
      ))}
    </ol>
  );
}

export function Sales({ pipeline, districts, awaiting }: { pipeline: Overview["pipeline"]; districts: Overview["districts"]; awaiting: Overview["awaitingReply"] }) {
  return (
    <section aria-labelledby="sales">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="sales" className={heading}>
          Sales and districts
        </h2>
        <span className="text-sm text-gray-600">Pipeline: last 6 months</span>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-14">
        <div className="flex items-center gap-6">
          <DistrictMap districts={districts} />
          {districts.length === 0 && <p className="text-sm text-gray-700">No districts yet</p>}
          <ul className="min-w-0 flex-1">
            {districts.slice(0, LISTED).map((district) => (
              <li key={district.name} className={`flex items-baseline justify-between gap-3 py-2.5 text-sm ${rule}`}>
                <span className="truncate text-gray-800">{district.name}</span>
                <span className="font-semibold text-gray-900 tabular-nums">{district.enquiries}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-8">
          <Flow pipeline={pipeline} />
          <div>
            <h3 className="text-sm text-gray-600">Quotations awaiting reply</h3>
            {awaiting.length === 0 ? (
              <p className="py-3 text-sm text-gray-700">None</p>
            ) : (
              <ul>
                {awaiting.slice(0, 4).map((item) => (
                  <li key={item.deliveryId} className={rule}>
                    <Link href={`/dashboard/requests/${item.deliveryId}`} className={`flex flex-wrap items-baseline gap-x-4 py-3 text-sm hover:text-orange-700 ${focus}`}>
                      <span className="min-w-0 flex-1 truncate font-semibold text-gray-900">{nameOf(item.customerName)}</span>
                      <span className={item.daysLeft <= 7 ? "font-semibold text-red-700" : "text-gray-600"}>{item.daysLeft <= 0 ? "Expires today" : `Expires in ${item.daysLeft} ${item.daysLeft === 1 ? "day" : "days"}`}</span>
                      <span className="text-right font-semibold text-gray-900 tabular-nums sm:w-36">LKR {formatLkr(item.total)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
