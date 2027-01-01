import Link from "next/link";

import { formatLkr } from "@/components/dashboard/quotation/quotation-draft";
import type { Overview } from "@/lib/api/overview";

import { brand, compact, dateText, focus, heading, textLink } from "./shared";

/** Headroom above the tallest month, for its figure. */
const PEAK = 78;

function Figure({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-sm text-gray-600">{label}</dt>
      <dd className="text-3xl font-semibold tracking-tight text-gray-900 tabular-nums">LKR {formatLkr(amount)}</dd>
    </div>
  );
}

export function Money({ money }: { money: Overview["money"] }) {
  const months = money.received;
  const hasIncome = months.some((month) => month.amount > 0);
  const most = Math.max(...months.map((month) => month.amount), 1);
  // Each month sits in the middle of an equal slice of the width.
  const points = months.map((month, index) => ({ ...month, x: ((index + 0.5) / months.length) * 100, y: 100 - (month.amount / most) * PEAK }));
  const line = points.map((point, index) => `${index ? "L" : "M"}${point.x} ${point.y}`).join(" ");

  return (
    <section aria-labelledby="money">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="money" className={heading}>
          Payments
        </h2>
        <Link href="/dashboard/payments" className={textLink}>
          View all
        </Link>
      </div>
      <div className="mt-4 grid grid-cols-1 items-end gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)] lg:gap-14">
        <dl className="flex flex-col gap-6">
          <Figure label="To collect" amount={money.toCollect} />
          <Figure label="Received this month" amount={months.at(-1)?.amount ?? 0} />
        </dl>
        {!hasIncome && <p className="text-sm text-gray-700">No payments received in the last six months</p>}
        <div className={hasIncome ? undefined : "hidden"}>
          <div aria-hidden className="relative h-48 border-b border-[#eadfd3]">
            {/* Stretched to any width; the dots and figures stay outside it, so they keep their shape. */}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
              <path d={`${line} L${points.at(-1)?.x} 100 L${points[0]?.x} 100 Z`} fill="var(--brand-orange)" opacity="0.13" />
              <path d={line} fill="none" stroke="var(--brand-orange)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {points.map((point) => (
              <span key={point.month} title={`${dateText(`${point.month}-01`, { month: "long", year: "numeric" })}: LKR ${formatLkr(point.amount)}`} className={`group absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center p-2 ${focus}`} style={{ left: `${point.x}%`, top: `${point.y}%` }}>
                <span className="h-2.5 w-2.5 rounded-full ring-2 ring-[#fdf6ec] transition-transform group-hover:scale-150" style={brand} />
                <span className="absolute bottom-full text-xs font-semibold text-gray-900 tabular-nums">{compact(point.amount)}</span>
              </span>
            ))}
          </div>
          <ol className="mt-2 grid grid-cols-6 text-center text-xs text-gray-600">
            {months.map((month) => (
              <li key={month.month}>
                {dateText(`${month.month}-01`, { month: "short" })}
                <span className="sr-only">: LKR {formatLkr(month.amount)}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
