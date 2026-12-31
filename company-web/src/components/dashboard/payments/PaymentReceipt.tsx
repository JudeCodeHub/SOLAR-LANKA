import { useDashboard } from "@/components/dashboard/DashboardContext";
import { formatLkr } from "@/components/dashboard/quotation/quotation-draft";

export type ReceiptData = {
  number: string;
  customerName: string;
  district: string;
  paidOn: string;
  method: string;
  reference: string | null;
  amount: number;
  total: number;
  /** Received up to and including this payment. */
  paidToDate: number;
  /** What the total is called; a quotation unless stated. */
  totalLabel?: string;
};

export function PaymentReceipt({ data }: { data: ReceiptData }) {
  const { company } = useDashboard();
  const date = new Date(data.paidOn).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

  return (
    <article className="flex flex-col gap-6 border-t-8 border-gray-900 bg-white p-7 text-sm text-gray-900" style={{ borderTopColor: "var(--brand-orange)" }}>
      <header className="flex items-start justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <p className="text-lg font-semibold">{company?.name}</p>
          {[company?.officeAddress, company?.contactPhone, company?.contactEmail].map(
            (line) =>
              line && (
                <p key={line} className="text-gray-500">
                  {line}
                </p>
              ),
          )}
        </div>
        <div className="text-right">
          <p className="font-semibold tracking-[0.2em]">PAYMENT RECEIPT</p>
          <p className="mt-1 text-gray-500">No. {data.number}</p>
          <p className="text-gray-500">{date}</p>
        </div>
      </header>

      <dl className="flex flex-col gap-1">
        {[
          ["Received from", `${data.customerName}, ${data.district}`],
          ["Payment method", data.method],
          ["Reference number", data.reference],
        ].map(
          ([term, value]) =>
            value && (
              <div key={term} className="grid grid-cols-[10rem_minmax(0,1fr)] gap-3">
                <dt className="text-gray-500">{term}</dt>
                <dd className="font-medium break-words">{value}</dd>
              </div>
            ),
        )}
      </dl>

      <div className="flex items-baseline justify-between border-y-2 border-gray-900 py-3">
        <p className="font-semibold">Amount received (LKR)</p>
        <p className="text-2xl font-bold tabular-nums">{formatLkr(data.amount)}</p>
      </div>

      <dl className="ml-auto flex w-80 flex-col gap-1 tabular-nums">
        {[
          [data.totalLabel ?? "Quotation total", data.total],
          ["Received to date", data.paidToDate],
          ["Balance remaining", data.total - data.paidToDate],
        ].map(([term, value]) => (
          <div key={term} className="flex justify-between">
            <dt className="text-gray-500">{term}</dt>
            <dd className="font-medium">{formatLkr(value)}</dd>
          </div>
        ))}
      </dl>

      <div className="w-64 border-t border-gray-900 pt-1 mt-12">
        <p className="font-semibold">For {company?.name}</p>
      </div>
    </article>
  );
}
