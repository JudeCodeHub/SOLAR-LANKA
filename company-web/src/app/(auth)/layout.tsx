import Link from "next/link";

import { Logo } from "@/components/brand/logo";

function CornerRibbon({
  className,
  gradientId,
}: {
  className?: string;
  gradientId: string;
}) {
  return (
    <svg
      viewBox="0 0 320 320"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={gradientId} x1="130" y1="0" x2="310" y2="320">
          <stop offset="0%" stopColor="var(--brand-orange)" stopOpacity="0.5" />
          <stop offset="100%" stopColor="var(--brand-orange)" stopOpacity="0.05" />
        </linearGradient>
      </defs>
      <path
        d="M90 -30C90 20 105 75 165 75C225 75 225 165 165 165C105 165 105 75 165 75C225 75 260 150 310 320"
        stroke={`url(#${gradientId})`}
        strokeWidth="18"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative flex min-h-screen flex-1 flex-col overflow-hidden bg-amber-50/50">
      <CornerRibbon
        gradientId="ribbon-top"
        className="pointer-events-none absolute -top-16 -right-16 h-72 w-72 sm:h-[26rem] sm:w-[26rem]"
      />
      <CornerRibbon
        gradientId="ribbon-bottom"
        className="pointer-events-none absolute -bottom-20 -left-20 h-72 w-72 rotate-180 sm:h-[26rem] sm:w-[26rem]"
      />

      <header className="relative z-10 px-6 py-8 sm:px-10">
        <Link href="/" className="inline-flex items-center">
          <Logo height={40} className="text-gray-900" />
        </Link>
      </header>
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8 sm:px-6">
        {children}
      </main>
    </div>
  );
}
