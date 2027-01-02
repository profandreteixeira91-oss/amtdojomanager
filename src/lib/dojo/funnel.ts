// Medição do funil do Dojo Manager: regras comuns ao navegador (DojoVisitTracker) e ao servidor
// (/api/public/dojo/visita e cadastro do dono). Relatório no Control Center da AMT Sistemas, pela Edge Function
// platform-overview (função platform_dojo_funnel no banco). Sem IP, sem cookie e sem identificar a pessoa.

import { z } from "zod";

import { DOJO_HOSTS } from "@/lib/dojo-hosts";
import { DOJO_PUBLIC_PAGES } from "@/lib/dojo/seo";

/** Páginas públicas que contam como visita: as do sitemap (site, planos, ferramentas, textos legais) e o cadastro.
 * A demonstração saiu do site em 02/01/2027 e não conta mais. */
const FUNNEL_EXACT = new Set<string>([...DOJO_PUBLIC_PAGES.map((page) => page.path), "/dojo/auth"]);

export function isFunnelPath(path: string): boolean {
  return FUNNEL_EXACT.has(path) || path.startsWith("/ferramentas/");
}

/** Caminho sem consulta, âncora nem barra final. */
export function cleanPath(path: string): string {
  return path
    .split(/[?#]/)[0]
    .replace(/(.)\/+$/, "$1")
    .slice(0, 300);
}

/** Host do site de origem sem "www."; vazio quando veio do próprio Dojo Manager (ou o endereço não é válido). */
export function referrerHostOf(referrer: string): string {
  try {
    const host = new URL(referrer).hostname.toLowerCase();
    if (DOJO_HOSTS.includes(host)) return "";
    return host.replace(/^www\./, "").slice(0, 200);
  } catch {
    return "";
  }
}

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value ? value : null));

/** Primeira origem guardada no navegador e enviada no cadastro do dono (dojo_signup_attribution). */
export const signupOriginSchema = z
  .object({
    utm_source: text(80),
    utm_medium: text(80),
    utm_campaign: text(120),
    referrer_host: text(200),
    landing_path: text(300),
    first_seen_at: z.string().datetime({ offset: true }).optional().nullable(),
  })
  .optional()
  .nullable()
  // Origem malformada (armazenamento do navegador corrompido) nunca pode travar o cadastro: vira "sem origem".
  .catch(null);

export type SignupOrigin = z.infer<typeof signupOriginSchema>;
