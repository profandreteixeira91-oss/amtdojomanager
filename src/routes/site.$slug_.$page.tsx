import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteView, loadPublicSite, publicSiteHead } from "@/components/dojo/site/PublicSite";
import type { PublicSite } from "@/lib/dojo/site/site.functions";
import { useForceLightTheme } from "@/hooks/useForceLightTheme";

/* Outras páginas do site da academia: <slug>.amtdojomanager.com.br/<página> (ver site-host.ts). */

export const Route = createFileRoute("/site/$slug_/$page")({
  loader: ({ params }) => loadPublicSite(params.slug),
  head: ({ loaderData, params }) =>
    publicSiteHead(loaderData as PublicSite | undefined, params.page),
  component: PublicSitePage,
});

function PublicSitePage() {
  useForceLightTheme();
  const site = Route.useLoaderData() as PublicSite;
  const { page } = Route.useParams();
  return <PublicSiteView site={site} pageSlug={page} />;
}
