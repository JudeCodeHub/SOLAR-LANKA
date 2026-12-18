"use client";

import { Award, CheckCircle2, MapPin, Wrench } from "lucide-react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import { useDashboard } from "@/components/dashboard/DashboardContext";

const PROFILE_FIELDS = [
  "description",
  "contactEmail",
  "contactPhone",
  "website",
  "officeAddress",
] as const;

function Tile({
  icon: Icon,
  label,
  value,
  caption,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  caption: string;
}) {
  return (
    <div className="rounded-2xl border border-white bg-white/90 p-5 shadow-sm">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-500">
        <Icon className="h-4 w-4" style={{ color: "var(--brand-orange)" }} />
        {label}
      </div>
      <p className="text-2xl font-semibold text-gray-900">{value}</p>
      <p className="mt-1 text-sm text-gray-500">{caption}</p>
    </div>
  );
}

export default function OverviewPage() {
  const { company } = useDashboard();

  if (!company) return <p className="text-sm text-gray-500">Loading...</p>;

  const filled = PROFILE_FIELDS.filter((field) => Boolean(company[field])).length;
  const completeness = Math.round(
    ((filled + (company.logo ? 1 : 0)) / (PROFILE_FIELDS.length + 1)) * 100,
  );
  const memberSince = new Date(company.createdAt).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="flex flex-col gap-6">
      <div
        className="rounded-2xl border border-white p-6"
        style={{
          background:
            "radial-gradient(120% 140% at 0% 0%, white 0%, white 45%, color-mix(in srgb, var(--brand-orange) 16%, white) 100%)",
        }}
      >
        <div className="flex items-center gap-3">
          <CheckCircle2 className="h-6 w-6" style={{ color: "var(--brand-orange)" }} />
          <h1 className="text-xl font-semibold text-gray-900">{company.name} is live on Solar Lanka</h1>
        </div>
        <p className="mt-2 text-sm text-gray-600">
          Visible to customers since {memberSince}. The enquiries, offers, and installations workspace is
          on its way — your profile is the best place to invest right now.
        </p>
      </div>

      <section aria-label="Key figures" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile
          icon={CheckCircle2}
          label="Profile completeness"
          value={`${completeness}%`}
          caption={completeness < 100 ? "Add more details to stand out" : "Your profile is complete"}
        />
        <Tile
          icon={MapPin}
          label="Districts covered"
          value={String(company.serviceDistricts.length)}
          caption="Where customers can find you"
        />
        <Tile
          icon={Wrench}
          label="Services offered"
          value={String(company.services.length)}
          caption="Listed on your public profile"
        />
        <Tile
          icon={Award}
          label="Credentials on file"
          value={String(company.declaredCredentials.length)}
          caption="Registrations and certifications"
        />
      </section>

      <section className="rounded-2xl border border-white bg-white/90 p-6">
        <h2 className="text-base font-semibold text-gray-900">Finish setting up your profile</h2>
        <p className="mt-1 text-sm text-gray-600">
          A complete profile with a logo, description, and credentials earns more trust from customers
          browsing the directory.
        </p>
        <Link
          href="/dashboard/profile"
          className="mt-4 inline-flex items-center rounded-full px-5 py-2.5 text-sm font-semibold text-white"
          style={{ backgroundColor: "var(--brand-orange)" }}
        >
          Edit your profile
        </Link>
      </section>
    </div>
  );
}
