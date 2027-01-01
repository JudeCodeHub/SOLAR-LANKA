"use client";

import { FileText, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { CustomerAvatar } from "@/components/dashboard/enquiries/CustomerAvatar";
import { issuedDocument } from "@/components/dashboard/quotation/issued-document";
import { formatLkr } from "@/components/dashboard/quotation/quotation-draft";
import type { DocumentData } from "@/components/dashboard/quotation/QuotationDocument";
import { QuotationViewer } from "@/components/dashboard/quotation/QuotationViewer";
import { ApiError } from "@/lib/api/client";
import { getQuotationRevision, listCompanyQuotations, listRepairCharges, type QuotationListItem, type RepairCharge } from "@/lib/api/quotations";
import { getAuthToken } from "@/lib/auth-client";

import { PaymentsDialog } from "./PaymentsDialog";
import { accountsOf } from "./accounts";
import { STATUS_LABEL, type PaymentStatus } from "./payment-summary";
import { StatusFilter, type StatusFilterValue } from "./StatusFilter";

const STATUS_TONE: Record<PaymentStatus, string> = {
  advance: "bg-amber-100 text-amber-800",
  balance: "bg-orange-100 text-orange-800",
  due: "bg-red-100 text-red-800",
  paid: "bg-green-100 text-green-800",
};

const overdueText = (days: number) => (days <= 0 ? "Today" : `${days} ${days === 1 ? "day" : "days"}`);

async function listAll(companyId: string) {
  const items: QuotationListItem[] = [];
  for (;;) {
    const page = await listCompanyQuotations(companyId, getAuthToken(), { limit: 100, offset: items.length });
    items.push(...page.items);
    if (page.items.length === 0 || items.length >= page.total) return items;
  }
}

export function PaymentsView() {
  const { company } = useDashboard();
  const [items, setItems] = useState<QuotationListItem[] | null>(null);
  const [repairs, setRepairs] = useState<RepairCharge[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilterValue>("outstanding");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [shown, setShown] = useState<{ item: QuotationListItem; data: DocumentData } | null>(null);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    Promise.all([listAll(company.id), listRepairCharges(company.id, getAuthToken())])
      .then(([result, charges]) => {
        if (cancelled) return;
        setItems(result);
        setRepairs(charges);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load quotations.");
      });
    return () => {
      cancelled = true;
    };
  }, [company]);

  async function open(item: QuotationListItem) {
    setError(null);
    try {
      const detail = await getQuotationRevision(company!.id, item.deliveryId, item.quotationId, item.revisionId, getAuthToken());
      setShown({ item, data: issuedDocument(detail, company!.name, "") });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not open the quotation.");
    }
  }

  if (!company || items === null) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  if (items.length === 0) {
    return (
      <div className="flex min-h-[28rem] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-amber-200 bg-white/60 px-6 py-16 text-center">
        <FileText className="h-10 w-10" style={{ color: "var(--brand-orange)" }} />
        <div>
          <h1 className="mb-1.5 text-xl font-semibold text-gray-900">No accepted quotations</h1>
          <p className="mx-auto max-w-md text-sm text-gray-600">Accepted quotations are listed here.</p>
        </div>
      </div>
    );
  }

  const needle = query.trim().toLowerCase();
  const accounts = accountsOf(items, repairs);
  const visible = accounts.filter(
    (account) =>
      (filter === "all" || (filter === "outstanding" ? account.status !== "paid" : account.status === filter)) &&
      `${account.name} ${account.districts}`.toLowerCase().includes(needle),
  );
  const selected = accounts.find((account) => account.customerId === selectedId);

  async function reload() {
    const [result, charges] = await Promise.all([listAll(company!.id), listRepairCharges(company!.id, getAuthToken())]);
    setItems(result);
    setRepairs(charges);
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold text-gray-900">Payments</h1>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {/* Not clipped, so the filter list can extend past a short table. */}
      <section className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-end gap-2 border-b border-gray-200 px-5 py-2">
          <label className="flex w-64 items-center gap-2 rounded-md border border-gray-300 px-3 py-1.5 focus-within:border-orange-400">
            <Search className="h-4 w-4 text-gray-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or district"
              aria-label="Search payments"
              className="w-full bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
            />
          </label>
          <StatusFilter value={filter} onChange={setFilter} />
        </div>

        <div className="md:overflow-x-auto">
          {/* On phones each customer is a short block instead of a table row. */}
          <table className="w-full text-sm max-md:block">
            <thead className="max-md:hidden">
              <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs text-gray-500">
                <th scope="col" className="w-14 py-2 pl-5 font-medium">No.</th>
                <th scope="col" className="px-3 py-2 font-medium">Customer</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Total (LKR)</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Received</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Due</th>
                <th scope="col" className="w-52 px-5 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {visible.map((row, index) => (
                // The whole row is clickable; the name is the button for keyboard users.
                <tr key={row.customerId} onClick={() => setSelectedId(row.customerId)} className="cursor-pointer border-b border-gray-100 last:border-0 hover:bg-orange-50/60 max-md:grid max-md:grid-cols-3 max-md:gap-x-2 max-md:gap-y-2 max-md:p-4">
                  <td className="py-2.5 pl-5 tabular-nums text-gray-500 max-md:hidden">{index + 1}</td>
                  <td className="px-3 py-2.5 max-md:-order-1 max-md:col-span-2 max-md:p-0">
                    <button type="button" className="flex items-center gap-3 text-left">
                      <CustomerAvatar name={row.name} image={row.image} />
                      <span>
                        <span className="block font-semibold text-gray-900">{row.name}</span>
                        <span className="block text-xs text-gray-500">{row.districts}</span>
                      </span>
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-gray-900 max-md:p-0 max-md:text-left max-md:before:block max-md:before:text-xs max-md:before:font-normal max-md:before:text-gray-500 max-md:before:content-['Total']">{formatLkr(row.total)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-gray-600 max-md:p-0 max-md:text-left max-md:before:block max-md:before:text-xs max-md:before:text-gray-500 max-md:before:content-['Received']">{formatLkr(row.received)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-gray-600 max-md:p-0 max-md:before:block max-md:before:text-xs max-md:before:text-gray-500 max-md:before:content-['Due']">{formatLkr(row.due)}</td>
                  <td className="px-5 py-2.5 max-md:-order-1 max-md:justify-self-end max-md:p-0">
                    <span className={`inline-block whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold ${STATUS_TONE[row.status]}`}>
                      {STATUS_LABEL[row.status]}
                      {/* Loose comparison: also hidden when an older server sends no value at all. */}
                      {row.status === "due" && row.daysOverdue != null && ` · ${overdueText(row.daysOverdue)}`}
                    </span>
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr className="max-md:block">
                  <td colSpan={6} className="px-5 py-10 text-center text-gray-500 max-md:block">
                    {filter === "outstanding" && !needle ? "No outstanding payments" : "No matching records"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selected && (
        <PaymentsDialog
          key={selected.customerId}
          companyId={company.id}
          account={selected}
          onChanged={reload}
          onViewQuotation={(item) => void open(item)}
          onClose={() => setSelectedId(null)}
        />
      )}
      {shown && (
        <QuotationViewer
          title={`Quotation · ${shown.item.customerName ?? "Customer"}`}
          fileName={`Quotation ${shown.item.customerName ?? shown.item.district}`}
          data={shown.data}
          onClose={() => setShown(null)}
        />
      )}
    </div>
  );
}
