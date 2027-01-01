"use client";

import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { ApiError } from "@/lib/api/client";
import { listProducts, type Product } from "@/lib/api/products";
import { editQuotationDraft, sendQuotation, type CurrentQuotation, type DraftTermsInput } from "@/lib/api/quotations";
import { readQuotationDefaults, saveQuotationDefaults, type QuotationDefaults } from "@/lib/api/settings";
import { getAuthToken } from "@/lib/auth-client";

import { ItemsEditor } from "./ItemsEditor";
import { formatLkr, missingForIssue, toForm, toInput, totals, type DraftForm } from "./quotation-draft";
import { QuotationDocument } from "./QuotationDocument";
import { ValidityPicker } from "./ValidityPicker";

const field =
  "mt-1 w-full rounded-md border border-gray-300 bg-white px-2.5 py-1 text-[13px] tall:px-3 tall:py-1.5 tall:text-sm text-gray-900 placeholder:text-gray-400 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100";
const quiet = "text-xs tall:text-[13px] font-semibold text-orange-700 hover:underline";

function Card({ title, grow = false, children }: { title: string; grow?: boolean; children: React.ReactNode }) {
  return (
    <section className={`flex flex-col rounded-lg border border-gray-200 bg-white p-3 shadow-sm tall:p-4 ${grow ? "flex-1" : ""}`}>
      <h3 className="mb-2 text-[13px] font-semibold text-gray-900 tall:mb-4 tall:text-[15px]">{title}</h3>
      {children}
    </section>
  );
}

export function QuotationEditor({
  companyId,
  companyName,
  deliveryId,
  district,
  customerName,
  suggestedKwp,
  quotation,
  onStarted,
  onIssued,
  onClose,
}: {
  companyId: string;
  companyName: string;
  deliveryId: string;
  district: string;
  customerName: string | null;
  suggestedKwp: number | null;
  quotation: CurrentQuotation;
  /** Called once, on the first change made in this session. */
  onStarted: () => void;
  /** Called when the quotation is issued, before closing. */
  onIssued: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<DraftForm>(() => toForm(quotation));
  const [savedJson, setSavedJson] = useState(() => {
    const initial = toInput(toForm(quotation));
    return "input" in initial ? JSON.stringify(initial.input) : "";
  });
  const lastSaved = useRef(savedJson);
  const queue = useRef(Promise.resolve(true));
  const [products, setProducts] = useState<Product[]>([]);
  const [standard, setStandard] = useState<QuotationDefaults | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [today] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirm = useConfirm();

  const result = toInput(form);
  const json = "input" in result ? JSON.stringify(result.input) : null;
  const sums = totals(form);
  const missing = missingForIssue(form);
  const discountUnit = form.discountKind === "fixed" ? "fixed" : "percent";
  const started = useRef(false);
  const set = (patch: Partial<DraftForm>) => {
    if (!started.current) {
      started.current = true;
      onStarted();
    }
    setForm((prev) => ({ ...prev, ...patch }));
  };

  // Saves run one after another so an older request can never overwrite a newer one.
  function save(next: string) {
    queue.current = queue.current.then(async () => {
      if (next === lastSaved.current) return true;
      try {
        const input = JSON.parse(next) as DraftTermsInput;
        await editQuotationDraft(companyId, deliveryId, quotation.quotationId, input, getAuthToken());
        lastSaved.current = next;
        setSavedJson(next);
        setError(null);
        return true;
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Draft could not be saved.");
        return false;
      }
    });
    return queue.current;
  }

  useEffect(() => {
    dialog.current?.showModal();
    listProducts(companyId, getAuthToken(), { limit: 100 })
      .then((page) => setProducts(page.items.filter((p) => !p.isArchived)))
      .catch(() => setError("Products could not be loaded."));
  }, [companyId]);

  useEffect(() => {
    // The button to insert the standard terms simply stays away if they cannot be read.
    readQuotationDefaults(companyId, getAuthToken())
      .then(setStandard)
      .catch(() => undefined);
  }, [companyId]);

  useEffect(() => {
    if (json === null) return;
    const timer = setTimeout(() => void save(json), 800);
    return () => clearTimeout(timer);
    // `save` only reads refs and stable identifiers, so a new draft is the only trigger needed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [json]);

  const confirmClose = (message: string) =>
    confirm({ title: "Close without saving?", message, action: "Close", cancel: "Keep editing" });

  // On the review screen, closing returns to the editor.
  async function close() {
    if (reviewing) {
      if (!busy) setReviewing(false);
      return;
    }
    // Nothing was changed, so there is nothing to lose.
    if (!started.current) {
      onClose();
      return;
    }
    if (json !== null && !(await save(json))) {
      if (!(await confirmClose("The latest changes could not be saved."))) return;
    } else if (json === null && !(await confirmClose("Incomplete changes will not be saved."))) {
      return;
    }
    onClose();
  }

  async function issue() {
    if (json === null) return;
    setBusy(true);
    setError(null);
    try {
      if (!(await save(json))) return;
      await sendQuotation(companyId, deliveryId, quotation.quotationId, getAuthToken());
      toast.success("Quotation issued");
      onIssued();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Quotation could not be issued.");
    } finally {
      setBusy(false);
    }
  }

  async function saveStandardTerms() {
    try {
      setStandard(await saveQuotationDefaults(companyId, { warrantyTerms: form.warrantyTerms, exclusions: form.exclusions }, getAuthToken()));
      toast.success("Standard terms saved");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Standard terms could not be saved.");
    }
  }

  const document_ = (
    <QuotationDocument
      data={{
        companyName,
              revisionNumber: quotation.revisionNumber,
        issuedAt: today,
        lines: form.lines.map((l, i) => ({ ...l, lineTotal: sums.lineTotals[i] })),
        ...sums,
        capacityKwp: form.capacityKwp,
        warrantyTerms: form.warrantyTerms,
        exclusions: form.exclusions,
        validityDays: form.validityDays,
        advancePercent: form.advancePercent,
      }}
    />
  );

  const problem = "problem" in result ? result.problem : null;
  const status = error ?? problem ?? (json === savedJson ? "Saved" : "Saving…");

  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        void close();
      }}
      aria-label="Quotation editor"
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-[#fdf6ec] p-0"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-4 border-b border-amber-100 bg-white px-4 py-2">
          <button type="button" onClick={() => void close()} aria-label={reviewing ? "Back to editing" : "Close"} className="rounded-md p-2 hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
          <h2 className="text-base font-semibold text-gray-900">
            {reviewing ? "Review quotation" : "Quotation"} · {customerName ?? "Customer"} · {district}
          </h2>
          <p
            role="status"
            className={`ml-auto flex items-center gap-1 text-xs ${error ? "text-red-600" : "text-gray-500"}`}
          >
            {status === "Saved" && <Check className="h-4 w-4 text-green-600" />}
            {status}
          </p>
          {reviewing ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void issue()}
              className="rounded-md px-4 py-1.5 text-[13px] font-semibold text-white shadow-md disabled:opacity-50"
              style={{ backgroundColor: "var(--brand-orange)" }}
            >
              {busy ? "Issuing…" : "Confirm and issue"}
            </button>
          ) : (
            <button
              type="button"
              disabled={json === null || missing.length > 0}
              onClick={() => setReviewing(true)}
              className="rounded-md px-4 py-1.5 text-[13px] font-semibold text-white shadow-md transition-transform hover:-translate-y-px disabled:translate-y-0 disabled:opacity-40 disabled:shadow-none"
              style={{ backgroundColor: "var(--brand-orange)" }}
            >
              Review and issue
            </button>
          )}
        </header>

        {reviewing ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            <div className="mx-auto max-w-2xl">{document_}</div>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-2 md:overflow-hidden">
            <div className="flex flex-col gap-2 p-3 tall:gap-4 tall:p-4 md:overflow-y-auto" data-no-scrollbar>
              <Card title="Equipment and work">
                <ItemsEditor lines={form.lines} lineTotals={sums.lineTotals} products={products} onChange={(lines) => set({ lines })} />
              </Card>

              <Card title="System and pricing">
                <div className="grid grid-cols-3 gap-2 xl:grid-cols-5">
                  <label className="text-xs text-gray-500 tall:text-[13px]">
                    System size (kWp)
                    <input id="capacity" inputMode="decimal" value={form.capacityKwp} onChange={(e) => set({ capacityKwp: e.target.value })} className={field} />
                  </label>
                  <label className="text-xs text-gray-500 tall:text-[13px]">
                    Tax (%)
                    <input inputMode="decimal" value={form.taxRatePercent} onChange={(e) => set({ taxRatePercent: e.target.value })} className={field} />
                  </label>
                  <label className="text-xs text-gray-500 tall:text-[13px]">
                    Advance (%)
                    <input inputMode="decimal" value={form.advancePercent} onChange={(e) => set({ advancePercent: e.target.value })} className={field} />
                  </label>
                  <div className="col-span-3 text-xs text-gray-500 tall:text-[13px] xl:col-span-2">
                    <label htmlFor="discount">Discount</label>
                    <div className="mt-1 flex overflow-hidden rounded-md border border-gray-300 bg-white focus-within:border-orange-400 focus-within:ring-2 focus-within:ring-orange-100">
                      <input
                        id="discount"
                        inputMode="decimal"
                        placeholder="0"
                        value={form.discountValue}
                        onChange={(e) => set({ discountValue: e.target.value, discountKind: discountUnit })}
                        className="min-w-0 flex-1 px-2.5 py-1 text-[13px] text-gray-900 placeholder:text-gray-400 focus:outline-none tall:px-3 tall:py-1.5 tall:text-sm"
                      />
                      {([["percent", "%"], ["fixed", "LKR"]] as const).map(([kind, label]) => (
                        <button
                          key={kind}
                          type="button"
                          aria-pressed={discountUnit === kind}
                          onClick={() => discountUnit !== kind && set({ discountKind: kind, discountValue: "" })}
                          className={`w-12 border-l border-gray-300 text-[13px] font-semibold tall:text-sm ${discountUnit === kind ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-50"}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {sums.discount > 0 && <p className="mt-1 text-right text-xs text-gray-500">− LKR {formatLkr(sums.discount)}</p>}
                  </div>
                </div>
                {suggestedKwp !== null && Number(form.capacityKwp) !== suggestedKwp && (
                  <button type="button" onClick={() => set({ capacityKwp: String(suggestedKwp) })} className="mt-2 self-start rounded-md border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-800 hover:bg-orange-100 tall:py-1 tall:text-[13px]">
                    Use estimated size: {suggestedKwp} kWp
                  </button>
                )}
              </Card>

              <Card title="Terms" grow>
                <div className="flex flex-1 flex-col gap-2 tall:gap-4">
                  <div className="grid min-h-20 flex-1 grid-cols-2 gap-2 tall:gap-4">
                    <label className="flex flex-col text-xs text-gray-500 tall:text-[13px]">
                      Warranty
                      <textarea id="warranty" rows={2} maxLength={2000} value={form.warrantyTerms} onChange={(e) => set({ warrantyTerms: e.target.value })} className={`${field} flex-1 resize-none`} data-no-scrollbar />
                    </label>
                    <label className="flex flex-col text-xs text-gray-500 tall:text-[13px]">
                      Exclusions
                      <textarea id="exclusions" rows={2} maxLength={2000} value={form.exclusions} onChange={(e) => set({ exclusions: e.target.value })} className={`${field} flex-1 resize-none`} data-no-scrollbar />
                    </label>
                  </div>
                  <ValidityPicker value={form.validityDays} onChange={(validityDays) => set({ validityDays })} />
                  <div className="flex gap-4">
                    {(standard?.warrantyTerms || standard?.exclusions) && (
                      <button type="button" onClick={() => set({ warrantyTerms: standard.warrantyTerms ?? "", exclusions: standard.exclusions ?? "" })} className={quiet}>
                        Insert standard terms
                      </button>
                    )}
                    {(form.warrantyTerms.trim() || form.exclusions.trim()) && (
                      <button type="button" onClick={() => void saveStandardTerms()} className={quiet}>
                        Save as standard terms
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            </div>

            <div className="bg-orange-50/60 p-3 tall:p-4 md:overflow-y-auto" data-no-scrollbar>{document_}</div>
          </div>
        )}
      </div>
    </dialog>
  );
}
