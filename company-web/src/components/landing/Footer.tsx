import Link from "next/link";

import { Logo } from "@/components/brand/logo";

const links = [
  { name: "How it works", href: "#how-it-works" },
  { name: "Features", href: "#features" },
  { name: "Questions", href: "#faq" },
  { name: "Sign in", href: "/sign-in" },
  { name: "Register", href: "/sign-up" },
];

export function Footer() {
  return (
    <footer className="overflow-hidden bg-[#1a0e08] px-6 pt-4 text-white">
      <div className="mx-auto flex max-w-[1216px] flex-col gap-8 border-t border-white/10 pt-6 md:flex-row md:items-center md:justify-between">
        <Logo height={26} className="text-white" />
        <nav aria-label="Footer" className="flex flex-wrap gap-x-8 gap-y-3 text-sm text-white/70">
          {links.map((link) => (
            <Link key={link.name} href={link.href} className="hover:text-white">
              {link.name}
            </Link>
          ))}
        </nav>
        <p className="text-sm text-white/50">© 2026 Solar Lanka</p>
      </div>
      <p
        aria-hidden="true"
        className="mt-6 -mb-[0.2em] text-[#e8590c] text-center text-[12vw] leading-none font-medium tracking-[-0.05em] whitespace-nowrap"
      >
        Solar Lanka
      </p>
    </footer>
  );
}
