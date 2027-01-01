import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  LogOut,
  QrCode,
  Receipt,
  Save,
  Users,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DojoLogo } from "@/components/dojo/DojoLogo";
import { MadeByAmt } from "@/components/common/MadeByAmt";
import { logoutPartner, updatePartnerProfile } from "@/lib/dojo/partner-portal.functions";
import type { PortalData, PortalPayout } from "@/lib/dojo/partner-portal/data.server";
import {
  REFERRAL_STAGE_LABEL,
  brl,
  periodName,
  type ReferralStage,
} from "@/lib/dojo/partner-portal/shared";
import { escapeHtml, kvTable, openBrandedPrintDocument } from "@/lib/dojo/print-document";
import { qrToDataURL } from "@/lib/qrcode-lazy";
import { cn } from "@/lib/utils";
import { REFERRAL_TRIAL_DAYS } from "@/lib/dojo/referral";
import { MaterialTab, useCopy } from "./MaterialTab";

const UFS =
  "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

const STAGE_STYLE: Record<ReferralStage, string> = {
  cadastrada: "bg-neutral-100 text-neutral-700",
  teste: "bg-amber-50 text-amber-800",
  assinante: "bg-green-50 text-green-700",
  aguardando: "bg-orange-50 text-orange-700",
  encerrada: "bg-neutral-100 text-neutral-500",
};

function date(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl border border-black/5 bg-white p-5 md:p-6", className)}>
      {children}
    </div>
  );
}

export function PartnerPortal({ data }: { data: PortalData }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const logoutFn = useServerFn(logoutPartner);
  const [leaving, setLeaving] = useState(false);
  const p = data.partner;

  async function logout() {
    setLeaving(true);
    try {
      await logoutFn();
    } finally {
      qc.removeQueries({ queryKey: ["partner-portal"] });
      await navigate({ to: "/parceiro/entrar", replace: true });
    }
  }

  return (
    <div className="dojo-theme min-h-screen bg-[#f6f6f7] text-[#111111]">
      <header className="sticky top-0 z-30 border-b border-black/5 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 md:px-6">
          <Link to="/dojo" aria-label="AMT Dojo Manager" className="flex items-center gap-3">
            <DojoLogo className="h-9 w-auto" />
            <span className="hidden border-l border-black/10 pl-3 text-sm font-semibold text-[#111111]/60 sm:inline">
              Área do parceiro
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="hidden text-sm font-medium text-[#111111]/70 md:inline">{p.name}</span>
            <Button
              variant="ghost"
              size="sm"
              className="text-[#111111] hover:bg-black/5"
              onClick={() => void logout()}
              disabled={leaving}
            >
              <LogOut className="mr-1.5 h-4 w-4" /> Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 md:px-6 md:pt-10">
        {p.status === "pausado" ? (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Sua parceria está pausada. Você continua vendo o extrato e os repasses, mas academias
              novas pelo seu link não geram comissão até a equipe AMT reativar. Fale com a equipe
              pelo WhatsApp do suporte.
            </p>
          </div>
        ) : null}

        <div className="mb-6">
          <h1 className="text-2xl font-black tracking-tight md:text-3xl">
            Olá, {p.name.split(/\s+/)[0]}!
          </h1>
          <p className="mt-1 text-sm text-[#111111]/60">
            {Math.round(p.commission_rate * 100)}% do que cada academia pagar nos{" "}
            {p.commission_months} meses a partir do 1º pagamento, por Pix, todo mês.
          </p>
        </div>

        <Tabs defaultValue="resumo">
          <div className="-mx-4 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
            <TabsList className="h-auto w-max gap-1 rounded-full bg-white p-1 shadow-sm">
              {[
                ["resumo", "Resumo"],
                ["indicacoes", "Indicações"],
                ["extrato", "Extrato e repasses"],
                ["material", "Material"],
                ["dados", "Meus dados"],
              ].map(([v, l]) => (
                <TabsTrigger
                  key={v}
                  value={v}
                  className="rounded-full px-4 py-2 text-sm font-semibold text-[#111111]/60 data-[state=active]:bg-[#111111] data-[state=active]:text-white"
                >
                  {l}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <TabsContent value="resumo" className="mt-6">
            <Overview data={data} />
          </TabsContent>
          <TabsContent value="indicacoes" className="mt-6">
            <Referrals data={data} />
          </TabsContent>
          <TabsContent value="extrato" className="mt-6">
            <Statement data={data} />
          </TabsContent>
          <TabsContent value="material" className="mt-6">
            {p.code ? (
              <MaterialTab code={p.code} name={p.name} />
            ) : (
              <Card>O seu código ainda não foi gerado. Fale com a equipe AMT.</Card>
            )}
          </TabsContent>
          <TabsContent value="dados" className="mt-6">
            <Profile data={data} />
          </TabsContent>
        </Tabs>
      </main>
      <footer className="flex justify-center pb-6">
        <MadeByAmt source="dojo-parceiro" />
      </footer>
    </div>
  );
}

function Overview({ data }: { data: PortalData }) {
  const { copied, copy } = useCopy();
  const [qr, setQr] = useState<string | null>(null);
  const link = data.partner.link;

  useEffect(() => {
    if (!link) return;
    qrToDataURL(link, { width: 480, margin: 1 })
      .then(setQr)
      .catch(() => setQr(null));
  }, [link]);

  const stats: Array<[string, string, ReactNode]> = [
    ["Academias indicadas", String(data.totals.referrals), <Users key="u" className="h-4 w-4" />],
    ["Em teste", String(data.totals.trial), <FileText key="t" className="h-4 w-4" />],
    ["Assinantes", String(data.totals.paying), <Check key="c" className="h-4 w-4" />],
    ["Já recebido", brl(data.totals.paid_total), <Wallet key="w" className="h-4 w-4" />],
  ];

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <Card className="bg-[#111111] text-white">
          <span className="text-xs font-bold uppercase tracking-wider text-white/50">
            Seu link de indicação
          </span>
          {link ? (
            <>
              <p className="mt-2 break-all font-mono text-base md:text-lg">{link}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  className="bg-[#C1121F] text-white hover:bg-[#a50f1a]"
                  onClick={() => void copy("link", link)}
                >
                  {copied === "link" ? (
                    <Check className="mr-1.5 h-4 w-4" />
                  ) : (
                    <Copy className="mr-1.5 h-4 w-4" />
                  )}
                  {copied === "link" ? "Copiado" : "Copiar link"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
                  onClick={() => void copy("code", data.partner.code ?? "")}
                >
                  Código {data.partner.code}
                </Button>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-white/55">
                A academia que criar a conta por este link (ou digitar o código no cadastro) ganha{" "}
                {REFERRAL_TRIAL_DAYS} dias de teste e fica ligada a você.
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-white/70">O link aparece quando o código for gerado.</p>
          )}
        </Card>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {stats.map(([label, value, icon]) => (
            <Card key={label} className="p-4 md:p-4">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#111111]/50">
                {icon} {label}
              </span>
              <p className="mt-2 text-xl font-black tabular-nums md:text-2xl">{value}</p>
            </Card>
          ))}
        </div>

        <Card>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-black">Comissão de {periodName(data.current.period)}</h2>
            <span className="text-xl font-black tabular-nums text-[#C1121F]">
              {brl(data.current.total)}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#111111]/60">
            Parcial do mês, pelos pagamentos já confirmados. O repasse sai no mês seguinte, por Pix.
          </p>
          <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-black/5 pt-4 text-sm">
            <span className="text-[#111111]/60">
              {periodName(data.previous.period)} ({data.previous.paid ? "pago" : "a receber"})
            </span>
            <span className="font-bold tabular-nums">{brl(data.previous.total)}</span>
          </div>
        </Card>
      </div>

      <Card className="flex flex-col items-center text-center">
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#111111]/50">
          <QrCode className="h-4 w-4" /> QR do seu link
        </span>
        <div className="mt-4 w-full max-w-[260px] rounded-2xl border border-black/5 bg-white p-3">
          {qr ? (
            <img src={qr} alt="QR Code do link de indicação" className="h-auto w-full" />
          ) : (
            <div className="flex aspect-square items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-[#111111]/40" />
            </div>
          )}
        </div>
        {qr ? (
          <Button
            asChild
            size="sm"
            variant="outline"
            className="mt-4 border-black/10 bg-white text-[#111111] hover:bg-black/5 hover:text-[#111111]"
          >
            <a href={qr} download={`qr-amt-dojo-manager-${data.partner.code}.png`}>
              <Download className="mr-1.5 h-4 w-4" /> Baixar QR
            </a>
          </Button>
        ) : null}
        <p className="mt-4 text-xs leading-relaxed text-[#111111]/55">
          Imprima no balcão, coloque no material da sua loja ou mostre no celular. Na aba Material
          tem story e post prontos com este QR.
        </p>
      </Card>
    </div>
  );
}

function Referrals({ data }: { data: PortalData }) {
  if (!data.referrals.length) {
    return (
      <Card className="text-center">
        <Users className="mx-auto h-8 w-8 text-[#111111]/30" />
        <h2 className="mt-3 font-black">Nenhuma academia ainda</h2>
        <p className="mt-1 text-sm text-[#111111]/60">
          Quando uma academia criar a conta pelo seu link, ela aparece aqui com a situação do teste
          e da assinatura.
        </p>
      </Card>
    );
  }
  return (
    <>
      <ul className="space-y-3 md:hidden">
        {data.referrals.map((r) => (
          <li key={r.id}>
            <Card className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{r.academy}</p>
                  {r.city ? (
                    <p className="text-xs text-[#111111]/50">
                      {r.city}
                      {r.state ? `/${r.state}` : ""}
                    </p>
                  ) : null}
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${STAGE_STYLE[r.stage]}`}
                >
                  {REFERRAL_STAGE_LABEL[r.stage]}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                {[
                  ["Cadastro", date(r.created_at)],
                  [
                    r.stage === "teste" ? "Teste até" : "1º pagamento",
                    r.stage === "teste" ? date(r.trial_ends_at) : date(r.first_paid_at),
                  ],
                  ["Comissão até", date(r.window_ends_at)],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-[#111111]/50">{k}</dt>
                    <dd className="font-semibold tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </li>
        ))}
      </ul>
      <Card className="hidden p-0 md:block md:p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-black/5 text-left text-xs uppercase tracking-wider text-[#111111]/45">
                <th className="px-5 py-3 font-semibold">Academia</th>
                <th className="px-5 py-3 font-semibold">Situação</th>
                <th className="px-5 py-3 font-semibold">Cadastro</th>
                <th className="px-5 py-3 font-semibold">1º pagamento</th>
                <th className="px-5 py-3 font-semibold">Comissão até</th>
              </tr>
            </thead>
            <tbody>
              {data.referrals.map((r) => (
                <tr key={r.id} className="border-b border-black/5 last:border-0">
                  <td className="px-5 py-3">
                    <p className="font-semibold">{r.academy}</p>
                    {r.city ? (
                      <p className="text-xs text-[#111111]/50">
                        {r.city}
                        {r.state ? `/${r.state}` : ""}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${STAGE_STYLE[r.stage]}`}
                    >
                      {REFERRAL_STAGE_LABEL[r.stage]}
                    </span>
                    {r.stage === "teste" && r.trial_ends_at ? (
                      <p className="mt-1 text-xs text-[#111111]/50">até {date(r.trial_ends_at)}</p>
                    ) : null}
                  </td>
                  <td className="px-5 py-3 tabular-nums">{date(r.created_at)}</td>
                  <td className="px-5 py-3 tabular-nums">{date(r.first_paid_at)}</td>
                  <td className="px-5 py-3 tabular-nums">{date(r.window_ends_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

function Lines({ lines }: { lines: PortalData["current"]["lines"] }) {
  if (!lines.length)
    return <p className="mt-3 text-sm text-[#111111]/55">Nenhum pagamento neste mês.</p>;
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[480px] text-sm">
        <thead>
          <tr className="whitespace-nowrap text-left text-xs uppercase tracking-wider text-[#111111]/45">
            <th className="py-2 pr-3 font-semibold">Academia</th>
            <th className="py-2 pr-3 font-semibold">Pago em</th>
            <th className="py-2 pr-3 text-right font-semibold">Valor pago</th>
            <th className="py-2 text-right font-semibold">Sua comissão</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.payment_id + (l.reversal ? "-r" : "")} className="border-t border-black/5">
              <td className="py-2 pr-3">
                {l.academy}
                {l.reversal ? (
                  <span className="ml-2 rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-semibold text-red-700">
                    estorno
                  </span>
                ) : null}
              </td>
              <td className="py-2 pr-3 tabular-nums">{date(l.paid_at)}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{brl(l.base)}</td>
              <td
                className={`py-2 text-right font-semibold tabular-nums ${l.commission < 0 ? "text-red-700" : ""}`}
              >
                {brl(l.commission)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function printPayout(data: PortalData, payout: PortalPayout) {
  const p = data.partner;
  const rows = payout.items
    .map(
      (it) =>
        `<tr><td>${escapeHtml(it.academy)}</td><td class="num">${escapeHtml(brl(it.base))}</td><td class="num">${escapeHtml(brl(it.commission))}</td></tr>`,
    )
    .join("");
  openBrandedPrintDocument({
    branding: {
      trade_name: "AMT Dojo Manager",
      brand_primary: "#C1121F",
      logo_url: `${window.location.origin}/brand/dojo-manager-logo.webp`,
    },
    title: "Demonstrativo de repasse",
    subtitle: `Parceiros AMT · ${periodName(payout.period)}`,
    documentId: payout.id.slice(0, 8).toUpperCase(),
    sections: [
      {
        title: "Repasse",
        html: kvTable([
          ["Parceiro", p.name],
          ["CPF ou CNPJ", p.document],
          ["Código", p.code],
          ["Chave Pix", p.pix_key],
          ["Mês de referência", periodName(payout.period)],
          ["Pago em", date(payout.paid_at)],
          ["Valor repassado", brl(payout.amount)],
          ["Observação", payout.note],
        ]),
      },
      {
        title: "Academias",
        html: `<table class="data"><thead><tr><th>Academia</th><th class="num">Valor pago</th><th class="num">Comissão</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="2">Total</td><td class="num">${escapeHtml(brl(payout.amount))}</td></tr></tfoot></table>`,
      },
    ],
    footerLeft: "Repasse de comissão por Pix · Parceiros AMT",
  });
}

function Statement({ data }: { data: PortalData }) {
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-black">{cap(periodName(data.current.period))}</h2>
            <span className="text-lg font-black tabular-nums">{brl(data.current.total)}</span>
          </div>
          <p className="text-xs text-[#111111]/50">Mês atual, parcial</p>
          <Lines lines={data.current.lines} />
        </Card>
        <Card>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-black">{cap(periodName(data.previous.period))}</h2>
            <span className="text-lg font-black tabular-nums">{brl(data.previous.total)}</span>
          </div>
          <p className="text-xs text-[#111111]/50">
            {data.previous.paid ? "Mês fechado, já repassado" : "Mês fechado, repasse a caminho"}
          </p>
          <Lines lines={data.previous.lines} />
        </Card>
      </div>

      <Card>
        <h2 className="flex items-center gap-2 font-black">
          <Receipt className="h-5 w-5 text-[#C1121F]" /> Repasses recebidos
        </h2>
        {!data.payouts.length ? (
          <p className="mt-3 text-sm text-[#111111]/55">
            O primeiro repasse aparece aqui depois do mês em que uma academia indicada pagar.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-black/5">
            {data.payouts.map((po) => (
              <li key={po.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold">{cap(periodName(po.period))}</p>
                  <p className="text-xs text-[#111111]/50">
                    Pago em {date(po.paid_at)} · {po.items.length}{" "}
                    {po.items.length === 1 ? "pagamento" : "pagamentos"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-black tabular-nums">{brl(po.amount)}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-black/10 bg-white text-[#111111] hover:bg-black/5 hover:text-[#111111]"
                    onClick={() => printPayout(data, po)}
                  >
                    <FileText className="mr-1.5 h-4 w-4" /> Demonstrativo
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="text-xs leading-relaxed text-[#111111]/50">
        A comissão conta só o que a academia pagou de verdade (crédito e mês grátis não contam).
        Pagamento estornado depois do repasse é descontado no extrato seguinte.
      </p>
    </div>
  );
}

function Profile({ data }: { data: PortalData }) {
  const qc = useQueryClient();
  const saveFn = useServerFn(updatePartnerProfile);
  const initial = useMemo(
    () => ({
      email: data.partner.email ?? "",
      city: data.partner.city ?? "",
      state: data.partner.state ?? "",
      pix_key: data.partner.pix_key ?? "",
      document: data.partner.document ?? "",
    }),
    [data.partner],
  );
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await saveFn({ data: form });
      await qc.invalidateQueries({ queryKey: ["partner-portal"] });
      setMsg({ ok: true, text: "Dados salvos." });
    } catch (err) {
      const raw = (err as Error).message || "";
      let text = "Não foi possível salvar.";
      try {
        const issues = JSON.parse(raw) as Array<{ message?: string }>;
        text = issues[0]?.message || text;
      } catch {
        text = raw || text;
      }
      setMsg({ ok: false, text });
    } finally {
      setBusy(false);
    }
  }

  const field = "h-11 bg-white text-[#111111]";
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Card>
        <h2 className="font-black">Dados para o repasse</h2>
        <p className="mt-1 text-sm text-[#111111]/60">
          O Pix do repasse vai para esta chave. Confira antes de salvar.
        </p>
        <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pp-pix">Chave Pix</Label>
            <Input
              id="pp-pix"
              value={form.pix_key}
              onChange={(e) => set("pix_key")(e.target.value)}
              placeholder="CPF, CNPJ, e-mail, celular ou chave aleatória"
              className={field}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pp-doc">CPF ou CNPJ</Label>
            <Input
              id="pp-doc"
              inputMode="numeric"
              value={form.document}
              onChange={(e) => set("document")(e.target.value)}
              className={field}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pp-email">E-mail</Label>
            <Input
              id="pp-email"
              type="email"
              value={form.email}
              onChange={(e) => set("email")(e.target.value)}
              className={field}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pp-city">Cidade</Label>
            <Input
              id="pp-city"
              value={form.city}
              onChange={(e) => set("city")(e.target.value)}
              className={field}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pp-uf">UF</Label>
            <select
              id="pp-uf"
              value={form.state}
              onChange={(e) => set("state")(e.target.value)}
              className="flex h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-[#111111]"
            >
              <option value="">—</option>
              {UFS.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button
              type="submit"
              disabled={busy}
              className="rounded-full bg-[#C1121F] px-6 font-bold text-white hover:bg-[#a50f1a]"
            >
              {busy ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Salvar
            </Button>
            {msg ? (
              <span
                className={`text-sm font-medium ${msg.ok ? "text-green-700" : "text-[#C1121F]"}`}
              >
                {msg.text}
              </span>
            ) : null}
          </div>
        </form>
      </Card>
      <Card>
        <h2 className="font-black">Cadastro</h2>
        <dl className="mt-4 space-y-3 text-sm">
          {[
            ["Nome", data.partner.name],
            ["Código", data.partner.code ?? "—"],
            ["Parceiro desde", date(data.partner.approved_at)],
            [
              "Comissão",
              `${Math.round(data.partner.commission_rate * 100)}% por ${data.partner.commission_months} meses`,
            ],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-black/5 pb-3">
              <dt className="text-[#111111]/55">{k}</dt>
              <dd className="text-right font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs leading-relaxed text-[#111111]/50">
          Para mudar o nome ou o WhatsApp de acesso, fale com a equipe AMT pelo WhatsApp do suporte.
        </p>
      </Card>
    </div>
  );
}
