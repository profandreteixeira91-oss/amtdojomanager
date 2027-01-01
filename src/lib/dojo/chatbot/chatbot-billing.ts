// Chatbot da academia — quem pode ligar o robô no WhatsApp e quanto custa (decisões do dono, 01/01/2027). Funções
// puras, usadas pela tela, pelo servidor e pelo webhook.
// - Premium (e as contas antigas, `legacy`): incluso.
// - Essencial e Profissional (têm o WhatsApp da academia): assinatura à parte na AMT Pagamentos, R$ 49,90 por mês ou
//   R$ 499 por ano (10 mensalidades por 12 meses), no mesmo molde da do Site da academia.
// - Início: não tem o WhatsApp da academia; precisa subir de plano.
// - Sistema bloqueado (teste vencido, assinatura expirada ou suspensa): o robô para.
// Montar o fluxo e testar no simulador é livre em todos os planos.

import { AMTPAG_GRACE_DAYS, amtpagPeriodicity, brDate } from "@/lib/dojo/subscription-amtpag";
import { effectivePlanCode, type PlanCode } from "@/lib/dojo/saas-plans";

export type ChatbotBillingPeriod = "monthly" | "annual";

export const CHATBOT_MONTHLY_PRICE = 49.9;
export const CHATBOT_ANNUAL_PRICE = 499;

export function chatbotChargeAmount(period: ChatbotBillingPeriod): number {
  return period === "annual" ? CHATBOT_ANNUAL_PRICE : CHATBOT_MONTHLY_PRICE;
}

export function chatbotChargeDescription(period: ChatbotBillingPeriod): string {
  return period === "annual"
    ? "Chatbot da academia (anual) — AMT Dojo Manager"
    : "Chatbot da academia — AMT Dojo Manager";
}

/** ref_externa no núcleo: muda com o período e a data; cada nova tentativa depois de um cancelamento ganha sufixo. */
export function chatbotAmtpagRef(
  subId: string,
  period: ChatbotBillingPeriod,
  first: string,
  attempt = 0,
): string {
  return `dojo-chatbot:${subId}:${amtpagPeriodicity(period)}:${first}${attempt ? `:${attempt + 1}` : ""}`;
}

/** Os avisos do núcleo com estes metadados são do chatbot, não da assinatura do sistema. */
export function isChatbotMeta(m: unknown): boolean {
  return !!m && typeof m === "object" && (m as Record<string, unknown>).tipo === "chatbot";
}

export type ChatbotSubscriptionState = {
  status: string | null;
  current_period_end: string | null;
};

/**
 * A assinatura libera o robô enquanto há período pago: até o fim dele e mais a tolerância de atraso
 * (`AMTPAG_GRACE_DAYS`, os mesmos 5 dias do sistema). Cancelada, vale até o fim do que já foi pago.
 */
export function chatbotSubscriptionLive(
  sub: ChatbotSubscriptionState | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!sub?.current_period_end) return false;
  const end = new Date(sub.current_period_end).getTime();
  if (!Number.isFinite(end)) return false;
  const grace = sub.status === "cancelled" ? 0 : AMTPAG_GRACE_DAYS * 86_400_000;
  return now.getTime() <= end + grace;
}

/** Texto curto do estado da assinatura do chatbot, para a tela. */
export function chatbotSubscriptionLabel(
  sub: ChatbotSubscriptionState | null | undefined,
  now: Date = new Date(),
): string {
  if (!sub || sub.status === "inactive") return "Sem assinatura";
  const live = chatbotSubscriptionLive(sub, now);
  const until = sub.current_period_end
    ? brDate(sub.current_period_end).split("-").reverse().join("/")
    : null;
  if (sub.status === "cancelled")
    return live && until ? `Cancelada, vale até ${until}` : "Cancelada";
  if (!sub.current_period_end) return "Aguardando o primeiro pagamento";
  if (!live) return "Pagamento em atraso";
  return until ? `Ativa, paga até ${until}` : "Ativa";
}

/** Linha de dojo_subscriptions que interessa aqui. */
export type SystemSubscription = {
  plan_code?: string | null;
  status?: string | null;
  trial_ends_at?: string | null;
} | null;

/** Teste vencido, assinatura expirada ou suspensa: o sistema está bloqueado (a mesma regra do aviso do painel). */
export function systemBlocked(sub: SystemSubscription, now: Date = new Date()): boolean {
  if (!sub) return false;
  if (sub.status === "expired" || sub.status === "suspended") return true;
  const trialEnd = sub.trial_ends_at ? Date.parse(sub.trial_ends_at) : NaN;
  return sub.status === "trialing" && Number.isFinite(trialEnd) && trialEnd <= now.getTime();
}

export type ChatbotAccess =
  | { liberado: true; via: "plano" | "assinatura" }
  | { liberado: false; motivo: "sistema_bloqueado" | "plano_sem_whatsapp" | "sem_assinatura" };

/** Pode ligar o robô no WhatsApp agora? */
export function chatbotAccess(
  system: SystemSubscription,
  addon: ChatbotSubscriptionState | null | undefined,
  now: Date = new Date(),
): ChatbotAccess {
  if (systemBlocked(system, now)) return { liberado: false, motivo: "sistema_bloqueado" };
  const plan: PlanCode = effectivePlanCode(system);
  if (plan === "premium" || plan === "legacy") return { liberado: true, via: "plano" };
  if (plan === "inicio") return { liberado: false, motivo: "plano_sem_whatsapp" };
  return chatbotSubscriptionLive(addon, now)
    ? { liberado: true, via: "assinatura" }
    : { liberado: false, motivo: "sem_assinatura" };
}

/** O plano do sistema já inclui o chatbot (não precisa da assinatura à parte). */
export function planIncludesChatbot(system: SystemSubscription): boolean {
  const plan = effectivePlanCode(system);
  return plan === "premium" || plan === "legacy";
}

/** O plano permite assinar o chatbot à parte (tem WhatsApp da academia e não é Premium). */
export function planCanBuyChatbot(system: SystemSubscription): boolean {
  const plan = effectivePlanCode(system);
  return plan === "essencial" || plan === "profissional";
}

export const ACCESS_TEXT: Record<Extract<ChatbotAccess, { liberado: false }>["motivo"], string> = {
  sistema_bloqueado:
    "A assinatura do sistema está bloqueada. Regularize em Assinatura AMT para o robô voltar a responder.",
  plano_sem_whatsapp:
    "O plano Início não tem o WhatsApp da academia. Suba para o Essencial ou o Profissional (com a assinatura do chatbot) ou para o Premium (chatbot incluso).",
  sem_assinatura:
    "No seu plano, o chatbot no WhatsApp é uma assinatura à parte: R$ 49,90 por mês ou R$ 499 por ano. No Premium ele já vem incluso.",
};
