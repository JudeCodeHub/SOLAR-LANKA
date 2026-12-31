"use client";

import { AlertTriangle, CheckCircle2, ChevronRight, Circle, Clock, Eye } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ApiError } from "@/lib/api/client";
import {
  cancelInstallation,
  getInstallation,
  MILESTONE_LABELS,
  type InstallationDetail,
} from "@/lib/api/installations";
import { getAuthToken } from "@/lib/auth-client";

import { customerOf, sizeOf, workDay } from "./job";
import { STEP_STATUS, StepPanel } from "./StepPanel";
import { TechnicianCard } from "./TechnicianCard";

export function InstallationDetailClient({ installationId }: { installationId: string }) {
  const { company } = useDashboard();
  const confirm = useConfirm();
  const [cancelling, setCancelling] = useState(false);
  const [installation, setInstallation] = useState<InstallationDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  /** A step the person chose to look at; otherwise the one being worked on is shown. */
  const [chosen, setChosen] = useState<string | null>(null);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    getInstallation(company.id, installationId, getAuthToken())
      .then((detail) => {
        if (cancelled) return;
        setInstallation(detail);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load this installation.");
      });
    return () => {
      cancelled = true;
    };
  }, [company, installationId, reloadKey]);

  if (!company || !installation || installation.id !== installationId) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  const { milestones, history } = installation;
  const current = milestones.find((m) => m.status !== "completed");
  const shown = milestones.find((m) => m.id === chosen) ?? current ?? milestones.at(-1);
  const done = milestones.filter((m) => m.status === "completed").length;
  /** The current step is delayed while its latest entry is a delay report. */
  const latest = history.filter((event) => event.milestoneId === current?.id).at(-1);
  const delayed = !!latest && latest.fromStatus === latest.toStatus;

  const waiting = installation.submissions.some((item) => item.status === "waiting" && item.milestoneId === current?.id);

  const cancelled = !!installation.cancelledAt;

  async function cancel() {
    const agreed = await confirm({
      title: "Cancel job?",
      message: "Booked visits will be cancelled and the customer will be informed. Recorded payments are kept. This cannot be undone.",
      action: "Cancel job",
    });
    if (!agreed) return;
    setCancelling(true);
    setError(null);
    try {
      await cancelInstallation(company!.id, installationId, getAuthToken());
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The job could not be cancelled.");
    } finally {
      setCancelling(false);
    }
  }

  /** From a step's centre to its visible edge: the icon's circle, or the ring around the chosen one. */
  const edge = (id: string) => (id === shown?.id ? 18 : 11);

  return (
    <div className="flex flex-col gap-5" data-page-no-scrollbar>
      <div className="flex flex-wrap items-end gap-4">
        <div className="mr-auto min-w-0">
          <nav aria-label="Breadcrumb">
            <ol className="mb-1 flex min-w-0 items-center gap-1 text-xs">
              <li className="shrink-0">
                <Link href="/dashboard/installations" className="-ml-1.5 block rounded-md px-1.5 py-1 font-semibold text-gray-500 transition-colors hover:bg-orange-50 hover:text-orange-700 focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:outline-none">
                  Installations
                </Link>
              </li>
              <li aria-hidden>
                <ChevronRight className="h-3.5 w-3.5 text-gray-400" />
              </li>
              <li aria-current="page" className="truncate px-1 font-semibold text-gray-900">
                {customerOf(installation)}
              </li>
            </ol>
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold break-words text-gray-900">{customerOf(installation)}</h1>
            {cancelled && <span className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600">Cancelled</span>}
          </div>
          <p className="text-sm text-gray-600">
            {[installation.district, installation.capacityKwp && sizeOf(installation), `Accepted ${workDay(installation.createdAt)}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        <TechnicianCard companyId={company.id} installationId={installationId} />
        {!cancelled && current && (
          <button
            type="button"
            disabled={cancelling}
            onClick={() => void cancel()}
            className="rounded-md border border-gray-300 bg-white px-4 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40"
          >
            Cancel job
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      <nav aria-label="Installation steps" className="rounded-xl border border-gray-200 bg-white px-2 py-4 shadow-sm">
        <p className="sr-only">
          {done} of {milestones.length} completed
        </p>
        {/* Scrolls sideways on a narrow screen rather than squeezing the names. */}
        <div className="overflow-x-auto" data-no-scrollbar>
          <ol className="flex min-w-[46rem]">
            {milestones.map((step, index) => {
              const late = delayed && step.id === current?.id;
              const review = waiting && step.id === current?.id;
              const selected = step.id === shown?.id;
              return (
                <li key={step.id} className="relative flex-1">
                  {/* The line back to the previous step, orange once that step is done. It runs edge to edge, never into a circle. */}
                  {index > 0 && (
                    <span
                      aria-hidden
                      className={`absolute top-[17px] h-0.5 ${milestones[index - 1].status === "completed" ? "bg-orange-300" : "bg-gray-200"}`}
                      style={{ left: `calc(-50% + ${edge(milestones[index - 1].id)}px)`, right: `calc(50% + ${edge(step.id)}px)` }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setChosen(step.id)}
                    aria-current={selected ? "step" : undefined}
                    className="group relative flex w-full flex-col items-center gap-2 rounded-lg px-1 py-1 text-center focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:outline-none"
                  >
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full bg-white ${selected ? "ring-2 ring-orange-400 ring-offset-2" : ""}`}>
                      {late ? (
                        <AlertTriangle className="h-6 w-6 text-red-600" aria-hidden />
                      ) : review ? (
                        <Eye className="h-6 w-6 text-orange-500" aria-hidden />
                      ) : step.status === "completed" ? (
                        <CheckCircle2 className="h-6 w-6 text-green-600" aria-hidden />
                      ) : step.status === "in_progress" ? (
                        <Clock className="h-6 w-6 text-orange-500" aria-hidden />
                      ) : (
                        <Circle className="h-6 w-6 text-gray-300" aria-hidden />
                      )}
                    </span>
                    <span className={`text-xs ${selected ? "font-semibold text-gray-900" : "text-gray-600 group-hover:text-gray-900"}`}>{MILESTONE_LABELS[step.kind]}</span>
                    <span className="sr-only">{late ? "Delayed" : review ? "Awaiting review" : STEP_STATUS[step.status]}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </nav>

      {shown && (
        <StepPanel
          // Each step keeps its own half-filled forms.
          key={shown.id}
          companyId={company.id}
          installationId={installationId}
          step={shown}
          isCurrent={!cancelled && shown.id === current?.id}
          cancelled={cancelled}
          events={history.filter((event) => event.milestoneId === shown.id)}
          submissions={installation.submissions.filter((item) => item.milestoneId === shown.id)}
          onChanged={() => {
            setChosen(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
