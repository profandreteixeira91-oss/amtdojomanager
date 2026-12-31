// Site da academia (Dojo Manager › Comercial › Site da academia): editor do dono e página pública.
// O dono monta e vê a prévia à vontade; publicar exige a assinatura do site em dia (site-billing.ts). O documento
// (textos, fotos, ordem, estilo) é conferido por `parseSiteDoc`; grade, planos e contatos vêm do sistema na hora.

import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireDojoOwner } from "@/integrations/supabase/auth-middleware";
import { dojoOriginFromRequest } from "@/lib/dojo-hosts";
import { parseSiteDoc, type SiteDoc } from "@/lib/dojo/site/site-doc";
import type { SiteData } from "@/lib/dojo/site/site-data";
import { siteSubscriptionLive } from "@/lib/dojo/site/site-billing";
import { cleanCustomDomain, isDomainKey, publicSiteUrl } from "@/lib/dojo/site/site-host";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cliente admin do Supabase
type Admin = any;

async function admin(): Promise<Admin> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as Admin;
}

const SITE_COLUMNS =
  "owner_id, draft, published, published_at, custom_domain, domain_status, domain_cf_id, domain_error, updated_at";

type SiteRow = {
  owner_id: string;
  draft: unknown;
  published: unknown;
  published_at: string | null;
  custom_domain: string | null;
  domain_status: "none" | "pending" | "active" | "error";
  domain_cf_id: string | null;
  domain_error: string | null;
  updated_at: string;
};

async function loadSiteRow(db: Admin, ownerId: string): Promise<SiteRow | null> {
  const { data, error } = await db
    .from("dojo_sites")
    .select(SITE_COLUMNS)
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as SiteRow | null) ?? null;
}

function validDoc(raw: unknown): SiteDoc {
  const r = parseSiteDoc(raw);
  if (!r.ok) throw new Error(`Página inválida: ${r.error}`);
  return r.doc;
}

export type SiteEditorState = {
  data: SiteData | null;
  draft: SiteDoc | null;
  publishedAt: string | null;
  isPublished: boolean;
  /** Rascunho com mudanças ainda não publicadas. */
  hasChanges: boolean;
  url: string | null;
  subdomainUrl: string | null;
  domain: {
    name: string | null;
    status: SiteRow["domain_status"];
    error: string | null;
    integration: boolean;
    cname: string;
  };
  subscription: {
    status: string;
    billingPeriod: string;
    paymentMethod: string | null;
    currentPeriodEnd: string | null;
    nextDueDate: string | null;
    paymentStatus: string | null;
    live: boolean;
  } | null;
};

/** Tudo o que o editor precisa: dados vivos da academia, rascunho, publicação, domínio e assinatura. */
export const getMySiteEditor = createServerFn({ method: "GET" })
  .middleware([requireDojoOwner])
  .handler(async ({ context }): Promise<SiteEditorState> => {
    const db = await admin();
    const { loadSiteData } = await import("@/lib/dojo/site/site-data.server");
    const { loadSiteSubscription } = await import("@/lib/dojo/site/site-billing.server");
    const { domainIntegrationReady, SITE_CNAME_TARGET } =
      await import("@/lib/dojo/site/site-domain.server");
    const [data, row, sub] = await Promise.all([
      loadSiteData(db, context.userId),
      loadSiteRow(db, context.userId),
      loadSiteSubscription(db, context.userId),
    ]);
    const draft = row ? parseSiteDoc(row.draft) : null;
    const slug = data?.academy.slug ?? null;
    const activeDomain = row?.domain_status === "active" ? row.custom_domain : null;
    return {
      data,
      draft: draft?.ok ? draft.doc : null,
      publishedAt: row?.published_at ?? null,
      isPublished: !!row?.published,
      hasChanges: !!row && JSON.stringify(row.draft) !== JSON.stringify(row.published),
      url: slug ? publicSiteUrl(slug, activeDomain) : null,
      subdomainUrl: slug ? publicSiteUrl(slug) : null,
      domain: {
        name: row?.custom_domain ?? null,
        status: row?.domain_status ?? "none",
        error: row?.domain_error ?? null,
        integration: domainIntegrationReady(),
        cname: SITE_CNAME_TARGET,
      },
      subscription: sub
        ? {
            status: sub.status,
            billingPeriod: sub.billing_period,
            paymentMethod: sub.payment_method,
            currentPeriodEnd: sub.current_period_end,
            nextDueDate: sub.next_due_date,
            paymentStatus: sub.current_payment_status,
            live: siteSubscriptionLive(sub),
          }
        : null,
    };
  });

const docInput = z.object({ doc: z.unknown() });

/** Salva o rascunho (o site no ar só muda ao publicar). */
export const saveSiteDraft = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => docInput.parse(i))
  .handler(async ({ data, context }) => {
    const doc = validDoc(data.doc);
    const db = await admin();
    const now = new Date().toISOString();
    const { error } = await db
      .from("dojo_sites")
      .upsert({ owner_id: context.userId, draft: doc, updated_at: now } as never, {
        onConflict: "owner_id",
      });
    if (error) throw new Error(error.message);
    return { ok: true, savedAt: now };
  });

/** Publica o rascunho. Exige a assinatura do site em dia. */
export const publishSite = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => docInput.parse(i))
  .handler(async ({ data, context }) => {
    const doc = validDoc(data.doc);
    const db = await admin();
    const { loadSiteSubscription } = await import("@/lib/dojo/site/site-billing.server");
    const { loadSiteData } = await import("@/lib/dojo/site/site-data.server");
    const sub = await loadSiteSubscription(db, context.userId);
    if (!siteSubscriptionLive(sub)) {
      throw new Error(
        "Para publicar, ative a assinatura do site (R$ 49,90/mês). A prévia continua liberada.",
      );
    }
    const siteData = await loadSiteData(db, context.userId);
    if (!siteData)
      throw new Error(
        "Defina o endereço da academia em Minha conta › Dados da academia antes de publicar.",
      );
    const now = new Date().toISOString();
    const { error } = await db.from("dojo_sites").upsert(
      {
        owner_id: context.userId,
        draft: doc,
        published: doc,
        published_at: now,
        updated_at: now,
      } as never,
      { onConflict: "owner_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true, publishedAt: now };
  });

/** Tira o site do ar (o rascunho fica). */
export const unpublishSite = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .handler(async ({ context }) => {
    const db = await admin();
    const { error } = await db
      .from("dojo_sites")
      .update({
        published: null,
        published_at: null,
        updated_at: new Date().toISOString(),
      } as never)
      .eq("owner_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Abre o checkout da assinatura do site (Pix Automático ou cartão) na AMT Pagamentos. */
export const startSiteCheckout = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => z.object({ period: z.enum(["monthly", "annual"]) }).parse(i))
  .handler(async ({ data, context }) => {
    const { amtpagConfigured } = await import("@/lib/dojo/subscription-amtpag.server");
    if (!amtpagConfigured())
      throw new Error("A cobrança ainda não está configurada pela AMT. Fale com o suporte.");
    const { data: user } = await context.supabase.auth.getUser();
    const email = user.user?.email;
    if (!email) throw new Error("E-mail do dono indisponível");
    const meta = (user.user?.user_metadata ?? {}) as { full_name?: unknown; name?: unknown };
    const name =
      typeof meta.full_name === "string"
        ? meta.full_name
        : typeof meta.name === "string"
          ? meta.name
          : null;
    const srv = await import("@/lib/dojo/site/site-billing.server");
    try {
      const url = await srv.siteCheckoutUrl(await admin(), context.userId, {
        period: data.period,
        email,
        name,
        origin: dojoOriginFromRequest(getRequest()),
      });
      return { url };
    } catch (e) {
      console.error("[site] checkout", (e as Error)?.message ?? e);
      throw new Error(
        e instanceof srv.ErroAmtPagamentos
          ? `Não foi possível abrir o pagamento: ${e.message}`
          : "Não foi possível abrir o pagamento agora. Tente de novo em instantes.",
      );
    }
  });

/** Cancela a assinatura do site. O site fica no ar até o fim do período já pago. */
export const cancelSiteSubscription = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .handler(async ({ context }) => {
    const srv = await import("@/lib/dojo/site/site-billing.server");
    await srv.cancelSiteSubscription(await admin(), context.userId);
    return { ok: true };
  });

/** Liga (ou troca) o domínio próprio. A Cloudflare só ativa depois que o CNAME do dono aponta para nós. */
export const setSiteDomain = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => z.object({ domain: z.string().trim().max(260).nullable() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const dom = await import("@/lib/dojo/site/site-domain.server");
    const row = await loadSiteRow(db, context.userId);
    if (!row) throw new Error("Salve o site antes de ligar o domínio.");
    const now = new Date().toISOString();

    if (!data.domain) {
      await dom.removeDomain(row.domain_cf_id);
      const { error } = await db
        .from("dojo_sites")
        .update({
          custom_domain: null,
          domain_status: "none",
          domain_cf_id: null,
          domain_error: null,
          updated_at: now,
        } as never)
        .eq("owner_id", context.userId);
      if (error) throw new Error(error.message);
      return { status: "none" as const };
    }

    const domain = cleanCustomDomain(data.domain);
    if (!domain) throw new Error("Domínio inválido. Use, por exemplo, www.suaacademia.com.br.");
    const { data: taken } = await db
      .from("dojo_sites")
      .select("owner_id")
      .eq("custom_domain", domain)
      .neq("owner_id", context.userId)
      .maybeSingle();
    if (taken) throw new Error("Este domínio já está ligado a outra academia.");

    const sub = await (
      await import("@/lib/dojo/site/site-billing.server")
    ).loadSiteSubscription(db, context.userId);
    if (!siteSubscriptionLive(sub))
      throw new Error(
        "O domínio próprio faz parte da assinatura do site. Ative a assinatura primeiro.",
      );

    if (row.custom_domain && row.custom_domain !== domain) await dom.removeDomain(row.domain_cf_id);
    const state = await dom.registerDomain(domain);
    const { error } = await db
      .from("dojo_sites")
      .update({
        custom_domain: domain,
        domain_status: state.status,
        domain_cf_id: state.cfId,
        domain_error: state.error,
        updated_at: now,
      } as never)
      .eq("owner_id", context.userId);
    if (error) throw new Error(error.message);
    return { status: state.status };
  });

/** Confere de novo na Cloudflare se o domínio já está ativo. */
export const refreshSiteDomain = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .handler(async ({ context }) => {
    const db = await admin();
    const row = await loadSiteRow(db, context.userId);
    if (!row?.custom_domain) return { status: "none" as const };
    const dom = await import("@/lib/dojo/site/site-domain.server");
    const state = await dom.checkDomain(row.custom_domain, row.domain_cf_id);
    const { error } = await db
      .from("dojo_sites")
      .update({
        domain_status: state.status,
        domain_cf_id: state.cfId,
        domain_error: state.error,
        updated_at: new Date().toISOString(),
      } as never)
      .eq("owner_id", context.userId);
    if (error) throw new Error(error.message);
    return { status: state.status, error: state.error };
  });

export type PublicSite = { doc: SiteDoc; data: SiteData; url: string } | null;

const keySchema = z.object({
  key: z
    .string()
    .trim()
    .toLowerCase()
    .max(253)
    .regex(/^[a-z0-9.-]+$/),
});

/**
 * Página pública: pelo slug (<slug>.amtdojomanager.com.br) ou pelo domínio próprio ativo. Só aparece publicada e
 * com a assinatura do site em dia; senão devolve null (a rota mostra "site indisponível").
 */
export const getPublicSite = createServerFn({ method: "GET" })
  .validator((i: unknown) => keySchema.parse(i))
  .handler(async ({ data }): Promise<PublicSite> => {
    const db = await admin();
    const { loadSiteData, ownerByDomain, ownerBySlug } =
      await import("@/lib/dojo/site/site-data.server");
    const { loadSiteSubscription } = await import("@/lib/dojo/site/site-billing.server");
    const ownerId = isDomainKey(data.key)
      ? await ownerByDomain(db, data.key)
      : await ownerBySlug(db, data.key);
    if (!ownerId) return null;
    const [row, sub] = await Promise.all([
      loadSiteRow(db, ownerId),
      loadSiteSubscription(db, ownerId),
    ]);
    if (!row?.published || !siteSubscriptionLive(sub)) return null;
    const parsed = parseSiteDoc(row.published);
    if (!parsed.ok) return null;
    const siteData = await loadSiteData(db, ownerId);
    if (!siteData) return null;
    const domain = row.domain_status === "active" ? row.custom_domain : null;
    return { doc: parsed.doc, data: siteData, url: publicSiteUrl(siteData.academy.slug, domain) };
  });
