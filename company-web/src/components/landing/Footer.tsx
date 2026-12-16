import Link from "next/link";

import { Logo } from "@/components/brand/logo";

const sections = [
  {
    title: "Product",
    links: [
      { name: "Features", href: "#features" },
      { name: "How it works", href: "#how-it-works" },
      { name: "Get started", href: "/sign-up" },
    ],
  },
  {
    title: "Account",
    links: [
      { name: "Sign in", href: "/sign-in" },
      { name: "List your company", href: "/sign-up" },
    ],
  },
];

const legalLabels = ["Privacy Policy", "Terms and Conditions"];

export function Footer() {
  return (
    <footer className="border-t border-gray-200 bg-white px-4 py-16 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col justify-between gap-10 lg:flex-row lg:items-start">
          <div className="flex max-w-xs flex-col gap-4">
            <Logo height={26} className="text-gray-900" />
            <p className="text-sm text-gray-500">
              The dashboard built for Sri Lanka&apos;s solar installation
              companies — enquiries, quotes, and installations in one place.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-10 sm:gap-20">
            {sections.map((section) => (
              <div key={section.title}>
                <h3 className="mb-4 text-sm font-semibold text-gray-900">
                  {section.title}
                </h3>
                <ul className="space-y-3 text-sm text-gray-500">
                  {section.links.map((link) => (
                    <li key={link.name}>
                      <Link href={link.href} className="hover:text-gray-900">
                        {link.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-gray-100 pt-8 text-xs text-gray-400 sm:flex-row">
          <p>© 2026 Solar Lanka</p>
          <ul className="flex gap-6">
            {legalLabels.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
