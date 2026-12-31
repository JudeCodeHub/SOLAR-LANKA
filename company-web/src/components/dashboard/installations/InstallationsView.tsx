"use client";

import { AlertTriangle, Ban, CircleCheck, ClipboardCheck, Clock, Eye, ListFilter, Search, Truck, Wrench, Zap } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { FilterDropdown } from "@/components/dashboard/FilterDropdown";
import { ApiError } from "@/lib/api/client";
import { listInstallations, MILESTONE_LABELS, type InstallationListItem, type JobStatus, type MilestoneKind } from "@/lib/api/installations";
import { getAuthToken } from "@/lib/auth-client";

import { customerOf, sizeOf, workDay } from "./job";

type Filter = JobStatus | "all" | "awaiting_review";

const STATUS: Record<JobStatus, { label: string; tone: string }> = {
  not_started: { label: "Not started", tone: "text-gray-600" },
  in_progress: { label: "In progress", tone: "text-gray-900" },
  delayed: { label: "Delayed", tone: "text-red-700" },
  completed: { label: "Completed", tone: "text-green-700" },
  cancelled: { label: "Cancelled", tone: "text-gray-500" },
};

const FILTERS = [
  { value: "all", label: "All", Icon: ListFilter },
  { value: "awaiting_review", label: "Awaiting review", Icon: Eye },
  { value: "in_progress", label: STATUS.in_progress.label, Icon: Clock },
  { value: "delayed", label: STATUS.delayed.label, Icon: AlertTriangle },
  { value: "completed", label: STATUS.completed.label, Icon: CircleCheck },
  { value: "cancelled", label: STATUS.cancelled.label, Icon: Ban },
] as const;

/** The eight steps of a job, gathered into the stages shown as columns. */
const STAGES: readonly { label: string; Icon: typeof Truck; kinds: readonly MilestoneKind[] }[] = [
  { label: "Survey and Approval", Icon: ClipboardCheck, kinds: ["site_survey", "system_design", "permits_and_approvals"] },
  { label: "Delivery and Installation", Icon: Truck, kinds: ["equipment_delivery", "installation_work"] },
  { label: "Testing and Handover", Icon: Zap, kinds: ["inspection_and_testing", "commissioning", "customer_handover"] },
  // A finished job has no current step.
  { label: "Completed", Icon: CircleCheck, kinds: [] },
];

const inStage = (job: InstallationListItem, kinds: readonly MilestoneKind[]) =>
  job.currentKind ? kinds.includes(job.currentKind) : kinds.length === 0;

function JobCard({ job }: { job: InstallationListItem }) {
  const done = job.completedMilestones;
  return (
    <Link
      href={`/dashboard/installations/${job.id}`}
      className={`flex flex-col gap-3 rounded-xl border bg-white p-4 shadow-sm transition-colors hover:border-orange-300 focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:outline-none ${job.status === "delayed" ? "border-red-300" : "border-gray-200"}`}
    >
      <div>
        <p className="font-semibold break-words text-gray-900">{customerOf(job)}</p>
        <p className="text-sm text-gray-600">{[job.district, job.capacityKwp && sizeOf(job)].filter(Boolean).join(" · ")}</p>
      </div>
      {job.currentKind && <p className="text-sm text-gray-900">{MILESTONE_LABELS[job.currentKind]}</p>}
      <div>
        {/* One segment for each step of the job. */}
        <div aria-hidden className="flex gap-1">
          {Array.from({ length: job.totalMilestones }, (_, index) => (
            <span
              key={index}
              className={`h-1.5 flex-1 rounded-full ${index < done ? "" : "bg-gray-200"}`}
              style={index < done ? { backgroundColor: "var(--brand-orange)" } : undefined}
            />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-gray-600 tabular-nums">
            {done} of {job.totalMilestones}
          </span>
          <span className={`font-semibold ${job.awaitingReview ? "text-orange-700" : STATUS[job.status].tone}`}>{job.awaitingReview ? "Awaiting review" : STATUS[job.status].label}</span>
        </div>
      </div>
      {job.delay?.delayUntil && <p className="text-xs text-red-700">Expected {workDay(job.delay.delayUntil)}</p>}
    </Link>
  );
}

async function listAll(companyId: string) {
  const items: InstallationListItem[] = [];
  for (;;) {
    const page = await listInstallations(companyId, getAuthToken(), { limit: 100, offset: items.length });
    items.push(...page.items);
    if (page.items.length === 0 || items.length >= page.total) return items;
  }
}

export function InstallationsView() {
  const { company } = useDashboard();
  const [items, setItems] = useState<InstallationListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    listAll(company.id)
      .then((result) => {
        if (cancelled) return;
        setItems(result);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load installations.");
      });
    return () => {
      cancelled = true;
    };
  }, [company]);

  if (!company || items === null) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  const needle = query.trim().toLowerCase();
  const visible = items.filter(
    (job) =>
      // Cancelled jobs are off the board unless asked for.
      (filter === "all" ? job.status !== "cancelled" : filter === "awaiting_review" ? job.awaitingReview && job.status !== "cancelled" : job.status === filter) && `${customerOf(job)} ${job.district ?? ""}`.toLowerCase().includes(needle),
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-semibold text-gray-900">Installations</h1>
        {items.length > 0 && (
          <>
            <label className="flex w-64 items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 focus-within:border-orange-400">
              <Search className="h-4 w-4 text-gray-400" aria-hidden />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by customer or district"
                aria-label="Search installations"
                className="w-full bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
              />
            </label>
            <FilterDropdown<Filter> heading="Status" options={FILTERS} value={filter} onChange={setFilter} />
          </>
        )}
      </div>

      {items.length === 0 ? (
        <div className="flex min-h-[24rem] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-amber-200 bg-white/60 px-6 py-16 text-center">
          <Wrench className="h-10 w-10" style={{ color: "var(--brand-orange)" }} aria-hidden />
          <h2 className="text-lg font-semibold text-gray-900">No installations</h2>
        </div>
      ) : visible.length === 0 ? (
        <p className="rounded-xl border border-gray-200 bg-white py-12 text-center text-sm text-gray-500">No matching installations.</p>
      ) : filter === "cancelled" ? (
        <ul className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {visible.map((job) => (
            <li key={job.id}>
              <JobCard job={job} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {STAGES.map(({ label, Icon, kinds }) => {
            const jobs = visible.filter((job) => inStage(job, kinds));
            return (
              <section key={label} aria-label={label} className="rounded-2xl bg-gray-100/70 p-3">
                <h2 className="flex items-center gap-2 px-1 pb-3 text-sm font-semibold text-gray-900">
                  <Icon className="h-4 w-4 shrink-0 text-orange-500" aria-hidden />
                  <span className="flex-1">{label}</span>
                  <span className="text-gray-500 tabular-nums">{jobs.length}</span>
                </h2>
                {jobs.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-gray-300 py-6 text-center text-sm text-gray-500">None</p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {jobs.map((job) => (
                      <li key={job.id}>
                        <JobCard job={job} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
