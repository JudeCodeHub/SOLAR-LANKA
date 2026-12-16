"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import type { SVGProps } from "react";

import { cn } from "@/lib/utils";

function StorefrontGlyph(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M4 10V6l2-3h12l2 3v4" />
      <path d="M4 10a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0" />
      <path d="M5 10v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9" />
    </svg>
  );
}

function MessageGlyph(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
      <path d="M7 8h10M7 12h6" />
    </svg>
  );
}

function RouteGlyph(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <circle cx="5" cy="19" r="2" />
      <circle cx="19" cy="5" r="2" />
      <path d="M5 17V9a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v6a4 4 0 0 0 4 4" />
    </svg>
  );
}

function TeamGlyph(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20v-1a6 6 0 0 1 12 0v1" />
      <circle cx="17.5" cy="9.5" r="2.25" />
      <path d="M15.5 14.25a4.5 4.5 0 0 1 6 4.25V20" />
    </svg>
  );
}

function pexelsUrl(id: string) {
  return `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1200`;
}

const FEATURES = [
  {
    id: "list",
    label: "List",
    icon: StorefrontGlyph,
    image: pexelsUrl("9875411"),
    description:
      "Customers find you, not the other way around — a public profile with your services and products, live the moment you publish.",
  },
  {
    id: "connect",
    label: "Connect",
    icon: MessageGlyph,
    image: pexelsUrl("8853536"),
    description:
      "Every enquiry lands in one inbox. Draft, send, and revise quotations from the same place.",
  },
  {
    id: "track",
    label: "Track",
    icon: RouteGlyph,
    image: pexelsUrl("371917"),
    description:
      "Confirm site visits, assign a technician, and track installation milestones in one shared timeline.",
  },
  {
    id: "support",
    label: "Support",
    icon: TeamGlyph,
    image: pexelsUrl("19205947"),
    description:
      "Generate invite codes for your team and assign support cases to the right technician.",
  },
];

const AUTO_PLAY_INTERVAL = 3000;
const ITEM_HEIGHT = 65;

const wrap = (min: number, max: number, v: number) => {
  const rangeSize = max - min;
  return ((((v - min) % rangeSize) + rangeSize) % rangeSize) + min;
};

export function FeatureCarousel() {
  const [step, setStep] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const currentIndex =
    ((step % FEATURES.length) + FEATURES.length) % FEATURES.length;

  const nextStep = useCallback(() => {
    setStep((prev) => prev + 1);
  }, []);

  const handleChipClick = (index: number) => {
    const diff = (index - currentIndex + FEATURES.length) % FEATURES.length;
    if (diff > 0) setStep((s) => s + diff);
  };

  useEffect(() => {
    if (isPaused) return;
    const interval = setInterval(nextStep, AUTO_PLAY_INTERVAL);
    return () => clearInterval(interval);
  }, [nextStep, isPaused]);

  const getCardStatus = (index: number) => {
    const diff = index - currentIndex;
    const len = FEATURES.length;

    let normalizedDiff = diff;
    if (diff > len / 2) normalizedDiff -= len;
    if (diff < -len / 2) normalizedDiff += len;

    if (normalizedDiff === 0) return "active";
    if (normalizedDiff === -1) return "prev";
    if (normalizedDiff === 1) return "next";
    return "hidden";
  };

  return (
    <section id="features" className="px-4 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <h2 className="mx-auto mb-16 max-w-2xl text-center text-2xl font-semibold text-gray-900 sm:text-3xl">
          Everything that used to live in spreadsheets and group chats, in
          one dashboard
        </h2>

        <div className="relative flex min-h-[500px] flex-col overflow-hidden rounded-[2.5rem] border border-gray-200 lg:aspect-video lg:flex-row">
          <div
            className="relative z-30 flex w-full flex-col items-start justify-center overflow-hidden px-8 py-10 md:px-16 lg:h-full lg:w-[40%]"
            style={{ backgroundColor: "var(--brand-orange)" }}
          >
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 z-40 h-12 bg-gradient-to-b from-(--brand-orange) to-transparent"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 z-40 h-12 bg-gradient-to-t from-(--brand-orange) to-transparent"
            />
            <div className="relative z-20 flex h-full w-full items-center justify-start">
              {FEATURES.map((feature, index) => {
                const isActive = index === currentIndex;
                const distance = index - currentIndex;
                const wrappedDistance = wrap(
                  -(FEATURES.length / 2),
                  FEATURES.length / 2,
                  distance,
                );

                return (
                  <motion.div
                    key={feature.id}
                    style={{ height: ITEM_HEIGHT, width: "fit-content" }}
                    animate={{
                      y: wrappedDistance * ITEM_HEIGHT,
                      opacity: 1 - Math.abs(wrappedDistance) * 0.25,
                    }}
                    transition={{
                      type: "spring",
                      stiffness: 90,
                      damping: 22,
                      mass: 1,
                    }}
                    className="absolute flex items-center justify-start"
                  >
                    <button
                      onClick={() => handleChipClick(index)}
                      onMouseEnter={() => setIsPaused(true)}
                      onMouseLeave={() => setIsPaused(false)}
                      className={cn(
                        "relative flex items-center gap-3 rounded-full border px-6 py-3.5 text-left transition-colors duration-500",
                        isActive
                          ? "z-10 border-white bg-white text-gray-900"
                          : "border-white/25 bg-transparent text-white/70 hover:border-white/50 hover:text-white",
                      )}
                    >
                      <feature.icon
                        className={cn(
                          "h-4.5 w-4.5 shrink-0",
                          isActive ? "text-(--brand-orange)" : "text-white/50",
                        )}
                      />
                      <span className="text-sm font-medium tracking-tight whitespace-nowrap uppercase">
                        {feature.label}
                      </span>
                    </button>
                  </motion.div>
                );
              })}
            </div>
          </div>

          <div className="relative flex min-h-[420px] flex-1 items-center justify-center overflow-hidden border-t border-gray-100 bg-gray-50 px-6 py-14 lg:h-full lg:border-t-0 lg:border-l">
            <div className="relative flex aspect-4/5 w-full max-w-[380px] items-center justify-center">
              {FEATURES.map((feature, index) => {
                const status = getCardStatus(index);
                const isActive = status === "active";
                const isPrev = status === "prev";
                const isNext = status === "next";

                return (
                  <motion.div
                    key={feature.id}
                    initial={false}
                    animate={{
                      x: isActive ? 0 : isPrev ? -100 : isNext ? 100 : 0,
                      scale: isActive ? 1 : isPrev || isNext ? 0.85 : 0.7,
                      opacity: isActive ? 1 : isPrev || isNext ? 0.4 : 0,
                      rotate: isPrev ? -3 : isNext ? 3 : 0,
                      zIndex: isActive ? 20 : isPrev || isNext ? 10 : 0,
                      pointerEvents: isActive ? "auto" : "none",
                    }}
                    transition={{
                      type: "spring",
                      stiffness: 260,
                      damping: 25,
                      mass: 0.8,
                    }}
                    className="absolute inset-0 origin-center overflow-hidden rounded-[2rem] border-4 border-white bg-white"
                  >
                    <Image
                      src={feature.image}
                      alt={feature.label}
                      fill
                      sizes="380px"
                      className={cn(
                        "object-cover transition-all duration-700",
                        isActive ? "grayscale-0" : "grayscale brightness-75",
                      )}
                    />

                    <AnimatePresence>
                      {isActive && (
                        <motion.div
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 10 }}
                          className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col justify-end bg-gradient-to-t from-black/90 via-black/40 to-transparent p-8 pt-24"
                        >
                          <div className="mb-3 w-fit rounded-full border border-gray-200 bg-white px-4 py-1.5 text-[11px] font-medium tracking-[0.2em] text-gray-900 uppercase shadow-lg">
                            {index + 1} • {feature.label}
                          </div>
                          <p className="text-lg leading-tight font-medium tracking-tight text-white drop-shadow-md">
                            {feature.description}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
