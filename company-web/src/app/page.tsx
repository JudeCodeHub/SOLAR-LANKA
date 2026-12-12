import { CtaBanner } from "@/components/landing/CtaBanner";
import { FeatureAlternating } from "@/components/landing/FeatureAlternating";
import { Footer } from "@/components/landing/Footer";
import { Header } from "@/components/landing/Navbar";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { TrustStrip } from "@/components/landing/TrustStrip";

export default function Home() {
  return (
    <>
      <Header />
      <main className="flex-1">
        <Hero />
        <FeatureAlternating />
        <HowItWorks />
        <TrustStrip />
        <CtaBanner />
      </main>
      <Footer />
    </>
  );
}
