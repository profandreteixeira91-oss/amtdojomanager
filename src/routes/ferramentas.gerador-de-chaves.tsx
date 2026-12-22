import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BracketGenerator } from "@/components/dojo/tools/BracketGenerator";
import { dojoCanonical } from "@/lib/dojo-hosts";
import { DOJO_ORGANIZATION, dojoPageHead } from "@/lib/dojo/seo";
import { MadeByAmt } from "@/components/common/MadeByAmt";

const PATH = "/ferramentas/gerador-de-chaves";
const TITLE = "Gerador de Chaves de Luta Grátis (Chaveamento) | AMT Dojo Manager";
const DESC =
  "Monte grátis a chave do seu campeonato interno ou seletiva: sorteio, colegas de equipe separados, byes automáticos, resultados, pódio e impressão. Para jiu-jitsu, judô, karatê, muay thai e outras lutas.";

const TIPS = [
  {
    title: "Byes automáticos",
    text: "Quando o número de atletas não fecha a chave (3, 5, 6, 7…), quem passa direto na 1ª rodada é distribuído pela chave, sem dois byes no mesmo lado.",
  },
  {
    title: "Colegas de equipe separados",
    text: "Com a equipe informada, o sorteio evita colegas na mesma luta da 1ª rodada. Se a lista não permitir, a chave mostra quantos confrontos foram inevitáveis.",
  },
  {
    title: "Resultados e pódio",
    text: "Clique no vencedor de cada luta: ele avança sozinho. As lutas são numeradas para a mesa, e o pódio aparece no fim, com dois bronzes ou disputa de 3º lugar.",
  },
  {
    title: "Nada é salvo",
    text: "Funciona sem cadastro e sem login. Os nomes ficam só nesta página e somem quando ela é fechada. Imprima ou salve em PDF para guardar.",
  },
];

export const Route = createFileRoute("/ferramentas/gerador-de-chaves")({
  head: () =>
    dojoPageHead({
      title: TITLE,
      description: DESC,
      path: PATH,
      jsonLd: [
        {
          "@type": "WebApplication",
          name: "Gerador de Chaves de Luta",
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
        { name: "Gerador de Chaves de Luta", path: PATH },
      ],
    }),
  component: BracketGeneratorPage,
});

function BracketGeneratorPage() {
  return (
    <div className="dojo-theme min-h-screen bg-white text-[#111111] antialiased">
      <main className="mx-auto max-w-6xl px-4 py-10 print:max-w-none print:p-0 md:px-6 md:py-16">
        <div className="print:hidden">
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
              Gerador de Chaves de Luta
            </h1>
            <p className="mt-4 text-base text-[#111111]/65 md:text-lg">
              Monte a chave do seu campeonato interno, seletiva ou festival em segundos: sorteio,
              colegas de equipe separados, byes automáticos, resultados e pódio. Pronta para
              imprimir.
            </p>
          </header>
        </div>

        <div className="mt-8 print:mt-0">
          <BracketGenerator />
        </div>

        <div className="print:hidden">
          <section className="mt-14" aria-labelledby="bracket-tips">
            <h2 id="bracket-tips" className="text-xl font-bold tracking-tight md:text-2xl">
              Como funciona
            </h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {TIPS.map((tip) => (
                <article
                  key={tip.title}
                  className="rounded-2xl border border-black/10 bg-white p-5"
                >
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
              Organize alunos, turmas, check-ins, graduações, competições e financeiro em uma
              plataforma desenvolvida para academias de artes marciais.
            </p>
            <Button
              asChild
              size="lg"
              className="min-h-12 rounded-full bg-[#C1121F] px-7 font-bold text-white hover:bg-[#a30f1a]"
            >
              <a href="/dojo/auth">Conhecer o Dojo Manager</a>
            </Button>
          </section>
        </div>
      </main>
      <footer className="pb-8 text-center">
        <MadeByAmt source="dojo-ferramentas" />
      </footer>
    </div>
  );
}
