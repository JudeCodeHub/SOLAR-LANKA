import Link from "next/link";

import { Key, plainButton, primaryButton } from "./Navbar";
import { SolarSun } from "./SolarSun";

export function Hero() {
  return (
    <section data-hero className="relative flex min-h-[calc(100svh-4rem)] flex-col overflow-hidden bg-[#1a0e08] px-6 pt-10 text-white md:pt-12">
      {/* Seen before the sun is drawn, and in its place where WebGL is unavailable. */}
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-[radial-gradient(60%_100%_at_50%_100%,rgba(232,89,12,0.45),transparent)]" />
      <SolarSun horizon="hero-horizon" />
      <div className="relative z-10 mx-auto flex w-full max-w-[980px] flex-col items-center text-center">
        <h1 className="text-[clamp(2.75rem,min(6vw,10svh),5.5rem)] leading-[1.02] font-medium tracking-[-0.04em] text-balance">
          Every solar job, managed in one place
        </h1>
        <p className="mt-4 max-w-[560px] text-base leading-7 text-pretty text-white/75 md:text-lg">
          Receive enquiries, issue quotations, track installations and record payments. Built for solar companies in Sri
          Lanka.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/sign-up" className={primaryButton}>
            Register your company <Key>R</Key>
          </Link>
          <Link href="/sign-in" className={plainButton}>
            Sign in <Key>S</Key>
          </Link>
        </div>
        <p className="mt-4 text-sm text-white/60">Verified companies. Coverage across 25 districts.</p>
      </div>
      <div id="hero-horizon" className="min-h-[200px] flex-1 md:min-h-[240px]" />
    </section>
  );
}
