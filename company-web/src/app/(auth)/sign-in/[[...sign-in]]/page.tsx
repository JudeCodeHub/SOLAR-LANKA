import type { Metadata } from "next";
import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";

export const metadata: Metadata = {
  title: "Sign in — Solar Lanka",
  description: "Sign in to your Solar Lanka company dashboard.",
};

export default function SignInPage() {
  return (
    <Suspense>
      <SignIn
        path="/sign-in"
        routing="path"
        signUpUrl="/sign-up"
        fallbackRedirectUrl="/"
      />
    </Suspense>
  );
}
