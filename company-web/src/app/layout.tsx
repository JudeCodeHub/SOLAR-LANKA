import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { Figtree, Rethink_Sans } from "next/font/google";
import "./globals.css";

const rethinkSans = Rethink_Sans({
  variable: "--font-rethink-sans",
  subsets: ["latin"],
});

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Solar Lanka — List your solar company",
  description:
    "Stop losing leads to whoever replies first. List your solar installation company on Solar Lanka and manage enquiries, quotes, and installations from one dashboard.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <ClerkProvider
      appearance={{
        variables: { colorPrimary: "#ff6a1a" },
        elements: {
          card: "shadow-none border border-amber-200 rounded-2xl",
          rootBox: "mx-auto",
        },
      }}
    >
      <html
        lang="en"
        className={`${rethinkSans.variable} ${figtree.variable} h-full antialiased`}
      >
        <body className="min-h-full flex flex-col">{children}</body>
      </html>
    </ClerkProvider>
  );
}
