"use client";

import { animate, stagger } from "animejs";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { DOTS, PLACES, x, y } from "@/lib/sri-lanka";

export function IslandCta() {
  const map = useRef<SVGSVGElement>(null);
  const [name, setName] = useState("25 districts");

  useEffect(() => {
    const svg = map.current!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const marks = [...svg.querySelectorAll<SVGGElement>("[data-district]")];
    marks.forEach((mark) => (mark.style.opacity = "0"));
    // The districts light up from north to south when the map comes into view.
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        watcher.disconnect();
        animate(marks, { opacity: [0, 1], delay: stagger(90), duration: 600, ease: "outQuad" });
      },
      { threshold: 0.4 },
    );
    watcher.observe(svg);
    return () => watcher.disconnect();
  }, []);

  return (
    <section className="relative flex min-h-svh flex-col justify-center overflow-hidden bg-[#1a0e08] px-6 py-10 text-white">
      <div className="pointer-events-none absolute top-0 right-0 h-full w-2/3 bg-[radial-gradient(50%_50%_at_60%_50%,rgba(255,106,26,0.28),transparent_75%)]" />
      <div className="relative mx-auto grid w-full max-w-[1216px] items-center gap-12 md:grid-cols-2">
        <div>
          <h2 className="text-[clamp(2.5rem,4.5vw,4rem)] leading-[1.02] font-light tracking-[-0.04em] text-balance">
            Serve customers across Sri Lanka
          </h2>
          <p className="mt-5 max-w-[460px] text-lg leading-7 text-white/70">
            Register your company and select the districts your team covers.
          </p>
          <Link
            href="/sign-up"
            className="mt-7 inline-flex h-12 items-center rounded-full bg-[#c2410c] px-7 font-medium transition hover:bg-[#9a3412] active:scale-[.97]"
          >
            Register your company
          </Link>
          <p aria-hidden="true" className="mt-7 text-2xl font-medium tracking-tight text-[#ffb347]">
            {name}
          </p>
        </div>
        <svg
          ref={map}
          viewBox="0 0 400 660"
          role="img"
          aria-label="Map of Sri Lanka showing all 25 districts"
          className="mx-auto h-auto w-full max-w-[min(360px,48svh)]"
        >
          {DOTS.map(([lng, lat]) => (
            <circle key={`${lng}-${lat}`} cx={x(lng)} cy={y(lat)} r={2.2} fill="#ffffff" opacity={0.18} />
          ))}
          {Object.entries(PLACES).map(([district, [lat, lng]]) => (
            <g
              key={district}
              data-district
              onPointerEnter={() => setName(district)}
              onPointerLeave={() => setName("25 districts")}
              className="group cursor-pointer"
            >
              <circle cx={x(lng)} cy={y(lat)} r={15} fill="#ff8a2a" opacity={0.18} />
              <circle
                cx={x(lng)}
                cy={y(lat)}
                r={5}
                fill="#ffb347"
                className="origin-center transition-transform duration-200 [transform-box:fill-box] group-hover:scale-[1.8]"
              />
              <title>{district}</title>
            </g>
          ))}
        </svg>
      </div>
    </section>
  );
}
