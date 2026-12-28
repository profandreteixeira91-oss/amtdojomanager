import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CreditCard, CheckCircle2, XCircle, Clock, Zap, QrCode, AlertCircle, RefreshCw, Loader2 } from "lucide-react";
import { DojoPageHero } from "@/components/dojo/DojoPageHero";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  startSubscriptionCheckout,
  getMySubscription,
  cancelMySubscription,
  changeMyPlan,
  getMyPlan,
  getMyPixCharge,
  payExtraCharge,
  PLAN_AMOUNT,
  type ExtraCharge,
} from "@/lib/dojo/subscription.functions";
import { amtpagMethodLabel } from "@/lib/dojo/subscription-amtpag";
import {
  ANNUAL_PAID_MONTHS,
  SAAS_PLANS,
  SAAS_PLAN_ORDER,
  extraUnits,
  formatBRL,
  isSaasPlanCode,
  normalizePriceTable,
  planChargeAmount,
  planMonthlyPrice,
  type BillingPeriod,
  type SaasPlanCode,
} from "@/lib/dojo/saas-plans";
import { PixChargeView } from "@/components/dojo/NativePixCheckout";

export const Route = createFileRoute("/dojo/app/subscription")({
  head: () => ({ meta: [{ title: "Assinatura — AMT Dojo Manager" }] }),
  component: SubscriptionPage,
});

const statusLabel: Record<string, { label: string; className: string; Icon: any }> = {
  trialing: { label: "Período de teste", className: "bg-blue-100 text-blue-800", Icon: Clock },
  pending: { label: "Aguardando pagamento", className: "bg-amber-100 text-amber-800", Icon: Clock },
  active: { label: "Ativa", className: "bg-emerald-100 text-emerald-800", Icon: CheckCircle2 },
  paused: { label: "Pausada", className: "bg-neutral-100 text-neutral-700", Icon: Clock },
  suspended: { label: "Suspensa", className: "bg-red-100 text-red-800", Icon: AlertCircle },
  cancelled: { label: "Cancelada", className: "bg-red-100 text-red-800", Icon: XCircle },
};

function SubscriptionPage() {
  const qc = useQueryClient();
  const get = useServerFn(getMySubscription);
  const cancel = useServerFn(cancelMySubscription);

  // Volta do checkout (?pagamento=ok): o aviso do núcleo chega em segundos; a tela confere por 1 minuto.
  const [returning, setReturning] = useState(false);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("pagamento") !== "ok") return;
    setReturning(true);
    const stop = setTimeout(() => setReturning(false), 60_000);
    return () => clearTimeout(stop);
  }, []);
  const { data: sub, isLoading } = useQuery({
    queryKey: ["dojo", "subscription"],
    queryFn: () => get({}),
    refetchInterval: returning ? 4000 : false,
  });
  useEffect(() => {
    if (returning) qc.invalidateQueries({ queryKey: ["dojo", "my-subscription"] });
  }, [returning, sub?.status, sub?.current_payment_status, qc]);
  const [busy, setBusy] = useState(false);
  const startCheckout = useServerFn(startSubscriptionCheckout);

  /** Abre o checkout da AMT Pagamentos (Pix Automático ou cartão). */
  async function goToCheckout(input: { planCode?: SaasPlanCode; period?: BillingPeriod }) {
    setBusy(true);
    try {
      const { url } = await startCheckout({ data: input });
      window.location.href = url;
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível abrir o pagamento");
      setBusy(false);
    }
  }

  // PIX recorrente: cobrança do mês gerada pelo sistema, mostrada aqui na tela.
  const getPixCharge = useServerFn(getMyPixCharge);
  const { data: pixCharge } = useQuery({
    queryKey: ["dojo", "pix-charge"],
    queryFn: () => getPixCharge(),
    enabled: sub?.subscription_type === "pix",
  });
  const refreshAfterPayment = () => {
    qc.invalidateQueries({ queryKey: ["dojo", "subscription"] });
    qc.invalidateQueries({ queryKey: ["dojo", "pix-charge"] });
    qc.invalidateQueries({ queryKey: ["dojo", "my-subscription"] });
  };

  const status = sub?.status ?? "pending";
  const s = statusLabel[status] ?? statusLabel.pending;

  // Contas novas escolhem entre os planos; legacy segue com o plano de antes.
  const currentPlan = isSaasPlanCode(sub?.plan_code) ? sub.plan_code : null;
  const isLegacy = !currentPlan;
  const [selected, setSelected] = useState<SaasPlanCode>("profissional");
  useEffect(() => {
    if (currentPlan) setSelected(currentPlan);
  }, [currentPlan]);
  const selectedPlan = SAAS_PLANS[selected];

  const getPlan = useServerFn(getMyPlan);
  const { data: planInfo } = useQuery({
    queryKey: ["dojo-my-plan"],
    queryFn: () => getPlan(),
    enabled: !isLegacy,
  });
  const change = useServerFn(changeMyPlan);

  // Preços pela tabela da conta: quem assinava antes de dez/2026 continua com o preço antigo.
  const priceTable = normalizePriceTable((sub as { price_table?: string | null } | undefined)?.price_table);
  const activeUnits = planInfo?.usage?.units ?? 0;
  const savedPeriod: BillingPeriod =
    (sub as { billing_period?: string | null } | undefined)?.billing_period === "annual" ? "annual" : "monthly";
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  useEffect(() => setPeriod(savedPeriod), [savedPeriod]);
  const monthlyOf = (code: SaasPlanCode) => planMonthlyPrice(code, priceTable, activeUnits);
  const amount = isLegacy
    ? PLAN_AMOUNT
    : planChargeAmount({ planCode: selected, priceTable, billingPeriod: period, activeUnits });
  const unitsExtra = isLegacy ? 0 : extraUnits(selected, priceTable, activeUnits);
  const perLabel = period === "annual" && !isLegacy ? "/ano" : "/mês";

  async function doChangePlan(planCode: SaasPlanCode) {
    const target = SAAS_PLANS[planCode];
    if (!confirm(`Mudar para o plano ${target.name} (R$ ${formatBRL(monthlyOf(planCode))}/mês)? A mudança vale agora e o novo valor entra na próxima cobrança.`)) return;
    setBusy(true);
    try {
      const r = await change({ data: { planCode } });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["dojo", "subscription"] }),
        qc.invalidateQueries({ queryKey: ["dojo-my-plan"] }),
      ]);
      toast.success(`Plano alterado para ${target.name}`, {
        description: r.reauthorize
          ? "No Pix Automático, autorize o valor novo quando a próxima mensalidade chegar (o aviso aparece no topo do painel)."
          : undefined,
      });
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível mudar o plano");
    } finally {
      setBusy(false);
    }
  }

  const trialActive =
    sub?.trial_ends_at && new Date(sub.trial_ends_at) > new Date() && status === "trialing";
  const trialEnds = sub?.trial_ends_at ? new Date(sub.trial_ends_at) : null;

  async function doCancel() {
    if (!confirm("Cancelar a assinatura? Você perderá o acesso ao final do período atual.")) return;
    setBusy(true);
    try {
      await cancel({});
      await qc.invalidateQueries({ queryKey: ["dojo", "subscription"] });
      toast.success("Assinatura cancelada");
    } catch (e: any) {
      toast.error(e?.message ?? "Falha ao cancelar");
    } finally {
      setBusy(false);
    }
  }

  const canActivate =
    status === "trialing" || status === "pending" || status === "cancelled" || status === "paused" ||
    status === "suspended" || status === "expired";
  const onAmtpag = sub?.subscription_type === "amtpag";
  // Mensalidade que precisa do dono: autorizar valor novo, Pix Automático cancelado, cartão recusado, atraso, ou
  // a conta do Mercado Pago passando para o novo pagamento na renovação.
  const needsOwner =
    !canActivate &&
    sub?.current_payment_status === "pending" &&
    !!(sub as { amtpag_assinatura_id?: string | null })?.amtpag_assinatura_id &&
    pixCharge?.state !== "open";
  const dueLabel = sub?.next_due_date
    ? new Date(`${String(sub.next_due_date).slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR")
    : null;

  if (isLoading) return <div className="p-8 text-center text-neutral-500">Carregando assinatura...</div>;

  return (
    <div className="mx-auto max-w-4xl space-y-8 animate-in fade-in duration-500">
      <DojoPageHero
        icon={CreditCard}
        eyebrow="Minha conta"
        title="Assinatura"
        description="Gerencie seu plano e formas de pagamento do AMT Dojo Manager."
      />

      {!isLegacy && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SAAS_PLAN_ORDER.map((code) => {
            const p = SAAS_PLANS[code];
            const isCurrent = status === "active" && currentPlan === code;
            const isSelected = selected === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => setSelected(code)}
                className={cn(
                  "rounded-2xl border bg-white p-5 text-left shadow-sm transition-all hover:shadow-md",
                  isSelected ? "border-red-600 ring-2 ring-red-600/20" : "border-neutral-200",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold uppercase tracking-wider text-neutral-900">{p.name}</span>
                  {isCurrent && <Badge className="bg-emerald-100 text-emerald-800">Seu plano</Badge>}
                </div>
                <div className="mt-2 text-2xl font-black">
                  R$ {formatBRL(monthlyOf(code))}
                  <span className="ml-1 text-sm font-normal text-neutral-400">/mês</span>
                </div>
                <p className="mt-1 text-xs text-neutral-500">{p.tagline}</p>
              </button>
            );
          })}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Lado Esquerdo: Detalhes do Plano */}
        <div className="lg:col-span-7 space-y-6">
          <Card className="overflow-hidden border-none shadow-xl ring-1 ring-neutral-200">
            <CardHeader className="bg-neutral-50/50 pb-8">
              <div className="flex items-center justify-between mb-2">
                <Badge variant="outline" className="bg-white text-neutral-600 font-medium">
                  {isLegacy ? "Plano atual" : `Plano ${selectedPlan.name}`}
                </Badge>
                <Badge className={cn("h-7 px-3 text-xs font-bold uppercase tracking-wider", s.className)}>
                  <s.Icon className="mr-1.5 h-3.5 w-3.5" /> {s.label}
                </Badge>
              </div>
              <CardTitle className="text-4xl font-black">
                R$ {formatBRL(amount)}
                <span className="text-lg font-normal text-neutral-400 ml-1">{perLabel}</span>
              </CardTitle>
              <CardDescription className="text-neutral-500 mt-2">
                {isLegacy ? "Acesso total a todas as ferramentas de gestão do seu Dojo." : selectedPlan.tagline}
                {!isLegacy && period === "annual" && (
                  <span className="mt-1 block text-xs">
                    Anual: {ANNUAL_PAID_MONTHS} meses pagos, 12 de uso (R$ {formatBRL(monthlyOf(selected))}/mês no mensal).
                  </span>
                )}
                {unitsExtra > 0 && (
                  <span className="mt-1 block text-xs">
                    Inclui {unitsExtra} unidade(s) extra(s) a R$ {formatBRL(selectedPlan.extraUnitPrice ?? 0)}/mês cada.
                  </span>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-8 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(isLegacy
                  ? [
                      "Alunos e Graduações ilimitados",
                      "App do Aluno White-label",
                      "Gestão Financeira e Mensalidades",
                      "Agenda e Check-ins Inteligentes",
                      "Emissão de Certificados",
                      "Notificações Push ilimitadas",
                    ]
                  : selectedPlan.highlights
                ).map((feature, i) => (
                  <div key={i} className="flex items-center gap-2 text-sm text-neutral-600 font-medium">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    {feature}
                  </div>
                ))}
              </div>

              {trialActive && trialEnds && (
                <div className="rounded-xl bg-blue-50/50 p-4 border border-blue-100 flex gap-3 items-start">
                  <Zap className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                  <div className="text-sm text-blue-900 leading-relaxed">
                    Você está aproveitando o <strong>período de teste gratuito</strong>
                    {currentPlan && <> no plano <strong>{SAAS_PLANS[currentPlan].name}</strong></>}.
                    Sua conta expira em <strong>{trialEnds.toLocaleDateString("pt-BR")}</strong>
                    {!isLegacy && <> — ative a assinatura para continuar (você pode trocar de plano acima)</>}.
                  </div>
                </div>
              )}

              {!isLegacy && planInfo?.usage && (
                <div className="grid grid-cols-3 gap-3 text-center">
                  {[
                    { label: "Alunos ativos", used: planInfo.usage.students, max: selectedPlan.limits.students },
                    { label: "Unidades", used: planInfo.usage.units, max: selectedPlan.limits.units },
                    { label: "Usuários", used: planInfo.usage.systemUsers, max: selectedPlan.limits.systemUsers },
                  ].map((u) => (
                    <div
                      key={u.label}
                      className={cn(
                        "rounded-lg border p-3",
                        u.max !== null && u.used > u.max ? "border-red-200 bg-red-50" : "border-neutral-100 bg-neutral-50",
                      )}
                    >
                      <div className="text-lg font-bold text-neutral-900">
                        {u.used}
                        <span className="text-sm font-normal text-neutral-400"> / {u.max ?? "∞"}</span>
                      </div>
                      <div className="text-[11px] uppercase tracking-wider text-neutral-500">{u.label}</div>
                    </div>
                  ))}
                </div>
              )}

              {!isLegacy && status === "active" && currentPlan && selected !== currentPlan && (
                <Button
                  onClick={() => doChangePlan(selected)}
                  disabled={busy}
                  className="w-full h-11 bg-red-600 hover:bg-red-700 text-white font-bold"
                >
                  {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : `Mudar para o plano ${selectedPlan.name}`}
                </Button>
              )}

              {status === "active" && sub?.current_period_end && (
                <div className="flex items-center gap-2 text-sm text-neutral-500 bg-neutral-50 p-3 rounded-lg border border-neutral-100">
                  <RefreshCw className="h-4 w-4" />
                  Próxima renovação em: <strong>{new Date(sub.current_period_end).toLocaleDateString("pt-BR")}</strong>
                </div>
              )}
            </CardContent>
          </Card>

          {status === "active" && (
            <div className="flex justify-end">
              <Button onClick={doCancel} disabled={busy} variant="ghost" className="text-neutral-400 hover:text-red-600 text-xs">
                Desejo cancelar minha assinatura
              </Button>
            </div>
          )}
        </div>

        {/* Lado Direito: Checkout/Pagamento */}
        <div className="lg:col-span-5 space-y-6">
          <ExtraChargesCard charges={(sub as { extra_charges?: ExtraCharge[] } | undefined)?.extra_charges ?? []} />
          {canActivate ? (
            <Card className="shadow-2xl border-none ring-1 ring-neutral-200 overflow-hidden">
              <CardHeader className="pb-4">
                <CardTitle className="text-xl">Ativar assinatura</CardTitle>
                <CardDescription>Pix Automático ou cartão de crédito</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {!isLegacy && (
                  <div role="radiogroup" aria-label="Período" className="grid grid-cols-2 gap-2">
                    {(["monthly", "annual"] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        role="radio"
                        aria-checked={period === p}
                        onClick={() => setPeriod(p)}
                        className={cn(
                          "rounded-xl border p-3 text-left text-sm transition",
                          period === p ? "border-red-600 ring-2 ring-red-600/20" : "border-neutral-200 hover:border-neutral-300",
                        )}
                      >
                        <span className="block font-bold">{p === "monthly" ? "Mensal" : "Anual"}</span>
                        <span className="block text-xs text-neutral-500">
                          {p === "monthly"
                            ? `R$ ${formatBRL(planChargeAmount({ planCode: selected, priceTable, activeUnits }))}/mês`
                            : `R$ ${formatBRL(planChargeAmount({ planCode: selected, priceTable, billingPeriod: "annual", activeUnits }))}/ano · 2 meses grátis`}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="space-y-3 text-sm text-neutral-600">
                  <div className="flex gap-3">
                    <Zap className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <p>
                      <strong className="text-neutral-900">Pix Automático:</strong> você autoriza uma vez no app do
                      seu banco e a {period === "annual" && !isLegacy ? "anuidade" : "mensalidade"} sai sozinha no
                      vencimento, sem cartão.
                    </p>
                  </div>
                  <div className="flex gap-3">
                    <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <p>
                      <strong className="text-neutral-900">Cartão de crédito:</strong> cobrado automaticamente{" "}
                      {period === "annual" && !isLegacy ? "uma vez por ano" : "todo mês"}.
                    </p>
                  </div>
                  {trialActive && trialEnds && (
                    <p className="rounded-lg bg-blue-50 p-3 text-xs text-blue-900">
                      Assinando agora, a primeira cobrança é só no fim do teste, em{" "}
                      <strong>{trialEnds.toLocaleDateString("pt-BR")}</strong>.
                    </p>
                  )}
                </div>
                <Button
                  onClick={() => goToCheckout(isLegacy ? {} : { planCode: selected, period })}
                  disabled={busy}
                  className="w-full h-12 bg-neutral-900 hover:bg-black text-white text-base font-bold"
                >
                  {busy ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : isLegacy ? "Continuar para o pagamento" : `Assinar ${selectedPlan.name}`}
                </Button>
                <p className="text-[10px] text-center text-neutral-400">
                  Pagamento seguro pela AMT Pagamentos. O valor é sempre o do seu plano.
                </p>
              </CardContent>
            </Card>
          ) : pixCharge?.state === "open" ? (
            <Card className="shadow-2xl border-none ring-1 ring-emerald-200 overflow-hidden">
              <CardHeader className="pb-2">
                <CardTitle className="text-xl">Mensalidade em aberto</CardTitle>
                <CardDescription>O PIX deste mês já foi gerado.</CardDescription>
              </CardHeader>
              <CardContent>
                <PixChargeView charge={pixCharge.charge} onPaid={refreshAfterPayment} />
              </CardContent>
            </Card>
          ) : needsOwner || (!onAmtpag && sub?.current_payment_status === "pending") ? (
            <Card className="shadow-2xl border-none ring-1 ring-amber-200 overflow-hidden">
              <CardHeader className="pb-2">
                <CardTitle className="text-xl">
                  {onAmtpag ? "Sua mensalidade precisa de você" : "Renove pelo novo pagamento"}
                </CardTitle>
                <CardDescription>
                  {onAmtpag
                    ? `Vencimento ${dueLabel ?? "próximo"}. Pague ou autorize o valor do seu plano no Pix Automático, ou use o cartão de crédito.`
                    : `A partir da próxima mensalidade${dueLabel ? ` (${dueLabel})` : ""}, o Dojo Manager é pago por Pix Automático (sai sozinho todo mês) ou cartão de crédito. Autorize uma vez e pronto.`}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  onClick={() => goToCheckout({})}
                  disabled={busy}
                  className="w-full h-12 bg-neutral-900 hover:bg-black text-white text-base font-bold"
                >
                  {busy ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : onAmtpag ? "Pagar agora" : "Escolher a forma de pagamento"}
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card className="bg-emerald-50 border-emerald-100 shadow-sm">
              <CardContent className="pt-6 text-center space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <p className="font-bold text-emerald-900">Tudo pronto!</p>
                  <p className="text-xs text-emerald-700">
                    Sua assinatura está ativa e seu acesso está liberado.
                  </p>
                  {onAmtpag && (
                    <p className="text-xs text-emerald-700">
                      {amtpagMethodLabel((sub as { payment_method?: string | null })?.payment_method)}
                      {dueLabel ? ` · próxima cobrança em ${dueLabel}, automática` : " · cobrança automática"}.
                    </p>
                  )}
                </div>
                {onAmtpag && (
                  <Button variant="outline" size="sm" onClick={() => goToCheckout({})} disabled={busy}>
                    Trocar forma de pagamento
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Cobrança à parte da assinatura (diferença de um valor avulso da AMT, ex.: pró-rata da troca do vencimento). Não sai
 * sozinha no Pix Automático nem no cartão salvo: o dono paga aqui, no Pix ou no cartão.
 */
function ExtraChargesCard({ charges }: { charges: ExtraCharge[] }) {
  const pay = useServerFn(payExtraCharge);
  const [opening, setOpening] = useState<string | null>(null);
  if (!charges.length) return null;
  async function open(id: string) {
    setOpening(id);
    try {
      const { url } = await pay({ data: { id } });
      window.location.href = url;
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível abrir o pagamento");
      setOpening(null);
    }
  }
  return (
    <Card className="border-amber-200 bg-amber-50 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-base text-amber-900">Cobrança à parte</CardTitle>
        <CardDescription className="text-amber-800">
          Valor combinado com a equipe AMT, cobrado separado da mensalidade. Pague no Pix ou no cartão.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {charges.map((c) => (
          <div key={c.amtpag_cobranca_id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white p-3 ring-1 ring-amber-200">
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-neutral-900">R$ {formatBRL(Number(c.amount))}</p>
              <p className="text-xs text-neutral-600">
                {c.status === "vencida" ? "Venceu em " : "Vence em "}
                {new Date(`${c.due_date}T12:00:00`).toLocaleDateString("pt-BR")}
                {c.description ? ` · ${c.description.replace(/^AMT Dojo Manager — /, "")}` : ""}
              </p>
            </div>
            <Button size="sm" onClick={() => open(c.amtpag_cobranca_id)} disabled={opening !== null} className="bg-red-600 text-white hover:bg-red-700">
              {opening === c.amtpag_cobranca_id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Pagar
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
