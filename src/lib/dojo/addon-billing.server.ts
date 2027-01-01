// Assinaturas à parte do Dojo Manager na AMT Pagamentos (só no servidor): o Site da academia e o Chatbot da academia.
// Cada uma tem a sua linha (dojo_site_subscriptions, dojo_chatbot_subscriptions), a sua assinatura no núcleo (metadados
// `tipo`) e as cobranças espelhadas em dojo_subscription_payments com o seu `kind`. Separadas da assinatura do sistema.
// O que muda de uma para outra fica em `AddonBilling` (site-billing.server.ts, chatbot-billing.server.ts).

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

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cliente admin do Supabase
type Admin = any;

export { ErroAmtPagamentos };

export type AddonPeriod = "monthly" | "annual";

export type AddonBilling = {
  /** Tabela da assinatura (uma linha por dono). */
  table: "dojo_site_subscriptions" | "dojo_chatbot_subscriptions";
  /** `metadados.tipo` no núcleo e `kind` das cobranças em dojo_subscription_payments. */
  tipo: "site" | "chatbot";
  /** Nome para a mensagem de erro ("do site", "do chatbot"). */
  doQue: string;
  amount: (period: AddonPeriod) => number;
  description: (period: AddonPeriod) => string;
  ref: (subId: string, period: AddonPeriod, first: string, attempt: number) => string;
  /** Tela do painel para onde o checkout volta (recebe ?pagamento=ok). */
  returnPath: string;
};

const COLUMNS =
  "id, owner_id, status, billing_period, amtpag_assinatura_id, payment_method, current_period_end, next_due_date, " +
  "current_payment_status, cancelled_at";

export type AddonSubRow = {
  id: string;
  owner_id: string;
  status: string;
  billing_period: AddonPeriod;
  amtpag_assinatura_id: string | null;
  payment_method: string | null;
  current_period_end: string | null;
  next_due_date: string | null;
  current_payment_status: string | null;
  cancelled_at: string | null;
};

export async function loadAddonSubscription(
  cfg: AddonBilling,
  admin: Admin,
  ownerId: string,
): Promise<AddonSubRow | null> {
  const { data, error } = await admin.from(cfg.table).select(COLUMNS).eq("owner_id", ownerId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as AddonSubRow | null) ?? null;
}

const noonBR = (date: string) => new Date(`${date}T12:00:00-03:00`).toISOString();

/**
 * Link do checkout (assinar, pagar o que está em aberto ou autorizar de novo). Reaproveita a assinatura do núcleo
 * quando ela segue viva no mesmo período; senão cria outra (primeiro vencimento: hoje, ou o fim do período já pago)
 * e só depois cancela a anterior.
 */
export async function addonCheckoutUrl(
  cfg: AddonBilling,
  admin: Admin,
  ownerId: string,
  opts: { period: AddonPeriod; email: string; name?: string | null; origin: string },
): Promise<string> {
  let sub = await loadAddonSubscription(cfg, admin, ownerId);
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
      .from(cfg.table)
      .insert({ owner_id: ownerId, status: "pending", billing_period: opts.period } as never)
      .select(COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    sub = data as AddonSubRow;
  }

  const today = brDate(new Date());
  const paidEnd = sub.current_period_end ? brDate(sub.current_period_end) : null;
  const first = paidEnd && paidEnd > today ? paidEnd : today;
  const meta: AmtpagMeta & { tipo: AddonBilling["tipo"] } = {
    owner_id: ownerId,
    sub_id: sub.id,
    dia: Number(first.slice(8, 10)),
    tipo: cfg.tipo,
  };
  let created: { assinatura: AssinaturaAmtPag; checkout: CheckoutAmtPag | null } | null = null;
  for (let attempt = 0; attempt < 5 && !created; attempt++) {
    try {
      created = await amtPagamentos("POST", "/v1/assinaturas", {
        ref_externa: cfg.ref(sub.id, opts.period, first, attempt),
        cliente: {
          ref_externa: `dojo:${ownerId}`,
          ...(opts.name && opts.name.trim().length >= 2
            ? { nome: opts.name.trim().slice(0, 120) }
            : {}),
          email: opts.email,
        },
        descricao: cfg.description(opts.period),
        valor_centavos: toCents(cfg.amount(opts.period)),
        periodicidade,
        primeiro_vencimento: first,
        dia_vencimento: meta.dia,
        metodos: [...DOJO_AMTPAG_METHODS],
        retorno_url: `${opts.origin}${cfg.returnPath}?pagamento=ok`,
        metadados: meta,
      });
    } catch (e) {
      if (!(e instanceof ErroAmtPagamentos && e.codigo === "ref_externa_em_uso")) throw e;
    }
  }
  if (!created)
    throw new Error(`Não foi possível abrir a assinatura ${cfg.doQue}. Tente de novo em instantes.`);

  const previous = sub.amtpag_assinatura_id;
  const { error } = await admin
    .from(cfg.table)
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

/** Cancela no núcleo e aqui. Vale até o fim do período já pago. */
export async function cancelAddonSubscription(
  cfg: AddonBilling,
  admin: Admin,
  ownerId: string,
): Promise<void> {
  const sub = await loadAddonSubscription(cfg, admin, ownerId);
  if (!sub) return;
  if (sub.amtpag_assinatura_id) await cancelCoreSubscription(sub.amtpag_assinatura_id);
  const { error } = await admin
    .from(cfg.table)
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as never)
    .eq("id", sub.id);
  if (error) throw new Error(error.message);
}

async function upsertAddonPayment(
  cfg: AddonBilling,
  admin: Admin,
  ownerId: string,
  c: CobrancaAmtPag,
  fallbackDescription: string,
): Promise<void> {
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
      kind: cfg.tipo,
      description: c.descricao || fallbackDescription,
      updated_at: new Date().toISOString(),
    } as never,
    { onConflict: "amtpag_cobranca_id" },
  );
  if (error) throw new Error(error.message);
}

/**
 * Aviso do núcleo (chamado por `processAmtpagNotice`, que já conferiu a assinatura do aviso). Só vale para a
 * assinatura do núcleo gravada na linha; uma anterior, já trocada, é ignorada.
 */
export async function applyAddonNotice(
  cfg: AddonBilling,
  admin: Admin,
  aviso: AvisoAmtPag,
  meta: AmtpagMeta,
): Promise<boolean> {
  const sub = await loadAddonSubscription(cfg, admin, meta.owner_id);
  const coreId = aviso.assinatura?.id ?? aviso.cobranca?.assinatura_id ?? null;
  if (!sub || sub.id !== meta.sub_id || !coreId || sub.amtpag_assinatura_id !== coreId)
    return false;
  const core = aviso.assinatura ?? (await getCoreSubscription(coreId));
  const c = aviso.cobranca;
  if (c) await upsertAddonPayment(cfg, admin, sub.owner_id, c, cfg.description("monthly"));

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
    const { error } = await admin.from(cfg.table).update(patch as never).eq("id", sub.id);
    if (error) throw new Error(error.message);
  }
  return true;
}
