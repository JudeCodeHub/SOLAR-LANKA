import { BeforeAfter } from "@/components/landing/BeforeAfter";
import { Faq } from "@/components/landing/Faq";
import { Footer } from "@/components/landing/Footer";
import { GettingStarted } from "@/components/landing/GettingStarted";
import { Header } from "@/components/landing/Navbar";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { IslandCta } from "@/components/landing/IslandCta";
import { ProductTour } from "@/components/landing/ProductTour";
import { SolarCells } from "@/components/landing/SolarCells";

export default function Home() {
  return (
    <>
      <Header />
      <main className="flex-1">
        <Hero />
        <BeforeAfter />
        <HowItWorks />
        <ProductTour />
        <SolarCells />
        <GettingStarted />
        <Faq />
        <IslandCta />
      </main>
      <Footer />
    </>
  );
}
