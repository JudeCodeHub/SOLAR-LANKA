"use client";

import { Check, Undo2 } from "lucide-react";
import { useState } from "react";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { ApiError } from "@/lib/api/client";
import { approveSubmission, returnSubmission, type Submission } from "@/lib/api/installations";
import { getAuthToken } from "@/lib/auth-client";

import { workDay } from "./job";

/** A technician's proof, waiting for the office to approve or return it. */
export function SubmissionReview({
  companyId,
  installationId,
  stepName,
  submission,
  onChanged,
  aside,
  warning,
}: {
  companyId: string;
  installationId: string;
  stepName: string;
  submission: Submission;
  onChanged: () => void;
  /** Another action for the step, placed beside the decision. */
  aside?: React.ReactNode;
  /** What else approving does. */
  warning: string;
}) {
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returning, setReturning] = useState(false);
  const [reason, setReason] = useState("");

  const sender = submission.submittedByName ?? "Former technician";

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

  async function approve() {
    const approved = await confirm({ title: "Approve photographs?", message: `"${stepName}" will be marked as completed. This cannot be undone.${warning}`, action: "Approve" });
    if (!approved) return;
    await run(() => approveSubmission(companyId, installationId, submission.id, getAuthToken()), "Could not approve these photographs.");
  }

  function sendBack(e: React.FormEvent) {
    e.preventDefault();
    void run(() => returnSubmission(companyId, installationId, submission.id, reason.trim(), getAuthToken()), "Could not return these photographs.");
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex min-w-60 flex-1 items-start gap-3">
          <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-100 text-sm font-semibold text-orange-800">
            {sender.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 text-sm">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-semibold break-words text-gray-900">{sender}</span>
              <span className="text-xs text-gray-500">{workDay(submission.createdAt)}</span>
            </p>
            {submission.note && <p className="break-words whitespace-pre-line text-gray-700">{submission.note}</p>}
          </div>
        </div>

        {!returning && (
          <div className="flex flex-wrap items-center gap-3">
            {aside}
            <button type="button" disabled={busy} onClick={() => setReturning(true)} className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-4 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40">
              <Undo2 className="h-4 w-4" aria-hidden /> Return
            </button>
            <button type="button" disabled={busy} onClick={() => void approve()} className="inline-flex items-center gap-2 rounded-md px-4 py-1.5 text-sm font-semibold text-white shadow-sm disabled:opacity-40" style={{ backgroundColor: "var(--brand-orange)" }}>
              <Check className="h-4 w-4" aria-hidden /> Approve
            </button>
          </div>
        )}
      </div>

      {returning && (
        <form onSubmit={sendBack} className="mt-4 flex flex-col items-start gap-2">
          <label className="w-full text-xs text-gray-500">
            Reason for return
            <textarea required autoFocus rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full resize-none rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-orange-400 focus:ring-2 focus:ring-orange-100 focus:outline-none" />
          </label>
          <div className="flex gap-3">
            <button type="submit" disabled={busy || !reason.trim()} className="rounded-md px-4 py-1.5 text-sm font-semibold text-white shadow-sm disabled:opacity-40" style={{ backgroundColor: "var(--brand-orange)" }}>
              Return
            </button>
            <button type="button" disabled={busy} onClick={() => setReturning(false)} className="rounded-md border border-gray-300 bg-white px-4 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
