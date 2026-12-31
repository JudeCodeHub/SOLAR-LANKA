"use client";

import { Camera, Download, FileText } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { servesStep, STEP_PURPOSE } from "@/components/dashboard/site-visits/labels";
import { dayKey } from "@/components/dashboard/site-visits/time";
import { ApiError } from "@/lib/api/client";
import {
  downloadEvidence,
  MILESTONE_LABELS,
  MILESTONE_REQUIRED_EVIDENCE,
  recordMilestoneUpdate,
  transitionMilestone,
  uploadEvidence,
  type Milestone,
  type MilestoneEvent,
  type MilestoneStatus,
  type Submission,
} from "@/lib/api/installations";
import { listCompanyTechnicians, listInstallationVisits, type SiteVisit, type Technician } from "@/lib/api/site-visits";
import { getAuthToken } from "@/lib/auth-client";

import { workDay } from "./job";
import { PhotoViewer } from "./PhotoViewer";
import { StepVisits } from "./StepVisits";
import { SubmissionReview } from "./SubmissionReview";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
/** Designs and permits are documents. */
const DOCUMENT_TYPES = ["application/pdf", ...TYPES];
const MAX_BYTES = 8 * 1024 * 1024;

const field =
  "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100";
const primary = "rounded-md px-4 py-1.5 text-sm font-semibold text-white shadow-sm disabled:opacity-40";
const secondary = "rounded-md border border-gray-300 bg-white px-4 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40";
const brand = { backgroundColor: "var(--brand-orange)" };

export const STEP_STATUS: Record<MilestoneStatus, string> = {
  pending: "Not started",
  in_progress: "In progress",
  completed: "Completed",
};

/** What happened, in words rather than in status codes. */
function describe({ fromStatus, toStatus }: MilestoneEvent) {
  if (fromStatus === toStatus) return "Delay reported";
  if (toStatus === "completed") return "Step completed";
  if (toStatus === "in_progress") return "Step started";
  return "Step reset";
}

export function StepPanel({
  companyId,
  installationId,
  step,
  isCurrent,
  cancelled,
  events,
  submissions,
  onChanged,
}: {
  companyId: string;
  installationId: string;
  step: Milestone;
  /** Only the first unfinished step can be worked on. */
  isCurrent: boolean;
  cancelled: boolean;
  events: MilestoneEvent[];
  submissions: Submission[];
  onChanged: () => void;
}) {
  const confirm = useConfirm();
  const loadPhoto = useCallback((assetId: string) => downloadEvidence(companyId, installationId, assetId, getAuthToken()), [companyId, installationId]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proof, setProof] = useState<File | null>(null);
  const [delaying, setDelaying] = useState(false);
  const [reason, setReason] = useState("");
  const [expected, setExpected] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [visits, setVisits] = useState<SiteVisit[]>([]);
  const [team, setTeam] = useState<Technician[]>([]);
  const required = MILESTONE_REQUIRED_EVIDENCE[step.kind];
  const name = MILESTONE_LABELS[step.kind];
  const waiting = submissions.find((item) => item.status === "waiting");
  const latest = submissions.at(-1);
  const returned = step.status !== "completed" && latest?.status === "returned" ? latest : null;

  useEffect(() => {
    let cancelled = false;
    Promise.all([listInstallationVisits(companyId, installationId, getAuthToken()), listCompanyTechnicians(companyId, getAuthToken())])
      .then(([rows, people]) => {
        if (cancelled) return;
        setVisits(rows.filter((visit) => visit.status !== "cancelled" && servesStep(visit, step.kind)));
        setTeam(people);
      })
      // The step is usable without this list.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [companyId, installationId, step.kind]);

  const needsVisit = !!STEP_PURPOSE[step.kind];
  const accepted = needsVisit ? TYPES : DOCUMENT_TYPES;
  const booked = visits.find((visit) => visit.status === "confirmed");
  const lead = team.find((person) => person.userId === booked?.technicianId);
  /** Completing the step cancels these; a shared delivery visit stays for the installation. */
  const later = visits.filter(
    (visit) => visit.status === "confirmed" && !(step.kind === "equipment_delivery" && visit.includesInstallation) && dayKey(visit.confirmedStartsAt!) > dayKey(new Date()),
  ).length;
  const warning = later > 0 ? " Visits booked for later dates will be cancelled." : "";

  /** Delay reports, status changes and returned proof, oldest first. */
  const history = [
    ...events.map((event) => ({
      id: event.id,
      at: event.createdAt,
      title: describe(event),
      lines: [event.reason, event.delayUntil && `Expected ${workDay(event.delayUntil)}`, event.nextAction && `Next: ${event.nextAction}`],
    })),
    ...submissions.flatMap((item) => [
      { id: `${item.id}-sent`, at: item.createdAt, title: "Photographs submitted", lines: [item.submittedByName] },
      ...(item.status === "returned" ? [{ id: `${item.id}-returned`, at: item.reviewedAt!, title: "Photographs returned", lines: [item.returnReason] }] : []),
    ]),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  async function run(work: () => Promise<unknown>, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await work();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : failure);
    } finally {
      setBusy(false);
    }
  }

  const move = (status: MilestoneStatus, evidence: Milestone["evidence"]) =>
    transitionMilestone(companyId, installationId, step.id, { status, evidence, reason: null, delayUntil: null, nextAction: null }, getAuthToken());

  function choose(file: File | undefined) {
    if (!file) return;
    if (!accepted.includes(file.type) || file.size > MAX_BYTES) {
      setError(needsVisit ? "The photograph must be a JPG, PNG or WEBP file of up to 8 MB." : "The document must be a PDF, JPG, PNG or WEBP file of up to 8 MB.");
      return;
    }
    setError(null);
    setProof(file);
  }

  async function complete() {
    const approved = await confirm({ title: "Complete step?", message: `"${name}" will be marked as completed. This cannot be undone.${warning}`, action: "Complete" });
    if (!approved) return;
    await run(async () => {
      const asset = await uploadEvidence(companyId, installationId, proof!, getAuthToken());
      await move("completed", [{ kind: required.kind, assetId: asset.id }]);
    }, "Could not complete this step.");
  }

  function reportDelay(e: React.FormEvent) {
    e.preventDefault();
    void run(async () => {
      await recordMilestoneUpdate(
        companyId,
        installationId,
        step.id,
        { reason: reason.trim(), delayUntil: `${expected}T23:59:59+05:30`, nextAction: nextAction.trim() || null },
        getAuthToken(),
      );
      setDelaying(false);
      setReason("");
      setExpected("");
      setNextAction("");
    }, "Could not record the delay.");
  }

  /** What a technician sent, or what the step was completed with. */
  const photos = waiting?.assetIds ?? step.evidence.map((item) => item.assetId);

  const delayButton = isCurrent && !delaying && (
    <button type="button" onClick={() => setDelaying(true)} className={secondary}>
      Report a delay
    </button>
  );

  return (
    <div className="rounded-xl border border-gray-200 bg-white px-5 shadow-sm">
      <div className="flex flex-wrap items-baseline gap-3 py-5">
        <h2 className="mr-auto text-lg font-semibold text-gray-900">{name}</h2>
        <span className={`text-xs font-semibold ${step.status === "completed" ? "text-green-700" : waiting ? "text-orange-700" : "text-gray-600"}`}>{waiting ? "Awaiting review" : STEP_STATUS[step.status]}</span>
      </div>

      <div className="flex flex-col gap-4 pb-5 empty:hidden">
        {returned && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm break-words text-red-700">
            <span className="font-semibold">Returned:</span> {returned.returnReason}
          </p>
        )}

        {photos.length > 0 &&
          (needsVisit ? (
            <PhotoViewer load={loadPhoto} assetIds={photos} label={waiting ? name : required.label} />
          ) : (
            <Documents load={loadPhoto} assetIds={photos} label={required.label} />
          ))}

        {waiting && !cancelled ? (
          <SubmissionReview companyId={companyId} installationId={installationId} stepName={name} submission={waiting} onChanged={onChanged} aside={delayButton} warning={warning} />
        ) : (
          isCurrent && (
            <>
              {step.status === "in_progress" && (
                <div className="flex flex-col items-center gap-3 rounded-lg border border-gray-200 bg-orange-50/40 px-4 py-8 text-center">
                  <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-full bg-orange-100">
                    <Camera className="h-5 w-5 text-orange-600" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{needsVisit ? "Photographs pending" : "Document pending"}</p>
                    {needsVisit &&
                      (booked ? (
                        <p className="text-sm break-words text-gray-600">{lead?.name && `Lead: ${lead.name}`}</p>
                      ) : (
                        <Link href={`/dashboard/site-visits?book=${installationId}`} className="text-sm font-semibold text-orange-700 underline-offset-4 hover:underline">
                          Book visit
                        </Link>
                      ))}
                  </div>
                  {proof && <p className="max-w-full truncate text-sm text-gray-600">{proof.name}</p>}
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {/* The office's fallback when nothing arrives from the technician. */}
                    <label className={`${secondary} cursor-pointer focus-within:border-orange-400`}>
                      {proof ? "Change " : "Upload "}
                      {needsVisit ? "photograph" : "document"}
                      <input type="file" accept={accepted.join(",")} disabled={busy} className="sr-only" onChange={(e) => choose(e.target.files?.[0])} />
                    </label>
                    {proof && (
                      <button type="button" disabled={busy} onClick={() => void complete()} className={primary} style={brand}>
                        {busy ? "Saving…" : "Complete step"}
                      </button>
                    )}
                  </div>
                </div>
              )}
              {delayButton && <div className="flex justify-end">{delayButton}</div>}
            </>
          )
        )}

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        {isCurrent && delaying && (
          <form onSubmit={reportDelay} className="grid max-w-2xl gap-3 sm:grid-cols-2">
            <label className="text-xs text-gray-500 sm:col-span-2">
              Reason for the delay
              <textarea required rows={2} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} className={`${field} resize-none`} />
            </label>
            <label className="text-xs text-gray-500">
              Expected date
              <input type="date" required value={expected} onChange={(e) => setExpected(e.target.value)} className={field} />
            </label>
            <label className="text-xs text-gray-500">
              Next action (optional)
              <input maxLength={1000} value={nextAction} onChange={(e) => setNextAction(e.target.value)} className={field} />
            </label>
            <div className="flex gap-3 sm:col-span-2">
              <button type="submit" disabled={busy || !reason.trim() || !expected} className={primary} style={brand}>
                Save delay
              </button>
              <button type="button" onClick={() => setDelaying(false)} className={secondary}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      <StepVisits visits={visits} />

      {history.length > 0 && (
        <section className="border-t border-gray-100 py-5">
          <h3 className="text-sm font-semibold text-gray-900">History</h3>
          <ul className="mt-3 flex flex-col gap-3">
            {history.map((entry) => (
              <li key={entry.id} className="text-sm">
                <p className="flex flex-wrap items-baseline gap-2">
                  <span className="font-medium text-gray-900">{entry.title}</span>
                  <span className="text-xs text-gray-500">{workDay(entry.at)}</span>
                </p>
                {entry.lines.map((line) => line && (
                  <p key={line} className="break-words text-gray-600">{line}</p>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** A design or permit may be a PDF, so it is offered as a download rather than shown. */
function Documents({ load, assetIds, label }: { load: (assetId: string) => Promise<Blob>; assetIds: string[]; label: string }) {
  const [failed, setFailed] = useState(false);

  async function download(assetId: string) {
    setFailed(false);
    try {
      const blob = await load(assetId);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${label}.${blob.type === "application/pdf" ? "pdf" : blob.type.split("/")[1]}`;
      link.click();
      // Left a moment for the browser to start the download.
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {assetIds.map((id) => (
        <button key={id} type="button" onClick={() => void download(id)} className={`${secondary} inline-flex items-center gap-2 self-start`}>
          <FileText className="h-4 w-4 text-orange-500" aria-hidden />
          {label}
          <Download className="h-4 w-4 text-gray-400" aria-hidden />
        </button>
      ))}
      {failed && <p className="text-sm text-red-600">Could not load the document.</p>}
    </div>
  );
}
