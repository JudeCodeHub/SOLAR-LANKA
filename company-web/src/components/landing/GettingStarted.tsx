"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";

const STEPS = [
  ["Register", "Create an account for your company."],
  ["Company profile", "Add your basic information, coverage, services and credentials."],
  ["Review", "The Solar Lanka team reviews your application and notifies you by email."],
  ["Receive enquiries", "Once approved, customer enquiries arrive in your dashboard."],
];

/** From registration to the first enquiry, with a line of light that fills as each step appears. */
export function GettingStarted() {
  const still = useReducedMotion();
  const seen = { once: true, amount: 0.6 } as const;

  return (
    <section className="relative flex min-h-svh flex-col justify-center overflow-hidden bg-white px-6 py-10 text-[#1d2023]">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-[radial-gradient(60%_100%_at_50%_100%,rgba(255,106,26,0.1),transparent)]" />
      <div className="relative mx-auto w-full max-w-[1216px]">
        <h2 className="text-center text-[clamp(2.25rem,min(5vw,8svh),4.5rem)] leading-[1.05] font-light tracking-[-0.04em]">
          Getting started
        </h2>
        <div className="relative mt-12">
          <div aria-hidden="true" className="absolute top-8 right-[12.5%] left-[12.5%] hidden h-0.5 bg-black/10 md:block">
            <motion.div
              initial={still ? false : { scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={seen}
              transition={{ duration: 2.4, ease: "easeInOut" }}
              className="h-full origin-left bg-[linear-gradient(90deg,#ff6a1a,#ffd27a)]"
            />
          </div>
          <ol className="relative grid gap-6 md:grid-cols-4">
            {STEPS.map(([title, line], i) => (
              <motion.li
                key={title}
                initial={still ? false : { opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={seen}
                transition={{ delay: i * 0.7, duration: 0.5 }}
                className="flex items-start gap-4 md:flex-col md:items-center md:text-center"
              >
                <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle_at_50%_30%,#ffd27a,#ff6a1a)] text-2xl font-medium text-[#1a0e08] shadow-[0_0_32px_4px_rgba(255,138,42,0.3)]">
                  {i + 1}
                </span>
                <span>
                  <span className="block text-xl font-medium tracking-tight md:mt-3">{title}</span>
                  <span className="mt-1 block text-sm leading-6 text-[#60646a] md:mx-auto md:max-w-[220px]">{line}</span>
                </span>
              </motion.li>
            ))}
          </ol>
        </div>
        <p className="mt-12 text-center">
          <Link
            href="/sign-up"
            className="inline-flex h-12 items-center rounded-full bg-[#c2410c] px-7 font-medium text-white transition hover:bg-[#9a3412] active:scale-[.97]"
          >
            Register your company
          </Link>
        </p>
      </div>
    </section>
  );
}
