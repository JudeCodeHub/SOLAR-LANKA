import type { Metadata } from "next";
import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { RegisterCompanyForm } from "@/components/register-company/RegisterCompanyForm";

export const metadata: Metadata = {
  title: "Register your company — Solar Lanka",
  description: "List your solar installation company on Solar Lanka.",
};

export default function RegisterCompanyPage() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-amber-50/50">
      <header className="relative z-10 px-6 py-5 sm:px-10">
        <Link href="/" className="inline-flex items-center">
          <Logo height={40} className="text-gray-900" />
        </Link>
      </header>
      <main className="relative z-10 flex flex-1 items-start justify-center px-4 pt-0 pb-8 sm:px-6">
        <RegisterCompanyForm />
      </main>
    </div>
  );
}
