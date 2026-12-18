import type { Metadata } from "next";

import { AuthForm } from "@/components/auth/AuthForm";
import { AuthIllustration } from "@/components/auth/AuthIllustration";

export const metadata: Metadata = {
  title: "Sign in — Solar Lanka",
  description: "Sign in to your Solar Lanka company dashboard.",
};

export default function SignInPage() {
  return (
    <div className="-mt-6 grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl border border-amber-200 bg-white/90 shadow-sm lg:-mt-10 lg:grid-cols-2 lg:min-h-[32rem]">
      <div className="hidden items-center justify-center border-r border-amber-200 bg-white/60 p-8 lg:flex">
        <AuthIllustration mode="sign-in" />
      </div>
      <div className="flex items-center justify-center">
        <AuthForm mode="sign-in" />
      </div>
    </div>
  );
}
