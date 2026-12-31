// Página pública do site da academia (rotas /site/$slug e /site/$slug/$page, que o roteador mostra na raiz e nas
// páginas de <slug>.amtdojomanager.com.br e do domínio próprio): cabeçalho para o Google e a página escolhida.

import { SiteRenderer } from "@/components/dojo/site/SiteRenderer";
import { MadeByAmt } from "@/components/common/MadeByAmt";
import { getPublicSite, type PublicSite } from "@/lib/dojo/site/site.functions";
import { findPageBySlug, googleFontsHref, pagePath, type SitePage } from "@/lib/dojo/site/site-doc";
import siteCss from "@/components/dojo/site/site.css?url";

/** Carrega o site publicado pela chave (slug ou domínio próprio); null se não estiver no ar. */
export function loadPublicSite(key: string): Promise<PublicSite> {
  return getPublicSite({ data: { key } }).catch(() => null);
}

function pageOf(site: NonNullable<PublicSite>, pageSlug: string | undefined): SitePage | null {
  return pageSlug ? findPageBySlug(site.doc, pageSlug) : site.doc.pages[0]!;
}

/** Título, descrição, imagem e endereço canônico da página para o Google e as redes sociais. */
export function publicSiteHead(site: PublicSite | undefined, pageSlug?: string) {
  if (!site)
    return { meta: [{ title: "Site indisponível" }, { name: "robots", content: "noindex" }] };
  const { doc, data, url } = site;
  const page = pageOf(site, pageSlug);
  const fonts = googleFontsHref(doc.theme);
  const baseLinks = [
    // Folha do site no <head> já na primeira resposta (sem piscar sem estilo).
    { rel: "stylesheet", href: siteCss },
    ...(data.academy.logoUrl
      ? [
          { rel: "icon", href: data.academy.logoUrl },
          { rel: "apple-touch-icon", href: data.academy.logoUrl },
        ]
      : []),
    ...(fonts ? [{ rel: "stylesheet", href: fonts }] : []),
  ];
  if (!page) {
    return {
      meta: [
        { title: `Página não encontrada · ${data.academy.name}` },
        { name: "robots", content: "noindex" },
      ],
      links: baseLinks,
    };
  }
  const isHome = page.id === doc.pages[0]!.id;
  const title =
    page.seo?.title ||
    (isHome ? doc.seo.title || data.academy.name : `${page.title} · ${data.academy.name}`);
  const description = page.seo?.description || doc.seo.description;
  const capaOf = (p: SitePage) => {
    const c = p.sections.find((s) => s.type === "capa" && !s.hidden);
    return c && c.type === "capa" ? (c.content.image?.url ?? null) : null;
  };
  const image = capaOf(page) || capaOf(doc.pages[0]!) || data.academy.logoUrl || null;
  const canonical = isHome ? url : `${url}${pagePath(page)}`;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "author", content: data.academy.name },
      { property: "og:site_name", content: data.academy.name },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: canonical },
      ...(image
        ? [
            { property: "og:image", content: image },
            { name: "twitter:image", content: image },
          ]
        : []),
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "theme-color", content: doc.theme.primary },
    ],
    links: [...baseLinks, { rel: "canonical", href: canonical }],
  };
}

export function PublicSiteView({ site, pageSlug }: { site: PublicSite; pageSlug?: string }) {
  if (!site) return <SiteUnavailable />;
  const page = pageOf(site, pageSlug);
  return <SiteRenderer doc={site.doc} data={site.data} page={page ?? undefined} notFound={!page} />;
}

function SiteUnavailable() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-white px-6 text-center text-neutral-900">
      <div className="max-w-md space-y-2">
        <h1 className="text-2xl font-bold">Site indisponível</h1>
        <p className="text-sm text-neutral-600">
          Esta página ainda não foi publicada ou está fora do ar no momento. Se você é o responsável
          pela academia, entre no painel do AMT Dojo Manager em Comercial › Site da academia.
        </p>
      </div>
      <MadeByAmt source="dojo-site-academia" tone="light" />
    </div>
  );
}
