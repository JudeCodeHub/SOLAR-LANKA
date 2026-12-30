"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { formatDate, suggestedSizeKwp } from "@/components/dashboard/enquiries/enquiry-format";
import { useRefreshEnquiries } from "@/components/dashboard/enquiries/EnquiryInbox";
import { CustomerAvatar } from "@/components/dashboard/enquiries/CustomerAvatar";
import { InternalNotes } from "@/components/dashboard/enquiries/InternalNotes";
import { QuotationSection } from "@/components/dashboard/QuotationSection";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { useConfirm } from "@/components/dashboard/ConfirmDialog";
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
import { getCurrentQuotation, listQuotationRevisions } from "@/lib/api/quotations";
import { getAuthToken } from "@/lib/auth-client";

export function EnquiryDetailClient({ deliveryId }: { deliveryId: string }) {
  const { company } = useDashboard();
  const confirm = useConfirm();
  const refreshList = useRefreshEnquiries();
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
        if (detail.status === "submitted") {
          // Best effort: a failure here must not stop the enquiry from showing.
          const updated = await updateEnquiryProgress(company!.id, deliveryId, "viewed", getAuthToken()).catch(
            () => null,
          );
          if (updated) detail.status = updated.status;
        }
        if (cancelled) return;
        setEnquiry(detail);
        setNotes(notesPage.items);
        refreshList();
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load this request.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [company, deliveryId, reloadKey, refreshList]);

  /** Working on the price moves the request to "In progress" without a separate click. */
  async function handleQuotationStarted() {
    if (!company || enquiry?.status === "responding") return;
    try {
      await updateEnquiryProgress(company.id, deliveryId, "responding", getAuthToken());
      setEnquiry((prev) => prev && { ...prev, status: "responding" });
      refreshList();
    } catch {
      // The quotation can still be prepared; the enquiry simply stays under "New".
    }
  }

  /** An issued quotation the customer has not answered can still be accepted, even behind a newer draft. */
  async function hasOpenOffer(companyId: string) {
    try {
      const current = await getCurrentQuotation(companyId, deliveryId, getAuthToken());
      const history = await listQuotationRevisions(companyId, deliveryId, current.quotationId, getAuthToken());
      return history.items.some((revision) => revision.status === "sent");
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return false;
      throw err;
    }
  }

  async function handleClose() {
    if (!company) return;
    setBusy(true);
    setError(null);
    try {
      const openOffer = await hasOpenOffer(company.id);
      const confirmed = await confirm({
        title: "Close this request?",
        message: openOffer
          ? "The customer will no longer be able to accept the quotation. This action cannot be reversed."
          : "This action cannot be reversed.",
        action: "Close request",
      });
      if (!confirmed) return;
      await closeEnquiry(company.id, deliveryId, getAuthToken());
      toast.success("Request closed");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not close this request.");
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

  const usage = enquiry.monthlyConsumptionKwh;
  const size = suggestedSizeKwp(usage);
  const customerName = enquiry.customerName ?? "Customer";

  return (
    <div className="flex flex-col gap-4 motion-safe:animate-[enquiry-in_0.25s_ease-out]">
      <Link
        href="/dashboard/requests"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900 lg:hidden"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to requests
      </Link>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex flex-col gap-10 rounded-2xl border border-white bg-white/90 p-6">
        <section>
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <CustomerAvatar name={customerName} image={enquiry.customerImage} />
              <div className="min-w-0">
                <h2 className="text-xl font-semibold break-words text-gray-900">{customerName}</h2>
                {enquiry.customerEmail && (
                  <a href={`mailto:${enquiry.customerEmail}`} className="block w-fit text-sm break-all text-orange-700 hover:underline">
                    {enquiry.customerEmail}
                  </a>
                )}
              </div>
            </div>
            {active && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleClose}
                  className="rounded-md border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Close request
                </button>
              </div>
            )}
          </header>

          {enquiry.details && (
            <blockquote
              className="mt-5 border-l-4 py-1 pl-4 text-base break-words whitespace-pre-line text-gray-900"
              style={{ borderColor: "var(--brand-orange)" }}
            >
              {enquiry.details}
            </blockquote>
          )}

          <dl className="mt-5 grid grid-cols-2 gap-y-4 border-t border-gray-200 pt-4 sm:grid-cols-4 sm:divide-x sm:divide-gray-200">
            {[
              ["District", enquiry.district],
              ["Monthly usage", usage === null ? "Not provided" : `${usage} kWh`],
              ["Estimated system size", size === null ? "Not available" : `${size} kWp`],
              ["Received", formatDate(enquiry.createdAt)],
            ].map(([term, value]) => (
              <div key={term} className="flex flex-col-reverse sm:px-4 sm:first:pl-0">
                <dt className="text-xs text-gray-500">{term}</dt>
                <dd className="text-lg font-semibold tabular-nums text-gray-900">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div id="quotation" className="scroll-mt-4">
          <QuotationSection
            companyId={company.id}
            companyName={company.name}
            deliveryId={deliveryId}
            district={enquiry.district}
            customerName={enquiry.customerName}
            suggestedKwp={size}
          onStarted={handleQuotationStarted}
            active={active}
          />
        </div>

        <InternalNotes
          notes={notes ?? []}
          draft={noteBody}
          busy={busy}
          canAdd={active}
          onDraftChange={setNoteBody}
          onAdd={handleAddNote}
        />
      </div>
    </div>
  );
}
