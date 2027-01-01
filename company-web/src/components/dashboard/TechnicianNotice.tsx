"use client";

import { useRouter } from "next/navigation";

import { Logo } from "@/components/brand/logo";
import { setAuthToken, signOut } from "@/lib/auth-client";

export function TechnicianNotice() {
  const router = useRouter();

  async function handleSignOut() {
    await signOut().catch(() => setAuthToken(null));
    router.replace("/sign-in");
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-[#fdf6ec] px-6 text-center">
      <Logo height={40} className="text-gray-900" />
      <div>
        <h1 className="mb-2 text-2xl font-semibold text-gray-900">Administrator access required</h1>
        <p className="text-sm text-gray-600">This website is for company administrators.</p>
      </div>
      <button type="button" onClick={handleSignOut} className="rounded-full bg-[var(--brand-orange)] px-6 py-2.5 text-sm font-semibold text-white">
        Sign out
      </button>
    </main>
  );
}
