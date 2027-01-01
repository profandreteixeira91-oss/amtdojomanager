// Assinatura do Chatbot da academia na AMT Pagamentos (só no servidor), no mesmo molde da do site: linha própria em
// dojo_chatbot_subscriptions, assinatura própria no núcleo (metadados tipo "chatbot") e cobranças em
// dojo_subscription_payments com kind "chatbot". Regras de acesso e preço em chatbot-billing.ts.

import type { AvisoAmtPag } from "@/lib/amt-pagamentos.server";
import {
  addonCheckoutUrl,
  applyAddonNotice,
  cancelAddonSubscription,
  loadAddonSubscription,
  type AddonBilling,
  type AddonSubRow,
} from "@/lib/dojo/addon-billing.server";
import type { AmtpagMeta } from "@/lib/dojo/subscription-amtpag";
import {
  chatbotAccess,
  chatbotAmtpagRef,
  chatbotChargeAmount,
  chatbotChargeDescription,
  type ChatbotAccess,
  type ChatbotBillingPeriod,
  type SystemSubscription,
} from "@/lib/dojo/chatbot/chatbot-billing";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cliente admin do Supabase
type Admin = any;

export { ErroAmtPagamentos } from "@/lib/dojo/addon-billing.server";

export const CHATBOT_BILLING: AddonBilling = {
  table: "dojo_chatbot_subscriptions",
  tipo: "chatbot",
  doQue: "do chatbot",
  amount: chatbotChargeAmount,
  description: chatbotChargeDescription,
  ref: chatbotAmtpagRef,
  returnPath: "/dojo/app/chatbot",
};

export type ChatbotSubRow = AddonSubRow & { billing_period: ChatbotBillingPeriod };

export async function loadChatbotSubscription(admin: Admin, ownerId: string): Promise<ChatbotSubRow | null> {
  return loadAddonSubscription(CHATBOT_BILLING, admin, ownerId);
}

export async function chatbotCheckoutUrl(
  admin: Admin,
  ownerId: string,
  opts: { period: ChatbotBillingPeriod; email: string; name?: string | null; origin: string },
): Promise<string> {
  return addonCheckoutUrl(CHATBOT_BILLING, admin, ownerId, opts);
}

export async function cancelChatbotSubscription(admin: Admin, ownerId: string): Promise<void> {
  return cancelAddonSubscription(CHATBOT_BILLING, admin, ownerId);
}

export async function applyChatbotNotice(admin: Admin, aviso: AvisoAmtPag, meta: AmtpagMeta): Promise<boolean> {
  return applyAddonNotice(CHATBOT_BILLING, admin, aviso, meta);
}

export async function loadSystemSubscription(admin: Admin, ownerId: string): Promise<SystemSubscription> {
  const { data, error } = await admin
    .from("dojo_subscriptions")
    .select("plan_code, status, trial_ends_at")
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as SystemSubscription) ?? null;
}

/** Acesso do dono ao robô no WhatsApp agora (plano do sistema + assinatura do chatbot). */
export async function loadChatbotAccess(
  admin: Admin,
  ownerId: string,
): Promise<{ access: ChatbotAccess; system: SystemSubscription; addon: ChatbotSubRow | null }> {
  const [system, addon] = await Promise.all([
    loadSystemSubscription(admin, ownerId),
    loadChatbotSubscription(admin, ownerId),
  ]);
  return { access: chatbotAccess(system, addon), system, addon };
}
