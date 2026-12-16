import Link from "next/link";

import { PhotoAccordion } from "./PhotoAccordion";

export function Hero() {
  return (
    <section data-hero className="relative overflow-hidden bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-12 px-4 pt-45 pb-16 sm:px-6 md:flex-row md:items-center md:gap-6 md:pb-24 lg:px-8 lg:-translate-x-6">
        <div className="text-center md:w-5/12 md:text-left">
         
          <h1 className="mb-6 text-4xl font-bold tracking-tight text-gray-900 sm:text-5xl">
            Reply first.
            <br />
            Win the job.
          </h1>
          <p className="mx-auto mb-8 max-w-xl text-lg text-gray-600 md:mx-0">
            Enquiries, quotes, and installations  all from one dashboard
            built for Sri Lanka&apos;s solar companies.
          </p>
          <div className="flex flex-col items-center justify-center gap-4 sm:flex-row md:justify-start">
            <Link
              href="/sign-up"
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-8 py-3 text-base font-semibold text-white shadow-sm hover:bg-amber-700"
            >
              Get started
            </Link>
            <Link
              href="/sign-in"
              className="inline-flex items-center rounded-lg border border-gray-300 px-8 py-3 text-base font-semibold text-gray-700 hover:bg-gray-50"
            >
              Sign in
            </Link>
          </div>
          <p className="mt-4 text-sm text-gray-500">
            Free to apply · Approval usually within a few business days
          </p>
        </div>
        <div className="md:w-7/12">
          <PhotoAccordion />
        </div>
      </div>
    </section>
  );
}
