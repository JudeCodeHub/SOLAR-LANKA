"use client";

import { ArrowRight, Building2, CircleCheck, Package, RotateCw, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ApiError } from "@/lib/api/client";
import type { Company } from "@/lib/api/companies";
import { readOverview, type Overview } from "@/lib/api/overview";
import { getAuthToken } from "@/lib/auth-client";

import { Banner } from "./Banner";
import { Jobs } from "./Jobs";
import { Money } from "./Money";
import { NextVisit } from "./NextVisit";
import { Priority } from "./Priority";
import { Sales } from "./Sales";
import { focus } from "./shared";
import { isProfileComplete, tasksOf } from "./tasks";

/** Shown until the first enquiry arrives, in place of a page of zeros. */
function FirstSteps({ company }: { company: Company }) {
  const steps = [
    { label: "Complete company profile", href: "/dashboard/settings", Icon: Building2, done: isProfileComplete(company) },
    { label: "Add products", href: "/dashboard/products", Icon: Package, done: false },
    { label: "Invite technicians", href: "/dashboard/team", Icon: Users, done: false },
  ];
  return (
    <section aria-labelledby="start" className="rounded-[1.75rem] bg-[#fff0e0] p-8">
      <h1 id="start" className="text-2xl font-semibold tracking-tight text-gray-900">
        Welcome, {company.name}
      </h1>
      <ol className="mt-5 grid gap-3 md:grid-cols-3">
        {steps.map(({ label, href, Icon, done }) => (
          <li key={href}>
            <Link href={href} className={`flex h-full items-center gap-3 rounded-2xl bg-white p-4 hover:bg-[#fff0e0] ${focus}`}>
              <Icon aria-hidden className="h-5 w-5 shrink-0" style={{ color: "var(--brand-orange)" }} />
              <span className="min-w-0 flex-1 text-sm font-semibold text-gray-900">{label}</span>
              {done ? <CircleCheck aria-label="Completed" className="h-5 w-5 text-green-600" /> : <ArrowRight aria-hidden className="h-4 w-4 text-gray-400" />}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function OverviewView() {
  const { company } = useDashboard();
  const [loaded, setLoaded] = useState<{ data: Overview; now: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    async function load() {
      try {
        const data = await readOverview(company!.id, getAuthToken());
        if (cancelled) return;
        setError(null);
        setLoaded({ data, now: Date.now() });
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "The overview could not be loaded.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [company, attempt]);

  if (error) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-20">
        <p className="text-sm text-gray-700">{error}</p>
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className={`inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-4 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 ${focus}`}>
          <RotateCw aria-hidden className="h-4 w-4" />
          Retry
        </button>
      </div>
    );
  }

  if (!company || !loaded) {
    return (
      <div aria-busy="true" aria-label="Loading overview" className="flex animate-pulse flex-col gap-12 motion-reduce:animate-none">
        <div className="h-56 rounded-[1.75rem] bg-[#f1e6d9]" />
        <div className="h-28 rounded-3xl bg-[#f6ede2]" />
        <div className="h-52 rounded-3xl bg-[#f6ede2]" />
        <div className="h-52 rounded-3xl bg-[#f6ede2]" />
      </div>
    );
  }

  const { data, now } = loaded;
  if (!data.hasEnquiries) return <FirstSteps company={company} />;
  const tasks = tasksOf(data, company, now);

  return (
    <div className="flex flex-col gap-14 pb-10" data-page-no-scrollbar>
      <Banner data={data} items={tasks.length} now={now} />
      <NextVisit visits={data.upcoming} today={data.date} />
      <Priority tasks={tasks} />
      <Money money={data.money} />
      <Sales pipeline={data.pipeline} districts={data.districts} awaiting={data.awaitingReply} />
      <Jobs jobs={data.inProgress} activity={data.activity} now={now} />
    </div>
  );
}
