"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Logo } from "@/components/brand/logo";

const links = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#faq", label: "Questions" },
];

export function Key({ children }: { children: string }) {
  return (
    <kbd
      aria-hidden="true"
      className="hidden h-[18px] w-[18px] items-center justify-center rounded-[3px] border border-current/25 font-sans text-[10px] opacity-70 md:inline-flex"
    >
      {children}
    </kbd>
  );
}

export const smallButton =
  "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[3px] border px-2 text-[13px] font-medium transition duration-150 active:scale-[.97]";
export const plainButton = `${smallButton} border-white/20 bg-white/5 text-white hover:bg-white/15`;
export const primaryButton = `${smallButton} border-[#c2410c] bg-[#c2410c] text-white hover:bg-[#9a3412]`;

/** The landing page's top bar, with "R" and "S" as shortcuts for its two buttons. */
export function Header() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
      const target = event.target as HTMLElement;
      if (event.metaKey || event.ctrlKey || event.altKey || target.closest("input, textarea, select")) return;
      if (event.key.toLowerCase() === "r") router.push("/sign-up");
      if (event.key.toLowerCase() === "s") router.push("/sign-in");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return (
    <header className="relative z-20 bg-[#1a0e08] text-white">
      <div className="mx-auto flex h-16 max-w-[1216px] items-center gap-5 px-6 xl:px-0">
        <Link href="/" className="inline-flex items-center">
          <Logo height={26} className="text-white" />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-2 md:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="flex h-8 items-center rounded px-2 text-[13px] font-medium text-white/80 hover:bg-white/10 hover:text-white"
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto hidden gap-3 sm:flex">
          <Link href="/sign-in" className={plainButton}>
            Sign in <Key>S</Key>
          </Link>
          <Link href="/sign-up" className={plainButton}>
            Register <Key>R</Key>
          </Link>
        </div>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label="Menu"
          className="ml-auto h-10 w-10 text-xl sm:ml-0 md:hidden"
        >
          {open ? "×" : "☰"}
        </button>
      </div>
      {open && (
        <nav
          id="mobile-menu"
          aria-label="Mobile"
          className="absolute inset-x-0 top-16 flex flex-col gap-1 bg-[#24140b] p-6 shadow-lg md:hidden"
        >
          {[...links, { href: "/sign-in", label: "Sign in" }, { href: "/sign-up", label: "Register" }].map((link) => (
            <a key={link.href} href={link.href} onClick={() => setOpen(false)} className="py-3 text-lg">
              {link.label}
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}
