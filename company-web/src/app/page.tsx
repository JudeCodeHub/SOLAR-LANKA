import { CtaBanner } from "@/components/landing/CtaBanner";
import { FeatureCarousel } from "@/components/landing/FeatureCarousel";
import { Footer } from "@/components/landing/Footer";
import { Header } from "@/components/landing/Navbar";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";

export default function Home() {
  return (
    <>
      <Header />
      <main className="flex-1">
        <Hero />
        <FeatureCarousel />
        <HowItWorks />
        <CtaBanner />
      </main>
      <Footer />
    </>
  );
}
