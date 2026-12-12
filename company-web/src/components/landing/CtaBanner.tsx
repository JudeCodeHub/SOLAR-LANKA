import Link from "next/link";
import { ArrowRightIcon } from "./icons";

export function CtaBanner() {
  return (
    <section className="bg-gray-900 px-4 py-16 text-center sm:px-6 sm:py-20">
      <div className="mx-auto max-w-2xl">
        <h2 className="mb-4 text-2xl font-semibold text-white sm:text-3xl">
          Stop losing jobs to whoever replies first.
        </h2>
        <p className="mb-8 text-gray-300">
          List your company on Solar Lanka and run enquiries, quotes, and
          installations from one dashboard.
        </p>
        <Link
          href="/sign-up"
          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-8 py-3 text-base font-semibold text-gray-900 shadow-sm hover:bg-amber-400"
        >
          List your company
          <ArrowRightIcon className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
