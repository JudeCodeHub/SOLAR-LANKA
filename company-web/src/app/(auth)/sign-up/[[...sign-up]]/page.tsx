import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUp } from "@clerk/nextjs";

export const metadata: Metadata = {
  title: "Sign up — Solar Lanka",
  description: "List your solar installation company on Solar Lanka.",
};

export default function SignUpPage() {
  return (
    <Suspense>
      <SignUp
        path="/sign-up"
        routing="path"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/"
      />
    </Suspense>
  );
}
