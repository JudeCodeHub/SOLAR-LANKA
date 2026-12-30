import { useDashboard } from "@/components/dashboard/DashboardContext";

import { formatLkr } from "./quotation-draft";

type Amount = number | string | null;

export type DocumentData = {
  companyName: string;
  revisionNumber: number;
  /** Date of issue; a draft shows today. */
  issuedAt: string | number | null;
  lines: { description: string; quantity: Amount; unitPrice: Amount; lineTotal: Amount }[];
  subtotal: Amount;
  discount: Amount;
  tax: Amount;
  total: Amount;
  capacityKwp: Amount;
  warrantyTerms: string | null;
  exclusions: string | null;
  validityDays: number | string | null;
  advancePercent?: Amount;
  /** What the price is worth today, such as "Superseded". A draft shows its expiry date. */
  stamp?: string;
};

export function QuotationDocument({ data }: { data: DocumentData }) {
  const { company } = useDashboard();
  // A draft has no issued status yet, so it shows the expiry it would get if issued today.
  const days = Number(data.validityDays);
  const stamp =
    data.stamp ??
    (days > 0 && data.issuedAt
      ? `Valid until ${new Date(new Date(data.issuedAt).getTime() + days * 86_400_000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
      : null);
  // Quotations issued before an advance was recorded on them show no payment terms.
  const percent = Number(data.advancePercent);
  const advance = Math.round(Number(data.total) * percent) / 100;
  const details = [
    ["Date", data.issuedAt ? new Date(data.issuedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"],
    ["Version", data.revisionNumber],
    ["System size", data.capacityKwp ? `${Number(data.capacityKwp)} kWp` : "—"],
  ];
  return (
    <article
      className="flex min-h-full flex-col overflow-hidden rounded-2xl border border-t-8 border-gray-200 bg-white text-gray-900 shadow-lg"
      style={{ borderTopColor: "var(--brand-orange)" }}
    >
      <div className="flex flex-1 flex-col gap-3 p-5 text-[13px] tall:gap-4 tall:p-7 tall:text-sm">
        <header className="flex items-start justify-between gap-4 border-b border-gray-200 pb-3">
          <div>
            <p className="text-base font-semibold tall:text-lg">{data.companyName}</p>
            {[company?.officeAddress, company?.contactPhone, company?.contactEmail].map(
              (line) =>
                line && (
                  <p key={line} className="text-sm break-words text-gray-500">
                    {line}
                  </p>
                ),
            )}
          </div>
          <div className="text-right">
            <p className="text-sm font-semibold tracking-[0.2em]">QUOTATION</p>
            <dl className="mt-1 grid grid-cols-[auto_auto] justify-end gap-x-4">
              {details.map(([term, value]) => (
                <div key={term} className="contents">
                  <dt className="text-left text-gray-500">{term}</dt>
                  <dd className="font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </header>

        {stamp && (
          <p className="self-end rounded border-2 border-gray-900 px-3 py-1 text-xs font-bold tracking-[0.15em] uppercase">
            {stamp}
          </p>
        )}

        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-200 text-xs text-gray-500">
              <th className="py-1 tall:py-1.5 text-left font-medium">Item</th>
              <th className="py-1 tall:py-1.5 text-right font-medium">Qty</th>
              <th className="py-1 tall:py-1.5 text-right font-medium">Unit price</th>
              <th className="py-1 tall:py-1.5 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {data.lines.map((line, index) => (
              <tr key={index} className="border-b border-gray-100 align-top">
                <td className="max-w-40 break-words py-1 tall:py-1.5 pr-2">{line.description || "—"}</td>
                <td className="py-1 tall:py-1.5 text-right">{Number(line.quantity) || 0}</td>
                <td className="py-1 tall:py-1.5 pl-3 text-right">{formatLkr(line.unitPrice || 0)}</td>
                <td className="py-1 tall:py-1.5 pl-3 text-right">{formatLkr(line.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="ml-auto flex w-56 flex-col gap-0.5 tall:w-80 tall:gap-2 tabular-nums">
          {[
            ["Subtotal", formatLkr(data.subtotal)],
            ["Discount", Number(data.discount) ? `−${formatLkr(data.discount)}` : formatLkr(0)],
            ["Tax", formatLkr(data.tax)],
          ].map(([term, value]) => (
            <div key={term} className="flex justify-between">
              <dt className="text-gray-500">{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
          <div className="mt-1 flex items-baseline justify-between border-t-2 border-gray-900 pt-2">
            <dt className="font-semibold">Total (LKR)</dt>
            <dd className="text-lg font-bold tall:text-2xl">{formatLkr(data.total)}</dd>
          </div>
          {percent > 0 && (
            <>
              <div className="flex justify-between">
                <dt className="text-gray-500">Advance ({percent}%)</dt>
                <dd>{formatLkr(advance)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Balance on completion</dt>
                <dd>{formatLkr(Number(data.total) - advance)}</dd>
              </div>
            </>
          )}
        </dl>

        <section className="mt-auto pt-3">
          <h3 className="border-b-2 border-gray-900 pb-1 text-[11px] font-semibold tracking-[0.15em] uppercase">
            Terms and conditions
          </h3>
          <dl>
            {[
              ["Warranty", data.warrantyTerms],
              ["Exclusions", data.exclusions],
            ].map(([term, value]) => (
              <div key={term} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 border-b border-gray-200 py-2">
                <dt className="font-semibold">{term}</dt>
                <dd className="whitespace-pre-line break-words text-gray-700">{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Room to sign on the printed copy, shown on screen too so both look alike. */}
        <div className="grid grid-cols-2 gap-12 pt-10 print:pt-14">
          {[`For ${data.companyName}`, "Customer"].map((party) => (
            <div key={party} className="break-inside-avoid border-t border-gray-900 pt-1">
              <p className="font-semibold">{party}</p>
              <p className="pt-3 text-gray-500">Date</p>
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}
