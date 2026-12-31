// Programa de indicação no servidor: liga a conta nova a quem indicou, qualifica a indicação quando a indicada paga e
// usa o mês grátis no lugar da cobrança PIX. Nada daqui pode travar cadastro, pagamento ou rotina: erro vira log.

import {
  normalizeReferralCode,
  REFERRAL_ALPHABET,
  REFERRAL_CODE_LENGTH,
} from "@/lib/dojo/referral";

type Admin = any;

/** Conta nova veio por indicação: grava antes de criar a assinatura (o banco dá o teste de 30 dias). */
export async function attachReferral(
  admin: Admin,
  referredOwnerId: string,
  rawCode: unknown,
): Promise<boolean> {
  const code = normalizeReferralCode(rawCode);
  if (!code) return false;
  try {
    const { data: owner } = await admin
      .from("dojo_referral_codes")
      .select("owner_id")
      .eq("code", code)
      .maybeSingle();
    if (owner?.owner_id) {
      if (owner.owner_id === referredOwnerId) return false;
      const { error } = await admin.from("dojo_referrals").insert({
        referrer_owner_id: owner.owner_id,
        referred_owner_id: referredOwnerId,
        code,
      });
      if (error) {
        if (error.code !== "23505") console.error("[indicação] não gravada:", error.message);
        return false;
      }
    } else if (!(await attachAmtPartner(admin, referredOwnerId, code))) {
      return false;
    }
    // Assinatura de teste já criada (conta que nasceu pelo login): o banco só estende no insert/update; reaplica.
    const { data: sub } = await admin
      .from("dojo_subscriptions")
      .select("id, status, trial_ends_at")
      .eq("owner_id", referredOwnerId)
      .maybeSingle();
    if (sub?.status === "trialing" && sub.trial_ends_at) {
      const restante = new Date(sub.trial_ends_at).getTime() - Date.now();
      if (restante > 0 && restante <= 14 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000) {
        await admin
          .from("dojo_subscriptions")
          .update({ trial_ends_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString() })
          .eq("id", sub.id);
      }
    }
    return true;
  } catch (err) {
    console.error("[indicação] erro ao ligar a conta:", (err as Error)?.message ?? err);
    return false;
  }
}

/**
 * Parceiros AMT (31/12/2026): o mesmo link ?indicacao= com o código de um parceiro ativo liga a conta nova a ele
 * (dojo_amt_partner_referrals). A comissão é calculada no Control Center (Edge Function `amt-partners`); aqui só a ligação.
 * Uma conta é de um programa só: se já veio por um dono (Indique e ganhe), não entra como parceiro.
 */
async function attachAmtPartner(admin: Admin, referredOwnerId: string, code: string): Promise<boolean> {
  const { data: affiliate } = await admin
    .from("dojo_amt_partners")
    .select("id")
    .eq("code", code)
    .eq("status", "ativo")
    .maybeSingle();
  if (!affiliate?.id) return false;
  const { data: byOwner } = await admin
    .from("dojo_referrals")
    .select("id")
    .eq("referred_owner_id", referredOwnerId)
    .maybeSingle();
  if (byOwner) return false;
  const { error } = await admin.from("dojo_amt_partner_referrals").insert({
    affiliate_id: affiliate.id,
    referred_owner_id: referredOwnerId,
    code,
  });
  if (error) {
    if (error.code !== "23505") console.error("[parceiro] indicação não gravada:", error.message);
    return false;
  }
  return true;
}

/** A dona pagou uma mensalidade de verdade: quem a indicou ganha 1 mês grátis (uma vez por indicação). */
export async function qualifyReferral(admin: Admin, ownerId: string): Promise<boolean> {
  try {
    const { data, error } = await admin.rpc("dojo_qualify_referral", { p_owner: ownerId });
    if (error) throw error;
    return Boolean(data);
  } catch (err) {
    console.error("[indicação] não qualificada:", (err as Error)?.message ?? err);
    return false;
  }
}

/** Mês grátis no lugar da cobrança PIX do ciclo. Devolve o vencimento pulado, ou null se não havia crédito. */
export async function applySubscriptionCredit(admin: Admin, subId: string): Promise<string | null> {
  try {
    const { data, error } = await admin.rpc("dojo_use_subscription_credit", { p_sub: subId });
    if (error) throw error;
    return (data as { skipped_due_date?: string } | null)?.skipped_due_date ?? null;
  } catch (err) {
    console.error("[indicação] crédito não usado:", (err as Error)?.message ?? err);
    return null;
  }
}

function randomCode(): string {
  const bytes = new Uint8Array(REFERRAL_CODE_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => REFERRAL_ALPHABET[b % REFERRAL_ALPHABET.length]).join("");
}

/** Código do dono (cria na primeira vez). */
export async function ensureReferralCode(admin: Admin, ownerId: string): Promise<string> {
  const { data: existing } = await admin
    .from("dojo_referral_codes")
    .select("code")
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (existing?.code) return existing.code as string;
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    const code = randomCode();
    const { error } = await admin.from("dojo_referral_codes").insert({ owner_id: ownerId, code });
    if (!error) return code;
    if (error.code !== "23505") throw new Error(error.message);
    const { data: raced } = await admin
      .from("dojo_referral_codes")
      .select("code")
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (raced?.code) return raced.code as string;
  }
  throw new Error("Não foi possível criar o seu código de indicação. Tente de novo.");
}
