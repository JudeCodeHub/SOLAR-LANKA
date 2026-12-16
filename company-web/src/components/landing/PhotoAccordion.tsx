"use client";

import Image from "next/image";
import { useState } from "react";

type Panel = { id: string; label: string; caption: string };

const PANELS: Panel[] = [
  {
    id: "356049",
    label: "List",
    caption: "Get a public profile and product listings customers can find.",
  },
  {
    id: "6931199",
    label: "Connect",
    caption: "Every enquiry lands in one inbox — reply before anyone else.",
  },
  {
    id: "6823618",
    label: "Book",
    caption: "Confirm site visits and schedule jobs without digging through chats.",
  },
  {
    id: "2800845",
    label: "Install",
    caption: "Track site visits and installation milestones in one place.",
  },
];

function pexelsUrl(id: string) {
  return `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=800`;
}

const ACTIVE_BASIS = 46;
const RESTING_BASIS = (100 - ACTIVE_BASIS) / (PANELS.length - 1);

/** Four photo panels; the active one (hovered, or the first by default) widens, the rest narrow to a label strip. */
export function PhotoAccordion() {
  const [hovered, setHovered] = useState<number | null>(null);
  const active = hovered ?? 0;

  return (
    <div className="flex h-[26rem] gap-3 lg:h-[30rem]">
      {PANELS.map((panel, index) => {
        const isActive = index === active;
        return (
          <div
            key={panel.id}
            onMouseEnter={() => setHovered(index)}
            onMouseLeave={() => setHovered(null)}
            className="relative h-full flex-shrink-0 overflow-hidden rounded-2xl transition-[flex-basis] duration-500 ease-out"
            style={{ flexBasis: `${isActive ? ACTIVE_BASIS : RESTING_BASIS}%` }}
          >
            <Image
              src={pexelsUrl(panel.id)}
              alt={panel.caption}
              fill
              sizes="(min-width: 1024px) 40vw, 60vw"
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent"
            />
            <div className="absolute inset-x-0 bottom-0 p-4">
              <p className="text-lg font-semibold text-white">
                {panel.label}
              </p>
              <p
                className={`mt-1 text-sm text-white/85 transition-opacity duration-300 ${
                  isActive ? "opacity-100" : "opacity-0"
                }`}
              >
                {isActive ? panel.caption : ""}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
