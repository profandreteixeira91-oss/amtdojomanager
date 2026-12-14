// De onde veio o contato do WhatsApp do suporte (support_wa_chats.lead_origin), para o follow-up certo e o relatório
// por origem no /admin:
//
// - meta_ad: clicou no botão de WhatsApp de um anúncio do Instagram ou do Facebook. O WhatsApp manda junto da 1ª
//   mensagem os dados do anúncio (contextInfo.externalAdReply: título, link, id do anúncio, ctwa_clid), lidos aqui
//   em qualquer lugar do evento da Evolution. Também conta "vi o anúncio" escrito pelo cliente.
// - site_chat: começou pelo chat do site (ação site_start).
// - instagram, facebook, google, site, referral: pela frase da 1ª mensagem. Os links de WhatsApp de cada canal levam
//   um texto pronto que diz de onde a pessoa veio (ex.: bio do Instagram "Olá! Vim pelo Instagram e quero conhecer o
//   AMT Dojo Manager"); quem escreve "vim pelo Instagram" por conta própria também é reconhecido.
// - direct: conversa nova sem nenhum sinal.
// A origem é gravada na 1ª mensagem de uma conversa nova; um clique novo num anúncio troca a origem (último anúncio).
// A equipe também pode marcar à mão no /admin (ex.: veio pelo direct do Instagram).

export const LEAD_ORIGINS = ["meta_ad", "instagram", "facebook", "google", "site", "site_chat", "referral", "direct"] as const;
export type LeadOrigin = (typeof LEAD_ORIGINS)[number];

export const ORIGIN_LABEL: Record<LeadOrigin, string> = {
  meta_ad: "Anúncio",
  instagram: "Instagram",
  facebook: "Facebook",
  google: "Google",
  site: "Site",
  site_chat: "Chat do site",
  referral: "Indicação",
  direct: "Direto",
};

export type OriginDetail = {
  /** Anúncio: app em que a pessoa viu o anúncio. */
  app?: "instagram" | "facebook" | null;
  ad_title?: string | null;
  ad_body?: string | null;
  source_url?: string | null;
  source_id?: string | null;
  ctwa_clid?: string | null;
  /** Página do site (chat do site). */
  page?: string | null;
  /** Marcado à mão no /admin. */
  manual?: boolean;
};

export type DetectedOrigin = { origin: LeadOrigin; detail: OriginDetail };

const fold = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const clip = (v: unknown, n = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);

/** Procura uma chave em qualquer nível do evento (a Evolution muda onde o contextInfo fica conforme o tipo). */
function findKey(node: unknown, key: string, depth = 0): any {
  if (!node || typeof node !== "object" || depth > 8) return undefined;
  const obj = node as Record<string, unknown>;
  if (key in obj && obj[key]) return obj[key];
  for (const v of Object.values(obj)) {
    const hit = findKey(v, key, depth + 1);
    if (hit) return hit;
  }
  return undefined;
}

function appOf(...values: unknown[]): "instagram" | "facebook" | null {
  const t = values.filter((v) => typeof v === "string").join(" ").toLowerCase();
  if (/instagram|ig\.me|\big\b/.test(t)) return "instagram";
  if (/facebook|fb\.me|fb\.com|\bfb\b|messenger/.test(t)) return "facebook";
  return null;
}

/** Dados do anúncio de clique para WhatsApp, quando a mensagem veio de um. */
export function adReferral(raw: unknown): OriginDetail | null {
  const ad = findKey(raw, "externalAdReply");
  const source = findKey(raw, "entryPointConversionSource") ?? findKey(raw, "conversionSource");
  const isAd = !!ad && (ad.sourceType === "ad" || ad.sourceId || ad.ctwaClid || ad.showAdAttribution);
  const fromAdSource = typeof source === "string" && /ad|ctwa/i.test(source);
  if (!isAd && !fromAdSource) return null;
  const app = findKey(raw, "entryPointConversionApp");
  return {
    app: appOf(app, ad?.sourceApp, ad?.sourceUrl, source),
    ad_title: clip(ad?.title),
    ad_body: clip(ad?.body, 300),
    source_url: clip(ad?.sourceUrl, 300),
    source_id: clip(String(ad?.sourceId ?? "")),
    ctwa_clid: clip(ad?.ctwaClid, 300),
  };
}

/** Origem pela frase da 1ª mensagem (texto pronto dos links de cada canal). */
export function originFromText(text: string | null): LeadOrigin | null {
  const t = fold(text ?? "");
  if (!t) return null;
  if (/\banuncio\b|\bpatrocinad/.test(t)) return "meta_ad";
  if (/\bindica(cao|do|da|ram|ou)\b|\bme indicaram\b/.test(t)) return "referral";
  if (/\b(instagram|insta)\b/.test(t)) return "instagram";
  if (/\b(facebook|face)\b/.test(t)) return "facebook";
  if (/\bgoogle\b/.test(t)) return "google";
  if (/\b(pelo|no|do|seu|vosso) site\b|amtsistemas\.com|amtdojomanager\.com/.test(t)) return "site";
  return null;
}

export function detectOrigin(raw: unknown, text: string | null): DetectedOrigin {
  const ad = adReferral(raw);
  if (ad) return { origin: "meta_ad", detail: ad };
  const byText = originFromText(text);
  return { origin: byText ?? "direct", detail: {} };
}

/** Texto curto da origem para o follow-up e o /admin ("Anúncio no Instagram"). */
export function originText(origin: string | null, detail: OriginDetail | null): string | null {
  if (!origin || !(origin in ORIGIN_LABEL)) return null;
  if (origin === "meta_ad") {
    const app = detail?.app === "instagram" ? " no Instagram" : detail?.app === "facebook" ? " no Facebook" : "";
    return `Anúncio${app}`;
  }
  return ORIGIN_LABEL[origin as LeadOrigin];
}

/** Link do teste com a origem (UTM), para o funil do Dojo Manager saber de onde veio quem criou a conta. */
export function trialLink(base: string, origin: string | null, medium: "assistente" | "followup"): string {
  const url = new URL(base);
  url.searchParams.set("utm_source", "whatsapp");
  url.searchParams.set("utm_medium", medium);
  url.searchParams.set("utm_campaign", origin && origin in ORIGIN_LABEL ? origin : "direct");
  return url.toString();
}
