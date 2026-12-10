import { z } from "zod";

import { dojoCanonical } from "@/lib/dojo-hosts";

// Programa de indicação (Indique e ganhe). Regras de 10/12/2026: a academia indicada ganha 30 dias de teste em vez de
// 14; quem indicou ganha 1 mês grátis quando a indicada paga a 1ª mensalidade; sem limite de meses. O teste maior e o
// prêmio são do banco (dojo_referral_trial_bonus, dojo_qualify_referral, dojo_use_subscription_credit).

export const REFERRAL_TRIAL_DAYS = 30;
export const REFERRAL_PARAM = "indicacao";
/** Sem 0/O, 1/I/L: o código é lido em voz alta e digitado. */
export const REFERRAL_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const REFERRAL_CODE_LENGTH = 6;

export function normalizeReferralCode(value: unknown): string | null {
  const code = String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return /^[A-Z0-9]{6,12}$/.test(code) ? code : null;
}

/** Código vindo do navegador: malformado vira "sem indicação" (nunca trava o cadastro). */
export const referralCodeSchema = z
  .string()
  .max(40)
  .optional()
  .nullable()
  .transform((v) => normalizeReferralCode(v))
  .catch(null);

export function referralLink(code: string): string {
  return dojoCanonical(`/?${REFERRAL_PARAM}=${encodeURIComponent(code)}`);
}

export function referralShareText(code: string, academy?: string | null): string {
  const quem = academy
    ? `Aqui na ${academy} a gente usa o AMT Dojo Manager`
    : "Eu uso o AMT Dojo Manager";
  return (
    `${quem} para alunos, mensalidades, presença e graduações. ` +
    `Pelo meu link você testa grátis por ${REFERRAL_TRIAL_DAYS} dias, sem cartão: ${referralLink(code)}`
  );
}
