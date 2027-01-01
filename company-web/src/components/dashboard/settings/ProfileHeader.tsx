"use client";

import { Building2 } from "lucide-react";
import Image from "next/image";

import { useDashboard } from "@/components/dashboard/DashboardContext";

/** Who these settings belong to: a sunrise cover with the company's logo on it. */
export function ProfileHeader() {
  const { company } = useDashboard();
  const logo = company?.logo?.url;
  const details = [company?.serviceDistricts.join(", "), company?.contactEmail].filter(Boolean).join(" · ");

  return (
    <header>
      <div className="h-28 overflow-hidden rounded-t-[1.7rem] bg-[linear-gradient(100deg,#1c120c,#3a1d0c)] sm:h-36">
        <svg aria-hidden viewBox="0 0 340 120" preserveAspectRatio="xMaxYMax meet" className="h-full w-full">
          <circle cx="230" cy="120" r="115" fill="#FF6A1A" opacity="0.14" />
          <circle cx="230" cy="120" r="80" fill="#FF6A1A" opacity="0.34" />
          <circle cx="230" cy="120" r="48" fill="#FFB347" />
        </svg>
      </div>
      <div className="flex flex-col gap-3 px-5 pb-5 sm:flex-row sm:items-end sm:gap-5 sm:px-7">
        <span className="-mt-12 grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-full bg-[#fff5ea] ring-4 ring-white">
          {logo ? <Image src={logo} alt="" width={96} height={96} className="h-full w-full object-cover" unoptimized /> : <Building2 aria-hidden className="h-9 w-9 text-gray-400" />}
        </span>
        <div className="min-w-0 flex-1 sm:pt-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="truncate text-2xl font-semibold tracking-tight text-gray-900">{company?.name}</h1>
            {company?.publicationStatus === "approved" && <span className="rounded-md bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">Approved listing</span>}
          </div>
          {details && <p className="truncate text-sm text-gray-600">{details}</p>}
        </div>
      </div>
    </header>
  );
}
