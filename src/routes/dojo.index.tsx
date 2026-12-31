import { createFileRoute } from "@tanstack/react-router";

import { LandingNav } from "@/components/dojo/landing/LandingNav";
import { Hero } from "@/components/dojo/landing/Hero";
import { AnnouncementBar } from "@/components/dojo/landing/AnnouncementBar";
import { ProofBand } from "@/components/dojo/landing/ProofBand";
import { Modalities } from "@/components/dojo/landing/Modalities";
import { FeatureStories } from "@/components/dojo/landing/FeatureStories";
import { DevicesShowcase } from "@/components/dojo/landing/DevicesShowcase";
import { Onboarding } from "@/components/dojo/landing/Onboarding";
import { SiteChat } from "@/components/dojo/landing/SiteChat";
import { ModulesShowcase } from "@/components/dojo/landing/ModulesShowcase";
import { NewFeatures } from "@/components/dojo/landing/NewFeatures";
import { Differentiators } from "@/components/dojo/landing/Differentiators";
import { Comparison } from "@/components/dojo/landing/Comparison";
import { Integrations } from "@/components/dojo/landing/Integrations";
import { Plans } from "@/components/dojo/landing/Plans";
import { FAQ } from "@/components/dojo/landing/FAQ";
import { FreeTools } from "@/components/dojo/landing/FreeTools";
import { PartnersBand } from "@/components/dojo/landing/PartnersBand";
import { FinalCTA } from "@/components/dojo/landing/FinalCTA";
import { Footer } from "@/components/dojo/landing/Footer";
import { dojoCanonical } from "@/lib/dojo-hosts";
import { LANDING_FAQS } from "@/lib/dojo/landing-faq";
import { DOJO_ORGANIZATION, DOJO_SITE_NAME, dojoPageHead, dojoSoftwareApplication } from "@/lib/dojo/seo";

export const Route = createFileRoute("/dojo/")({
  head: () =>
    dojoPageHead({
      title: "Sistema para academias de artes marciais | AMT Dojo Manager",
      description:
        "Sistema para academias de Jiu-Jitsu, Judô, Muay Thai e outras artes marciais: alunos, mensalidades, check-in, graduações e app do aluno. Teste grátis por 14 dias.",
      path: "/dojo",
      jsonLd: [
        { "@type": "WebSite", "@id": dojoCanonical("/dojo#website"), name: DOJO_SITE_NAME, url: dojoCanonical("/dojo"), inLanguage: "pt-BR", publisher: { "@id": DOJO_ORGANIZATION["@id"] } },
        dojoSoftwareApplication(),
        {
          "@type": "FAQPage",
          mainEntity: LANDING_FAQS.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })),
        },
      ],
    }),
  component: DojoLanding,
});

function DojoLanding() {
  return (
    <div className="dojo-theme min-h-screen overflow-x-clip bg-white text-[#111111] antialiased hyphens-none break-normal [overflow-wrap:normal] [&_*]:hyphens-none">
      <AnnouncementBar />
      <LandingNav />

      <main>
        <Hero />
        <ProofBand />
        <Modalities />
        <DevicesShowcase />
        <FeatureStories />
        <ModulesShowcase />
        <NewFeatures />
        <Onboarding />
        <Differentiators />
        <Comparison />
        <Integrations />
        <Plans />
        <FAQ />
        <FreeTools />
        <PartnersBand />
        <FinalCTA />
      </main>
      <Footer />
      <SiteChat />
    </div>
  );
}
