// Assinatura SaaS do AMT Dojo Manager pela AMT Pagamentos (núcleo próprio na Efí, 28/12/2026): só Pix Automático e
// cartão de crédito, no checkout /dojo/pagar (regras em subscription-amtpag.server.ts).
// Planos (saas-plans.ts): Início, Essencial, Profissional e Premium para contas
// novas, com 14 dias de teste. Contas anteriores aos planos ficam em `legacy` e
// continuam cobradas exatamente como antes (PLAN_AMOUNT). Valor de cada cobrança:
// `planChargeAmount` com a tabela de preços da assinatura (`price_table`: quem
// assinava antes de dez/2026 mantém o preço), o período (mensal ou anual) e, no
// Premium da tabela atual, as unidades extras. Sempre o valor do plano (sem avulso).
// Contas ainda no Mercado Pago (PIX avulso ou cartão antigo) passam para o núcleo na
// renovação; o que sobra de Mercado Pago aqui só atende essas contas.
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireDojoOwner, requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DOJO_HOST, dojoOriginFromRequest } from "@/lib/dojo-hosts";
import { resolveDojoIdentity } from "@/lib/dojo/owner-scope";
import {
  SAAS_PLANS,
  SAAS_PLAN_CODES,
  effectivePlanCode,
  extraUnits,
  isSaasPlanCode,
  normalizePriceTable,
  planChargeAmount,
  planLimits,
  type BillingPeriod,
  type SaasPlanCode,
} from "@/lib/dojo/saas-plans";

const planCodeSchema = z.enum(SAAS_PLAN_CODES);
const billingPeriodSchema = z.enum(["monthly", "annual"]);

const MP_BASE = "https://api.mercadopago.com";

/** Valor das contas `legacy` (anteriores aos planos) — não mudar. */
export const PLAN_AMOUNT = 99.9;
export const TRIAL_DAYS = 14;

/**
 * Conta ainda dentro do teste grátis. Quem escolhe a forma de pagamento durante
 * o teste continua "em teste" até o fim dele: a cobrança gerada não vira
 * "pendente" (nem no painel do dono, nem no /admin).
 */
function isInTrial(sub: { status?: string | null; trial_ends_at?: string | null }): boolean {
  if (!sub.trial_ends_at || new Date(sub.trial_ends_at).getTime() <= Date.now()) return false;
  return sub.status === "trialing" || sub.status === "pending";
}

/**
 * Valor da próxima cobrança: legacy mantém o valor antigo; plano novo usa a tabela da assinatura, o período e as
 * unidades ativas (Premium da tabela atual). Um valor avulso da AMT para o vencimento vale por cima.
 */
export function subscriptionAmount(sub: SubscriptionAmountInput, activeUnits = 0): number {
  return (
    chargeOverride(sub) ??
    (isSaasPlanCode(sub.plan_code)
      ? planChargeAmount({
          planCode: sub.plan_code,
          priceTable: sub.price_table,
          billingPeriod: sub.billing_period,
          activeUnits,
        })
      : PLAN_AMOUNT)
  );
}

/** Igual a `subscriptionAmount`, contando as unidades ativas quando o plano cobra unidade extra. */
export async function subscriptionAmountNow(sub: SubscriptionAmountInput & { owner_id: string }): Promise<number> {
  const units = needsUnitCount(sub) ? await countActiveUnits(sub.owner_id) : 0;
  return subscriptionAmount(sub, units);
}

function needsUnitCount(sub: SubscriptionAmountInput): boolean {
  return isSaasPlanCode(sub.plan_code) && extraUnits(sub.plan_code, normalizePriceTable(sub.price_table), 1_000_000) > 0;
}

async function countActiveUnits(ownerId: string): Promise<number> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { count } = await supabaseAdmin
    .from("dojo_units")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", ownerId)
    .eq("active", true);
  return count ?? 0;
}

export type SubscriptionAmountInput = {
  plan_code?: string | null;
  price_table?: string | null;
  billing_period?: string | null;
  next_due_date?: string | null;
  next_charge_amount?: number | string | null;
  next_charge_due_date?: string | null;
};

/**
 * Valor avulso definido pela AMT para UM vencimento (ex.: pró-rata na troca do dia de vencimento).
 * Vale só quando a data dele é a do vencimento atual; o pagamento desse ciclo limpa os campos
 * (applyApprovedSubscriptionPix) e as próximas cobranças voltam ao preço do plano.
 */
export function chargeOverride(sub: SubscriptionAmountInput): number | null {
  const amount = Number(sub.next_charge_amount);
  if (!sub.next_charge_due_date || !sub.next_due_date) return null;
  if (String(sub.next_charge_due_date).slice(0, 10) !== String(sub.next_due_date).slice(0, 10)) return null;
  return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : null;
}

export function subscriptionReason(planCode: string | null | undefined, period?: string | null): string {
  return isSaasPlanCode(planCode)
    ? `AMT Dojo Manager — Plano ${SAAS_PLANS[planCode].name}${period === "annual" ? " (anual)" : ""}`
    : "AMT Dojo Manager — Assinatura mensal";
}

/**
 * Plano da cobrança que está sendo iniciada. Conta legacy ignora a escolha e
 * segue no valor antigo; conta nova precisa escolher um plano, gravado pelo
 * servidor (o dono não altera plano/valor — trigger no banco).
 */
async function preparePlanForCheckout(
  sub: { id: string; owner_id: string } & SubscriptionAmountInput,
  planCode: SaasPlanCode | undefined,
  period?: BillingPeriod,
): Promise<{ amount: number; planCode: string; period: BillingPeriod }> {
  if (!isSaasPlanCode(sub.plan_code)) {
    return { amount: PLAN_AMOUNT, planCode: "legacy", period: "monthly" };
  }
  const chosen = planCode ?? sub.plan_code;
  const chosenPeriod: BillingPeriod = period ?? (sub.billing_period === "annual" ? "annual" : "monthly");
  if (chosen !== sub.plan_code) {
    // Limites do plano escolhido: não dá para ativar um plano menor que o uso atual.
    await assertUsageFits(sub.owner_id, chosen);
  }
  const same = chosen === sub.plan_code && chosenPeriod === (sub.billing_period ?? "monthly");
  // Sempre o valor do plano (decisão de 28/12/2026): o valor avulso (pró-rata) não vale na AMT Pagamentos.
  const units = await countActiveUnits(sub.owner_id);
  const price = planChargeAmount({
    planCode: chosen,
    priceTable: sub.price_table,
    billingPeriod: chosenPeriod,
    activeUnits: units,
  });
  if (!same || Number((sub as { plan_amount?: unknown }).plan_amount) !== price) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("dojo_subscriptions")
      .update({ plan_code: chosen, plan_amount: price, billing_period: chosenPeriod } as never)
      .eq("id", sub.id);
    if (error) throw new Error(error.message);
  }
  return { amount: price, planCode: chosen, period: chosenPeriod };
}

/** O uso atual (alunos ativos, unidades, logins de equipe) cabe nos limites do plano? Senão, explica o que passa. */
async function assertUsageFits(ownerId: string, planCode: SaasPlanCode): Promise<void> {
  const target = SAAS_PLANS[planCode];
  const usage = await countPlanUsage(ownerId);
  const over: string[] = [];
  if (target.limits.students !== null && usage.students > target.limits.students)
    over.push(`${usage.students} alunos ativos (limite ${target.limits.students})`);
  if (target.limits.units !== null && usage.units > target.limits.units)
    over.push(`${usage.units} unidades ativas (limite ${target.limits.units})`);
  if (target.limits.systemUsers !== null && usage.systemUsers > target.limits.systemUsers)
    over.push(`${usage.systemUsers} usuários do sistema (limite ${target.limits.systemUsers})`);
  if (over.length) {
    throw new Error(`O plano ${target.name} não comporta o uso atual: ${over.join(", ")}.`);
  }
}

/** Quantos alunos ativos, unidades ativas e logins de equipe o dojo usa hoje. */
async function countPlanUsage(ownerId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [students, units, users] = await Promise.all([
    supabaseAdmin
      .from("dojo_students")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId)
      .eq("status", "active"),
    supabaseAdmin
      .from("dojo_units")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId)
      .eq("active", true),
    supabaseAdmin
      .from("dojo_team_members")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId)
      .eq("status", "active")
      .not("user_id", "is", null),
  ]);
  return {
    students: students.count ?? 0,
    units: units.count ?? 0,
    systemUsers: users.count ?? 0,
  };
}

/**
 * Plano que vale para o dojo de quem está logado (dono ou equipe — a equipe
 * herda o plano do dono). Usado para liberar/bloquear módulos no painel.
 */
export const getMyPlan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const identity = await resolveDojoIdentity(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: sub } = await supabaseAdmin
      .from("dojo_subscriptions")
      .select("plan_code, plan_amount, status, price_table, billing_period")
      .eq("owner_id", identity.ownerId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const effective = effectivePlanCode(sub);
    const usage = identity.isOwner ? await countPlanUsage(identity.ownerId) : null;
    const row = sub as { price_table?: string | null; billing_period?: string | null } | null;
    return {
      planCode: (sub?.plan_code ?? "premium") as string,
      effective,
      status: (sub?.status ?? "trialing") as string,
      priceTable: normalizePriceTable(row?.price_table),
      billingPeriod: (row?.billing_period === "annual" ? "annual" : "monthly") as BillingPeriod,
      isLegacy: effective === "legacy",
      limits: planLimits(effective),
      usage,
      planPreview: identity.isOwner ? await canPreviewPlans(identity.ownerId) : false,
    };
  });

/**
 * Contas da AMT que apresentam o sistema aos professores: o dono escolhe no topo do painel qual plano simular
 * (menu e telas como numa conta daquele plano). Lista em `app_settings.dojo_plan_preview` = { owner_ids: [...] }.
 * Só muda a tela de quem está apresentando: assinatura, cobrança e limites do banco continuam os da conta.
 */
async function canPreviewPlans(ownerId: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", "dojo_plan_preview")
    .maybeSingle();
  const ids = (data?.value as { owner_ids?: unknown } | null)?.owner_ids;
  return Array.isArray(ids) && ids.includes(ownerId);
}

/**
 * Troca de plano de uma assinatura já paga (conta nova). Vale na hora; o valor
 * novo entra na próxima cobrança ainda não gerada (núcleo: PATCH do valor; no Pix
 * Automático o dono autoriza o valor novo pelo link, que aparece no topo do painel).
 */
export const changeMyPlan = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => z.object({ planCode: planCodeSchema }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: sub } = await context.supabase
      .from("dojo_subscriptions")
      .select("id, plan_code, status, mp_preapproval_id, subscription_type, price_table, billing_period, amtpag_assinatura_id")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!sub) throw new Error("Assinatura não encontrada.");
    if (!isSaasPlanCode(sub.plan_code)) {
      throw new Error("Sua conta tem uma condição especial e não usa os novos planos.");
    }
    if (sub.status !== "active") {
      throw new Error("Escolha o plano ao ativar a assinatura.");
    }
    if (sub.plan_code === data.planCode) {
      return { ok: true as const, planCode: data.planCode, reauthorize: false };
    }
    const row = sub as typeof sub & { price_table?: string | null; billing_period?: string | null };
    if (row.billing_period === "annual") {
      // O ano já foi pago num plano: a troca no meio do período tem diferença a acertar, feita pela equipe.
      throw new Error("No plano anual, a troca de plano é feita pela equipe AMT (acertamos a diferença do período). Fale com o suporte.");
    }

    // Downgrade só se o uso atual cabe no plano novo.
    await assertUsageFits(context.userId, data.planCode);
    // A tabela de preços da assinatura vale também na troca: cliente antigo segue com o preço antigo.
    const price = planChargeAmount({
      planCode: data.planCode,
      priceTable: row.price_table,
      billingPeriod: row.billing_period,
      activeUnits: await countActiveUnits(context.userId),
    });

    let reauthorize = false;
    const amtpagId = (sub as { amtpag_assinatura_id?: string | null }).amtpag_assinatura_id;
    if (amtpagId && sub.subscription_type === "amtpag") {
      const { updateCoreAmount } = await import("@/lib/dojo/subscription-amtpag.server");
      reauthorize = await updateCoreAmount(amtpagId, price, subscriptionReason(data.planCode, row.billing_period));
    } else if (sub.mp_preapproval_id && sub.subscription_type !== "pix") {
      await mpAmt(`/preapproval/${sub.mp_preapproval_id}`, {
        method: "PUT",
        body: JSON.stringify({
          reason: subscriptionReason(data.planCode, row.billing_period),
          auto_recurring: { transaction_amount: price, currency_id: "BRL" },
        }),
      });
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("dojo_subscriptions")
      .update({ plan_code: data.planCode, plan_amount: price } as never)
      .eq("id", sub.id);
    if (error) throw new Error(error.message);

    await context.supabase.from("dojo_account_audit").insert({
      owner_id: context.userId,
      action: "saas_plan_changed",
      meta: { from: sub.plan_code, to: data.planCode },
    });
    return { ok: true as const, planCode: data.planCode, reauthorize };
  });

async function mpAmt<T = any>(path: string, init?: RequestInit): Promise<T> {
  // Prioriza a conta comercial da AMT Fight Wear para assinaturas do sistema
  const key = process.env.STORE_MERCADOPAGO_ACCESS_TOKEN || process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!key) throw new Error("MERCADOPAGO_ACCESS_TOKEN (comercial ou pessoal) não configurada");

  // Headers base
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${key}`,
    ...(init?.headers as Record<string, string> ?? {}),
  };

  // O Mercado Pago exige X-Idempotency-Key em POST e PUT.
  // Geramos uma chave baseada no timestamp se não for fornecida.
  if ((init?.method === "POST" || init?.method === "PUT") && !headers["X-Idempotency-Key"]) {
    headers["X-Idempotency-Key"] = `amt-idemp-${Date.now()}-${Math.random().toString(36).substring(7)}`;
  }

  const res = await fetch(`${MP_BASE}${path}`, {
    ...init,
    headers,
  });
  const text = await res.text();
  const body = text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null;
  if (!res.ok) {
    const msg = (body && (body.message || body?.cause?.[0]?.description || body.error)) || `MP ${res.status}`;
    throw new Error(String(msg));
  }
  return body as T;
}

/**
 * Premium da tabela atual cobra cada unidade ativa além das incluídas: depois de criar, ativar, desativar ou apagar
 * uma unidade, o valor da assinatura acompanha (núcleo: PATCH do valor, e no Pix Automático o dono autoriza o novo;
 * cartão antigo do MP: atualiza o preapproval). No anual, a diferença entra na renovação. Nunca quebra quem chamou.
 */
export async function syncSubscriptionUnitPrice(ownerId: string): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: sub } = await supabaseAdmin
      .from("dojo_subscriptions")
      .select("id, plan_code, plan_amount, status, subscription_type, mp_preapproval_id, price_table, billing_period, amtpag_assinatura_id")
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (!sub || !needsUnitCount(sub as SubscriptionAmountInput)) return;
    const row = sub as typeof sub & SubscriptionAmountInput;
    const amount = subscriptionAmount({ ...row, next_charge_amount: null }, await countActiveUnits(ownerId));
    if (amount === Number(sub.plan_amount)) return;
    const amtpagId = (sub as { amtpag_assinatura_id?: string | null }).amtpag_assinatura_id;
    if (amtpagId && sub.subscription_type === "amtpag" && sub.status !== "cancelled") {
      const { updateCoreAmount } = await import("@/lib/dojo/subscription-amtpag.server");
      await updateCoreAmount(amtpagId, amount, subscriptionReason(sub.plan_code, sub.billing_period));
    } else if (sub.status === "active" && sub.subscription_type === "card" && sub.mp_preapproval_id) {
      await mpAmt(`/preapproval/${sub.mp_preapproval_id}`, {
        method: "PUT",
        body: JSON.stringify({ auto_recurring: { transaction_amount: amount, currency_id: "BRL" } }),
      });
    }
    await supabaseAdmin.from("dojo_subscriptions").update({ plan_amount: amount } as never).eq("id", sub.id);
  } catch (err) {
    console.error("[assinatura] valor das unidades não atualizado:", (err as Error)?.message ?? err);
  }
}

/** Retorna a assinatura atual do dono (ou null). */
export const getMySubscription = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("dojo_subscriptions")
      .select("*")
      .eq("owner_id", context.userId)
      .maybeSingle();

    // Se ainda não existe, cria com trial de 14 dias.
    if (!data) {
      const trialEnd = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();
      const { data: created } = await context.supabase
        .from("dojo_subscriptions")
        .insert({
          owner_id: context.userId,
          plan_amount: PLAN_AMOUNT,
          currency: "BRL",
          status: "trialing",
          trial_ends_at: trialEnd,
          current_period_end: null, // Garante que começa nulo até o primeiro pagamento
        } as never)
        .select("*")
        .maybeSingle();
      return created;
    }
    // Cobranças à parte em aberto (diferença de um valor avulso da AMT): aparecem na tela Assinatura e no topo.
    const { data: extras } = await context.supabase
      .from("dojo_subscription_payments")
      .select("amtpag_cobranca_id, due_date, amount, status, description")
      .eq("owner_id", context.userId)
      .eq("kind", "avulsa")
      .in("status", ["pendente", "vencida"])
      .order("due_date", { ascending: true })
      .limit(5);
    return { ...data, extra_charges: (extras ?? []) as ExtraCharge[] };
  });

export type ExtraCharge = {
  amtpag_cobranca_id: string;
  due_date: string;
  amount: number;
  status: string;
  description: string | null;
};

/** Abre o pagamento (Pix ou cartão) de uma cobrança à parte em aberto do dono. */
export const payExtraCharge = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => z.object({ id: z.string().regex(/^cob_[a-z0-9]{6,40}$/) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const srv = await import("@/lib/dojo/subscription-amtpag.server");
    try {
      const url = await srv.extraChargeCheckoutUrl(supabaseAdmin, context.userId, data.id, dojoOriginFromRequest(getRequest()));
      return { url };
    } catch (e) {
      console.error("[assinatura] cobrança à parte", (e as Error)?.message ?? e);
      throw new Error(
        e instanceof srv.ErroAmtPagamentos
          ? `Não foi possível abrir o pagamento: ${e.message}`
          : (e as Error)?.message || "Não foi possível abrir o pagamento agora.",
      );
    }
  });

/**
 * Abre o checkout da AMT Pagamentos (/dojo/pagar): assinar no plano e período escolhidos, pagar o que está em
 * aberto, autorizar um valor novo no Pix Automático ou trocar a forma. Conta já ativa no núcleo mantém plano e
 * período (troca de plano é pelo botão da tela; de período, pela equipe AMT).
 */
export const startSubscriptionCheckout = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) =>
    z.object({ planCode: planCodeSchema.optional(), period: billingPeriodSchema.optional() }).parse(i ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const srv = await import("@/lib/dojo/subscription-amtpag.server");
    if (!srv.amtpagConfigured()) throw new Error("A cobrança ainda não está configurada pela AMT. Fale com o suporte.");
    const current = await srv.loadSubscription(supabaseAdmin, context.userId);
    if (!current) throw new Error("Assinatura não inicializada");
    const locked = current.subscription_type === "amtpag" && current.status === "active";
    const checkout = await preparePlanForCheckout(
      current as never,
      locked ? undefined : data.planCode,
      locked ? undefined : data.period,
    );
    const { data: user } = await context.supabase.auth.getUser();
    const email = user.user?.email;
    if (!email) throw new Error("E-mail do dono indisponível");
    const meta = (user.user?.user_metadata ?? {}) as { full_name?: unknown; name?: unknown };
    const name = typeof meta.full_name === "string" ? meta.full_name : typeof meta.name === "string" ? meta.name : null;
    const sub = (await srv.loadSubscription(supabaseAdmin, context.userId)) ?? current;
    try {
      const url = await srv.amtpagCheckoutUrl(supabaseAdmin, sub, {
        period: checkout.period,
        amount: checkout.amount,
        description: subscriptionReason(checkout.planCode, checkout.period),
        email,
        name,
        origin: dojoOriginFromRequest(getRequest()),
      });
      return { url };
    } catch (e) {
      console.error("[assinatura] checkout", (e as Error)?.message ?? e);
      throw new Error(
        e instanceof srv.ErroAmtPagamentos
          ? `Não foi possível abrir o pagamento: ${e.message}`
          : "Não foi possível abrir o pagamento agora. Tente de novo em instantes.",
      );
    }
  });

/** Cancela a assinatura (no núcleo e, se ainda houver, no Mercado Pago) e localmente. */
export const cancelMySubscription = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .handler(async ({ context }) => {
    const { data: sub } = await context.supabase
      .from("dojo_subscriptions")
      .select("id, mp_preapproval_id, amtpag_assinatura_id")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!sub) throw new Error("Sem assinatura");
    const amtpagId = (sub as { amtpag_assinatura_id?: string | null }).amtpag_assinatura_id;
    if (amtpagId) {
      const { cancelCoreSubscription } = await import("@/lib/dojo/subscription-amtpag.server");
      await cancelCoreSubscription(amtpagId);
    }
    if (sub.mp_preapproval_id) {
      try {
        await mpAmt(`/preapproval/${sub.mp_preapproval_id}`, {
          method: "PUT",
          body: JSON.stringify({ status: "cancelled" }),
        });
      } catch (e) {
        // segue e marca localmente
        console.warn("Falha ao cancelar no MP", e);
      }
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("dojo_subscriptions")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() } as never)
      .eq("id", sub.id);
    return { ok: true };
  });

/**
 * Lista pagamentos da assinatura do Dojo Manager (mensalidades do sistema): as cobranças do núcleo
 * (dojo_subscription_payments) e, das contas antigas no cartão, as do Mercado Pago. Não confundir com
 * faturas de mensalidade dos alunos (essas ficam em `dojo_invoices`).
 */
export const listMySubscriptionPayments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: sub } = await context.supabase
      .from("dojo_subscriptions")
      .select("id, mp_preapproval_id, status, plan_amount, current_period_end, trial_ends_at, billing_period, subscription_type, next_due_date, payment_method")
      .eq("owner_id", context.userId)
      .maybeSingle();
    const row = sub as (typeof sub & { subscription_type?: string | null; next_due_date?: string | null; payment_method?: string | null }) | null;
    const { amtpagMethodLabel } = await import("@/lib/dojo/subscription-amtpag");
    const description =
      row?.billing_period === "annual" ? "Anuidade — AMT Dojo Manager" : "Mensalidade — AMT Dojo Manager";

    if (row?.subscription_type === "amtpag") {
      const { data: rows } = await context.supabase
        .from("dojo_subscription_payments")
        .select("amtpag_cobranca_id, due_date, amount, status, method, paid_amount, paid_at, kind, description")
        .eq("owner_id", context.userId)
        .order("due_date", { ascending: false })
        .limit(60);
      const statusOf: Record<string, string> = {
        paga: "approved",
        pendente: "scheduled",
        vencida: "pending",
        cancelada: "cancelled",
        estornada: "refunded",
      };
      const paid: any[] = [];
      const pending: any[] = [];
      for (const p of (rows ?? []) as any[]) {
        const extra = p.kind === "avulsa";
        const item = {
          id: String(p.amtpag_cobranca_id),
          description: extra
            ? String(p.description ?? "Cobrança à parte — AMT Dojo Manager")
            : p.kind === "site"
              ? String(p.description ?? "Site da academia — AMT Dojo Manager")
              : p.kind === "chatbot"
                ? String(p.description ?? "Chatbot da academia — AMT Dojo Manager")
                : description,
          amount: Number(p.status === "paga" ? (p.paid_amount ?? p.amount) : p.amount),
          due_date: p.due_date,
          paid_at: p.paid_at,
          method: extra && p.status !== "paga" ? "Pix ou cartão" : amtpagMethodLabel(p.method ?? row.payment_method),
          // A cobrança à parte não sai sozinha: em aberto, é o dono quem paga (botão na tela Assinatura).
          status: extra && p.status === "pendente" ? "pending" : (statusOf[String(p.status)] ?? String(p.status)),
          payment_link: extra && (p.status === "pendente" || p.status === "vencida") ? "/dojo/app/subscription" : null,
        };
        if (p.status === "paga" || p.status === "estornada") paid.push(item);
        else if (p.status !== "cancelada") pending.push(item);
      }
      return { paid, pending };
    }

    const upcoming: any[] = [];
    if (sub?.current_period_end && (sub.status === "active" || sub.status === "trialing")) {
      upcoming.push({
        id: `next-${sub.id}`,
        description:
          (sub as { billing_period?: string | null }).billing_period === "annual"
            ? "Próxima anuidade — AMT Dojo Manager"
            : "Próxima mensalidade — AMT Dojo Manager",
        amount: Number(sub.plan_amount ?? PLAN_AMOUNT),
        due_date: sub.current_period_end,
        paid_at: null,
        method: "Mercado Pago",
        status: sub.status === "trialing" ? "trial" : "scheduled",
        payment_link: null,
      });
    }

    if (!sub?.mp_preapproval_id) {
      return { paid: [] as any[], pending: upcoming };
    }

    let results: any[] = [];
    try {
      const r = await mpAmt<any>(
        `/authorized_payments/search?preapproval_id=${encodeURIComponent(sub.mp_preapproval_id)}&limit=50&sort=date_created:desc`,
      );
      results = Array.isArray(r?.results) ? r.results : [];
    } catch (e) {
      console.warn("Falha ao listar pagamentos MP", e);
    }

    const paid: any[] = [];
    const pending: any[] = [...upcoming];
    for (const p of results) {
      const status: string = String(p.status ?? p.payment_status ?? "").toLowerCase();
      const amount = Number(p.transaction_amount ?? p.summarized?.charged_amount ?? sub.plan_amount ?? PLAN_AMOUNT);
      const due = p.debit_date || p.date_created || p.last_modified;
      const paidAt = status === "approved" ? (p.payment?.date_approved || p.last_modified || due) : null;
      const row = {
        id: String(p.id ?? p.payment_id ?? `${sub.mp_preapproval_id}-${due}`),
        description: p.reason || "Mensalidade AMT Dojo Manager",
        amount,
        due_date: due,
        paid_at: paidAt,
        method: "Mercado Pago",
        status,
        payment_link: null,
      };
      if (status === "approved") paid.push(row);
      else pending.push(row);
    }
    return { paid, pending };
  });

/**
 * Cobrança PIX em aberto da assinatura (PIX recorrente): o QR Code é mostrado
 * no próprio painel. Todo mês a rotina diária gera a cobrança do ciclo, 3 dias
 * antes do vencimento; não depende de e-mail.
 */
export const getMyPixCharge = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: sub } = await supabaseAdmin
      .from("dojo_subscriptions")
      .select("id, plan_code, subscription_type, last_payment_id, current_payment_status, last_qr_code, last_copy_paste, next_due_date, plan_amount")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!sub || sub.subscription_type !== "pix" || !sub.last_payment_id || sub.current_payment_status === "approved") {
      return { state: "none" as const };
    }
    const { fetchMpPayment, applyApprovedSubscriptionPix } = await import("@/lib/dojo/subscription-pix.server");
    let payment: any = null;
    try {
      payment = await fetchMpPayment(sub.last_payment_id);
    } catch {
      return { state: "none" as const };
    }
    if (payment.status === "approved") {
      await applyApprovedSubscriptionPix(supabaseAdmin, sub.id, payment);
      return { state: "paid" as const };
    }
    const expiresAt: string | null = payment.date_of_expiration ?? null;
    const expired = expiresAt ? new Date(expiresAt).getTime() < Date.now() : false;
    if (!["pending", "in_process"].includes(String(payment.status)) || expired) {
      return { state: "expired" as const, dueDate: sub.next_due_date };
    }
    const qr = payment.point_of_interaction?.transaction_data ?? {};
    return {
      state: "open" as const,
      charge: {
        paymentId: String(payment.id),
        status: String(payment.status),
        qrCodeBase64: (qr.qr_code_base64 ?? sub.last_qr_code ?? null) as string | null,
        qrCodeCopyPaste: (qr.qr_code ?? sub.last_copy_paste ?? null) as string | null,
        amount: Number(payment.transaction_amount ?? sub.plan_amount ?? PLAN_AMOUNT),
        expiresAt,
        dueDate: sub.next_due_date as string | null,
      },
    };
  });

/** Confere um pagamento PIX da própria assinatura (a tela consulta enquanto o QR Code está aberto). */
export const syncPixPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ paymentId: z.string().min(1).max(40) }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: sub } = await context.supabase
      .from("dojo_subscriptions")
      .select("id, last_payment_id")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!sub || sub.last_payment_id !== data.paymentId) return { status: "unknown" };
    const { fetchMpPayment, applyApprovedSubscriptionPix } = await import("@/lib/dojo/subscription-pix.server");
    const payment = await fetchMpPayment(data.paymentId);
    if (payment.status === "approved") {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await applyApprovedSubscriptionPix(supabaseAdmin, sub.id, payment);
    }
    return { status: payment.status };
  });


