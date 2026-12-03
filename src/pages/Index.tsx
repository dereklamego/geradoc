import { useState } from "react";
import { MotionConfig } from "framer-motion";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Hero } from "@/components/sections/Hero";
import { HowItWorks } from "@/components/sections/HowItWorks";
import { TypeSwitch, LiveTalao } from "@/components/sections/Talao";
import { Features } from "@/components/sections/Features";
import { Pricing } from "@/components/sections/Pricing";
import { Faq } from "@/components/sections/Faq";
import { CTA } from "@/components/sections/CTA";
import type { DocType } from "@/components/site/talao";

// The landing page is always reachable, logged in or not. A logged-in visitor
// gets an "Abrir o app" button in the header instead of being redirected.
const Index = () => {
  // O tipo escolhido no seletor grande vale também para o talão vivo.
  const [type, setType] = useState<DocType>("orcamento");

  return (
    <MotionConfig reducedMotion="user">
      <div className="site min-h-screen bg-[var(--g-paper)] text-[var(--g-navy)]">
        <Header />
        <main>
          <Hero />
          <HowItWorks />
          <TypeSwitch type={type} onChange={setType} />
          <LiveTalao type={type} />
          <Features />
          <Pricing />
          <Faq />
          <CTA />
        </main>
        <Footer />
      </div>
    </MotionConfig>
  );
};

export default Index;
