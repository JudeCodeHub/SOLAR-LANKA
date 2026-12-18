import { AnimatePresence, motion } from "motion/react";

import { CornerRibbon } from "@/components/brand/corner-ribbon";

const VARIANTS = [
  // Step 1 — Basic Info: still corners, matching the auth pages.
  <div key="corners" className="absolute inset-0">
    <CornerRibbon
      gradientId="register-ribbon-1a"
      className="pointer-events-none absolute -top-16 -right-16 h-72 w-72 sm:h-[26rem] sm:w-[26rem]"
    />
    <CornerRibbon
      gradientId="register-ribbon-1b"
      className="pointer-events-none absolute -bottom-20 -left-20 h-72 w-72 rotate-180 sm:h-[26rem] sm:w-[26rem]"
    />
  </div>,
  // Step 2 — Coverage & Services: one large mirrored ribbon, slowly rotating.
  <div key="rotate" className="absolute inset-0">
    <CornerRibbon
      gradientId="register-ribbon-2"
      className="animate-ribbon-rotate-slow pointer-events-none absolute top-1/2 -right-32 h-80 w-80 -translate-y-1/2 -scale-x-100 sm:h-[30rem] sm:w-[30rem]"
    />
  </div>,
  // Step 3 — Contact & Credentials: swapped corners, gently pulsing.
  <div key="pulse" className="absolute inset-0">
    <CornerRibbon
      gradientId="register-ribbon-3a"
      className="animate-ribbon-pulse pointer-events-none absolute -top-16 -left-16 h-72 w-72 rotate-90 sm:h-[26rem] sm:w-[26rem]"
    />
    <CornerRibbon
      gradientId="register-ribbon-3b"
      className="animate-ribbon-pulse pointer-events-none absolute -bottom-20 -right-20 h-72 w-72 -rotate-90 sm:h-[26rem] sm:w-[26rem]"
      style={{ animationDelay: "3s" }}
    />
  </div>,
];

export function StepBackground({ step }: { step: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
          className="absolute inset-0"
        >
          {VARIANTS[step]}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
