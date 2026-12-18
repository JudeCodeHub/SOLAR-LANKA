import Link from "next/link";

import { CornerRibbon } from "@/components/brand/corner-ribbon";
import { Logo } from "@/components/brand/logo";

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
