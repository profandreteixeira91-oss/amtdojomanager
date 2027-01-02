import { ArrowRight, Check, ChevronDown, MessageCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ContentHeader } from "@/components/dojo/landing/ContentHeader";
import { FinalCTA } from "@/components/dojo/landing/FinalCTA";
import { Footer } from "@/components/dojo/landing/Footer";
import { FadeIn, Section } from "@/components/dojo/landing/Section";
import { ShotFrame } from "@/components/dojo/landing/ShotFrame";
import { SHOT } from "@/components/dojo/landing/shots";
import { dojoCanonical } from "@/lib/dojo-hosts";
import { dojoWhatsappUrl } from "@/lib/dojo/contact";
import { findGuide, guidePath, type Guide } from "@/lib/dojo/guides";
import { MODALITY_PAGES, findModalityPage, type ModalityPage } from "@/lib/dojo/modality-pages";
import { SAAS_PLANS, formatBRL } from "@/lib/dojo/saas-plans";
import { DOJO_ORGANIZATION, dojoPageHead, dojoSoftwareApplication } from "@/lib/dojo/seo";

// Página de busca por modalidade (/dojo/sistema-para-academia-de-<modalidade>). Texto em
// src/lib/dojo/modality-pages.ts; cada rota só chama modalityHead() e <ModalityLanding />.

const startingPrice = `R$ ${formatBRL(SAAS_PLANS.inicio.price)}`;

function pageOf(slug: string): ModalityPage {
  const page = findModalityPage(slug);
  if (!page) throw new Error(`Modalidade sem página: ${slug}`);
  return page;
}

function pricingFaq(page: ModalityPage) {
  return {
    q: `Quanto custa um sistema para academia de ${page.name}?`,
    a: `No AMT Dojo Manager os planos começam em ${startingPrice} por mês, sem fidelidade e sem multa, com o App do Aluno incluído. Você testa 14 dias grátis, sem cartão de crédito, e pode pedir a implantação assistida, que é gratuita.`,
  };
}

export function modalityHead(slug: string) {
  const page = pageOf(slug);
  const faqs = [...page.faqs, pricingFaq(page)];
  return dojoPageHead({
    title: `${page.seoTitle} | AMT Dojo Manager`,
    description: page.description,
    path: page.path,
    jsonLd: [
      {
        "@type": "WebPage",
        "@id": dojoCanonical(`${page.path}#webpage`),
        name: `Sistema para academia de ${page.name}`,
        url: dojoCanonical(page.path),
        description: page.description,
        inLanguage: "pt-BR",
        about: { "@id": dojoCanonical("/dojo#software") },
        publisher: { "@id": DOJO_ORGANIZATION["@id"] },
        dateModified: page.updated,
      },
      dojoSoftwareApplication(),
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
    ],
    breadcrumb: [
      { name: "AMT Dojo Manager", path: "/dojo" },
      {
        name: "Sistema para academia de artes marciais",
        path: "/dojo/sistema-para-academia-de-artes-marciais",
      },
      { name: `Sistema para academia de ${page.name}`, path: page.path },
    ],
  });
}

function Bullet({ children, dark = false }: { children: string; dark?: boolean }) {
  return (
    <li className="flex items-start gap-3">
      <Check
        className="mt-0.5 h-5 w-5 shrink-0 text-[#C1121F]"
        strokeWidth={2.6}
        aria-hidden="true"
      />
      <span className={dark ? "text-white/75" : "text-[#111111]/75"}>{children}</span>
    </li>
  );
}

export function ModalityLanding({ slug }: { slug: string }) {
  const page = pageOf(slug);
  const faqs = [...page.faqs, pricingFaq(page)];
  const guides = page.guides.map(findGuide).filter((g): g is Guide => !!g);
  const others = MODALITY_PAGES.filter((m) => m.slug !== page.slug);
  // “Jiu-Jitsu” e “Muay Thai” não quebram no meio do nome.
  const name = <span className="whitespace-nowrap">{page.name}</span>;

  return (
    <div className="dojo-theme min-h-screen overflow-x-clip bg-white text-[#111111] antialiased hyphens-none break-normal [overflow-wrap:normal] [&_*]:hyphens-none">
      <ContentHeader />

      <main>
        <section className="px-4 pb-14 pt-10 md:px-6 md:pb-24 md:pt-16">
          <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
            <div className="min-w-0">
              <span className="inline-block rounded-full border border-[#C1121F]/20 bg-[#C1121F]/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#C1121F]">
                Sistema de gestão · {page.name}
              </span>
              <h1 className="mt-4 text-[2rem] font-black leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.25rem]">
                Sistema para academia de {name}
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-[#111111]/65 md:text-lg">
                {page.lead}
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <Button
                  asChild
                  size="lg"
                  className="group min-h-14 w-full rounded-full bg-[#C1121F] px-7 text-base font-extrabold uppercase text-white shadow-xl shadow-[#C1121F]/30 hover:bg-[#a30f1a] sm:w-auto"
                >
                  <a href="/dojo/planos">
                    Testar 14 dias grátis
                    <ArrowRight
                      className="ml-1 h-5 w-5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </a>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="min-h-14 w-full rounded-full border-2 border-[#111111] bg-white px-7 text-base font-extrabold uppercase text-[#111111] hover:bg-[#111111] hover:text-white sm:w-auto"
                >
                  <a href={dojoWhatsappUrl()} target="_blank" rel="noreferrer">
                    <MessageCircle className="mr-1 h-5 w-5" aria-hidden="true" />
                    Tirar dúvidas
                  </a>
                </Button>
              </div>
              <p className="mt-4 text-sm font-medium text-[#111111]/60">
                A partir de {startingPrice}/mês · sem cartão para testar · sem fidelidade
              </p>
            </div>
            <ShotFrame
              src={SHOT[page.shot]}
              alt={`Tela real do AMT Dojo Manager usada por academias de ${page.name}`}
              zoom="md"
              className="min-w-0 overflow-hidden rounded-2xl border border-black/10 shadow-[0_40px_80px_-40px_rgba(0,0,0,0.35)]"
            />
          </div>
        </section>

        <Section
          className="bg-[#F7F7F7]"
          eyebrow={`Academia de ${page.name}`}
          title={<>O que pesa na rotina de uma academia de {name}.</>}
        >
          <div className="grid gap-5 md:grid-cols-3">
            {page.pains.map(({ title, text }, index) => (
              <FadeIn key={title} delay={index * 0.05}>
                <div className="h-full rounded-3xl border border-black/5 bg-white p-7 shadow-sm">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-[#C1121F] text-lg font-black text-white">
                    {index + 1}
                  </span>
                  <h3 className="mt-5 text-xl font-bold">{title}</h3>
                  <p className="mt-3 leading-relaxed text-[#111111]/65">{text}</p>
                </div>
              </FadeIn>
            ))}
          </div>
        </Section>

        <Section
          className="bg-[#111111] text-white"
          eyebrow="Graduação"
          title={page.graduation.title}
          description={page.graduation.text}
        >
          <div className="grid items-start gap-10 lg:grid-cols-2">
            <ul className="flex flex-wrap gap-2" aria-label={`Faixas prontas de ${page.name}`}>
              {page.graduation.belts.map((belt) => (
                <li
                  key={belt}
                  className="rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-sm font-medium text-white/85"
                >
                  {belt}
                </li>
              ))}
            </ul>
            <ul className="space-y-3 text-base leading-relaxed">
              {page.graduation.points.map((point) => (
                <Bullet key={point} dark>
                  {point}
                </Bullet>
              ))}
            </ul>
          </div>
        </Section>

        <Section
          eyebrow="No mesmo sistema"
          title={<>Tudo o que a academia de {name} usa no dia a dia.</>}
        >
          <ul className="mx-auto grid max-w-5xl gap-4 sm:grid-cols-2">
            {page.features.map((feature, index) => (
              <FadeIn key={feature} delay={index * 0.03}>
                <li className="flex h-full items-start gap-3 rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
                  <Check
                    className="mt-0.5 h-5 w-5 shrink-0 text-[#C1121F]"
                    strokeWidth={2.6}
                    aria-hidden="true"
                  />
                  <span className="text-[#111111]/75">{feature}</span>
                </li>
              </FadeIn>
            ))}
          </ul>
          <p className="mt-6 text-center text-xs text-[#111111]/50">
            Alguns recursos dependem do plano: compare em{" "}
            <a
              href="/dojo/planos"
              className="font-semibold text-[#C1121F] underline-offset-4 hover:underline"
            >
              Planos e preços
            </a>
            . Veja também o{" "}
            <a
              href="/dojo/sistema-para-academia-de-artes-marciais"
              className="font-semibold text-[#C1121F] underline-offset-4 hover:underline"
            >
              checklist do sistema para academia de artes marciais
            </a>
            .
          </p>
        </Section>

        {guides.length > 0 && (
          <Section
            className="bg-[#F7F7F7]"
            eyebrow="Guias"
            title="Para o dono da academia."
            description="Textos práticos de gestão, escritos por um professor faixa preta."
          >
            <div className="grid gap-5 md:grid-cols-3">
              {guides.map((g) => (
                <a
                  key={g.slug}
                  href={guidePath(g.slug)}
                  className="group flex h-full flex-col rounded-3xl border border-black/5 bg-white p-6 shadow-sm transition-colors hover:border-[#C1121F]"
                >
                  <span className="text-lg font-bold leading-snug group-hover:text-[#C1121F]">
                    {g.title}
                  </span>
                  <span className="mt-2 text-sm leading-relaxed text-[#111111]/60">
                    {g.description}
                  </span>
                </a>
              ))}
            </div>
          </Section>
        )}

        <Section
          id="faq"
          eyebrow="Perguntas frequentes"
          title={<>Dúvidas sobre o sistema para {name}.</>}
        >
          <div className="mx-auto max-w-3xl divide-y divide-black/10 rounded-3xl border border-black/10 bg-white">
            {faqs.map((item) => (
              <details key={item.q} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-base font-semibold md:text-lg [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <ChevronDown
                    className="h-5 w-5 shrink-0 text-[#111111]/40 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <p className="mt-3 leading-relaxed text-[#111111]/70">{item.a}</p>
              </details>
            ))}
          </div>
          <div className="mx-auto mt-10 max-w-3xl text-center">
            <p className="text-sm font-semibold text-[#111111]/60">Outras modalidades</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {others.map((m) => (
                <a
                  key={m.slug}
                  href={m.path}
                  className="rounded-full border border-black/10 px-4 py-2 text-sm font-semibold hover:border-[#C1121F] hover:text-[#C1121F]"
                >
                  {m.name}
                </a>
              ))}
            </div>
          </div>
        </Section>

        <FinalCTA />
      </main>
      <Footer />
    </div>
  );
}
