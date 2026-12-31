"use client";

import { Download, FileText, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { PrintRoot, savePdf } from "@/components/dashboard/quotation/print";
import { formatLkr } from "@/components/dashboard/quotation/quotation-draft";
import { ApiError } from "@/lib/api/client";
import {
  listPayments,
  listRepairPayments,
  recordPayment,
  recordRepairPayment,
  removePayment,
  removeRepairPayment,
  setRepairCharge,
  type Payment,
  type PaymentMethod,
  type QuotationListItem,
} from "@/lib/api/quotations";
import { getAuthToken } from "@/lib/auth-client";

import { BILL_LABEL, type Account, type Bill } from "./accounts";
import { PaymentReceipt, type ReceiptData } from "./PaymentReceipt";

const METHODS: [PaymentMethod, string][] = [
  ["cash", "Cash"],
  ["bank_transfer", "Bank transfer"],
  ["cheque", "Cheque"],
];

const field =
  "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100";
const outline = "flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-[13px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50";

const formatDay = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";

/** The calendar date where the user is, as YYYY-MM-DD. */
const today = () => new Date().toLocaleDateString("en-CA");

/** The installation asks for its advance first; a service visit asks for what is left. */
const suggested = (bill: Bill | undefined) => (bill && bill.due > 0 ? (bill.kind === "installation" ? bill.next : bill.due).toFixed(2) : "");

type Line = Payment & { bill: Bill };

const KINDS: Bill["kind"][] = ["installation", "repair"];

/** One customer's installation and service charges, a tab for each. */
export function PaymentsDialog({
  companyId,
  account,
  onChanged,
  onViewQuotation,
  onClose,
}: {
  companyId: string;
  account: Account;
  /** Reads the list behind again, so its totals stay current. */
  onChanged: () => Promise<void>;
  onViewQuotation: (item: QuotationListItem) => void;
  onClose: () => void;
}) {
  const confirm = useConfirm();
  const [lines, setLines] = useState<Line[] | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  // Opens where money is owed, and stays there while payments are recorded.
  const [picked, setTab] = useState<Bill["kind"]>(() => (account.bills.find((bill) => bill.kind === "installation" && bill.due > 0) ?? account.bills.find((bill) => bill.due > 0) ?? account.bills[0]).kind);
  // Removing a tab's last charge moves to the other one.
  const tab = account.bills.some((bill) => bill.kind === picked) ? picked : account.bills[0]?.kind;
  const bills = account.bills.filter((bill) => bill.kind === tab);
  const shown = lines?.filter((line) => line.bill.kind === tab);
  const unpaid = bills.filter((bill) => bill.due > 0);
  const chosen = unpaid.find((bill) => bill.id === chosenId) ?? unpaid[0];
  /** Null until typed over, so the suggestion follows the chosen bill. */
  const [typed, setTyped] = useState<string | null>(null);
  const amount = typed ?? suggested(chosen);
  const [charge, setCharge] = useState<{ id: string; value: string } | null>(null);
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState<PaymentMethod>("bank_transfer");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  const read = useCallback(
    async (bills: Bill[]) => {
      const groups = await Promise.all(
        bills.map(async (bill) => {
          const payments =
            bill.kind === "installation" ? await listPayments(companyId, bill.id, getAuthToken()) : await listRepairPayments(companyId, bill.visitId, getAuthToken());
          return payments.map((payment) => ({ ...payment, bill }));
        }),
      );
      return groups.flat().sort((a, b) => a.paidOn.localeCompare(b.paidOn));
    },
    [companyId],
  );

  useEffect(() => {
    let cancelled = false;
    read(account.bills)
      .then((result) => {
        if (!cancelled) setLines(result);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load payments.");
      });
    return () => {
      cancelled = true;
    };
  }, [read, account.bills]);

  // The receipt has to be on the page before the print window can be opened.
  useEffect(() => {
    if (!receipt) return;
    const done = () => setReceipt(null);
    window.addEventListener("afterprint", done, { once: true });
    savePdf(`Receipt ${receipt.number} ${receipt.customerName}`);
    return () => window.removeEventListener("afterprint", done);
  }, [receipt]);

  function downloadReceipt(line: Line) {
    const sameBill = lines!.filter((item) => item.bill.id === line.bill.id);
    const upTo = sameBill.slice(0, sameBill.findIndex((item) => item.id === line.id) + 1);
    setReceipt({
      number: line.id.slice(0, 8).toUpperCase(),
      customerName: account.name,
      district: line.bill.district,
      paidOn: line.paidOn,
      method: METHODS.find(([value]) => value === line.method)![1],
      reference: line.reference,
      amount: Number(line.amount),
      total: line.bill.total,
      paidToDate: upTo.reduce((sum, item) => sum + Math.round(Number(item.amount) * 100), 0) / 100,
      totalLabel: line.bill.kind === "repair" ? "Service charge" : undefined,
    });
  }

  async function run(action: () => Promise<unknown>, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      // The bills come back through the account, which reads the payments again.
      await onChanged();
      setTyped(null);
      setCharge(null);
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
    if (!chosen) return;
    const body = { amount: Number(amount), paidOn, method, reference: reference.trim() || null };
    const saved = await run(
      () =>
        chosen.kind === "installation"
          ? recordPayment(companyId, chosen.id, body, getAuthToken())
          : recordRepairPayment(companyId, chosen.visitId, body, getAuthToken()),
      "The payment could not be recorded.",
    );
    if (saved) setReference("");
  }

  async function remove(line: Line) {
    const approved = await confirm({
      title: "Remove payment?",
      message: `LKR ${formatLkr(line.amount)} received on ${formatDay(line.paidOn)}.`,
      action: "Remove",
    });
    if (!approved) return;
    const bill = line.bill;
    await run(
      () => (bill.kind === "installation" ? removePayment(companyId, bill.id, line.id, getAuthToken()) : removeRepairPayment(companyId, bill.visitId, line.id, getAuthToken())),
      "The payment could not be removed.",
    );
  }

  async function removeCharge(bill: Bill) {
    if (bill.kind !== "repair") return;
    const approved = await confirm({ title: "Remove charge?", message: `The service charge of LKR ${formatLkr(bill.total)} will be removed permanently.`, action: "Remove" });
    if (approved) await run(() => setRepairCharge(companyId, bill.visitId, null, getAuthToken()), "The charge could not be removed.");
  }

  function openTab(kind: Bill["kind"]) {
    setTab(kind);
    setTyped(null);
    setCharge(null);
    setError(null);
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
      aria-label={`Payments for ${account.name}`}
      className="m-auto max-h-[92dvh] w-[min(36rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-xl bg-white p-0 shadow-2xl backdrop:bg-gray-900/50"
    >
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex items-start gap-3 border-b border-gray-200 px-5 py-3">
          <div className="mr-auto">
            <h2 className="text-base font-semibold text-gray-900">{account.name}</h2>
            <p className="text-xs text-gray-500">{account.districts}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="min-h-0 overflow-y-auto" data-no-scrollbar>
          <dl className="grid grid-cols-3 divide-x divide-gray-200 border-b border-gray-200 bg-gray-50">
            {[
              ["Total", account.total],
              ["Received", account.received],
              ["Due", account.due],
            ].map(([term, value]) => (
              <div key={term} className="px-5 py-3">
                <dt className="text-xs text-gray-500">{term} (LKR)</dt>
                <dd className="text-lg font-bold tabular-nums text-gray-900">{formatLkr(value)}</dd>
              </div>
            ))}
          </dl>

          <div className="flex border-b border-gray-200" role="group" aria-label="Charges">
            {KINDS.map((kind) => {
              const own = account.bills.filter((bill) => bill.kind === kind);
              const paid = own.length > 0 && own.every((bill) => bill.due <= 0);
              const active = tab === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  disabled={own.length === 0}
                  aria-pressed={active}
                  onClick={() => openTab(kind)}
                  className={`flex flex-1 items-center justify-center gap-2 border-b-2 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 ${
                    paid ? `bg-gray-100 text-gray-500 ${active ? "border-gray-500" : "border-transparent"}` : active ? "border-orange-500 text-gray-900" : "border-transparent text-gray-600 enabled:hover:bg-gray-50"
                  }`}
                >
                  {BILL_LABEL[kind]}
                  {paid && <span className="rounded-md bg-gray-200 px-1.5 py-0.5 text-[11px] text-gray-600">Paid</span>}
                </button>
              );
            })}
          </div>

          <ul className="divide-y divide-gray-100 border-b border-gray-200">
            {bills.map((bill) => (
              <li key={bill.id} className="flex flex-col gap-2 px-5 py-3 text-sm">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900">{bill.kind === "installation" ? `Accepted ${formatDay(bill.date)}` : `Completed ${formatDay(bill.date)}`}</p>
                    {bill.kind === "installation" && (
                      <p className="text-xs text-gray-500">
                        Advance ({bill.percent}%) LKR {formatLkr(bill.advance)}
                      </p>
                    )}
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold text-gray-900">{formatLkr(bill.total)}</p>
                    <p className={`text-xs font-semibold ${bill.due > 0 ? "text-red-700" : "text-green-700"}`}>{bill.due > 0 ? `Due ${formatLkr(bill.due)}` : "Paid"}</p>
                  </div>
                </div>
                {charge?.id === bill.id && bill.kind === "repair" ? (
                  <form
                    className="flex items-end gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void run(() => setRepairCharge(companyId, bill.visitId, Number(charge.value), getAuthToken()), "The charge could not be saved.");
                    }}
                  >
                    <label className="min-w-0 flex-1 text-xs text-gray-500">
                      Service charge (LKR)
                      <input autoFocus type="number" required min={Math.max(1, bill.received)} step="0.01" value={charge.value} onChange={(e) => setCharge({ id: bill.id, value: e.target.value })} className={field} />
                    </label>
                    <button type="submit" disabled={busy} className={outline}>
                      Save
                    </button>
                    <button type="button" onClick={() => setCharge(null)} className={outline}>
                      Cancel
                    </button>
                  </form>
                ) : bill.kind === "installation" ? (
                  <button type="button" onClick={() => onViewQuotation(bill.item)} className={`${outline} self-start`}>
                    <FileText className="h-4 w-4" aria-hidden />
                    View quotation
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setCharge({ id: bill.id, value: bill.total.toFixed(2) })} className={outline}>
                      Change amount
                    </button>
                    {bill.received === 0 && (
                      <button type="button" disabled={busy} onClick={() => void removeCharge(bill)} className={outline}>
                        Remove charge
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>

          <section className="px-5 py-3">
            <h3 className="mb-1 text-sm font-semibold text-gray-900">Payments</h3>
            {shown === undefined ? (
              !error && <p className="py-2 text-sm text-gray-500">Loading...</p>
            ) : shown.length === 0 ? (
              <p className="py-2 text-sm text-gray-500">No payments recorded</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {shown.map((line) => (
                  <li key={line.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="w-24 shrink-0 text-gray-600">{formatDay(line.paidOn)}</span>
                    <span className="min-w-0 flex-1 truncate text-gray-600">
                      {[METHODS.find(([value]) => value === line.method)?.[1], line.reference].filter(Boolean).join(" · ")}
                    </span>
                    <span className="font-semibold tabular-nums text-gray-900">{formatLkr(line.amount)}</span>
                    <button
                      type="button"
                      onClick={() => downloadReceipt(line)}
                      aria-label={`Download receipt for LKR ${formatLkr(line.amount)}`}
                      title="Download receipt"
                      className="rounded-md p-1.5 text-gray-500 hover:bg-orange-50 hover:text-orange-700"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void remove(line)}
                      aria-label={`Remove payment of LKR ${formatLkr(line.amount)}`}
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

          {chosen && (
            <form onSubmit={(e) => void submit(e)} className="border-t border-gray-200 px-5 py-4">
              <h3 className="mb-2 text-sm font-semibold text-gray-900">Record payment</h3>
              <div className="grid grid-cols-2 gap-3">
                {unpaid.length > 1 && (
                  <div className="col-span-2 flex overflow-hidden rounded-md border border-gray-300" role="group" aria-label="Payment for">
                    {unpaid.map((bill) => (
                      <button
                        key={bill.id}
                        type="button"
                        aria-pressed={chosen.id === bill.id}
                        onClick={() => {
                          setChosenId(bill.id);
                          setTyped(null);
                        }}
                        className={`flex-1 border-l border-gray-300 py-1.5 text-[13px] font-semibold first:border-l-0 ${chosen.id === bill.id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-50"}`}
                      >
                        {formatDay(bill.date)} · {formatLkr(bill.due)}
                      </button>
                    ))}
                  </div>
                )}
                <label className="text-xs text-gray-500">
                  Amount (LKR)
                  <input type="number" required min="0.01" max={chosen.due.toFixed(2)} step="0.01" value={amount} onChange={(e) => setTyped(e.target.value)} className={field} />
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
                disabled={busy || lines === null}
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
