// Assinatura do Dojo Manager pela AMT Pagamentos (núcleo próprio na Efí) — funções puras, usadas pelo servidor
// (subscription-amtpag.server.ts) e pela tela. Só Pix Automático e cartão de crédito (decisão do dono, 28/12/2026);
// o valor cobrado é sempre o do plano (planChargeAmount), sem valor avulso.

import { nextCycleDueDate } from "@/lib/dojo/due-schedule";
import type { BillingPeriod } from "@/lib/dojo/saas-plans";

/** Formas da assinatura no núcleo: ele recusa Pix comum e boleto em assinatura. */
export const DOJO_AMTPAG_METHODS = ["pix_automatico", "cartao"] as const;

/** Dias de atraso até a suspensão (a mesma tolerância do PIX de antes). */
export const AMTPAG_GRACE_DAYS = 5;

/** Antecedência, em dias, com que a conta do Mercado Pago recebe o link para passar ao núcleo. */
export const AMTPAG_MIGRATION_DAYS = 7;

export function amtpagPeriodicity(
  period: BillingPeriod | string | null | undefined,
): "mensal" | "anual" {
  return period === "annual" ? "anual" : "mensal";
}

/** Data (AAAA-MM-DD) de Brasília de um instante. */
export function brDate(value: string | Date): string {
  return new Date(value).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/**
 * Primeiro vencimento da assinatura no núcleo: quem está no teste paga no fim do teste; quem já pagou um período
 * (conta do Mercado Pago passando para o núcleo) paga quando ele acaba; o resto, hoje. Nunca no passado (o núcleo
 * recusa).
 */
export function firstDueDate(
  sub: {
    status?: string | null;
    trial_ends_at?: string | null;
    current_period_end?: string | null;
    next_due_date?: string | null;
    subscription_type?: string | null;
  },
  today: string,
): string {
  const candidates = [today];
  if (sub.trial_ends_at && brDate(sub.trial_ends_at) > today)
    candidates.push(brDate(sub.trial_ends_at));
  if (sub.status === "active" || sub.status === "authorized") {
    if (sub.subscription_type === "pix" && sub.next_due_date)
      candidates.push(sub.next_due_date.slice(0, 10));
    else if (sub.current_period_end) candidates.push(brDate(sub.current_period_end));
  }
  return candidates.sort().at(-1) as string;
}

/** Até quando um ciclo pago libera o acesso: o vencimento seguinte, no dia da assinatura (31 volta a ser 31). */
export function paidThrough(
  dueDate: string,
  period: BillingPeriod | string | null | undefined,
  day: number,
): string {
  return nextCycleDueDate(dueDate, period === "annual" ? 12 : 1, day);
}

/**
 * ref_externa da assinatura no núcleo. Muda com o período e o primeiro vencimento: assinatura cancelada lá não pode
 * ser recriada com o mesmo ref, então cada nova tentativa ganha um sufixo.
 */
export function amtpagRef(
  subId: string,
  period: BillingPeriod | string | null | undefined,
  first: string,
  attempt = 0,
) {
  return `dojo:${subId}:${amtpagPeriodicity(period)}:${first}${attempt ? `:${attempt + 1}` : ""}`;
}

/** Metadados que o núcleo devolve em cada aviso: identificam a conta no Dojo. */
export type AmtpagMeta = { owner_id: string; sub_id: string; dia: number };

export function readAmtpagMeta(m: unknown): AmtpagMeta | null {
  if (!m || typeof m !== "object") return null;
  const o = m as Record<string, unknown>;
  const dia = Number(o.dia);
  if (typeof o.owner_id !== "string" || typeof o.sub_id !== "string") return null;
  if (!Number.isInteger(dia) || dia < 1 || dia > 31) return null;
  return { owner_id: o.owner_id, sub_id: o.sub_id, dia };
}

/**
 * Cobrança à parte: o ciclo cobra sempre o valor do plano; um valor avulso maior marcado pela AMT (ex.: pró-rata da
 * troca do vencimento) vira uma cobrança avulsa da diferença. Devolve os centavos da diferença (0 = nada a cobrar).
 */
export function extraChargeCents(
  override: number | string | null | undefined,
  planAmount: number,
): number {
  if (override === null || override === undefined || override === "") return 0;
  const diff = toCents(Number(override)) - toCents(planAmount);
  return Number.isFinite(diff) && diff > 0 ? diff : 0;
}

/** ref_externa da cobrança à parte no núcleo: uma por assinatura e vencimento. */
export function amtpagExtraRef(subId: string, due: string): string {
  return `dojo-avulsa:${subId}:${due}`;
}

/** Corpo de POST /v1/cobrancas da cobrança à parte (Pix ou cartão; vencimento nunca antes de hoje). */
export function extraChargeBody(o: {
  subId: string;
  ownerId: string;
  cents: number;
  due: string;
  note: string | null;
  email: string;
  origin: string;
  today: string;
}) {
  const note = (o.note ?? "").trim();
  return {
    ref_externa: amtpagExtraRef(o.subId, o.due),
    cliente: { ref_externa: `dojo:${o.ownerId}`, email: o.email },
    descricao: `AMT Dojo Manager — cobrança à parte${note ? ` (${note})` : ""}`.slice(0, 140),
    valor_centavos: o.cents,
    vencimento: o.due < o.today ? o.today : o.due,
    metodos: ["pix", "cartao"],
    retorno_url: `${o.origin}/dojo/app/subscription?pagamento=ok`,
    metadados: {
      owner_id: o.ownerId,
      sub_id: o.subId,
      dia: Number(o.due.slice(8, 10)),
      tipo: "avulsa",
    },
  };
}

/** A cobrança do aviso é uma cobrança à parte do Dojo (não um ciclo da assinatura)? */
export function isExtraChargeMeta(m: unknown): boolean {
  return !!m && typeof m === "object" && (m as Record<string, unknown>).tipo === "avulsa";
}

/** Nome da forma de pagamento para a tela. */
export function amtpagMethodLabel(method: string | null | undefined): string {
  switch (method) {
    case "pix_automatico":
      return "Pix Automático";
    case "cartao":
      return "Cartão de crédito";
    case "credito":
      return "Mês grátis (Indique e ganhe)";
    case "pix":
      return "PIX";
    default:
      return "—";
  }
}

/** Centavos ↔ reais (o Dojo guarda reais com 2 casas; o núcleo, centavos). */
export const toCents = (reais: number) => Math.round(reais * 100);
export const toReais = (centavos: number) => Math.round(centavos) / 100;
