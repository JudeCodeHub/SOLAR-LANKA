"use client";

import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { useRef, type ReactNode } from "react";

const pill = "rounded-full px-2 py-0.5 text-[10px] font-semibold";

function Row({ left, right, tone = "bg-gray-100 text-gray-600" }: { left: string; right: string; tone?: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-gray-100 bg-white px-3 py-2">
      <span className="text-xs text-gray-700">{left}</span>
      <span className={`${pill} ${tone}`}>{right}</span>
    </div>
  );
}

const green = "bg-emerald-100 text-emerald-700";
const amber = "bg-amber-100 text-amber-700";

// Each feature with a small picture of its screen, filled with sample entries.
const FEATURES: { title: string; line: string; preview: ReactNode }[] = [
  {
    title: "Enquiries",
    line: "Every customer request in one inbox.",
    preview: (
      <>
        <Row left="N. Perera, Gampaha" right="New" tone={amber} />
        <Row left="S. Fernando, Galle" right="Opened" />
        <Row left="M. Rizwan, Kandy" right="Quoted" tone={green} />
      </>
    ),
  },
  {
    title: "Quotations",
    line: "Itemised quotations, revisions and PDF copies.",
    preview: (
      <>
        <Row left="Panels, 5 kW" right="Rs. 780,000" />
        <Row left="Inverter and fitting" right="Rs. 310,000" />
        <Row left="Total" right="Accepted" tone={green} />
      </>
    ),
  },
  {
    title: "Installations",
    line: "Stage by stage, with proof photos for review.",
    preview: (
      <>
        <Row left="Mounting structure" right="Approved" tone={green} />
        <Row left="Panel fitting" right="In review" tone={amber} />
        <Row left="Grid connection" right="Pending" />
      </>
    ),
  },
  {
    title: "Payments",
    line: "One account per customer, with receipts.",
    preview: (
      <>
        <Row left="Advance" right="Received" tone={green} />
        <Row left="Second part" right="Received" tone={green} />
        <Row left="Balance" right="Rs. 190,000" tone={amber} />
      </>
    ),
  },
  {
    title: "Messages",
    line: "Speak with customers and technicians in one place.",
    preview: (
      <>
        <p className="w-4/5 rounded-xl rounded-bl-sm bg-white px-3 py-2 text-xs text-gray-700">
          When will the visit take place?
        </p>
        <p className="ml-auto w-4/5 rounded-xl rounded-br-sm bg-[#c2410c] px-3 py-2 text-xs text-white">
          Thursday at 10.00 a.m.
        </p>
      </>
    ),
  },
  {
    title: "Team and site visits",
    line: "A weekly calendar with technician leave.",
    preview: (
      <>
        <Row left="Mon, 9.00 a.m." right="K. Silva" />
        <Row left="Tue" right="On leave" tone={amber} />
        <Row left="Thu, 10.00 a.m." right="A. Nazeer" />
      </>
    ),
  },
];

/** A solar cell that turns over, as it scrolls into view, to show a feature. */
function Cell({ feature, order }: { feature: (typeof FEATURES)[number]; order: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 1.15", "start 0.85"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 90, damping: 20 });
  // Cells further right turn a little later, so a row flips as a wave.
  const turn = useTransform(smooth, [(order % 3) * 0.1, 0.75 + (order % 3) * 0.1], [180, 0]);

  return (
    <div ref={ref} className="h-[264px] lg:h-[clamp(232px,calc(50svh-190px),300px)] [perspective:1200px]">
      <motion.article
        style={{ rotateY: still ? 0 : turn }}
        className="relative h-full [transform-style:preserve-3d]"
      >
        <div className="group absolute inset-0 flex flex-col overflow-hidden rounded-2xl bg-white p-5 text-[#1d2023] [backface-visibility:hidden]">
          <h3 className="text-2xl font-medium tracking-tight">{feature.title}</h3>
          <p className="mt-1 text-sm text-[#60646a]">{feature.line}</p>
          <div aria-hidden="true" className="mt-auto flex flex-col gap-2 rounded-xl bg-[#f6f3ee] p-3">
            {feature.preview}
          </div>
          {/* Sunlight sweeping across the glass */}
          <span className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-[#ffb347]/25 to-transparent transition-[left] duration-700 group-hover:left-[120%]" />
        </div>
        {/* The back: a dark photovoltaic cell */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-2xl bg-[linear-gradient(135deg,#4a2a17,#1a0e08)] [backface-visibility:hidden] [transform:rotateY(180deg)]"
        >
          <div className="h-full w-full rounded-2xl bg-[linear-gradient(#ffffff22_1px,transparent_1px),linear-gradient(90deg,#ffffff22_1px,transparent_1px)] bg-[size:25%_33.33%]" />
        </div>
      </motion.article>
    </div>
  );
}

export function SolarCells() {
  return (
    <section id="features" className="relative flex min-h-svh flex-col justify-center overflow-hidden bg-[#f9f9f8] px-6 py-6 text-[#1d2023]">
      <div className="pointer-events-none absolute inset-x-[-20%] top-0 h-[60vh] bg-[radial-gradient(50%_60%_at_50%_0%,rgba(255,106,26,0.12),transparent_75%)]" />
      <div className="relative mx-auto w-full max-w-[1216px]">
        <h2 className="text-center text-[clamp(3rem,min(7vw,9svh),6rem)] leading-none font-light tracking-[-0.04em]">
          Features
        </h2>
        <p className="mt-1 mb-5 text-center text-lg text-[#60646a]">One system for the whole of your solar business</p>
        <div className="grid gap-3 rounded-[28px] border border-black/10 bg-[#f1efeb] p-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature, i) => (
            <Cell key={feature.title} feature={feature} order={i} />
          ))}
        </div>
      </div>
    </section>
  );
}
