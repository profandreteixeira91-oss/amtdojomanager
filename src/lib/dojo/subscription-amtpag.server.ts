// Assinatura do Dojo Manager pela AMT Pagamentos (núcleo próprio na Efí, repositório amt-pagamentos; contrato em
// docs/contrato.md de lá). Só no servidor.
//
// A assinatura vive no núcleo (dojo_subscriptions.amtpag_assinatura_id), que cria e cobra cada ciclo sozinho no Pix
// Automático ou no cartão salvo. O Dojo nunca marca nada como pago por conta própria: cada cobrança do núcleo vira
// uma linha em dojo_subscription_payments e muda a assinatura pelo aviso assinado (/api/public/dojo/amtpag).
// Valor sempre o do plano (planChargeAmount): troca de plano ou de unidades muda o valor no núcleo (PATCH), e no Pix
// Automático o dono autoriza o valor novo pelo link. O mês grátis do Indique e ganhe vai como crédito do núcleo (o
// ciclo nasce pago). Contas no PIX avulso do Mercado Pago passam para cá na renovação (rotina diária).
// Valor avulso da AMT maior que o plano (next_charge_amount): a diferença vira uma cobrança à parte no núcleo
// (`createExtraCharge`, kind 'avulsa'), paga pelo dono na tela Assinatura; ela não mexe no acesso.

import {
  amtPagamentos,
  amtPagamentosConfigurado,
  avisoValido,
  ErroAmtPagamentos,
  type AssinaturaAmtPag,
  type AvisoAmtPag,
  type CheckoutAmtPag,
  type CobrancaAmtPag,
} from "@/lib/amt-pagamentos.server";
import type { BillingPeriod } from "@/lib/dojo/saas-plans";
import {
  DOJO_AMTPAG_METHODS,
  extraChargeBody,
  amtpagPeriodicity,
  amtpagRef,
  brDate,
  isExtraChargeMeta,
  firstDueDate,
  paidThrough,
  readAmtpagMeta,
  toCents,
  toReais,
  type AmtpagMeta,
} from "@/lib/dojo/subscription-amtpag";

type Admin = any;

export { ErroAmtPagamentos };

export function amtpagConfigured(): boolean {
  return amtPagamentosConfigurado();
}

const SUB_COLUMNS =
  "id, owner_id, status, plan_code, plan_amount, price_table, billing_period, trial_ends_at, current_period_end, " +
  "next_due_date, subscription_type, amtpag_assinatura_id, current_payment_status, last_payment_id, mp_preapproval_id";

export type DojoSubRow = {
  id: string;
  owner_id: string;
  status: string | null;
  plan_code: string | null;
  plan_amount: number | string | null;
  price_table: string | null;
  billing_period: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
  next_due_date: string | null;
  subscription_type: string | null;
  amtpag_assinatura_id: string | null;
  current_payment_status: string | null;
  last_payment_id: string | null;
  mp_preapproval_id: string | null;
};

function todayBR(): string {
  return brDate(new Date());
}

/** Instante gravado em current_period_end para uma data: meio-dia de Brasília (o painel mostra só a data). */
function noonBR(date: string): string {
  return new Date(`${date}T12:00:00-03:00`).toISOString();
}

export async function loadSubscription(admin: Admin, ownerId: string): Promise<DojoSubRow | null> {
  const { data, error } = await admin
    .from("dojo_subscriptions")
    .select(SUB_COLUMNS)
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as DojoSubRow | null) ?? null;
}

export async function getCoreSubscription(id: string): Promise<AssinaturaAmtPag> {
  const r = await amtPagamentos<{ assinatura: AssinaturaAmtPag }>("GET", `/v1/assinaturas/${id}`);
  return r.assinatura;
}

export function checkoutUrl(origin: string, token: string): string {
  return `${origin}/dojo/pagar?t=${encodeURIComponent(token)}`;
}

/**
 * Link do checkout da assinatura (assinar, pagar o que está em aberto, autorizar um valor novo ou trocar a forma).
 * Reaproveita a assinatura do núcleo quando o período é o mesmo (valor e descrição seguem o plano); senão cria outra
 * e cancela a anterior, só depois de gravar a nova (o aviso do cancelamento não acha mais a conta).
 */
export async function amtpagCheckoutUrl(
  admin: Admin,
  sub: DojoSubRow,
  opts: {
    period: BillingPeriod;
    amount: number;
    description: string;
    email: string;
    name?: string | null;
    origin: string;
  },
): Promise<string> {
  const cents = toCents(opts.amount);
  const periodicidade = amtpagPeriodicity(opts.period);

  if (sub.amtpag_assinatura_id) {
    const atual = await getCoreSubscription(sub.amtpag_assinatura_id);
    if (atual.status !== "cancelada" && atual.periodicidade === periodicidade) {
      if (atual.valor_centavos !== cents || atual.descricao !== opts.description) {
        await amtPagamentos("PATCH", `/v1/assinaturas/${atual.id}`, {
          valor_centavos: cents,
          descricao: opts.description,
        });
      }
      const r = await amtPagamentos<{ checkout: CheckoutAmtPag }>(
        "POST",
        `/v1/assinaturas/${atual.id}/checkout`,
      );
      return checkoutUrl(opts.origin, r.checkout.token);
    }
  }

  const first = firstDueDate(sub, todayBR());
  const meta: AmtpagMeta = {
    owner_id: sub.owner_id,
    sub_id: sub.id,
    dia: Number(first.slice(8, 10)),
  };
  let created: { assinatura: AssinaturaAmtPag; checkout: CheckoutAmtPag | null } | null = null;
  for (let attempt = 0; attempt < 5 && !created; attempt++) {
    try {
      created = await amtPagamentos("POST", "/v1/assinaturas", {
        ref_externa: amtpagRef(sub.id, opts.period, first, attempt),
        cliente: {
          ref_externa: `dojo:${sub.owner_id}`,
          ...(opts.name && opts.name.trim().length >= 2
            ? { nome: opts.name.trim().slice(0, 120) }
            : {}),
          email: opts.email,
        },
        descricao: opts.description,
        valor_centavos: cents,
        periodicidade,
        primeiro_vencimento: first,
        dia_vencimento: meta.dia,
        metodos: [...DOJO_AMTPAG_METHODS],
        retorno_url: `${opts.origin}/dojo/app/subscription?pagamento=ok`,
        metadados: meta,
      });
    } catch (e) {
      // Ref de uma assinatura cancelada no núcleo: tenta o próximo sufixo.
      if (!(e instanceof ErroAmtPagamentos && e.codigo === "ref_externa_em_uso")) throw e;
    }
  }
  if (!created) throw new Error("Não foi possível abrir a assinatura. Tente de novo em instantes.");

  const previous = sub.amtpag_assinatura_id;
  const { error } = await admin
    .from("dojo_subscriptions")
    .update({ amtpag_assinatura_id: created.assinatura.id } as never)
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

/** Cancela no núcleo (e o Pix Automático na Efí). Já cancelada ou inexistente não é erro. */
export async function cancelCoreSubscription(id: string): Promise<void> {
  try {
    await amtPagamentos("POST", `/v1/assinaturas/${id}/cancelar`);
  } catch (e) {
    if (e instanceof ErroAmtPagamentos && (e.status === 404 || e.status === 409)) return;
    throw e;
  }
}

/** Valor novo do plano no núcleo (troca de plano ou de unidades). Devolve se o Pix Automático precisa de nova autorização. */
export async function updateCoreAmount(
  id: string,
  amount: number,
  description: string,
): Promise<boolean> {
  const r = await amtPagamentos<{ assinatura: AssinaturaAmtPag | null }>(
    "PATCH",
    `/v1/assinaturas/${id}`,
    {
      valor_centavos: toCents(amount),
      descricao: description,
    },
  );
  return Boolean(r.assinatura?.reautorizacao_necessaria);
}

// ---------------------------------------------------------------- cobrança à parte

/**
 * Cria no núcleo a cobrança à parte (Pix ou cartão) de `cents`, com vencimento `due` (nunca antes de hoje), e a
 * espelha. Repetir com o mesmo vencimento devolve a mesma cobrança (ref_externa). Devolve o id do núcleo.
 */
export async function createExtraCharge(
  admin: Admin,
  sub: DojoSubRow,
  opts: { cents: number; due: string; note: string | null; email: string; origin: string },
): Promise<string> {
  const r = await amtPagamentos<{ cobranca: CobrancaAmtPag }>(
    "POST",
    "/v1/cobrancas",
    extraChargeBody({ ...opts, subId: sub.id, ownerId: sub.owner_id, today: todayBR() }),
  );
  await upsertPayment(admin, sub.owner_id, r.cobranca, { description: r.cobranca.descricao });
  return r.cobranca.id;
}

/** Link de pagamento (token novo) de uma cobrança à parte do dono, ainda em aberto. */
export async function extraChargeCheckoutUrl(
  admin: Admin,
  ownerId: string,
  cobrancaId: string,
  origin: string,
): Promise<string> {
  const { data: row } = await admin
    .from("dojo_subscription_payments")
    .select("amtpag_cobranca_id, status, kind")
    .eq("owner_id", ownerId)
    .eq("amtpag_cobranca_id", cobrancaId)
    .maybeSingle();
  if (!row || row.kind !== "avulsa") throw new Error("Cobrança não encontrada.");
  if (row.status !== "pendente" && row.status !== "vencida")
    throw new Error("Esta cobrança não está em aberto.");
  const r = await amtPagamentos<{ checkout: CheckoutAmtPag }>(
    "POST",
    `/v1/cobrancas/${cobrancaId}/checkout`,
  );
  return checkoutUrl(origin, r.checkout.token);
}

// ---------------------------------------------------------------- avisos do núcleo

/** Espelha a cobrança em dojo_subscription_payments. Devolve o status anterior (null = linha nova). */
async function upsertPayment(
  admin: Admin,
  ownerId: string,
  c: CobrancaAmtPag,
  extra?: { description: string },
): Promise<string | null> {
  const { data: before } = await admin
    .from("dojo_subscription_payments")
    .select("status")
    .eq("amtpag_cobranca_id", c.id)
    .maybeSingle();
  const row = {
    owner_id: ownerId,
    amtpag_cobranca_id: c.id,
    due_date: c.vencimento,
    amount: toReais(c.valor_centavos),
    status: c.status,
    method: c.metodo_pago,
    paid_amount: c.valor_pago_centavos === null ? null : toReais(c.valor_pago_centavos),
    paid_at: c.pago_em,
    updated_at: new Date().toISOString(),
    ...(extra ? { kind: "avulsa", description: extra.description } : {}),
  };
  const { error } = await admin
    .from("dojo_subscription_payments")
    .upsert(row as never, { onConflict: "amtpag_cobranca_id" });
  if (error) throw new Error(error.message);
  return (before?.status as string | undefined) ?? null;
}

/** Ciclo pago por crédito do núcleo: soma um mês usado no crédito mais antigo enviado. */
async function consumeCredit(admin: Admin, ownerId: string, dueDate: string): Promise<void> {
  const { data: credits } = await admin
    .from("dojo_subscription_credits")
    .select("id, months, amtpag_months_used")
    .eq("owner_id", ownerId)
    .eq("status", "disponivel")
    .not("amtpag_sent_at", "is", null)
    .order("created_at", { ascending: true })
    .limit(5);
  const c = (credits ?? []).find((x: any) => Number(x.amtpag_months_used) < Number(x.months));
  if (!c) return;
  const used = Number(c.amtpag_months_used) + 1;
  await admin
    .from("dojo_subscription_credits")
    .update({
      amtpag_months_used: used,
      ...(used >= Number(c.months)
        ? { status: "usado", used_at: new Date().toISOString(), used_for_due_date: dueDate }
        : {}),
    } as never)
    .eq("id", c.id)
    .eq("amtpag_months_used", c.amtpag_months_used);
}

/** A conta passou a pagar pelo núcleo: deixa o Mercado Pago (cartão recorrente e PIX avulso). */
async function leaveMercadoPago(admin: Admin, sub: DojoSubRow): Promise<void> {
  if (sub.mp_preapproval_id) {
    const key = process.env.STORE_MERCADOPAGO_ACCESS_TOKEN || process.env.MERCADOPAGO_ACCESS_TOKEN;
    if (key) {
      try {
        const res = await fetch(
          `https://api.mercadopago.com/preapproval/${encodeURIComponent(sub.mp_preapproval_id)}`,
          {
            method: "PUT",
            headers: {
              Authorization: `Bearer ${key}`,
              "Content-Type": "application/json",
              "X-Idempotency-Key": `dojo-amtpag-${sub.id}`,
            },
            body: JSON.stringify({ status: "cancelled" }),
          },
        );
        if (!res.ok)
          console.error("[assinatura] cartão do Mercado Pago não cancelado:", res.status, sub.id);
      } catch (err) {
        console.error(
          "[assinatura] cartão do Mercado Pago não cancelado:",
          (err as Error)?.message ?? err,
        );
      }
    }
  }
}

/**
 * Aplica um aviso do núcleo. Só vale para a assinatura do núcleo gravada na conta (uma anterior, já trocada, é
 * ignorada). Pago libera até o vencimento seguinte; ciclo que cobra sozinho fica "scheduled"; ciclo que precisa do
 * dono (autorizar valor novo, Pix Automático cancelado no banco, cartão recusado, atraso) fica "pending" e aparece no
 * topo do painel; a rotina diária suspende 5 dias depois do vencimento sem pagamento.
 */
export async function processAmtpagNotice(
  data: string | null,
  signature: string | null,
  body: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!(await avisoValido(data, signature, body))) return { status: 401, body: { ok: false } };
  let aviso: AvisoAmtPag;
  try {
    aviso = JSON.parse(body) as AvisoAmtPag;
  } catch {
    return { status: 400, body: { ok: false } };
  }
  if (aviso.tipo === "cobranca.pagamento_extra") {
    // Pagaram de novo uma cobrança já paga ou cancelada: a AMT devolve pela central da AMT Pagamentos.
    console.error("[assinatura] pagamento a mais no núcleo", aviso.cobranca?.id);
  }
  const meta = readAmtpagMeta(aviso.assinatura?.metadados ?? aviso.cobranca?.metadados);
  if (!meta) return { status: 200, body: { ok: true, ignored: true } };

  // Assinatura do Site da academia: separada da assinatura do sistema (site-billing.server.ts).
  const { isSiteMeta } = await import("@/lib/dojo/site/site-billing");
  if (isSiteMeta(aviso.assinatura?.metadados ?? aviso.cobranca?.metadados)) {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { applySiteNotice } = await import("@/lib/dojo/site/site-billing.server");
      const applied = await applySiteNotice(supabaseAdmin as Admin, aviso, meta);
      return { status: 200, body: applied ? { ok: true } : { ok: true, ignored: true } };
    } catch (e) {
      console.error("[site] aviso do núcleo", aviso.id, e instanceof Error ? e.message : e);
      return { status: 500, body: { ok: false } };
    }
  }

  // Assinatura do Chatbot da academia: também separada (chatbot-billing.server.ts).
  const { isChatbotMeta } = await import("@/lib/dojo/chatbot/chatbot-billing");
  if (isChatbotMeta(aviso.assinatura?.metadados ?? aviso.cobranca?.metadados)) {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { applyChatbotNotice } = await import("@/lib/dojo/chatbot/chatbot-billing.server");
      const applied = await applyChatbotNotice(supabaseAdmin as Admin, aviso, meta);
      return { status: 200, body: applied ? { ok: true } : { ok: true, ignored: true } };
    } catch (e) {
      console.error("[chatbot] aviso do núcleo", aviso.id, e instanceof Error ? e.message : e);
      return { status: 500, body: { ok: false } };
    }
  }

  // Cobrança à parte: só espelha a linha (pagar ou não pagar não mexe no acesso nem no período).
  if (
    aviso.cobranca &&
    !aviso.cobranca.assinatura_id &&
    isExtraChargeMeta(aviso.cobranca.metadados)
  ) {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const admin = supabaseAdmin as Admin;
      const sub = await loadSubscription(admin, meta.owner_id);
      if (!sub || sub.id !== meta.sub_id) return { status: 200, body: { ok: true, ignored: true } };
      await upsertPayment(admin, sub.owner_id, aviso.cobranca, {
        description: aviso.cobranca.descricao,
      });
      return { status: 200, body: { ok: true } };
    } catch (e) {
      console.error(
        "[assinatura] aviso da cobrança à parte",
        aviso.id,
        e instanceof Error ? e.message : e,
      );
      return { status: 500, body: { ok: false } };
    }
  }

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as Admin;
    const sub = await loadSubscription(admin, meta.owner_id);
    const coreId = aviso.assinatura?.id ?? aviso.cobranca?.assinatura_id ?? null;
    if (!sub || sub.id !== meta.sub_id || !coreId || sub.amtpag_assinatura_id !== coreId) {
      return { status: 200, body: { ok: true, ignored: true } };
    }
    const core = aviso.assinatura ?? (await getCoreSubscription(coreId));
    await applyNotice(admin, sub, core, aviso.cobranca, meta, aviso.checkout !== null);
    return { status: 200, body: { ok: true } };
  } catch (e) {
    console.error("[assinatura] aviso do núcleo", aviso.id, e instanceof Error ? e.message : e);
    return { status: 500, body: { ok: false } };
  }
}

async function applyNotice(
  admin: Admin,
  sub: DojoSubRow,
  core: AssinaturaAmtPag,
  c: CobrancaAmtPag | null,
  meta: AmtpagMeta,
  needsOwner: boolean,
): Promise<void> {
  const patch: Record<string, unknown> = {};
  const paidBefore = c ? await upsertPayment(admin, sub.owner_id, c) : null;
  const newlyPaid = c?.status === "paga" && paidBefore !== "paga";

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
    patch.last_payment_id = c.id;
  } else if (core.status === "ativa" || core.status === "inadimplente") {
    // Autorizou (teste grátis ou ciclo futuro), ciclo novo gerado, ou atraso.
    patch.status = "active";
    if (c && (c.status === "pendente" || c.status === "vencida")) {
      patch.next_due_date = c.vencimento;
      patch.last_payment_id = c.id;
      patch.current_payment_status =
        needsOwner ||
        c.status === "vencida" ||
        core.status === "inadimplente" ||
        core.reautorizacao_necessaria
          ? "pending"
          : "scheduled";
    }
  }

  if (
    core.status !== "cancelada" &&
    core.status !== "aguardando" &&
    sub.subscription_type !== "amtpag"
  ) {
    // Primeira autorização ou pagamento no núcleo: a conta deixa o Mercado Pago.
    patch.subscription_type = "amtpag";
    patch.payment_method = core.metodo;
    patch.mp_preapproval_id = null;
    patch.last_qr_code = null;
    patch.last_copy_paste = null;
    await leaveMercadoPago(admin, sub);
  } else if (core.metodo) {
    patch.payment_method = core.metodo;
  }

  if (Object.keys(patch).length) {
    const { error } = await admin
      .from("dojo_subscriptions")
      .update(patch as never)
      .eq("id", sub.id);
    if (error) throw new Error(error.message);
  }

  if (newlyPaid && c) {
    if (c.metodo_pago === "credito") {
      await consumeCredit(admin, sub.owner_id, c.vencimento);
    } else if ((c.valor_pago_centavos ?? 0) > 0) {
      // Indique e ganhe: mensalidade paga de verdade → quem indicou ganha o mês grátis (uma vez por indicação).
      const { qualifyReferral } = await import("@/lib/dojo/referral.server");
      await qualifyReferral(admin, sub.owner_id);
    }
  }
  if (patch.subscription_type === "amtpag") await pushCredits(admin, sub.owner_id);
}

// ---------------------------------------------------------------- créditos (mês grátis)

/**
 * Manda ao núcleo os meses grátis ainda não enviados (um crédito por mês, ref `credito:<id>:<n>`: repetir não
 * duplica). Só no mensal: no anual o ciclo é o ano, e o mês grátis é acertado pela equipe AMT.
 */
export async function pushCredits(admin: Admin, ownerId: string): Promise<number> {
  try {
    const sub = await loadSubscription(admin, ownerId);
    if (
      !sub?.amtpag_assinatura_id ||
      sub.subscription_type !== "amtpag" ||
      sub.billing_period === "annual"
    )
      return 0;
    const { data: credits } = await admin
      .from("dojo_subscription_credits")
      .select("id, months, reason")
      .eq("owner_id", ownerId)
      .eq("status", "disponivel")
      .is("amtpag_sent_at", null)
      .limit(20);
    let sent = 0;
    for (const credit of credits ?? []) {
      for (let n = 1; n <= Number(credit.months); n++) {
        await amtPagamentos("POST", `/v1/assinaturas/${sub.amtpag_assinatura_id}/creditos`, {
          ref_externa: `credito:${credit.id}:${n}`,
          motivo: credit.reason === "cortesia" ? "Cortesia AMT" : "Indique e ganhe",
        });
      }
      await admin
        .from("dojo_subscription_credits")
        .update({ amtpag_sent_at: new Date().toISOString() } as never)
        .eq("id", credit.id)
        .is("amtpag_sent_at", null);
      sent++;
    }
    return sent;
  } catch (err) {
    console.error("[indicação] mês grátis não enviado ao núcleo:", (err as Error)?.message ?? err);
    return 0;
  }
}
