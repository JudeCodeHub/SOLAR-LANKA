"use client";

import { Banknote, FileText, Inbox, Wrench, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from "motion/react";
import { useRef, useState } from "react";

import { LogoMark } from "@/components/brand/logo";

type Screen = {
  name: string;
  line: string;
  icon: LucideIcon;
  columns: string[];
  rows: string[][];
};

const SCREENS: Screen[] = [
  {
    name: "Enquiries",
    line: "Every customer request, with its district and status.",
    icon: Inbox,
    columns: ["Customer", "District", "Status"],
    rows: [
      ["N. Perera", "Gampaha", "New"],
      ["S. Fernando", "Galle", "Opened"],
      ["M. Rizwan", "Kandy", "Quoted"],
      ["T. Jayasinghe", "Colombo", "Accepted"],
      ["K. Rajan", "Jaffna", "Opened"],
    ],
  },
  {
    name: "Quotations",
    line: "Itemised prices, revisions and PDF copies.",
    icon: FileText,
    columns: ["Customer", "Amount", "Status"],
    rows: [
      ["T. Jayasinghe", "Rs. 1,090,000", "Accepted"],
      ["M. Rizwan", "Rs. 845,000", "Issued"],
      ["A. Wickrama", "Rs. 1,620,000", "Issued"],
      ["D. Gunawardena", "Rs. 990,000", "Accepted"],
      ["F. Nazeer", "Rs. 720,000", "Declined"],
    ],
  },
  {
    name: "Installations",
    line: "Each stage approved against proof photos.",
    icon: Wrench,
    columns: ["Customer", "Stage", "Status"],
    rows: [
      ["T. Jayasinghe", "Panel fitting", "In review"],
      ["D. Gunawardena", "Mounting structure", "Approved"],
      ["P. Dias", "Grid connection", "Pending"],
      ["R. Mendis", "Wiring", "Approved"],
      ["L. Herath", "Panel fitting", "Pending"],
    ],
  },
  {
    name: "Payments",
    line: "Part payments, balances and receipts.",
    icon: Banknote,
    columns: ["Customer", "Balance", "Status"],
    rows: [
      ["T. Jayasinghe", "Rs. 190,000", "Part paid"],
      ["D. Gunawardena", "Rs. 0", "Paid"],
      ["P. Dias", "Rs. 410,000", "Part paid"],
      ["R. Mendis", "Rs. 0", "Paid"],
      ["L. Herath", "Rs. 720,000", "Due"],
    ],
  },
];

const TONES: Record<string, string> = {
  Accepted: "bg-emerald-50 text-emerald-700",
  Approved: "bg-emerald-50 text-emerald-700",
  Paid: "bg-emerald-50 text-emerald-700",
  New: "bg-amber-50 text-amber-700",
  "In review": "bg-amber-50 text-amber-700",
  "Part paid": "bg-amber-50 text-amber-700",
  Due: "bg-rose-50 text-rose-700",
  Declined: "bg-rose-50 text-rose-700",
};

/** A pinned screen: scrolling moves the sample dashboard from one section of the product to the next. */
export function ProductTour() {
  const section = useRef<HTMLElement>(null);
  const still = useReducedMotion();
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: section, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (value) => {
    if (!still) setActive(Math.min(SCREENS.length - 1, Math.floor(value * SCREENS.length)));
  });
  const screen = SCREENS[active];

  // Choosing a name scrolls to its part of the section, so the scroll position and the screen agree.
  const choose = (index: number) => {
    if (still) return setActive(index);
    const node = section.current!;
    const top = node.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + ((index + 0.5) / SCREENS.length) * (node.offsetHeight - window.innerHeight) });
  };

  return (
    <section ref={section} className="h-[300svh] bg-white text-[#1d2023] motion-reduce:h-auto">
      <div className="sticky top-0 flex h-svh flex-col justify-center overflow-hidden px-6 py-8 motion-reduce:static motion-reduce:h-auto motion-reduce:min-h-svh">
        <div className="mx-auto grid w-full max-w-[1216px] items-center gap-6 lg:grid-cols-[340px_1fr] lg:gap-12">
          <div>
            <h2 className="text-[clamp(2.25rem,min(5vw,8svh),4.5rem)] leading-[1.05] font-light tracking-[-0.04em]">
              Product tour
            </h2>
            <ul className="mt-5 flex flex-wrap gap-2 lg:mt-8 lg:flex-col lg:gap-1">
              {SCREENS.map((item, i) => (
                <li key={item.name}>
                  <button
                    type="button"
                    onClick={() => choose(i)}
                    aria-pressed={i === active}
                    className={`w-full rounded-2xl px-4 py-2 text-left transition lg:py-3 ${i === active ? "bg-[#fff1e8]" : "hover:bg-[#f6f3ee]"}`}
                  >
                    <span className="block font-medium lg:text-xl">{item.name}</span>
                    <span className="hidden text-sm text-[#60646a] lg:block">
                      {item.line}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="h-[min(520px,56svh)] min-h-[340px] overflow-hidden rounded-3xl border border-black/10 bg-white shadow-[0_40px_80px_-30px_rgba(0,0,0,0.25)] lg:h-[min(560px,72svh)]">
            <div className="flex h-12 items-center gap-2 border-b border-black/10 px-4">
              <LogoMark size={20} />
              <span className="text-sm font-medium">Solar Lanka</span>
            </div>
            <div className="flex h-[calc(100%-3rem)]">
              <div aria-hidden="true" className="hidden w-16 flex-col items-center gap-2 border-r border-black/10 py-4 sm:flex">
                {SCREENS.map(({ name, icon: Icon }, i) => (
                  <span
                    key={name}
                    className={`grid h-10 w-10 place-items-center rounded-xl transition ${i === active ? "bg-[#c2410c] text-white" : "text-[#60646a]"}`}
                  >
                    <Icon size={20} strokeWidth={1.5} />
                  </span>
                ))}
              </div>
              <div className="min-w-0 flex-1 bg-[#f9f9f8] p-4 md:p-6">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={screen.name}
                    initial={still ? false : { opacity: 0, y: 28, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={still ? undefined : { opacity: 0, y: -16 }}
                    transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <h3 className="text-xl font-medium tracking-tight">{screen.name}</h3>
                    <table className="mt-4 w-full border-separate border-spacing-y-2 text-left text-xs md:text-sm">
                      <thead>
                        <tr className="text-[#60646a]">
                          {screen.columns.map((column) => (
                            <th key={column} className="px-3 font-medium">
                              {column}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {screen.rows.map(([name, detail, state]) => (
                          <tr key={name} className="bg-white">
                            <td className="rounded-l-xl px-3 py-2.5 font-medium">{name}</td>
                            <td className="px-3 py-2.5">{detail}</td>
                            <td className="rounded-r-xl px-3 py-2.5">
                              <span
                                className={`rounded-md px-2 py-1 whitespace-nowrap ${TONES[state] ?? "bg-gray-100 text-gray-700"}`}
                              >
                                {state}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
