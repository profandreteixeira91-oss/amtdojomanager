// Assinatura do Site da academia: separada da assinatura do sistema (decisão do dono, 30/12/2026), na AMT Pagamentos,
// no Pix Automático ou no cartão. R$ 49,90 por mês; no anual, 10 mensalidades por 12 meses. Funções puras.

import { AMTPAG_GRACE_DAYS, amtpagPeriodicity, brDate } from "@/lib/dojo/subscription-amtpag";

export type SiteBillingPeriod = "monthly" | "annual";

export const SITE_MONTHLY_PRICE = 49.9;
export const SITE_ANNUAL_PRICE = 499;

export function siteChargeAmount(period: SiteBillingPeriod): number {
  return period === "annual" ? SITE_ANNUAL_PRICE : SITE_MONTHLY_PRICE;
}

export function siteChargeDescription(period: SiteBillingPeriod): string {
  return period === "annual"
    ? "Site da academia (anual) — AMT Dojo Manager"
    : "Site da academia — AMT Dojo Manager";
}

/** ref_externa no núcleo: muda com o período e a data; cada nova tentativa depois de um cancelamento ganha sufixo. */
export function siteAmtpagRef(
  subId: string,
  period: SiteBillingPeriod,
  first: string,
  attempt = 0,
): string {
  return `dojo-site:${subId}:${amtpagPeriodicity(period)}:${first}${attempt ? `:${attempt + 1}` : ""}`;
}

/** Os avisos do núcleo com estes metadados são do site, não da assinatura do sistema. */
export function isSiteMeta(m: unknown): boolean {
  return !!m && typeof m === "object" && (m as Record<string, unknown>).tipo === "site";
}

export type SiteSubscriptionState = {
  status: string | null;
  current_period_end: string | null;
};

/**
 * O site fica no ar enquanto há período pago: até o fim dele e mais a tolerância de atraso da assinatura
 * (`AMTPAG_GRACE_DAYS`). Cancelada, fica até o fim do que já foi pago, sem tolerância.
 */
export function siteSubscriptionLive(
  sub: SiteSubscriptionState | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!sub?.current_period_end) return false;
  const end = new Date(sub.current_period_end).getTime();
  if (!Number.isFinite(end)) return false;
  const grace = sub.status === "cancelled" ? 0 : AMTPAG_GRACE_DAYS * 86_400_000;
  return now.getTime() <= end + grace;
}

/** Texto curto do estado da assinatura do site, para o editor. */
export function siteSubscriptionLabel(
  sub: SiteSubscriptionState | null | undefined,
  now: Date = new Date(),
): string {
  if (!sub || sub.status === "inactive") return "Sem assinatura";
  const live = siteSubscriptionLive(sub, now);
  const until = sub.current_period_end
    ? brDate(sub.current_period_end).split("-").reverse().join("/")
    : null;
  if (sub.status === "cancelled")
    return live && until ? `Cancelada, no ar até ${until}` : "Cancelada";
  if (!sub.current_period_end) return "Aguardando o primeiro pagamento";
  if (!live) return "Pagamento em atraso";
  return until ? `Ativa, paga até ${until}` : "Ativa";
}
