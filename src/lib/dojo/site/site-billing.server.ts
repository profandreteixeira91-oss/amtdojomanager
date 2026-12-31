// Assinatura do Site da academia na AMT Pagamentos (só no servidor). Separada da assinatura do sistema: linha própria
// em dojo_site_subscriptions, assinatura própria no núcleo (metadados tipo "site") e cobranças espelhadas em
// dojo_subscription_payments com kind "site". O site só fica no ar com período pago (`siteSubscriptionLive`).

import {
  amtPagamentos,
  ErroAmtPagamentos,
  type AssinaturaAmtPag,
  type AvisoAmtPag,
  type CheckoutAmtPag,
  type CobrancaAmtPag,
} from "@/lib/amt-pagamentos.server";
import {
  cancelCoreSubscription,
  checkoutUrl,
  getCoreSubscription,
} from "@/lib/dojo/subscription-amtpag.server";
import {
  DOJO_AMTPAG_METHODS,
  amtpagPeriodicity,
  brDate,
  paidThrough,
  toCents,
  toReais,
  type AmtpagMeta,
} from "@/lib/dojo/subscription-amtpag";
import {
  siteAmtpagRef,
  siteChargeAmount,
  siteChargeDescription,
  type SiteBillingPeriod,
} from "@/lib/dojo/site/site-billing";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cliente admin do Supabase
type Admin = any;

export { ErroAmtPagamentos };

const COLUMNS =
  "id, owner_id, status, billing_period, amtpag_assinatura_id, payment_method, current_period_end, next_due_date, " +
  "current_payment_status, cancelled_at";

export type SiteSubRow = {
  id: string;
  owner_id: string;
  status: string;
  billing_period: SiteBillingPeriod;
  amtpag_assinatura_id: string | null;
  payment_method: string | null;
  current_period_end: string | null;
  next_due_date: string | null;
  current_payment_status: string | null;
  cancelled_at: string | null;
};

export async function loadSiteSubscription(
  admin: Admin,
  ownerId: string,
): Promise<SiteSubRow | null> {
  const { data, error } = await admin
    .from("dojo_site_subscriptions")
    .select(COLUMNS)
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as SiteSubRow | null) ?? null;
}

const noonBR = (date: string) => new Date(`${date}T12:00:00-03:00`).toISOString();

/**
 * Link do checkout do site (assinar, pagar o que está em aberto ou autorizar de novo). Reaproveita a assinatura do
 * núcleo quando ela segue viva no mesmo período; senão cria outra (primeiro vencimento: hoje, ou o fim do período
 * já pago) e só depois cancela a anterior.
 */
export async function siteCheckoutUrl(
  admin: Admin,
  ownerId: string,
  opts: { period: SiteBillingPeriod; email: string; name?: string | null; origin: string },
): Promise<string> {
  let sub = await loadSiteSubscription(admin, ownerId);
  const periodicidade = amtpagPeriodicity(opts.period);

  if (sub?.amtpag_assinatura_id) {
    const atual = await getCoreSubscription(sub.amtpag_assinatura_id);
    if (atual.status !== "cancelada" && atual.periodicidade === periodicidade) {
      const r = await amtPagamentos<{ checkout: CheckoutAmtPag }>(
        "POST",
        `/v1/assinaturas/${atual.id}/checkout`,
      );
      return checkoutUrl(opts.origin, r.checkout.token);
    }
  }

  if (!sub) {
    const { data, error } = await admin
      .from("dojo_site_subscriptions")
      .insert({ owner_id: ownerId, status: "pending", billing_period: opts.period } as never)
      .select(COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    sub = data as SiteSubRow;
  }

  const today = brDate(new Date());
  const paidEnd = sub.current_period_end ? brDate(sub.current_period_end) : null;
  const first = paidEnd && paidEnd > today ? paidEnd : today;
  const meta: AmtpagMeta & { tipo: "site" } = {
    owner_id: ownerId,
    sub_id: sub.id,
    dia: Number(first.slice(8, 10)),
    tipo: "site",
  };
  let created: { assinatura: AssinaturaAmtPag; checkout: CheckoutAmtPag | null } | null = null;
  for (let attempt = 0; attempt < 5 && !created; attempt++) {
    try {
      created = await amtPagamentos("POST", "/v1/assinaturas", {
        ref_externa: siteAmtpagRef(sub.id, opts.period, first, attempt),
        cliente: {
          ref_externa: `dojo:${ownerId}`,
          ...(opts.name && opts.name.trim().length >= 2
            ? { nome: opts.name.trim().slice(0, 120) }
            : {}),
          email: opts.email,
        },
        descricao: siteChargeDescription(opts.period),
        valor_centavos: toCents(siteChargeAmount(opts.period)),
        periodicidade,
        primeiro_vencimento: first,
        dia_vencimento: meta.dia,
        metodos: [...DOJO_AMTPAG_METHODS],
        retorno_url: `${opts.origin}/dojo/app/site?pagamento=ok`,
        metadados: meta,
      });
    } catch (e) {
      if (!(e instanceof ErroAmtPagamentos && e.codigo === "ref_externa_em_uso")) throw e;
    }
  }
  if (!created)
    throw new Error("Não foi possível abrir a assinatura do site. Tente de novo em instantes.");

  const previous = sub.amtpag_assinatura_id;
  const { error } = await admin
    .from("dojo_site_subscriptions")
    .update({
      amtpag_assinatura_id: created.assinatura.id,
      billing_period: opts.period,
      status: sub.status === "active" ? "active" : "pending",
      cancelled_at: null,
      updated_at: new Date().toISOString(),
    } as never)
    .eq("id", sub.id);
  if (error) throw new Error(error.message);
  if (previous && previous !== created.assinatura.id) await cancelCoreSubscription(previous);

  let token = created.checkout?.token;
  if (!token) {
    const r = await amtPagamentos<{ checkout: CheckoutAmtPag }>(
      "POST",
      `/v1/assinaturas/${created.assinatura.id}/checkout`,
    );
    token = r.checkout.token;
  }
  return checkoutUrl(opts.origin, token);
}

/** Cancela a assinatura do site no núcleo e aqui. O site fica no ar até o fim do período já pago. */
export async function cancelSiteSubscription(admin: Admin, ownerId: string): Promise<void> {
  const sub = await loadSiteSubscription(admin, ownerId);
  if (!sub) return;
  if (sub.amtpag_assinatura_id) await cancelCoreSubscription(sub.amtpag_assinatura_id);
  const { error } = await admin
    .from("dojo_site_subscriptions")
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as never)
    .eq("id", sub.id);
  if (error) throw new Error(error.message);
}

async function upsertSitePayment(admin: Admin, ownerId: string, c: CobrancaAmtPag): Promise<void> {
  const { error } = await admin.from("dojo_subscription_payments").upsert(
    {
      owner_id: ownerId,
      amtpag_cobranca_id: c.id,
      due_date: c.vencimento,
      amount: toReais(c.valor_centavos),
      status: c.status,
      method: c.metodo_pago,
      paid_amount: c.valor_pago_centavos === null ? null : toReais(c.valor_pago_centavos),
      paid_at: c.pago_em,
      kind: "site",
      description: c.descricao || "Site da academia — AMT Dojo Manager",
      updated_at: new Date().toISOString(),
    } as never,
    { onConflict: "amtpag_cobranca_id" },
  );
  if (error) throw new Error(error.message);
}

/**
 * Aviso do núcleo da assinatura do site (chamado por `processAmtpagNotice`, que já conferiu a assinatura do aviso).
 * Só vale para a assinatura do núcleo gravada na linha do site; uma anterior, já trocada, é ignorada.
 */
export async function applySiteNotice(
  admin: Admin,
  aviso: AvisoAmtPag,
  meta: AmtpagMeta,
): Promise<boolean> {
  const sub = await loadSiteSubscription(admin, meta.owner_id);
  const coreId = aviso.assinatura?.id ?? aviso.cobranca?.assinatura_id ?? null;
  if (!sub || sub.id !== meta.sub_id || !coreId || sub.amtpag_assinatura_id !== coreId)
    return false;
  const core = aviso.assinatura ?? (await getCoreSubscription(coreId));
  const c = aviso.cobranca;
  if (c) await upsertSitePayment(admin, sub.owner_id, c);

  const patch: Record<string, unknown> = {};
  if (core.status === "cancelada") {
    if (sub.status !== "cancelled") {
      patch.status = "cancelled";
      patch.cancelled_at = new Date().toISOString();
    }
  } else if (c?.status === "paga") {
    const end = paidThrough(c.vencimento, sub.billing_period, meta.dia);
    const currentEnd = sub.current_period_end ? brDate(sub.current_period_end) : null;
    if (!currentEnd || currentEnd < end) {
      patch.current_period_end = noonBR(end);
      patch.next_due_date = end;
    }
    patch.status = "active";
    patch.current_payment_status = "approved";
  } else if (core.status === "ativa" || core.status === "inadimplente") {
    if (sub.current_period_end) patch.status = "active";
    if (c && (c.status === "pendente" || c.status === "vencida")) {
      patch.next_due_date = c.vencimento;
      patch.current_payment_status =
        aviso.checkout !== null ||
        c.status === "vencida" ||
        core.status === "inadimplente" ||
        core.reautorizacao_necessaria
          ? "pending"
          : "scheduled";
    }
  }
  if (core.metodo) patch.payment_method = core.metodo;

  if (Object.keys(patch).length) {
    patch.updated_at = new Date().toISOString();
    const { error } = await admin
      .from("dojo_site_subscriptions")
      .update(patch as never)
      .eq("id", sub.id);
    if (error) throw new Error(error.message);
  }
  return true;
}
