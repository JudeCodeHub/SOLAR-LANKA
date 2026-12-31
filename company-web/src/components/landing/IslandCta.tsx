"use client";

import { animate, stagger } from "animejs";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { DISTRICTS } from "@/lib/company-options";

// Latitude and longitude of each district's main town, listed north to south.
const PLACES: Record<(typeof DISTRICTS)[number], [number, number]> = {
  Jaffna: [9.66, 80.02],
  Kilinochchi: [9.39, 80.4],
  Mullaitivu: [9.22, 80.72],
  Mannar: [8.98, 79.95],
  Vavuniya: [8.75, 80.5],
  Trincomalee: [8.55, 81.17],
  Anuradhapura: [8.33, 80.4],
  Puttalam: [8.03, 79.87],
  Polonnaruwa: [7.93, 81.0],
  Batticaloa: [7.73, 81.65],
  Kurunegala: [7.49, 80.36],
  Matale: [7.47, 80.62],
  Kandy: [7.29, 80.63],
  Ampara: [7.29, 81.67],
  Kegalle: [7.25, 80.35],
  Gampaha: [7.09, 80.0],
  "Nuwara Eliya": [6.97, 80.77],
  Badulla: [6.99, 81.06],
  Colombo: [6.92, 79.88],
  Monaragala: [6.87, 81.35],
  Ratnapura: [6.68, 80.4],
  Kalutara: [6.58, 80.0],
  Hambantota: [6.15, 81.12],
  Galle: [6.07, 80.22],
  Matara: [5.97, 80.55],
};

// A simplified outline of the island, as longitude and latitude.
const COAST: [number, number][] = [
  [80.25, 9.83], [80.55, 9.55], [80.85, 9.3], [81.0, 8.95], [81.22, 8.6], [81.4, 8.2], [81.65, 7.85],
  [81.84, 7.45], [81.87, 7.0], [81.72, 6.55], [81.35, 6.2], [80.85, 6.05], [80.6, 5.92], [80.2, 6.02],
  [79.97, 6.45], [79.85, 6.93], [79.82, 7.4], [79.72, 7.9], [79.75, 8.25], [79.9, 8.55], [79.92, 9.0],
  [80.1, 9.3], [80.08, 9.5], [79.92, 9.7],
];

const x = (lng: number) => (lng - 79.5) * 160;
const y = (lat: number) => (9.95 - lat) * 160;

function onLand(lng: number, lat: number) {
  let inside = false;
  for (let i = 0, j = COAST.length - 1; i < COAST.length; j = i++) {
    const [ax, ay] = COAST[i];
    const [bx, by] = COAST[j];
    if (ay > lat !== by > lat && lng < ((bx - ax) * (lat - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

const DOTS: [number, number][] = [];
for (let lat = 5.95; lat < 9.85; lat += 0.075)
  for (let lng = 79.7; lng < 81.9; lng += 0.075) if (onLand(lng, lat)) DOTS.push([lng, lat]);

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
