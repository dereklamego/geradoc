import { MotionConfig } from "framer-motion";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Hero } from "@/components/sections/Hero";
import { HowItWorks } from "@/components/sections/HowItWorks";
import { LiveTalao } from "@/components/sections/Talao";
import { Trades } from "@/components/sections/Trades";
import { Features } from "@/components/sections/Features";
import { Pricing } from "@/components/sections/Pricing";
import { Faq } from "@/components/sections/Faq";
import { CTA } from "@/components/sections/CTA";

// The landing page is always reachable, logged in or not. A logged-in visitor
// gets an "Abrir o app" button in the header instead of being redirected.
const Index = () => (
  <MotionConfig reducedMotion="user">
    <div className="site min-h-[100svh] bg-[var(--g-paper)] text-[var(--g-navy)]">
      <Header />
      <main>
        <Hero />
        <HowItWorks />
        <LiveTalao />
        <Trades />
        <Features />
        <Pricing />
        <Faq />
        <CTA />
      </main>
      <Footer />
    </div>
  </MotionConfig>
);

export default Index;
