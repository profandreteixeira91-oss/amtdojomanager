// Assinatura do Site da academia na AMT Pagamentos (só no servidor). Separada da assinatura do sistema: linha própria
// em dojo_site_subscriptions, assinatura própria no núcleo (metadados tipo "site") e cobranças espelhadas em
// dojo_subscription_payments com kind "site". O site só fica no ar com período pago (`siteSubscriptionLive`).
// O passo a passo com o núcleo é o mesmo das outras assinaturas à parte (addon-billing.server.ts).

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
  siteAmtpagRef,
  siteChargeAmount,
  siteChargeDescription,
  type SiteBillingPeriod,
} from "@/lib/dojo/site/site-billing";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cliente admin do Supabase
type Admin = any;

export { ErroAmtPagamentos } from "@/lib/dojo/addon-billing.server";

export const SITE_BILLING: AddonBilling = {
  table: "dojo_site_subscriptions",
  tipo: "site",
  doQue: "do site",
  amount: siteChargeAmount,
  description: siteChargeDescription,
  ref: siteAmtpagRef,
  returnPath: "/dojo/app/site",
};

export type SiteSubRow = AddonSubRow & { billing_period: SiteBillingPeriod };

export async function loadSiteSubscription(admin: Admin, ownerId: string): Promise<SiteSubRow | null> {
  return loadAddonSubscription(SITE_BILLING, admin, ownerId);
}

/** Link do checkout do site (assinar, pagar o que está em aberto ou autorizar de novo). */
export async function siteCheckoutUrl(
  admin: Admin,
  ownerId: string,
  opts: { period: SiteBillingPeriod; email: string; name?: string | null; origin: string },
): Promise<string> {
  return addonCheckoutUrl(SITE_BILLING, admin, ownerId, opts);
}

/** Cancela a assinatura do site no núcleo e aqui. O site fica no ar até o fim do período já pago. */
export async function cancelSiteSubscription(admin: Admin, ownerId: string): Promise<void> {
  return cancelAddonSubscription(SITE_BILLING, admin, ownerId);
}

/** Aviso do núcleo da assinatura do site (chamado por `processAmtpagNotice`). */
export async function applySiteNotice(admin: Admin, aviso: AvisoAmtPag, meta: AmtpagMeta): Promise<boolean> {
  return applyAddonNotice(SITE_BILLING, admin, aviso, meta);
}
