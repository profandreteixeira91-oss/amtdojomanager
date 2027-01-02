// Grava as visitas das páginas públicas do Dojo Manager (dojo_funnel_visits), recebidas em /api/public/dojo/visita.
// Descarta robôs (pelo user-agent e pela falta do gesto de pessoa), domínios de fora e páginas que não são do
// funil. Não guarda IP nem user-agent: só o tipo de aparelho. O domínio de teste é gravado (para conferir a
// coleta), mas o relatório conta só os de produção.

import { DOJO_HOSTS, requestHostnames } from "@/lib/dojo-hosts";
import { cleanPath, isFunnelPath, referrerHostOf } from "@/lib/dojo/funnel";

const BOT_UA =
  /bot|crawl|spider|slurp|scrap|headless|lighthouse|pagespeed|preview|facebookexternalhit|whatsapp|telegram|discord|monitor|uptime|curl|wget|python|axios|node-fetch|undici|go-http|java\/|okhttp|postman/i;
const SESSION_RE = /^[A-Za-z0-9-]{8,64}$/;

const str = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function deviceOf(ua: string): "mobile" | "tablet" | "desktop" {
  if (/ipad|tablet|kindle|silk|playbook/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua)))
    return "tablet";
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) return "mobile";
  return "desktop";
}

/** Grava uma visita. Devolve "ok" ou o motivo de ter ignorado (vai no cabeçalho x-visita, útil para testar). */
export async function recordFunnelVisit(
  request: Request,
  payload: Record<string, unknown>,
): Promise<string> {
  const host = requestHostnames(request).find((name) => DOJO_HOSTS.includes(name));
  if (!host) return "outro-dominio";

  const ua = request.headers.get("user-agent") ?? "";
  if (!ua || BOT_UA.test(ua)) return "robo";
  // O DojoVisitTracker só manda depois de um gesto de pessoa; sem a marca é leitor de link (ou script antigo).
  if (payload.gesture !== true) return "sem-gesto";

  const sessionId = str(payload.session_id, 64);
  if (!SESSION_RE.test(sessionId)) return "sessao-invalida";

  const path = cleanPath(str(payload.path, 400));
  if (!path.startsWith("/") || !isFunnelPath(path)) return "pagina-fora";

  const entry = payload.entry === true;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("dojo_funnel_visits").insert({
    session_id: sessionId,
    host,
    path,
    entry,
    referrer_host: entry ? referrerHostOf(str(payload.referrer, 500)) || null : null,
    utm_source: entry ? str(payload.utm_source, 80) || null : null,
    utm_medium: entry ? str(payload.utm_medium, 80) || null : null,
    utm_campaign: entry ? str(payload.utm_campaign, 120) || null : null,
    device: deviceOf(ua),
  });
  if (error) {
    console.error("[dojo-funil] visita não gravada:", error.message);
    return "erro-banco";
  }
  return "ok";
}
