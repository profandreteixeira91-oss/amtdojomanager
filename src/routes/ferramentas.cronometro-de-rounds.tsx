import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RoundTimer } from "@/components/dojo/tools/RoundTimer";
import { dojoCanonical } from "@/lib/dojo-hosts";
import { DOJO_ORGANIZATION, dojoPageHead } from "@/lib/dojo/seo";
import { MadeByAmt } from "@/components/common/MadeByAmt";

const PATH = "/ferramentas/cronometro-de-rounds";
const TITLE = "Cronômetro de Rounds Online Grátis para Treino | AMT Dojo Manager";
const DESC =
  "Timer de rounds grátis para jiu-jitsu, muay thai, boxe, MMA, judô e tabata: gongo, descanso, aviso de fim de round e tela cheia para a TV do tatame.";

const TIPS = [
  {
    title: "Na TV do tatame",
    text: "Abra esta página no navegador da TV ou espelhe o celular e toque em Tela cheia. O relógio ocupa a tela inteira e muda de cor a cada fase.",
  },
  {
    title: "Sons de ringue",
    text: "Um gongo no início do round, três gongos no fim, bipes no aviso de fim de round e na contagem dos últimos 3 segundos do descanso.",
  },
  {
    title: "Sem tela apagando",
    text: "Enquanto o cronômetro roda, a tela fica acesa nos navegadores que permitem. A barra de espaço inicia e pausa.",
  },
  {
    title: "Nada é salvo",
    text: "Funciona sem cadastro e sem login. A configuração fica só nesta página e some quando ela é fechada.",
  },
];

export const Route = createFileRoute("/ferramentas/cronometro-de-rounds")({
  head: () =>
    dojoPageHead({
      title: TITLE,
      description: DESC,
      path: PATH,
      jsonLd: [
        {
          "@type": "WebApplication",
          name: "Cronômetro de Rounds",
          url: dojoCanonical(PATH),
          applicationCategory: "SportsApplication",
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
        { name: "Cronômetro de Rounds", path: PATH },
      ],
    }),
  component: RoundTimerPage,
});

function RoundTimerPage() {
  return (
    <div className="dojo-theme min-h-screen bg-white text-[#111111] antialiased">
      <main className="mx-auto max-w-5xl px-4 py-10 md:px-6 md:py-16">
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
            Cronômetro de Rounds para Treino de Artes Marciais
          </h1>
          <p className="mt-4 text-base text-[#111111]/65 md:text-lg">
            Rounds, descanso, preparação e aviso de fim de round, com gongo e tela cheia para a TV
            do tatame. Modelos prontos para jiu-jitsu, muay thai, boxe, MMA, judô e tabata.
          </p>
        </header>

        <div className="mt-8">
          <RoundTimer />
        </div>

        <section className="mt-14" aria-labelledby="timer-tips">
          <h2 id="timer-tips" className="text-xl font-bold tracking-tight md:text-2xl">
            Como usar no treino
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
            Organize alunos, turmas, horários, check-ins, graduações e financeiro em uma plataforma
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
