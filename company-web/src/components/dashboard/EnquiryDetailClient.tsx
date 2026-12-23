"use client";

import { ArrowLeft, Lock } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { EnquiryStatusBadge } from "@/components/dashboard/EnquiryStatusBadge";
import { QuotationSection } from "@/components/dashboard/QuotationSection";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ApiError } from "@/lib/api/client";
import {
  addEnquiryNote,
  closeEnquiry,
  listEnquiryNotes,
  readEnquiry,
  updateEnquiryProgress,
  type EnquiryDetail,
  type EnquiryNote,
} from "@/lib/api/enquiries";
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

const REQUIREMENT_LABELS: Record<string, string> = {
  district: "District",
  monthly_consumption_kwh: "Monthly usage (kWh)",
  details: "Details",
};

export function EnquiryDetailClient({ deliveryId }: { deliveryId: string }) {
  const { company } = useDashboard();
  const [enquiry, setEnquiry] = useState<EnquiryDetail | null>(null);
  const [notes, setNotes] = useState<EnquiryNote[] | null>(null);
  const [noteBody, setNoteBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    async function load() {
      setError(null);
      try {
        const [detail, notesPage] = await Promise.all([
          readEnquiry(company!.id, deliveryId, getAuthToken()),
          listEnquiryNotes(company!.id, deliveryId, getAuthToken(), { limit: 50 }),
        ]);
        if (cancelled) return;
        setEnquiry(detail);
        setNotes(notesPage.items);
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load this enquiry.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [company, deliveryId, reloadKey]);

  async function handleProgress(status: "viewed" | "responding") {
    if (!company) return;
    setBusy(true);
    setError(null);
    try {
      await updateEnquiryProgress(company.id, deliveryId, status, getAuthToken());
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update this enquiry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleClose() {
    if (!company) return;
    if (!confirm("Close this enquiry? This cannot be undone.")) return;
    setBusy(true);
    setError(null);
    try {
      await closeEnquiry(company.id, deliveryId, getAuthToken());
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not close this enquiry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddNote() {
    if (!company || !noteBody.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await addEnquiryNote(company.id, deliveryId, noteBody.trim(), getAuthToken());
      setNoteBody("");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save this note.");
    } finally {
      setBusy(false);
    }
  }

  if (!company || !enquiry) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  const active = enquiry.status !== "closed" && enquiry.status !== "cancelled";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/dashboard/enquiries"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to enquiries
        </Link>
        <EnquiryStatusBadge status={enquiry.status} />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <section className="rounded-2xl border border-white bg-white/90 p-6">
        <h2 className="text-base font-semibold text-gray-900">From the customer</h2>
        <p className="mt-1 text-xs text-gray-500">
          Written by the customer and not checked by the platform.
        </p>
        <dl className="mt-4 flex flex-col gap-3">
          {Object.entries(enquiry.requirements).map(([key, value]) => (
            <div key={key}>
              <dt className="text-xs font-semibold text-gray-500">{REQUIREMENT_LABELS[key] ?? key}</dt>
              <dd className="mt-0.5 whitespace-pre-line text-sm text-gray-900">{String(value)}</dd>
            </div>
          ))}
        </dl>

        {active && (
          <div className="mt-5 flex flex-wrap gap-2">
            {enquiry.status === "submitted" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleProgress("viewed")}
                className="rounded-full border border-amber-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-amber-50 disabled:opacity-50"
              >
                Mark as opened
              </button>
            )}
            {enquiry.status !== "responding" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleProgress("responding")}
                className="rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: "var(--brand-orange)" }}
              >
                Mark as preparing a response
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={handleClose}
              className="rounded-full border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Close this enquiry
            </button>
          </div>
        )}
      </section>

      <QuotationSection companyId={company.id} deliveryId={deliveryId} active={active} />

      <section className="rounded-2xl border border-dashed border-amber-300 bg-amber-50/40 p-6">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-amber-700" />
          <h2 className="text-base font-semibold text-gray-900">Internal, your company only</h2>
        </div>
        <p className="mt-1 text-xs text-gray-600">
          The customer never sees these and they are never part of a quotation.
        </p>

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
            maxLength={4000}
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
