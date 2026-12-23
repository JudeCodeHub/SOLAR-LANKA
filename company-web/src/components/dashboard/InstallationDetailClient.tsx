"use client";

import { ArrowLeft, CheckCircle2, Circle, Clock, Lock } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ApiError } from "@/lib/api/client";
import {
  addInstallationNote,
  getInstallation,
  listInstallationNotes,
  MILESTONE_LABELS,
  MILESTONE_REQUIRED_EVIDENCE,
  recordMilestoneUpdate,
  transitionMilestone,
  uploadEvidence,
  type InstallationDetail,
  type InstallationNote,
  type Milestone,
} from "@/lib/api/installations";
import { getAuthToken } from "@/lib/auth-client";

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function MilestoneIcon({ status }: { status: Milestone["status"] }) {
  if (status === "completed") return <CheckCircle2 className="h-5 w-5 text-green-600" />;
  if (status === "in_progress") return <Clock className="h-5 w-5" style={{ color: "var(--brand-orange)" }} />;
  return <Circle className="h-5 w-5 text-gray-300" />;
}

export function InstallationDetailClient({ installationId }: { installationId: string }) {
  const { company } = useDashboard();
  const [installation, setInstallation] = useState<InstallationDetail | null>(null);
  const [notes, setNotes] = useState<InstallationNote[] | null>(null);
  const [noteBody, setNoteBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [delayReason, setDelayReason] = useState("");
  const [delayNextAction, setDelayNextAction] = useState("");
  const [showDelayForm, setShowDelayForm] = useState(false);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    async function load() {
      setError(null);
      try {
        const [detail, noteList] = await Promise.all([
          getInstallation(company!.id, installationId, getAuthToken()),
          listInstallationNotes(company!.id, installationId, getAuthToken()),
        ]);
        if (cancelled) return;
        setInstallation(detail);
        setNotes(noteList);
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load this installation.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [company, installationId, reloadKey]);

  async function handleStart(milestone: Milestone) {
    if (!company) return;
    setBusy(true);
    setError(null);
    try {
      await transitionMilestone(
        company.id,
        installationId,
        milestone.id,
        { status: "in_progress", evidence: [], reason: null, delayUntil: null, nextAction: null },
        getAuthToken(),
      );
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start this milestone.");
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadAndComplete(milestone: Milestone, file: File) {
    if (!company) return;
    setBusy(true);
    setError(null);
    try {
      const required = MILESTONE_REQUIRED_EVIDENCE[milestone.kind];
      const asset = await uploadEvidence(company.id, installationId, file, getAuthToken());
      await transitionMilestone(
        company.id,
        installationId,
        milestone.id,
        {
          status: "completed",
          evidence: [{ kind: required.kind, assetId: asset.id }],
          reason: null,
          delayUntil: null,
          nextAction: null,
        },
        getAuthToken(),
      );
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not complete this milestone.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReportDelay(milestone: Milestone) {
    if (!company || !delayReason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await recordMilestoneUpdate(
        company.id,
        installationId,
        milestone.id,
        { reason: delayReason.trim(), delayUntil: null, nextAction: delayNextAction.trim() || null },
        getAuthToken(),
      );
      setDelayReason("");
      setDelayNextAction("");
      setShowDelayForm(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not record this update.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddNote() {
    if (!company || !noteBody.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await addInstallationNote(company.id, installationId, noteBody.trim(), getAuthToken());
      setNoteBody("");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save this note.");
    } finally {
      setBusy(false);
    }
  }

  if (!company || !installation) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  const current = installation.milestones.find((m) => m.status !== "completed");

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/dashboard/installations"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to installations
      </Link>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <section className="rounded-2xl border border-white bg-white/90 p-6">
        <h2 className="mb-4 text-base font-semibold text-gray-900">Milestones</h2>
        <ol className="flex flex-col gap-4">
          {installation.milestones.map((milestone) => (
            <li key={milestone.id} className="flex items-start gap-3">
              <MilestoneIcon status={milestone.status} />
              <div className="flex-1">
                <p className="text-sm font-semibold text-gray-900">{MILESTONE_LABELS[milestone.kind]}</p>

                {milestone.id === current?.id && milestone.status === "pending" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleStart(milestone)}
                    className="mt-2 rounded-full px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    style={{ backgroundColor: "var(--brand-orange)" }}
                  >
                    Start milestone
                  </button>
                )}

                {milestone.id === current?.id && milestone.status === "in_progress" && (
                  <div className="mt-2 flex flex-col gap-2">
                    <label className="flex flex-col gap-1 text-xs text-gray-600">
                      Upload {MILESTONE_REQUIRED_EVIDENCE[milestone.kind].label} to mark this complete
                      <input
                        type="file"
                        disabled={busy}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadAndComplete(milestone, file);
                        }}
                        className="text-xs"
                      />
                    </label>

                    {!showDelayForm ? (
                      <button
                        type="button"
                        onClick={() => setShowDelayForm(true)}
                        className="self-start text-xs font-medium text-gray-500 underline hover:text-gray-800"
                      >
                        Report a delay instead
                      </button>
                    ) : (
                      <div className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3">
                        <textarea
                          value={delayReason}
                          onChange={(e) => setDelayReason(e.target.value)}
                          placeholder="Reason for the delay"
                          rows={2}
                          className="rounded-lg border border-gray-200 px-2 py-1.5 text-xs"
                        />
                        <input
                          value={delayNextAction}
                          onChange={(e) => setDelayNextAction(e.target.value)}
                          placeholder="Next action (optional)"
                          className="rounded-lg border border-gray-200 px-2 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy || !delayReason.trim()}
                          onClick={() => handleReportDelay(milestone)}
                          className="self-start rounded-full border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-700 disabled:opacity-50"
                        >
                          Save update
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {installation.history.length > 0 && (
        <section className="rounded-2xl border border-white bg-white/90 p-6">
          <h2 className="mb-3 text-base font-semibold text-gray-900">History</h2>
          <ul className="flex flex-col gap-2">
            {installation.history.map((event) => (
              <li key={event.id} className="text-xs text-gray-600">
                {event.fromStatus} → {event.toStatus}
                {event.reason ? ` — ${event.reason}` : ""}
                <span className="ml-2 text-gray-400">{formatDateTime(event.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-2xl border border-dashed border-amber-300 bg-amber-50/40 p-6">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-amber-700" />
          <h2 className="text-base font-semibold text-gray-900">Internal, your company only</h2>
        </div>
        <p className="mt-1 text-xs text-gray-600">The customer never sees these.</p>

        <div className="mt-4 flex flex-col gap-3">
          {notes?.length === 0 && <p className="text-sm text-gray-500">No notes yet.</p>}
          {notes?.map((note) => (
            <div key={note.id} className="rounded-xl border border-amber-200 bg-white p-3">
              <p className="whitespace-pre-line text-sm text-gray-900">{note.body}</p>
              <p className="mt-1.5 text-xs text-gray-500">{formatDateTime(note.createdAt)}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <textarea
            value={noteBody}
            onChange={(e) => setNoteBody(e.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="Add an internal note..."
            className="w-full rounded-xl border border-amber-200 bg-white p-3 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
          />
          <button
            type="button"
            disabled={busy || !noteBody.trim()}
            onClick={handleAddNote}
            className="self-start rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            style={{ backgroundColor: "var(--brand-orange)" }}
          >
            Add note
          </button>
        </div>
      </section>
    </div>
  );
}
