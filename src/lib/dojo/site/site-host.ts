// Endereços do Site da academia: <slug>.amtdojomanager.com.br e o domínio próprio da academia. O roteador
// (src/router.tsx, `rewrite`) mostra a página interna /site/<chave> quando a raiz de um desses endereços é aberta,
// sem mudar o endereço na barra. A chave é o slug da academia ou, no domínio próprio, o próprio domínio (um slug
// nunca tem ponto; um domínio sempre tem).

import { DOJO_HOST, isDojoHostname } from "@/lib/dojo-hosts";

export const SITE_ROUTE_PREFIX = "/site/";

/** Subdomínios que nunca viram site de academia. */
export const RESERVED_SITE_SUBDOMAINS: readonly string[] = [
  "www",
  "teste",
  "api",
  "app",
  "admin",
  "painel",
  "site",
  "sites",
  "mail",
  "email",
  "smtp",
  "suporte",
  "ajuda",
  "status",
  "cdn",
  "static",
  "assets",
  "blog",
  "docs",
  "demo",
  "demonstracao",
];

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const DOMAIN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

/** Domínios da AMT que nunca são domínio próprio de academia. */
const AMT_DOMAINS = ["amtdojomanager.com.br", "amtsistemas.com.br", "amtfightwear.com.br"];

export function normalizeHost(h: string | null | undefined): string {
  return (h ?? "").split(",")[0].trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

/** Slug do endereço <slug>.amtdojomanager.com.br; null em qualquer outro host. */
export function siteSlugFromHost(host: string): string | null {
  const h = normalizeHost(host);
  const suffix = `.${DOJO_HOST}`;
  if (!h.endsWith(suffix)) return null;
  const sub = h.slice(0, -suffix.length);
  if (!SLUG.test(sub) || RESERVED_SITE_SUBDOMAINS.includes(sub)) return null;
  return sub;
}

/** Domínio próprio de academia em potencial: um host que não é da AMT nem de desenvolvimento. */
export function isCustomSiteHost(host: string): boolean {
  const h = normalizeHost(host);
  if (!h || !DOMAIN.test(h) || isDojoHostname(h)) return false;
  if (h === "localhost" || h.endsWith(".workers.dev") || h.endsWith(".localhost")) return false;
  return !AMT_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`));
}

/** Chave do site para o host da requisição (slug ou domínio próprio); null = host normal do Dojo. */
export function siteKeyFromHost(host: string): string | null {
  const slug = siteSlugFromHost(host);
  if (slug) return slug;
  const h = normalizeHost(host);
  return isCustomSiteHost(h) ? h : null;
}

export function isDomainKey(key: string): boolean {
  return key.includes(".");
}

/** Domínio que o dono digita ("www.minhaacademia.com.br", com ou sem https://) já limpo; null se não for válido. */
export function cleanCustomDomain(input: string): string | null {
  const h = normalizeHost(input.replace(/^https?:\/\//i, "").split("/")[0]);
  if (!DOMAIN.test(h) || h.length > 253) return null;
  if (!isCustomSiteHost(h)) return null;
  return h;
}

/** Endereço público do site: o domínio próprio ativo ou o subdomínio. */
export function publicSiteUrl(slug: string, customDomain?: string | null): string {
  return customDomain ? `https://${customDomain}` : `https://${slug}.${DOJO_HOST}`;
}

/**
 * Redirecionamento de páginas (só pedidos de página, GET/HEAD com HTML; nunca arquivos nem funções do servidor):
 * - no endereço do site, só a raiz é o site: qualquer outra página vai para o mesmo caminho no domínio principal,
 *   para ninguém navegar pelo sistema do Dojo dentro do endereço da academia;
 * - no domínio principal, /site/<chave> vai para o endereço público do site (um endereço só para o Google).
 * null = segue normal.
 */
export function siteHostRedirect(
  hosts: readonly string[],
  pathname: string,
  search: string,
): string | null {
  const siteHost = hosts.find((h) => siteKeyFromHost(h));
  if (siteHost) {
    if (pathname === "/") return null;
    return `https://${DOJO_HOST}${pathname}${search}`;
  }
  if (!hosts.some((h) => h === DOJO_HOST || h === `www.${DOJO_HOST}`)) return null;
  if (!pathname.startsWith(SITE_ROUTE_PREFIX)) return null;
  let key: string;
  try {
    key = decodeURIComponent(
      pathname.slice(SITE_ROUTE_PREFIX.length).replace(/\/+$/, ""),
    ).toLowerCase();
  } catch {
    return null;
  }
  if (isDomainKey(key)) return isCustomSiteHost(key) ? `https://${key}/${search}` : null;
  return siteSlugFromHost(`${key}.${DOJO_HOST}`) ? `${publicSiteUrl(key)}/${search}` : null;
}

/** Rewrite do roteador: raiz de um endereço de site → /site/<chave>; e o caminho de volta para a barra. */
export function siteRewriteInput(url: URL): URL | undefined {
  if (url.pathname !== "/") return undefined;
  const key = siteKeyFromHost(url.hostname);
  if (!key) return undefined;
  url.pathname = `${SITE_ROUTE_PREFIX}${key}`;
  return url;
}

export function siteRewriteOutput(url: URL): URL | undefined {
  const key = siteKeyFromHost(url.hostname);
  if (!key || url.pathname !== `${SITE_ROUTE_PREFIX}${key}`) return undefined;
  url.pathname = "/";
  return url;
}
