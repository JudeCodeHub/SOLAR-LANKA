"use client";

import { useEffect, useState } from "react";

import { ApiError } from "@/lib/api/client";
import {
  createQuotationDraft,
  editQuotationDraft,
  getCurrentQuotation,
  listQuotationRevisions,
  sendQuotation,
  startQuotationRevision,
  withdrawQuotationRevision,
  type CurrentQuotation,
  type DraftLineInput,
  type QuotationRevisionSummary,
} from "@/lib/api/quotations";
import { getAuthToken } from "@/lib/auth-client";

type DraftLineForm = { description: string; quantity: string; unitPrice: string };

function emptyLine(): DraftLineForm {
  return { description: "", quantity: "1", unitPrice: "0" };
}

function termsToForm(terms: CurrentQuotation["terms"]) {
  return {
    lines: terms.lines.map((l) => ({
      description: l.description,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
    })),
    discountKind: terms.discountKind,
    discountValue: terms.discountValue,
    taxRatePercent: terms.taxRatePercent,
    capacityKwp: terms.capacityKwp ?? "",
    warrantyTerms: terms.warrantyTerms ?? "",
    exclusions: terms.exclusions ?? "",
    validityDays: terms.validityDays ? String(terms.validityDays) : "",
    notes: terms.notes ?? "",
  };
}

type DraftForm = ReturnType<typeof termsToForm>;

function formatMoney(value: string | null) {
  if (value === null) return "—";
  return `LKR ${Number(value).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
}

export function QuotationSection({
  companyId,
  deliveryId,
  active,
}: {
  companyId: string;
  deliveryId: string;
  active: boolean;
}) {
  const [quotation, setQuotation] = useState<CurrentQuotation | "none" | null>(null);
  const [revisions, setRevisions] = useState<QuotationRevisionSummary[]>([]);
  const [form, setForm] = useState<DraftForm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setError(null);
      try {
        const current = await getCurrentQuotation(companyId, deliveryId, getAuthToken());
        if (cancelled) return;
        setQuotation(current);
        setForm(current.status === "draft" ? termsToForm(current.terms) : null);
        const history = await listQuotationRevisions(companyId, deliveryId, current.quotationId, getAuthToken());
        if (!cancelled) setRevisions(history.items);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          setQuotation("none");
          setForm(null);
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
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start a draft.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSave() {
    if (!form || quotation === "none" || quotation === null) return;
    setBusy(true);
    setError(null);
    try {
      const lines: DraftLineInput[] = form.lines.map((l) => ({
        kind: "charge",
        productId: null,
        description: l.description,
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
      }));
      await editQuotationDraft(
        companyId,
        deliveryId,
        quotation.quotationId,
        {
          lines,
          discountKind: form.discountKind,
          discountValue: Number(form.discountValue || 0),
          taxRatePercent: Number(form.taxRatePercent || 0),
          capacityKwp: form.capacityKwp ? Number(form.capacityKwp) : null,
          warrantyTerms: form.warrantyTerms || null,
          exclusions: form.exclusions || null,
          validityDays: form.validityDays ? Number(form.validityDays) : null,
          notes: form.notes || null,
        },
        getAuthToken(),
      );
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save the draft.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSend() {
    if (quotation === "none" || quotation === null) return;
    if (!confirm(`Send revision ${quotation.revisionNumber} to the customer? It cannot be edited afterwards.`)) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await sendQuotation(companyId, deliveryId, quotation.quotationId, getAuthToken());
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send the quotation.");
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
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start a revision.");
    } finally {
      setBusy(false);
    }
  }

  async function handleWithdraw() {
    if (quotation === "none" || quotation === null) return;
    if (!confirm("Withdraw this offer? This cannot be undone or restarted.")) return;
    setBusy(true);
    setError(null);
    try {
      await withdrawQuotationRevision(companyId, deliveryId, quotation.quotationId, quotation.revisionId, getAuthToken());
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not withdraw the offer.");
    } finally {
      setBusy(false);
    }
  }

  function updateLine(index: number, patch: Partial<DraftLineForm>) {
    setForm((prev) => {
      if (!prev) return prev;
      const lines = prev.lines.map((l, i) => (i === index ? { ...l, ...patch } : l));
      return { ...prev, lines };
    });
  }

  function addLine() {
    setForm((prev) => (prev ? { ...prev, lines: [...prev.lines, emptyLine()] } : prev));
  }

  function removeLine(index: number) {
    setForm((prev) => (prev ? { ...prev, lines: prev.lines.filter((_, i) => i !== index) } : prev));
  }

  if (quotation === null) {
    return (
      <section className="rounded-2xl border border-white bg-white/90 p-6">
        <h2 className="text-base font-semibold text-gray-900">Quotation</h2>
        <p className="mt-2 text-sm text-gray-500">Loading...</p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-white bg-white/90 p-6">
      <h2 className="text-base font-semibold text-gray-900">Quotation</h2>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      {quotation === "none" && (
        <div className="mt-3">
          <p className="text-sm text-gray-600">No quotation has been started for this enquiry yet.</p>
          {active && (
            <button
              type="button"
              disabled={busy}
              onClick={handleStartDraft}
              className="mt-3 rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: "var(--brand-orange)" }}
            >
              Start a quotation draft
            </button>
          )}
        </div>
      )}

      {quotation !== "none" && quotation.status === "draft" && form && (
        <div className="mt-3 flex flex-col gap-4">
          <span className="inline-flex w-fit rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600">
            Draft — not visible to the customer
          </span>

          <div className="flex flex-col gap-3">
            {form.lines.map((line, index) => (
              <div key={index} className="grid grid-cols-[1fr_6rem_8rem_2rem] items-center gap-2">
                <input
                  value={line.description}
                  onChange={(e) => updateLine(index, { description: e.target.value })}
                  placeholder="Description"
                  className="rounded-lg border border-amber-200 px-3 py-2 text-sm"
                />
                <input
                  value={line.quantity}
                  onChange={(e) => updateLine(index, { quantity: e.target.value })}
                  placeholder="Qty"
                  inputMode="decimal"
                  className="rounded-lg border border-amber-200 px-3 py-2 text-sm"
                />
                <input
                  value={line.unitPrice}
                  onChange={(e) => updateLine(index, { unitPrice: e.target.value })}
                  placeholder="Unit price"
                  inputMode="decimal"
                  className="rounded-lg border border-amber-200 px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => removeLine(index)}
                  disabled={form.lines.length <= 1}
                  className="text-sm text-gray-400 hover:text-red-600 disabled:opacity-30"
                  aria-label="Remove line"
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={addLine}
              className="self-start text-sm font-semibold text-gray-500 hover:text-gray-900"
            >
              + Add line
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="text-xs font-semibold text-gray-500">
              Discount
              <select
                value={form.discountKind}
                onChange={(e) =>
                  setForm((prev) => (prev ? { ...prev, discountKind: e.target.value as DraftForm["discountKind"] } : prev))
                }
                className="mt-1 w-full rounded-lg border border-amber-200 px-2 py-1.5 text-sm text-gray-900"
              >
                <option value="none">None</option>
                <option value="fixed">Fixed</option>
                <option value="percent">Percent</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-gray-500">
              Discount value
              <input
                value={form.discountValue}
                onChange={(e) => setForm((prev) => (prev ? { ...prev, discountValue: e.target.value } : prev))}
                className="mt-1 w-full rounded-lg border border-amber-200 px-2 py-1.5 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-gray-500">
              Tax %
              <input
                value={form.taxRatePercent}
                onChange={(e) => setForm((prev) => (prev ? { ...prev, taxRatePercent: e.target.value } : prev))}
                className="mt-1 w-full rounded-lg border border-amber-200 px-2 py-1.5 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-gray-500">
              Capacity (kWp)
              <input
                value={form.capacityKwp}
                onChange={(e) => setForm((prev) => (prev ? { ...prev, capacityKwp: e.target.value } : prev))}
                className="mt-1 w-full rounded-lg border border-amber-200 px-2 py-1.5 text-sm"
              />
            </label>
          </div>

          <label className="text-xs font-semibold text-gray-500">
            Warranty terms
            <textarea
              value={form.warrantyTerms}
              onChange={(e) => setForm((prev) => (prev ? { ...prev, warrantyTerms: e.target.value } : prev))}
              rows={2}
              className="mt-1 w-full rounded-lg border border-amber-200 px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-semibold text-gray-500">
            Exclusions
            <textarea
              value={form.exclusions}
              onChange={(e) => setForm((prev) => (prev ? { ...prev, exclusions: e.target.value } : prev))}
              rows={2}
              className="mt-1 w-full rounded-lg border border-amber-200 px-3 py-2 text-sm"
            />
          </label>
          <label className="w-40 text-xs font-semibold text-gray-500">
            Validity (days)
            <input
              value={form.validityDays}
              onChange={(e) => setForm((prev) => (prev ? { ...prev, validityDays: e.target.value } : prev))}
              className="mt-1 w-full rounded-lg border border-amber-200 px-2 py-1.5 text-sm"
            />
          </label>

          <p className="text-sm text-gray-700">
            Total (last saved): <span className="font-semibold">{formatMoney(quotation.terms.total)}</span>
          </p>

          {active && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleSave}
                className="rounded-full border border-amber-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-amber-50 disabled:opacity-50"
              >
                Save draft
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSend}
                className="rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: "var(--brand-orange)" }}
              >
                Send to the customer
              </button>
            </div>
          )}
        </div>
      )}

      {quotation !== "none" && quotation.status !== "draft" && (
        <div className="mt-3 flex flex-col gap-3">
          <span className="inline-flex w-fit rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
            Sent, visible to the customer
          </span>
          <ul className="flex flex-col gap-2 text-sm text-gray-700">
            {quotation.terms.lines.map((line, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span>
                  {line.description} × {line.quantity}
                </span>
                <span>{formatMoney(line.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm font-semibold text-gray-900">Total: {formatMoney(quotation.terms.total)}</p>
          {quotation.terms.warrantyTerms && (
            <p className="text-xs text-gray-600">Warranty: {quotation.terms.warrantyTerms}</p>
          )}
          {quotation.terms.exclusions && <p className="text-xs text-gray-600">Exclusions: {quotation.terms.exclusions}</p>}

          {active && quotation.status === "sent" && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleRevise}
                className="rounded-full border border-amber-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-amber-50 disabled:opacity-50"
              >
                Revise this quotation
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleWithdraw}
                className="rounded-full border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                Withdraw this offer
              </button>
            </div>
          )}
        </div>
      )}

      {revisions.length > 1 && (
        <div className="mt-5 border-t border-amber-100 pt-4">
          <h3 className="text-xs font-semibold text-gray-500">Revision history</h3>
          <ul className="mt-2 flex flex-col gap-1.5 text-xs text-gray-600">
            {revisions.map((rev) => (
              <li key={rev.id} className="flex justify-between gap-3">
                <span>
                  Revision {rev.revisionNumber} — {rev.status}
                </span>
                <span>{formatMoney(rev.total)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
