import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScheduleImageGenerator } from "@/components/dojo/tools/ScheduleImageGenerator";
import { dojoCanonical } from "@/lib/dojo-hosts";
import { DOJO_ORGANIZATION, dojoPageHead } from "@/lib/dojo/seo";
import { MadeByAmt } from "@/components/common/MadeByAmt";

const PATH = "/ferramentas/grade-de-horarios";
const TITLE = "Gerador de Grade de Horários para Academia (Story e Feed) | AMT Dojo Manager";
const DESC =
  "Monte grátis a grade de horários da sua academia e baixe uma arte pronta para o story, o feed do Instagram e o WhatsApp, com a sua logo e as suas cores.";

const TIPS = [
  {
    title: "Pronta para o Instagram",
    text: "Formato story (1080 × 1920) ou feed (1080 × 1350). No celular, o botão Compartilhar manda a arte direto para o Instagram ou o WhatsApp.",
  },
  {
    title: "Rápida de montar",
    text: "Marque vários dias de uma vez para a mesma aula. A grade organiza tudo por dia e por horário, e o texto se ajusta para caber.",
  },
  {
    title: "Com a cara da academia",
    text: "Coloque a sua logo, escolha fundo escuro ou claro e a cor de destaque. O contato aparece no rodapé da arte.",
  },
  {
    title: "Nada é salvo",
    text: "Funciona sem cadastro e sem login. A logo e as aulas ficam só no seu navegador e somem quando a página é fechada.",
  },
];

export const Route = createFileRoute("/ferramentas/grade-de-horarios")({
  head: () =>
    dojoPageHead({
      title: TITLE,
      description: DESC,
      path: PATH,
      jsonLd: [
        {
          "@type": "WebApplication",
          name: "Gerador de Grade de Horários",
          url: dojoCanonical(PATH),
          applicationCategory: "DesignApplication",
          operatingSystem: "Web",
          isAccessibleForFree: true,
          inLanguage: "pt-BR",
          description: DESC,
          offers: { "@type": "Offer", price: "0", priceCurrency: "BRL" },
          publisher: { "@id": DOJO_ORGANIZATION["@id"] },
        },
      ],
      breadcrumb: [
        { name: "AMT Dojo Manager", path: "/dojo" },
        { name: "Gerador de Grade de Horários", path: PATH },
      ],
    }),
  component: SchedulePage,
});

function SchedulePage() {
  return (
    <div className="dojo-theme min-h-screen bg-white text-[#111111] antialiased">
      <main className="mx-auto max-w-6xl px-4 py-10 md:px-6 md:py-16">
        <Link
          to="/dojo"
          hash="ferramentas"
          className="inline-flex items-center gap-1 text-sm text-[#111111]/60 hover:text-[#111111] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C1121F]/40"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Ferramentas do Dojo Manager
        </Link>
        <header className="mt-6 max-w-3xl">
          <span className="inline-block rounded-full border border-[#C1121F]/20 bg-[#C1121F]/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#C1121F]">
            Ferramenta gratuita
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight md:text-5xl">
            Gerador de Grade de Horários para Academia
          </h1>
          <p className="mt-4 text-base text-[#111111]/65 md:text-lg">
            Monte a grade da semana e baixe uma arte pronta para o story, o feed e o WhatsApp, com a
            sua logo e as suas cores.
          </p>
        </header>

        <div className="mt-8">
          <ScheduleImageGenerator />
        </div>

        <section className="mt-14" aria-labelledby="schedule-tips">
          <h2 id="schedule-tips" className="text-xl font-bold tracking-tight md:text-2xl">
            Como funciona
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {TIPS.map((tip) => (
              <article key={tip.title} className="rounded-2xl border border-black/10 bg-white p-5">
                <h3 className="font-semibold">{tip.title}</h3>
                <p className="mt-1.5 text-sm text-[#111111]/65">{tip.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto mt-14 flex max-w-4xl flex-col items-center gap-4 rounded-3xl border border-black/10 bg-[#111111] p-7 text-center text-white md:p-9">
          <h2 className="text-xl font-bold tracking-tight md:text-2xl">
            Quer profissionalizar a gestão do seu dojo?
          </h2>
          <p className="max-w-2xl text-sm text-white/70 md:text-base">
            Turmas, horários, check-in pelo app do aluno, graduações e financeiro em uma plataforma
            desenvolvida para academias de artes marciais.
          </p>
          <Button
            asChild
            size="lg"
            className="min-h-12 rounded-full bg-[#C1121F] px-7 font-bold text-white hover:bg-[#a30f1a]"
          >
            <a href="/dojo/auth">Conhecer o Dojo Manager</a>
          </Button>
        </section>
      </main>
      <footer className="pb-8 text-center">
        <MadeByAmt source="dojo-ferramentas" />
      </footer>
    </div>
  );
}
