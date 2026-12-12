"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { Logo, LogoMark } from "@/components/brand/logo";

/**
 * The landing page's top bar. On "/" it floats as a rounded glass pill over
 * the hero, like the archived `old/` frontend's `SiteHeader`/`StickyHeader`;
 * on any other page it falls back to a plain sticky bar.
 */
export function Header() {
  const floating = usePathname() === "/";
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <header
      className={
        floating
          ? "pointer-events-none fixed inset-x-0 top-0 z-40 px-3 pt-3 sm:px-6"
          : "sticky top-0 z-40 border-b border-gray-200 bg-white/90 backdrop-blur"
      }
    >
      <div
        className={
          floating
            ? `pointer-events-auto mx-auto flex h-14 max-w-6xl items-center gap-4 rounded-2xl border px-4 backdrop-blur-xl transition-colors duration-200 ${
                scrolled
                  ? "border-gray-200 bg-white/85 shadow-lg shadow-gray-200/50"
                  : "border-gray-200/70 bg-white/60 shadow-md shadow-gray-200/30"
              }`
            : "mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6"
        }
      >
        <Link href="/" className="inline-flex items-center gap-2">
          <Logo height={26} className="hidden text-gray-900 sm:block" />
          <LogoMark size={32} className="sm:hidden" title="Solar Lanka" />
        </Link>
        <nav className="ml-auto flex items-center gap-2">
          <Link
            href="/sign-in"
            className="inline-flex items-center rounded-full px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-900/4"
          >
            Sign in
          </Link>
          <Link
            href="/sign-up"
            className="inline-flex items-center rounded-full px-3 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:brightness-95"
            style={{ backgroundColor: "var(--brand-orange)" }}
          >
            Get Started
          </Link>
        </nav>
      </div>
    </header>
  );
}
