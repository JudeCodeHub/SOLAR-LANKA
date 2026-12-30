"use client";

import { FileText, Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { ApiError } from "@/lib/api/client";
import {
  createQuotationDraft,
  discardQuotationDraft,
  getCurrentQuotation,
  getQuotationRevision,
  listQuotationRevisions,
  startQuotationRevision,
  withdrawQuotationRevision,
  type CurrentQuotation,
  type QuotationRevisionSummary,
  type RevisionStatus,
} from "@/lib/api/quotations";
import { getAuthToken } from "@/lib/auth-client";

import { issuedDocument } from "./quotation/issued-document";
import { formatLkr, toForm, totals } from "./quotation/quotation-draft";
import type { DocumentData } from "./quotation/QuotationDocument";
import { QuotationEditor } from "./quotation/QuotationEditor";
import { QuotationViewer } from "./quotation/QuotationViewer";

/** Plain words for each stored status. */
const STATUS: Record<RevisionStatus, { label: string; tone: string }> = {
  draft: { label: "Draft", tone: "bg-amber-500" },
  sent: { label: "Awaiting customer response", tone: "bg-amber-500" },
  accepted: { label: "Accepted by customer", tone: "bg-emerald-500" },
  declined: { label: "Declined by customer", tone: "bg-red-500" },
  withdrawn: { label: "Withdrawn", tone: "bg-red-500" },
  expired: { label: "Expired", tone: "bg-gray-400" },
  revised: { label: "Superseded", tone: "bg-gray-400" },
};

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** The label printed on an issued quotation, so an old price is never mistaken for a live one. */
function stampFor(status: RevisionStatus, validUntil: string | null | undefined, now: number) {
  // An accepted quotation is a copy for signing, so it carries no label. An empty stamp prints none.
  if (status === "accepted") return "";
  if (status !== "sent") return STATUS[status].label.replace(" by customer", "");
  if (!validUntil) return undefined;
  return Date.parse(validUntil) <= now ? "Expired" : `Valid until ${formatDay(validUntil)}`;
}

export function QuotationSection({
  companyId,
  deliveryId,
  active,
  companyName,
  district,
  customerName,
  suggestedKwp,
  onStarted,
}: {
  companyId: string;
  deliveryId: string;
  active: boolean;
  companyName: string;
  district: string;
  customerName: string | null;
  suggestedKwp: number | null;
  onStarted: () => void;
}) {
  const [quotation, setQuotation] = useState<CurrentQuotation | "none" | null>(null);
  const [revisions, setRevisions] = useState<QuotationRevisionSummary[]>([]);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const confirm = useConfirm();
  const [shown, setShown] = useState<{ title: string; data: DocumentData } | null>(null);
  const [now] = useState(() => Date.now());
  // True while a new price opened from this screen has not been changed or issued.
  const unused = useRef(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setError(null);
      try {
        const current = await getCurrentQuotation(companyId, deliveryId, getAuthToken());
        if (cancelled) return;
        const history = await listQuotationRevisions(companyId, deliveryId, current.quotationId, getAuthToken());
        if (cancelled) return;
        // Set together, so an accepted price is never briefly shown as a draft.
        setRevisions(history.items);
        setQuotation(current);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          setQuotation("none");
          setRevisions([]);
          return;
        }
        setError(err instanceof ApiError ? err.message : "Could not load the quotation.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [companyId, deliveryId, reloadKey]);

  async function handleStartDraft() {
    setBusy(true);
    setError(null);
    try {
      await createQuotationDraft(companyId, deliveryId, getAuthToken());
      setEditing(true);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start a draft.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRevise() {
    if (quotation === "none" || quotation === null) return;
    setBusy(true);
    setError(null);
    try {
      await startQuotationRevision(companyId, deliveryId, quotation.quotationId, getAuthToken());
      unused.current = true;
      setEditing(true);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not change the price.");
    } finally {
      setBusy(false);
    }
  }

  async function handleViewPrevious(rev: QuotationRevisionSummary, title: string) {
    setError(null);
    try {
      const detail = await getQuotationRevision(companyId, deliveryId, rev.quotationId, rev.id, getAuthToken());
      setShown({ title, data: issuedDocument(detail, companyName, stampFor(detail.status, detail.validUntil, now)) });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not open the quotation.");
    }
  }

  async function handleWithdraw() {
    if (quotation === "none" || quotation === null) return;
    if (!(await confirm({ title: "Withdraw this quotation?", message: "The customer will no longer be able to accept it. This action cannot be reversed.", action: "Withdraw" }))) return;
    setBusy(true);
    setError(null);
    try {
      await withdrawQuotationRevision(companyId, deliveryId, quotation.quotationId, quotation.revisionId, getAuthToken());
      toast.success("Quotation withdrawn");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not withdraw the quotation.");
    } finally {
      setBusy(false);
    }
  }

  /** Closing a new price that was never changed removes it, so the issued price returns. */
  async function handleEditorClose(revisionId: string, quotationId: string) {
    setEditing(false);
    if (unused.current) {
      unused.current = false;
      try {
        await discardQuotationDraft(companyId, deliveryId, quotationId, revisionId, getAuthToken());
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Could not discard the unused draft.");
      }
    }
    setReloadKey((k) => k + 1);
  }

  if (quotation === null) {
    return (
      <section>
        <h2 className="text-base font-semibold text-gray-900">Quotation</h2>
        <p className="mt-2 text-sm text-gray-500">Loading...</p>
      </section>
    );
  }

  // An accepted price is the agreed one, so it outranks any newer draft.
  const accepted = revisions.find((r) => r.status === "accepted");
  const draft = !accepted && quotation !== "none" && quotation.status === "draft" ? quotation : null;
  const card = accepted ?? (quotation === "none" || draft ? undefined : revisions.find((r) => r.id === quotation.revisionId));
  const lapsedOffer = (rev: QuotationRevisionSummary) =>
    rev.status === "sent" && !!rev.validUntil && Date.parse(rev.validUntil) <= now;
  const lapsed = !!card && lapsedOffer(card);
  const state = card ? STATUS[lapsed ? "expired" : card.status] : null;
  const open = active && card?.status === "sent" && !lapsed;
  const requote = active && !!card && (lapsed || card.status === "expired" || card.status === "withdrawn");
  const previous = revisions.filter((r) => r.id !== (card?.id ?? draft?.revisionId) && !(accepted && r.status === "draft"));

  return (
    <section>
      <h2 className="text-base font-semibold text-gray-900">Quotation</h2>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      {quotation === "none" && (
        <div className="mt-3">
          <p className="text-sm text-gray-600">No quotation prepared.</p>
          {active && (
            <button
              type="button"
              disabled={busy}
              onClick={handleStartDraft}
              className="mt-3 rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: "var(--brand-orange)" }}
            >
              Prepare quotation
            </button>
          )}
        </div>
      )}

      {draft && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-gray-200 bg-white p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-orange-50">
            <FileText className="h-5 w-5" style={{ color: "var(--brand-orange)" }} />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              {draft.revisionNumber > 1 ? "New price" : "Quotation"}
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">Draft</span>
            </p>
            <p className="mt-0.5 text-xs text-gray-500">
              {[
                `${draft.terms.lines.length} ${draft.terms.lines.length === 1 ? "item" : "items"}`,
                Number(draft.terms.capacityKwp) > 0 ? `${Number(draft.terms.capacityKwp)} kWp` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <p className="ml-auto text-xl font-bold tabular-nums text-gray-900">LKR {formatLkr(totals(toForm(draft)).total)}</p>
          {active && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="flex items-center gap-1.5 rounded-md px-4 py-2 text-sm font-semibold text-white"
              style={{ backgroundColor: "var(--brand-orange)" }}
            >
              <Pencil className="h-4 w-4" />
              Edit
            </button>
          )}
        </div>
      )}

      {editing && draft && (
        <QuotationEditor
          companyId={companyId}
          companyName={companyName}
          deliveryId={deliveryId}
          district={district}
          customerName={customerName}
          suggestedKwp={suggestedKwp}
          quotation={draft}
          onStarted={() => {
            unused.current = false;
            onStarted();
          }}
          onIssued={() => {
            unused.current = false;
          }}
          onClose={() => void handleEditorClose(draft.revisionId, draft.quotationId)}
        />
      )}

      {card && state && (
        <div className="mt-3 flex flex-col gap-3">
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${state.tone}`} />
              {state.label}
            </p>
            <p className="mt-2 text-3xl font-bold tabular-nums text-gray-900">LKR {formatLkr(card.total)}</p>
            {card.sentAt && (
              <p className="mt-1 text-xs text-gray-500">
                Issued {formatDay(card.sentAt)}
                {card.status === "sent" && card.validUntil && ` · ${lapsed ? "Expired" : "Expires"} ${formatDay(card.validUntil)}`}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleViewPrevious(card, "Quotation")}
                className="rounded-md px-4 py-2 text-sm font-semibold text-white"
                style={{ backgroundColor: "var(--brand-orange)" }}
              >
                View quotation
              </button>
              {requote && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRevise}
                  className="rounded-md border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Quote again
                </button>
              )}
              {open && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRevise}
                    className="rounded-md border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    Change price
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleWithdraw}
                    className="ml-auto rounded-md px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    Withdraw
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {previous.length > 0 && (
        <details className="mt-3">
          <summary className="w-fit cursor-pointer text-sm font-semibold text-gray-600 hover:text-gray-900">
            Previous prices ({previous.length})
          </summary>
          <ul className="mt-2 divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white px-4">
            {previous.map((rev) => {
              // A newer draft may exist while the customer still holds the issued price.
              const label = lapsedOffer(rev) ? "Expired" : rev.status === "sent" ? "Current quotation" : STATUS[rev.status].label;
              return (
                <li key={rev.id} className="flex items-center gap-4 py-2 text-sm">
                  <span className="w-24 shrink-0 text-gray-500">{formatDay(rev.sentAt ?? rev.createdAt)}</span>
                  <span className="text-gray-700">{label}</span>
                  <span className="ml-auto font-semibold tabular-nums text-gray-900">LKR {formatLkr(rev.total)}</span>
                  <button
                    type="button"
                    onClick={() => void handleViewPrevious(rev, label === "Superseded" ? "Superseded quotation" : label)}
                    className="rounded-md border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-700 hover:border-orange-400"
                  >
                    View
                  </button>
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {shown && (
        <QuotationViewer
          title={shown.title}
          fileName={`Quotation ${customerName ?? district}`}
          data={shown.data}
          onClose={() => setShown(null)}
        />
      )}
    </section>
  );
}
