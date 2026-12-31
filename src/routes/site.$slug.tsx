import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteView, loadPublicSite, publicSiteHead } from "@/components/dojo/site/PublicSite";
import type { PublicSite } from "@/lib/dojo/site/site.functions";
import { useForceLightTheme } from "@/hooks/useForceLightTheme";

/* ------------------------------------------------------------------ */
/* Site da academia: <slug>.amtdojomanager.com.br e o domínio próprio  */
/* (o roteador mostra esta página na raiz desses endereços e           */
/* /site/$slug/$page nas outras páginas; ver site-host.ts).            */
/* ------------------------------------------------------------------ */

export const Route = createFileRoute("/site/$slug")({
  loader: ({ params }) => loadPublicSite(params.slug),
  head: ({ loaderData }) => publicSiteHead(loaderData as PublicSite | undefined),
  component: PublicSiteHome,
});

function PublicSiteHome() {
  useForceLightTheme();
  const site = Route.useLoaderData() as PublicSite;
  return <PublicSiteView site={site} />;
}
