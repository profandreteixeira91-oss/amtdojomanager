import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Gift, Loader2, MessageCircle } from "lucide-react";

import { DojoPageHero, HeroChip } from "@/components/dojo/DojoPageHero";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getMyReferrals, type ReferralRow } from "@/lib/dojo/referral.functions";

export const Route = createFileRoute("/dojo/app/indicacao")({
  head: () => ({
    meta: [{ title: "Indique e ganhe — AMT Dojo Manager" }, { name: "robots", content: "noindex" }],
  }),
  component: ReferralPage,
});

const fmtData = (v: string | null | undefined) =>
  v ? new Date(v.length === 10 ? `${v}T12:00:00` : v).toLocaleDateString("pt-BR") : "—";

const SITUACAO: Record<ReferralRow["status"], { label: string; tone: string }> = {
  em_teste: { label: "Em teste", tone: "bg-amber-50 text-amber-800 border-amber-200" },
  teste_encerrado: {
    label: "Teste encerrado, ainda não pagou",
    tone: "bg-neutral-50 text-neutral-600 border-neutral-200",
  },
  pago: {
    label: "Pagou: você ganhou 1 mês grátis",
    tone: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  cancelado: { label: "Cancelada", tone: "bg-neutral-50 text-neutral-500 border-neutral-200" },
};

function ReferralPage() {
  const fetchReferrals = useServerFn(getMyReferrals);
  const { data, isLoading, error } = useQuery({
    queryKey: ["dojo", "referrals"],
    queryFn: () => fetchReferrals(),
  });
  const [copied, setCopied] = useState(false);

  const copiar = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.link);
      setCopied(true);
      toast.success("Link copiado");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar. Selecione o link e copie.");
    }
  };

  const disponiveis = (data?.credits ?? []).filter((c) => c.status === "disponivel");
  const mesesDisponiveis = disponiveis.reduce((s, c) => s + c.months, 0);
  const usados = (data?.credits ?? []).filter((c) => c.status === "usado");
  const pagas = (data?.referrals ?? []).filter((r) => r.status === "pago").length;

  return (
    <div className="space-y-6">
      <DojoPageHero
        icon={Gift}
        eyebrow="Indique e ganhe"
        title={
          <>
            Indique o Dojo Manager e ganhe <span className="text-red-600">1 mês grátis</span>
          </>
        }
        description={
          <>
            Mande o seu link para outro professor ou dono de academia. Pelo link, ele testa grátis
            por <strong>{data?.trialDays ?? 30} dias</strong> (em vez de 14). Quando a academia
            indicada pagar a primeira mensalidade, você ganha <strong>1 mês grátis</strong>. Não tem
            limite: cada academia que pagar vale um mês.
          </>
        }
        meta={
          data ? (
            <>
              <HeroChip>{data.referrals.length} indicada(s)</HeroChip>
              <HeroChip tone="green">{pagas} pagaram</HeroChip>
              <HeroChip tone={mesesDisponiveis ? "red" : "neutral"}>
                {mesesDisponiveis} mês(es) grátis disponível(is)
              </HeroChip>
            </>
          ) : null
        }
      />

      {isLoading && (
        <div className="flex items-center gap-2 text-sm text-neutral-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </div>
      )}
      {error && <p className="text-sm text-red-600">{(error as Error).message}</p>}

      {data && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Seu link de indicação</CardTitle>
              <CardDescription>
                Seu código é{" "}
                <strong className="tracking-widest text-neutral-900">{data.code}</strong>. Quem se
                cadastrar pelo link fica ligado a você, mesmo que crie a conta alguns dias depois no
                mesmo celular ou computador.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  readOnly
                  value={data.link}
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-w-0 flex-1 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm"
                  aria-label="Link de indicação"
                />
                <Button type="button" variant="outline" onClick={copiar}>
                  {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
                  {copied ? "Copiado" : "Copiar link"}
                </Button>
                <Button type="button" asChild className="bg-emerald-600 hover:bg-emerald-700">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(data.shareText)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MessageCircle className="mr-2 h-4 w-4" /> Enviar no WhatsApp
                  </a>
                </Button>
              </div>
              <p className="rounded-md bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-600">
                {data.shareText}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Seus meses grátis</CardTitle>
              <CardDescription>
                {data.billing.type === "card"
                  ? "Sua assinatura é no cartão: a AMT aplica cada mês grátis na sua cobrança. Se tiver dúvida, fale com o Suporte."
                  : "O mês grátis entra sozinho: na próxima mensalidade, o PIX não é gerado e o vencimento passa para o mês seguinte."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {mesesDisponiveis > 0 ? (
                <p className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                  Você tem <strong>{mesesDisponiveis} mês(es) grátis</strong> esperando.
                  {data.billing.type !== "card" && data.billing.nextDueDate
                    ? ` O primeiro cobre a mensalidade que vence em ${fmtData(data.billing.nextDueDate)}.`
                    : ""}
                </p>
              ) : (
                <p className="text-neutral-500">Nenhum mês grátis disponível agora.</p>
              )}
              {usados.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-neutral-600">
                  {usados.map((c) => (
                    <li key={c.id}>
                      Mensalidade de {fmtData(c.used_for_due_date)}: não cobrada (mês grátis).
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Academias que você indicou</CardTitle>
            </CardHeader>
            <CardContent>
              {data.referrals.length === 0 ? (
                <p className="text-sm text-neutral-500">
                  Ninguém se cadastrou pelo seu link ainda. Um bom momento para indicar é quando um
                  colega pergunta como você organiza alunos e mensalidades.
                </p>
              ) : (
                <ul className="divide-y divide-neutral-100">
                  {data.referrals.map((r) => (
                    <li
                      key={r.id}
                      className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-neutral-900">
                          {r.academy}
                        </p>
                        <p className="text-xs text-neutral-500">
                          Cadastro em {fmtData(r.created_at)}
                          {r.status === "em_teste" && r.trial_ends_at
                            ? ` · teste até ${fmtData(r.trial_ends_at)}`
                            : ""}
                          {r.status === "pago" && r.paid_at
                            ? ` · pagou em ${fmtData(r.paid_at)}`
                            : ""}
                        </p>
                      </div>
                      <span
                        className={`self-start rounded-full border px-2.5 py-0.5 text-xs font-medium sm:self-auto ${SITUACAO[r.status].tone}`}
                      >
                        {SITUACAO[r.status].label}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <p className="text-xs text-neutral-500">
            Regras: vale para academias novas no Dojo Manager que se cadastrarem pelo seu link. O
            mês grátis é liberado quando a academia indicada paga a primeira mensalidade. Indicar a
            própria academia não vale. Veja também a sua{" "}
            <Link to="/dojo/app/subscription" className="underline">
              Assinatura AMT
            </Link>
            .
          </p>
        </>
      )}
    </div>
  );
}
