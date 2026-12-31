"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";

const QUESTIONS = [
  ["Who can register?", "Solar installation companies operating in Sri Lanka can register on Solar Lanka."],
  [
    "How is a company approved?",
    "Complete your company profile and submit it. The Solar Lanka team reviews every application before the company goes live.",
  ],
  ["Which districts are covered?", "All 25 districts. Each company selects the districts it serves."],
  [
    "How are technicians added?",
    "Add a technician on the Team page, then share the invitation by QR code or WhatsApp.",
  ],
  [
    "How are payments handled?",
    "Your office records each payment against the customer's account and issues a receipt. Part payments are supported.",
  ],
  [
    "Is there a mobile application?",
    "Mobile applications for customers and technicians are coming soon. Companies use Solar Lanka on the web today.",
  ],
];

const schema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: QUESTIONS.map(([name, text]) => ({
    "@type": "Question",
    name,
    acceptedAnswer: { "@type": "Answer", text },
  })),
};

export function Faq() {
  const ref = useRef<HTMLElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "center center"] });
  const rise = useTransform(scrollYProgress, [0, 1], ["75%", "0%"]);
  const spin = useTransform(scrollYProgress, [0, 1], [-40, 0]);

  return (
    <section
      ref={ref}
      id="faq"
      className="relative flex min-h-svh flex-col justify-center overflow-hidden bg-[#f9f9f8] px-6 py-8 text-[#1d2023]"
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      <div className="relative -mx-6 h-[150px] overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_18%,#000_82%,transparent)] sm:mx-auto sm:h-[min(180px,19svh)] sm:w-full sm:max-w-[900px]" aria-hidden="true">
        <motion.div style={still ? undefined : { y: rise }} className="absolute inset-x-0 top-6 flex justify-center">
          <motion.div
            style={still ? undefined : { rotate: spin }}
            className="h-[300px] w-[300px] shrink-0 rounded-full bg-[repeating-conic-gradient(#ffb34755_0deg_6deg,transparent_6deg_15deg)] [mask-image:radial-gradient(closest-side,#000_55%,transparent)] sm:h-[360px] sm:w-[360px]"
          />
          <div className="absolute top-[65px] h-[170px] w-[170px] rounded-full bg-[radial-gradient(circle_at_50%_30%,#ffd27a,#ff6a1a)] shadow-[0_0_120px_40px_rgba(255,153,51,0.4)] sm:top-[80px] sm:h-[200px] sm:w-[200px]" />
        </motion.div>
      </div>
      <h2 className="relative -mt-12 text-center text-[clamp(3rem,min(7vw,10svh),6rem)] leading-none font-light tracking-[-0.04em] sm:-mt-14">
        Questions
      </h2>
      <div className="relative mx-auto mt-6 w-full max-w-[760px]">
        {QUESTIONS.map(([question, answer]) => (
          <details
            key={question}
            name="faq"
            className="group border-b border-black/10 [interpolate-size:allow-keywords] [&::details-content]:h-0 [&::details-content]:overflow-clip [&::details-content]:transition-[height,content-visibility] [&::details-content]:duration-300 [&::details-content]:[transition-behavior:allow-discrete] [&[open]::details-content]:h-auto"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 text-lg font-medium tracking-tight [&::-webkit-details-marker]:hidden">
              {question}
              <span
                aria-hidden="true"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-black/10 text-xl transition duration-300 group-open:rotate-45 group-open:border-[#e8590c] group-open:bg-[#e8590c] group-open:text-white"
              >
                +
              </span>
            </summary>
            <p className="max-w-[600px] pb-4 leading-7 text-[#60646a]">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
