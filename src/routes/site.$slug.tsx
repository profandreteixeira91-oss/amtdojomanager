import { createFileRoute } from "@tanstack/react-router";
import { SiteRenderer } from "@/components/dojo/site/SiteRenderer";
import { MadeByAmt } from "@/components/common/MadeByAmt";
import { getPublicSite, type PublicSite } from "@/lib/dojo/site/site.functions";
import { googleFontsHref } from "@/lib/dojo/site/site-doc";
import { useForceLightTheme } from "@/hooks/useForceLightTheme";
import siteCss from "@/components/dojo/site/site.css?url";

/* ------------------------------------------------------------------ */
/* Site da academia: <slug>.amtdojomanager.com.br e o domínio próprio  */
/* (o roteador mostra esta página na raiz desses endereços; ver        */
/* src/lib/dojo/site/site-host.ts).                                     */
/* ------------------------------------------------------------------ */

function loadSite(key: string): Promise<PublicSite> {
  return getPublicSite({ data: { key } }).catch(() => null);
}

export const Route = createFileRoute("/site/$slug")({
  loader: ({ params }) => loadSite(params.slug),
  head: ({ loaderData }) => {
    const site = loaderData as PublicSite | undefined;
    if (!site)
      return { meta: [{ title: "Site indisponível" }, { name: "robots", content: "noindex" }] };
    const { doc, data, url } = site;
    const capa = doc.sections.find((s) => s.type === "capa" && !s.hidden);
    const image =
      (capa && capa.type === "capa" && capa.content.image?.url) || data.academy.logoUrl || null;
    const fonts = googleFontsHref(doc.theme);
    return {
      meta: [
        { title: doc.seo.title || data.academy.name },
        { name: "description", content: doc.seo.description },
        { name: "author", content: data.academy.name },
        { property: "og:site_name", content: data.academy.name },
        { property: "og:title", content: doc.seo.title || data.academy.name },
        { property: "og:description", content: doc.seo.description },
        { property: "og:url", content: url },
        ...(image
          ? [
              { property: "og:image", content: image },
              { name: "twitter:image", content: image },
            ]
          : []),
        { name: "twitter:title", content: doc.seo.title || data.academy.name },
        { name: "twitter:description", content: doc.seo.description },
        { name: "theme-color", content: doc.theme.primary },
      ],
      links: [
        // Folha do site no <head> já na primeira resposta (sem piscar sem estilo).
        { rel: "stylesheet", href: siteCss },
        { rel: "canonical", href: url },
        ...(data.academy.logoUrl
          ? [
              { rel: "icon", href: data.academy.logoUrl },
              { rel: "apple-touch-icon", href: data.academy.logoUrl },
            ]
          : []),
        ...(fonts ? [{ rel: "stylesheet", href: fonts }] : []),
      ],
    };
  },
  component: PublicSitePage,
});

function PublicSitePage() {
  useForceLightTheme();
  const site = Route.useLoaderData() as PublicSite;
  if (!site) return <SiteUnavailable />;
  return <SiteRenderer doc={site.doc} data={site.data} />;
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
