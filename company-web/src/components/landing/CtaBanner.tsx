import Link from "next/link";

import { ArrowRightIcon } from "./icons";

const stats = [
  {
    value: "25",
    label: "districts across Sri Lanka, one dashboard",
    color: "text-emerald-400",
  },
  {
    value: "1",
    label: "inbox for every enquiry and quote",
    color: "text-(--brand-orange)",
  },
  {
    value: "24/7",
    label: "your public profile, always live",
    color: "text-emerald-400",
  },
];

export function CtaBanner() {
  return (
    <section className="px-4 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-6xl rounded-[2.5rem] bg-gray-900 px-8 py-14 text-center sm:px-12 sm:py-16">
        <h2 className="mx-auto mb-4 max-w-xl text-2xl font-semibold text-white sm:text-3xl">
          Stop losing jobs to whoever replies first.
        </h2>
        <p className="mx-auto mb-12 max-w-lg text-gray-400">
          List your company on Solar Lanka and run enquiries, quotes, and
          installations from one dashboard.
        </p>

        <div className="mx-auto mb-12 grid max-w-3xl gap-4 sm:grid-cols-3">
          {stats.map(({ value, label, color }) => (
            <div
              key={label}
              className="rounded-2xl border border-white/15 px-6 py-8"
            >
              <p className={`text-4xl font-bold tracking-tight italic ${color}`}>
                {value}
              </p>
              <p className="mt-3 text-xs font-medium tracking-wide text-gray-400 uppercase">
                {label}
              </p>
            </div>
          ))}
        </div>

        <Link
          href="/sign-up"
          className="inline-flex items-center gap-2 rounded-lg px-8 py-3 text-base font-semibold text-white shadow-sm"
          style={{ backgroundColor: "var(--brand-orange)" }}
        >
          List your company
          <ArrowRightIcon className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
