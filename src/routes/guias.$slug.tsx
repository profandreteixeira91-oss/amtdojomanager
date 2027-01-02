import { createFileRoute, notFound } from "@tanstack/react-router";
import {
  ArrowRight,
  Calculator,
  Check,
  ChevronDown,
  Clock,
  Lightbulb,
  MessageCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { ContentHeader } from "@/components/dojo/landing/ContentHeader";
import { FinalCTA } from "@/components/dojo/landing/FinalCTA";
import { Footer } from "@/components/dojo/landing/Footer";
import { YouTubeVideo } from "@/components/dojo/landing/YouTubeVideo";
import { dojoCanonical } from "@/lib/dojo-hosts";
import { dojoWhatsappUrl } from "@/lib/dojo/contact";
import {
  GUIDES_PATH,
  findGuide,
  guidePath,
  publicVideos,
  todayInBrazil,
  type Guide,
  type GuideBlock,
} from "@/lib/dojo/guides";
import { DOJO_OG_IMAGE, DOJO_ORGANIZATION, dojoPageHead } from "@/lib/dojo/seo";

// Guia para donos de academia (/guias/<slug>): texto em src/lib/dojo/guides.ts, vídeo da dica do YouTube dentro da
// página e o que o sistema faz sobre o assunto no fim. Lista em /guias.

const GUIDE_AUTHOR = {
  "@type": "Person",
  name: "André Teixeira",
  jobTitle: "Professor faixa preta e criador do AMT Dojo Manager",
  url: dojoCanonical("/dojo"),
} as const;

const brDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

function guideHead(guide: Guide) {
  const path = guidePath(guide.slug);
  const videos = publicVideos(guide, todayInBrazil());
  return dojoPageHead({
    title: `${guide.seoTitle} | AMT Dojo Manager`,
    description: guide.description,
    path,
    ogType: "article",
    jsonLd: [
      {
        "@type": "Article",
        "@id": dojoCanonical(`${path}#article`),
        headline: guide.title,
        description: guide.description,
        inLanguage: "pt-BR",
        datePublished: guide.published,
        dateModified: guide.updated,
        image: videos[0] ? `https://i.ytimg.com/vi/${videos[0].id}/hqdefault.jpg` : DOJO_OG_IMAGE,
        author: GUIDE_AUTHOR,
        publisher: { "@id": DOJO_ORGANIZATION["@id"] },
        mainEntityOfPage: dojoCanonical(path),
        about: { "@id": dojoCanonical("/dojo#software") },
      },
      ...videos.map((v) => ({
        "@type": "VideoObject",
        name: v.title,
        description: guide.description,
        thumbnailUrl: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
        uploadDate: v.publishedAt,
        duration: v.duration,
        embedUrl: `https://www.youtube-nocookie.com/embed/${v.id}`,
        contentUrl: `https://www.youtube.com/watch?v=${v.id}`,
        inLanguage: "pt-BR",
      })),
      {
        "@type": "FAQPage",
        mainEntity: guide.faqs.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
    ],
    breadcrumb: [
      { name: "AMT Dojo Manager", path: "/dojo" },
      { name: "Guias", path: GUIDES_PATH },
      { name: guide.title, path },
    ],
  });
}

export const Route = createFileRoute("/guias/$slug")({
  loader: ({ params }) => {
    const guide = findGuide(params.slug);
    if (!guide) throw notFound();
    return { slug: guide.slug };
  },
  head: ({ params }) => {
    const guide = findGuide(params.slug);
    return guide
      ? guideHead(guide)
      : { meta: [{ title: "Guia não encontrado | AMT Dojo Manager" }] };
  },
  notFoundComponent: GuideNotFound,
  component: GuidePage,
});

function GuideNotFound() {
  return (
    <div className="dojo-theme min-h-screen bg-white text-[#111111]">
      <ContentHeader back={{ label: "Todos os guias", href: GUIDES_PATH }} />
      <main className="mx-auto max-w-2xl px-4 py-24 text-center">
        <h1 className="text-3xl font-black">Guia não encontrado</h1>
        <p className="mt-3 text-[#111111]/65">O endereço mudou ou o guia não existe mais.</p>
        <Button
          asChild
          className="mt-8 rounded-full bg-[#C1121F] font-bold text-white hover:bg-[#a30f1a]"
        >
          <a href={GUIDES_PATH}>Ver todos os guias</a>
        </Button>
      </main>
      <Footer />
    </div>
  );
}

function Block({ block }: { block: GuideBlock }) {
  if ("p" in block) return <p>{block.p}</p>;
  if ("ul" in block)
    return (
      <ul className="space-y-2.5">
        {block.ul.map((item) => (
          <li key={item} className="flex items-start gap-3">
            <Check
              className="mt-1 h-4 w-4 shrink-0 text-[#C1121F]"
              strokeWidth={3}
              aria-hidden="true"
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    );
  if ("ol" in block)
    return (
      <ol className="space-y-2.5">
        {block.ol.map((item, index) => (
          <li key={item} className="flex items-start gap-3">
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#C1121F] text-xs font-black text-white">
              {index + 1}
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ol>
    );
  if ("quote" in block)
    return (
      <figure className="rounded-2xl border border-black/10 bg-[#F7F7F7] p-5">
        <figcaption className="text-xs font-bold uppercase tracking-wider text-[#C1121F]">
          {block.label}
        </figcaption>
        <blockquote className="mt-2 text-[1.05rem] font-medium leading-relaxed text-[#111111]">
          “{block.quote}”
        </blockquote>
      </figure>
    );
  if ("tip" in block)
    return (
      <p className="flex items-start gap-3 rounded-2xl bg-[#C1121F]/5 p-5 font-semibold text-[#111111]">
        <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-[#C1121F]" aria-hidden="true" />
        <span>{block.tip}</span>
      </p>
    );
  if ("see" in block) {
    const other = findGuide(block.see);
    if (!other) return null;
    return (
      <p className="text-sm">
        <span className="font-semibold text-[#111111]/60">Leia também: </span>
        <a
          href={guidePath(other.slug)}
          className="font-semibold text-[#C1121F] underline-offset-4 hover:underline"
        >
          {other.title}
        </a>
      </p>
    );
  }
  return (
    <a
      href={block.tool.href}
      className="group flex items-start gap-4 rounded-2xl border border-[#C1121F]/20 bg-white p-5 shadow-sm transition-colors hover:border-[#C1121F]"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#C1121F]/10 text-[#C1121F]">
        <Calculator className="h-5 w-5" aria-hidden="true" />
      </span>
      <span>
        <span className="flex items-center gap-1 font-bold text-[#111111]">
          {block.tool.label}
          <ArrowRight
            className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </span>
        <span className="mt-1 block text-sm text-[#111111]/65">{block.tool.text}</span>
      </span>
    </a>
  );
}

function GuidePage() {
  const { slug } = Route.useLoaderData();
  const guide = findGuide(slug)!;
  const videos = publicVideos(guide, todayInBrazil());
  const [mainVideo, ...moreVideos] = videos;
  const related = guide.related.map(findGuide).filter((g): g is Guide => !!g);

  return (
    <div className="dojo-theme min-h-screen overflow-x-clip bg-white text-[#111111] antialiased hyphens-none break-normal [overflow-wrap:normal] [&_*]:hyphens-none">
      <ContentHeader back={{ label: "Todos os guias", href: GUIDES_PATH }} />

      <main>
        <article className="px-4 pb-16 pt-8 md:px-6 md:pt-14">
          <div className="mx-auto max-w-3xl">
            <nav aria-label="Trilha" className="text-xs font-medium text-[#111111]/50">
              <a href="/dojo" className="hover:text-[#C1121F]">
                Dojo Manager
              </a>
              <span className="mx-1.5">/</span>
              <a href={GUIDES_PATH} className="hover:text-[#C1121F]">
                Guias
              </a>
            </nav>
            <span className="mt-5 inline-block rounded-full border border-[#C1121F]/20 bg-[#C1121F]/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#C1121F]">
              Guia para donos de academia
            </span>
            <h1 className="mt-4 text-[2rem] font-black leading-[1.1] tracking-tight sm:text-[2.6rem]">
              {guide.title}
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-[#111111]/70">{guide.lead}</p>
            <p className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#111111]/55">
              <span>
                Por <span className="font-semibold text-[#111111]/75">André Teixeira</span>,
                professor faixa preta
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {guide.readMinutes} min de
                leitura
              </span>
              <span>Atualizado em {brDate(guide.updated)}</span>
            </p>

            {mainVideo && (
              <div className="mt-8">
                <YouTubeVideo id={mainVideo.id} title={mainVideo.title} />
              </div>
            )}

            <nav aria-label="Neste guia" className="mt-10 rounded-2xl border border-black/10 p-5">
              <p className="text-sm font-bold">Neste guia</p>
              <ol className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
                {guide.sections.map((section) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`} className="text-[#111111]/65 hover:text-[#C1121F]">
                      {section.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            <div className="mt-12 space-y-12 text-[1.05rem] leading-relaxed text-[#111111]/80">
              {guide.sections.map((section) => (
                <section key={section.id} id={section.id} className="scroll-mt-24">
                  <h2 className="text-2xl font-bold tracking-tight text-[#111111] md:text-[1.75rem]">
                    {section.title}
                  </h2>
                  <div className="mt-5 space-y-5">
                    {section.blocks.map((block, index) => (
                      <Block key={index} block={block} />
                    ))}
                  </div>
                </section>
              ))}
            </div>

            <aside className="mt-14 rounded-3xl bg-[#111111] p-7 text-white md:p-9">
              <p className="text-xs font-bold uppercase tracking-wider text-[#ff4d5a]">
                No sistema
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight">
                Como o AMT Dojo Manager ajuda
              </h2>
              <div className="mt-4 space-y-3 leading-relaxed text-white/75">
                {guide.system.text.map((text) => (
                  <p key={text}>{text}</p>
                ))}
              </div>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <Button
                  asChild
                  size="lg"
                  className="min-h-12 rounded-full bg-[#C1121F] px-6 font-extrabold text-white hover:bg-[#a30f1a]"
                >
                  <a href="/dojo/planos">
                    Testar 14 dias grátis <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
                  </a>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="min-h-12 rounded-full border-white/30 bg-transparent px-6 font-bold text-white hover:bg-white hover:text-[#111111]"
                >
                  <a href={dojoWhatsappUrl()} target="_blank" rel="noreferrer">
                    <MessageCircle className="mr-1 h-4 w-4" aria-hidden="true" /> Tirar dúvidas
                  </a>
                </Button>
              </div>
              <p className="mt-5 text-sm text-white/55">
                Veja também:{" "}
                {guide.system.links.map((l, index) => (
                  <span key={l.href}>
                    {index > 0 && " · "}
                    <a
                      href={l.href}
                      className="font-semibold text-white/80 underline-offset-4 hover:underline"
                    >
                      {l.label}
                    </a>
                  </span>
                ))}
              </p>
            </aside>

            {moreVideos.length > 0 && (
              <section className="mt-14">
                <h2 className="text-2xl font-bold tracking-tight">Veja no sistema</h2>
                <div className="mt-5 grid gap-5">
                  {moreVideos.map((v) => (
                    <YouTubeVideo key={v.id} id={v.id} title={v.title} />
                  ))}
                </div>
              </section>
            )}

            <section className="mt-14">
              <h2 className="text-2xl font-bold tracking-tight">Perguntas frequentes</h2>
              <div className="mt-5 divide-y divide-black/10 rounded-3xl border border-black/10 bg-white">
                {guide.faqs.map((item) => (
                  <details key={item.q} className="group px-6 py-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left font-semibold [&::-webkit-details-marker]:hidden">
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
            </section>

            {related.length > 0 && (
              <section className="mt-14">
                <h2 className="text-2xl font-bold tracking-tight">Outros guias</h2>
                <div className="mt-5 grid gap-4 sm:grid-cols-3">
                  {related.map((g) => (
                    <a
                      key={g.slug}
                      href={guidePath(g.slug)}
                      className="group flex h-full flex-col rounded-2xl border border-black/10 p-5 transition-colors hover:border-[#C1121F]"
                    >
                      <span className="font-bold leading-snug group-hover:text-[#C1121F]">
                        {g.title}
                      </span>
                      <span className="mt-auto pt-3 text-xs text-[#111111]/50">
                        {g.readMinutes} min de leitura
                      </span>
                    </a>
                  ))}
                </div>
              </section>
            )}
          </div>
        </article>

        <FinalCTA />
      </main>
      <Footer />
    </div>
  );
}
