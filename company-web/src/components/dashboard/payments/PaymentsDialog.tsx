"use client";

import { Download, FileText, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { savePdf, PrintRoot } from "@/components/dashboard/quotation/print";
import { formatLkr } from "@/components/dashboard/quotation/quotation-draft";
import { ApiError } from "@/lib/api/client";
import {
  listPayments,
  recordPayment,
  removePayment,
  type Payment,
  type PaymentMethod,
  type QuotationListItem,
} from "@/lib/api/quotations";
import { getAuthToken } from "@/lib/auth-client";

import { PaymentReceipt, type ReceiptData } from "./PaymentReceipt";
import { paymentSummary, STATUS_LABEL } from "./payment-summary";

const METHODS: [PaymentMethod, string][] = [
  ["cash", "Cash"],
  ["bank_transfer", "Bank transfer"],
  ["cheque", "Cheque"],
];

const field =
  "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100";

export const formatDay = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";

/** The calendar date where the user is, as YYYY-MM-DD. */
const today = () => new Date().toLocaleDateString("en-CA");

export function PaymentsDialog({
  companyId,
  item,
  onReceivedChange,
  onViewQuotation,
  onClose,
}: {
  companyId: string;
  item: QuotationListItem;
  /** Given the new total received, so the list behind stays current. */
  onReceivedChange: (received: string) => void;
  onViewQuotation: () => void;
  onClose: () => void;
}) {
  const confirm = useConfirm();
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [amount, setAmount] = useState(() => suggested(item));
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState<PaymentMethod>("bank_transfer");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const sums = paymentSummary(item);
  const name = item.customerName ?? "Customer";

  function suggested(of: QuotationListItem) {
    const { next } = paymentSummary(of);
    return next > 0 ? next.toFixed(2) : "";
  }

  /** Reads the payments again and passes the new totals on. */
  async function reload() {
    const result = await listPayments(companyId, item.quotationId, getAuthToken());
    const received = (result.reduce((sum, p) => sum + Math.round(Number(p.amount) * 100), 0) / 100).toFixed(2);
    setPayments(result);
    setAmount(suggested({ ...item, received }));
    onReceivedChange(received);
  }

  useEffect(() => {
    let cancelled = false;
    listPayments(companyId, item.quotationId, getAuthToken())
      .then((result) => {
        if (!cancelled) setPayments(result);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load payments.");
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, item.quotationId]);

  // The receipt has to be on the page before the print window can be opened.
  useEffect(() => {
    if (!receipt) return;
    const done = () => setReceipt(null);
    window.addEventListener("afterprint", done, { once: true });
    savePdf(`Receipt ${receipt.number} ${receipt.customerName}`);
    return () => window.removeEventListener("afterprint", done);
  }, [receipt]);

  function downloadReceipt(index: number) {
    const payment = payments![index];
    const paidToDate = payments!.slice(0, index + 1).reduce((sum, p) => sum + Math.round(Number(p.amount) * 100), 0) / 100;
    setReceipt({
      number: payment.id.slice(0, 8).toUpperCase(),
      customerName: name,
      district: item.district,
      paidOn: payment.paidOn,
      method: METHODS.find(([value]) => value === payment.method)![1],
      reference: payment.reference,
      amount: Number(payment.amount),
      total: sums.total,
      paidToDate,
    });
  }

  async function run(action: () => Promise<unknown>, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await reload();
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : failure);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const saved = await run(
      () =>
        recordPayment(
          companyId,
          item.quotationId,
          { amount: Number(amount), paidOn, method, reference: reference.trim() || null },
          getAuthToken(),
        ),
      "The payment could not be recorded.",
    );
    if (saved) setReference("");
  }

  async function remove(payment: Payment) {
    const approved = await confirm({
      title: "Remove payment?",
      message: `LKR ${formatLkr(payment.amount)} received on ${formatDay(payment.paidOn)}.`,
      action: "Remove",
    });
    if (approved) {
      await run(() => removePayment(companyId, item.quotationId, payment.id, getAuthToken()), "The payment could not be removed.");
    }
  }

  return (
    <dialog
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-label={`Payments for ${name}`}
      className="m-auto max-h-[92dvh] w-[min(36rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-xl bg-white p-0 shadow-2xl backdrop:bg-gray-900/50"
    >
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex items-start gap-3 border-b border-gray-200 px-5 py-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900">{name}</h2>
            <p className="text-xs text-gray-500">
              {item.district} · Accepted {formatDay(item.acceptedAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onViewQuotation}
            className="ml-auto flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-[13px] font-semibold text-gray-700 hover:bg-gray-50"
          >
            <FileText className="h-4 w-4" />
            View quotation
          </button>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="min-h-0 overflow-y-auto" data-no-scrollbar>
          <dl className="grid grid-cols-3 divide-x divide-gray-200 border-b border-gray-200 bg-gray-50">
            {[
              ["Total", sums.total],
              ["Received", sums.received],
              ["Due", sums.due],
            ].map(([term, value]) => (
              <div key={term} className="px-5 py-3">
                <dt className="text-xs text-gray-500">{term} (LKR)</dt>
                <dd className="text-lg font-bold tabular-nums text-gray-900">{formatLkr(value)}</dd>
              </div>
            ))}
          </dl>
          <p className="flex justify-between px-5 pt-3 text-xs text-gray-500">
            <span>
              Advance ({sums.percent}%): LKR {formatLkr(sums.advance)}
            </span>
            <span className="font-semibold text-gray-900">{STATUS_LABEL[sums.status]}</span>
          </p>

          <section className="px-5 py-3">
            <h3 className="mb-1 text-sm font-semibold text-gray-900">Payments</h3>
            {payments === null ? (
              !error && <p className="py-2 text-sm text-gray-500">Loading...</p>
            ) : payments.length === 0 ? (
              <p className="py-2 text-sm text-gray-500">No payments recorded</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {payments.map((p, index) => (
                  <li key={p.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="w-24 text-gray-600">{formatDay(p.paidOn)}</span>
                    <span className="min-w-0 flex-1 truncate text-gray-600">
                      {METHODS.find(([value]) => value === p.method)?.[1]}
                      {p.reference && ` · ${p.reference}`}
                    </span>
                    <span className="font-semibold tabular-nums text-gray-900">{formatLkr(p.amount)}</span>
                    <button
                      type="button"
                      onClick={() => downloadReceipt(index)}
                      aria-label={`Download receipt for LKR ${formatLkr(p.amount)}`}
                      title="Download receipt"
                      className="rounded-md p-1.5 text-gray-500 hover:bg-orange-50 hover:text-orange-700"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void remove(p)}
                      aria-label={`Remove payment of LKR ${formatLkr(p.amount)}`}
                      className="rounded-md p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {error && (
            <p role="alert" className="px-5 pb-3 text-sm text-red-600">
              {error}
            </p>
          )}

          {sums.due > 0 && (
            <form onSubmit={(e) => void submit(e)} className="border-t border-gray-200 px-5 py-4">
              <h3 className="mb-2 text-sm font-semibold text-gray-900">Record payment</h3>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-gray-500">
                  Amount (LKR)
                  <input type="number" required min="0.01" max={sums.due.toFixed(2)} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={field} />
                </label>
                <label className="text-xs text-gray-500">
                  Date received
                  <input type="date" required max={today()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className={field} />
                </label>
                <div className="col-span-2 flex overflow-hidden rounded-md border border-gray-300" role="group" aria-label="Payment method">
                  {METHODS.map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={method === value}
                      onClick={() => setMethod(value)}
                      className={`flex-1 border-l border-gray-300 py-1.5 text-[13px] font-semibold first:border-l-0 ${method === value ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-50"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <label className="col-span-2 text-xs text-gray-500">
                  Reference number (optional)
                  <input maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} className={field} />
                </label>
              </div>
              <button
                type="submit"
                disabled={busy || payments === null}
                className="mt-3 w-full rounded-md py-2 text-sm font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: "var(--brand-orange)" }}
              >
                {busy ? "Saving…" : "Record payment"}
              </button>
            </form>
          )}
        </div>
      </div>
      {receipt && (
        <PrintRoot>
          <PaymentReceipt data={receipt} />
        </PrintRoot>
      )}
    </dialog>
  );
}
