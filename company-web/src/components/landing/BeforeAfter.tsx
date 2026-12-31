"use client";

import { animate } from "animejs";
import { Banknote, CalendarDays, FileText, Inbox } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const note = "absolute rounded-xl border border-black/10 bg-white px-4 py-3 text-[13px] leading-5 shadow-lg md:text-sm";

// The same work, first as loose pieces and then as records. Positions are shares of the panel.
const LOOSE: [string, string, string, number, number, number][] = [
  ["Chat message", "Could you send the price again?", "bg-[#e7f7e4]", 3, 10, -5],
  ["Paper quotation", "5 kW system. Total not legible.", "bg-white", 24, 6, 4],
  ["Missed call", "077 ··· ···, no name recorded", "bg-white", 7, 40, 4],
  ["Sticky note", "Site visit Thursday? Confirm technician.", "bg-[#fff3a8]", 25, 34, -6],
  ["Spreadsheet", "Balance: not updated", "bg-white", 4, 70, -3],
  ["Chat message", "I paid the advance last week.", "bg-[#e7f7e4]", 24, 66, 5],
];

const TIDY = [
  { icon: Inbox, title: "Enquiry", line: "N. Perera, Gampaha", state: "Opened" },
  { icon: FileText, title: "Quotation", line: "5 kW system, Rs. 1,090,000", state: "Accepted" },
  { icon: CalendarDays, title: "Site visit", line: "Thursday, 10.00 a.m., K. Silva", state: "Scheduled" },
  { icon: Banknote, title: "Payment", line: "Advance received, receipt issued", state: "Recorded" },
];

/** A divider dragged across one panel: scattered work on the left, the same work in Solar Lanka on the right. */
export function BeforeAfter() {
  const [split, setSplit] = useState(50);
  const panel = useRef<HTMLDivElement>(null);
  const touched = useRef(false);

  useEffect(() => {
    const node = panel.current!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // One sweep when first seen, to show that the divider moves.
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        watcher.disconnect();
        const at = { value: 50 };
        animate(at, {
          value: [50, 78, 24, 50],
          duration: 2600,
          ease: "inOutSine",
          onUpdate: () => {
            if (!touched.current) setSplit(at.value);
          },
        });
      },
      { threshold: 0.6 },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, []);

  return (
    <section className="flex min-h-svh flex-col justify-center bg-[#f9f9f8] px-6 py-10 text-[#1d2023]">
      <h2 className="text-center text-[clamp(2.25rem,min(5vw,8svh),4.5rem)] leading-[1.05] font-light tracking-[-0.04em] text-balance">
        From scattered notes to one record
      </h2>
      <div
        ref={panel}
        className="relative mx-auto mt-8 h-[min(520px,62svh)] min-h-[360px] w-full max-w-[1216px] overflow-hidden rounded-[28px] border border-black/10 select-none"
      >
        <div aria-hidden="true" className="absolute inset-0 bg-[#e9e6e1]">
          {LOOSE.map(([from, text, colour, left, top, turn]) => (
            <div
              key={text}
              className={`${note} ${colour} w-[44%] max-w-[260px] md:w-[21%]`}
              style={{ left: `${left}%`, top: `${top}%`, rotate: `${turn}deg` }}
            >
              <span className="block text-xs text-[#60646a]">{from}</span>
              {text}
            </div>
          ))}
          <span className="absolute bottom-4 left-4 rounded-full bg-[#1d2023] px-4 py-1.5 text-xs font-medium text-white">
            Before
          </span>
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-white"
          style={{ clipPath: `inset(0 0 0 ${split}%)` }}
        >
          <div className="ml-auto flex h-full w-full flex-col justify-center gap-3 px-4 md:w-1/2 md:px-8">
            {TIDY.map(({ icon: Icon, title, line, state }) => (
              <div key={title} className="flex items-center gap-4 rounded-xl border border-black/10 bg-white px-4 py-3 shadow-sm">
                <Icon size={20} strokeWidth={1.5} className="shrink-0 text-[#c2410c]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="block truncate text-xs text-[#60646a]">{line}</span>
                </span>
                <span className="shrink-0 rounded-md bg-[#f6f3ee] px-2 py-1 text-xs font-medium">{state}</span>
              </div>
            ))}
          </div>
          <span className="absolute right-4 bottom-4 rounded-full bg-[#c2410c] px-4 py-1.5 text-xs font-medium text-white">
            With Solar Lanka
          </span>
        </div>
        {/* A real range input on top, so the divider also works from the keyboard. */}
        <input
          type="range"
          min={0}
          max={100}
          value={split}
          onChange={(event) => {
            touched.current = true;
            setSplit(Number(event.target.value));
          }}
          aria-label="Compare before and with Solar Lanka"
          className="peer absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-[#ff6a1a] peer-focus-visible:w-1.5"
          style={{ left: `${split}%` }}
        >
          <span className="absolute top-1/2 left-1/2 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#ff6a1a] text-lg text-white shadow-lg">
            ↔
          </span>
        </div>
      </div>
    </section>
  );
}
