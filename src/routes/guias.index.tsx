import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Clock, PlayCircle } from "lucide-react";

import { ContentHeader } from "@/components/dojo/landing/ContentHeader";
import { FinalCTA } from "@/components/dojo/landing/FinalCTA";
import { Footer } from "@/components/dojo/landing/Footer";
import { dojoCanonical } from "@/lib/dojo-hosts";
import { GUIDES, GUIDES_PATH, guidePath, publicVideos, todayInBrazil } from "@/lib/dojo/guides";
import { MODALITY_PAGES } from "@/lib/dojo/modality-pages";
import { DOJO_ORGANIZATION, dojoPageHead } from "@/lib/dojo/seo";

// Lista dos guias para donos de academia (/guias). Cada guia em /guias/<slug>; textos em src/lib/dojo/guides.ts.

const TITLE = "Guias de gestão para academia de artes marciais | AMT Dojo Manager";
const DESC =
  "Guias práticos para donos de academia de luta: graduação de faixas, reajuste de mensalidade, cobrança, evasão de alunos, frequência e comunicação.";

export const Route = createFileRoute("/guias/")({
  head: () =>
    dojoPageHead({
      title: TITLE,
      description: DESC,
      path: GUIDES_PATH,
      jsonLd: [
        {
          "@type": "CollectionPage",
          "@id": dojoCanonical(`${GUIDES_PATH}#webpage`),
          name: "Guias para donos de academia",
          url: dojoCanonical(GUIDES_PATH),
          description: DESC,
          inLanguage: "pt-BR",
          publisher: { "@id": DOJO_ORGANIZATION["@id"] },
          mainEntity: {
            "@type": "ItemList",
            itemListElement: GUIDES.map((g, index) => ({
              "@type": "ListItem",
              position: index + 1,
              url: dojoCanonical(guidePath(g.slug)),
              name: g.title,
            })),
          },
        },
      ],
      breadcrumb: [
        { name: "AMT Dojo Manager", path: "/dojo" },
        { name: "Guias", path: GUIDES_PATH },
      ],
    }),
  component: GuidesIndexPage,
});

function GuidesIndexPage() {
  const today = todayInBrazil();
  return (
    <div className="dojo-theme min-h-screen overflow-x-clip bg-white text-[#111111] antialiased hyphens-none break-normal [overflow-wrap:normal] [&_*]:hyphens-none">
      <ContentHeader />
      <main>
        <section className="px-4 pb-10 pt-10 md:px-6 md:pb-14 md:pt-16">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-block rounded-full border border-[#C1121F]/20 bg-[#C1121F]/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#C1121F]">
              Guias para donos de academia
            </span>
            <h1 className="mt-4 text-[2rem] font-black leading-[1.08] tracking-tight sm:text-5xl">
              Gestão de academia de artes marciais, do jeito do tatame
            </h1>
            <p className="mt-5 text-base leading-relaxed text-[#111111]/65 md:text-lg">
              Graduação, mensalidade, cobrança, alunos que somem e comunicação: o que funciona na
              prática, escrito por um professor faixa preta com mais de 30 anos de artes marciais.
            </p>
          </div>
        </section>

        <section className="px-4 pb-16 md:px-6 md:pb-24">
          <div className="mx-auto grid max-w-6xl gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {GUIDES.map((g) => {
              const hasVideo = publicVideos(g, today).length > 0;
              return (
                <a
                  key={g.slug}
                  href={guidePath(g.slug)}
                  className="group flex h-full flex-col rounded-3xl border border-black/10 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#C1121F] hover:shadow-md"
                >
                  <h2 className="text-xl font-bold leading-snug tracking-tight group-hover:text-[#C1121F]">
                    {g.title}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-[#111111]/65">{g.description}</p>
                  <span className="mt-auto flex items-center gap-4 pt-5 text-xs font-medium text-[#111111]/50">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {g.readMinutes} min
                    </span>
                    {hasVideo && (
                      <span className="inline-flex items-center gap-1">
                        <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" /> com vídeo
                      </span>
                    )}
                    <ArrowRight
                      className="ml-auto h-4 w-4 text-[#C1121F] transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </a>
              );
            })}
          </div>

          <div className="mx-auto mt-14 max-w-6xl rounded-3xl bg-[#F7F7F7] p-7 md:p-9">
            <h2 className="text-xl font-bold">Sistema para a sua modalidade</h2>
            <p className="mt-2 text-sm text-[#111111]/65">
              Faixas, graus e a rotina de cada arte, já prontas no AMT Dojo Manager.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {MODALITY_PAGES.map((m) => (
                <a
                  key={m.slug}
                  href={m.path}
                  className="rounded-full border border-black/10 bg-white px-4 py-2 text-sm font-semibold hover:border-[#C1121F] hover:text-[#C1121F]"
                >
                  {m.name}
                </a>
              ))}
              <a
                href="/dojo/sistema-para-academia-de-artes-marciais"
                className="rounded-full border border-black/10 bg-white px-4 py-2 text-sm font-semibold hover:border-[#C1121F] hover:text-[#C1121F]"
              >
                Todas as artes marciais
              </a>
            </div>
          </div>
        </section>

        <FinalCTA />
      </main>
      <Footer />
    </div>
  );
}
