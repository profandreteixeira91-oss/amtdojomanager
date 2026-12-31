import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  BadgePercent,
  CheckCircle2,
  Handshake,
  Link2,
  Loader2,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DojoLogo } from "@/components/dojo/DojoLogo";
import { Footer } from "@/components/dojo/landing/Footer";
import { AMT_PARTNER_PROFILES, applyAmtPartner } from "@/lib/dojo/amt-partner.functions";
import { REFERRAL_TRIAL_DAYS } from "@/lib/dojo/referral";
import { SAAS_PLANS, formatBRL } from "@/lib/dojo/saas-plans";
import { dojoPageHead } from "@/lib/dojo/seo";

// Parceiros AMT (fase 1, 31/12/2026, decisões do dono): quem conhece donos de academia indica o AMT Dojo Manager e
// ganha 25% do que a academia pagar nos 12 meses a partir do 1º pagamento, por Pix manual da AMT todo mês. O pedido
// fica pendente até a AMT aprovar no Control Center; o link é o do Indique e ganhe (?indicacao=CODIGO) e a academia
// ganha 30 dias de teste. As regras da conta ficam em supabase/functions/amt-partners/commission.ts: este texto não
// promete nada além delas.

const RATE = 0.25;
const MONTHS = 12;

export const Route = createFileRoute("/dojo/parceiros")({
  head: () =>
    dojoPageHead({
      title: "Parceiros AMT: indique o AMT Dojo Manager e ganhe 25% por 12 meses",
      description:
        "Programa de parceiros do AMT Dojo Manager para professores, contadores, federações e lojas de artigos de luta: 25% do que cada academia indicada pagar nos primeiros 12 meses, por Pix, todo mês.",
      path: "/dojo/parceiros",
      breadcrumb: [
        { name: "AMT Dojo Manager", path: "/dojo" },
        { name: "Parceiros AMT", path: "/dojo/parceiros" },
      ],
    }),
  component: AffiliatesPage,
});

const STEPS = [
  {
    Icon: Handshake,
    title: "Peça para ser parceiro",
    text: "Preencha o formulário abaixo. A equipe AMT fala com você pelo WhatsApp e aprova o cadastro.",
  },
  {
    Icon: Link2,
    title: "Receba o seu link",
    text: "Você ganha um link e um código só seus para mandar aos donos de academia que conhece.",
  },
  {
    Icon: BadgePercent,
    title: `A academia testa ${REFERRAL_TRIAL_DAYS} dias grátis`,
    text: `Quem cria a conta pelo seu link testa ${REFERRAL_TRIAL_DAYS} dias, e não 14, com a implantação feita pela nossa equipe sem custo.`,
  },
  {
    Icon: Wallet,
    title: "Assinou, você ganha",
    text: `${RATE * 100}% de cada mensalidade que a academia pagar nos primeiros ${MONTHS} meses, por Pix, todo mês, com o extrato das academias.`,
  },
];

const RULES = [
  [
    "Sobre o que é a comissão?",
    `Sobre o valor que a academia pagar de verdade pela assinatura do AMT Dojo Manager, nos ${MONTHS} meses contados a partir do 1º pagamento. Mês grátis, crédito e o site da academia (cobrado à parte) não entram.`,
  ],
  [
    "Como a academia fica ligada a mim?",
    "Ela precisa criar a conta pelo seu link. O código fica guardado no navegador dela, então pode abrir o link hoje e se cadastrar dias depois no mesmo aparelho.",
  ],
  [
    "Quando eu recebo?",
    "Uma vez por mês, por Pix, sobre os pagamentos do mês anterior. Você recebe junto o extrato com as academias e os valores.",
  ],
  [
    "Tem limite de academias?",
    "Não. Cada academia que assinar pelo seu link gera comissão pelos 12 meses dela.",
  ],
  [
    "E se a academia cancelar ou o pagamento for estornado?",
    "A comissão vale para o que foi pago. Cancelou, para de gerar comissão. Pagamento estornado depois do repasse é descontado no extrato seguinte.",
  ],
  [
    "Preciso ter CNPJ?",
    "Não. Para receber, informe sua chave Pix. A AMT pode pedir seu CPF ou CNPJ para o recibo.",
  ],
] as const;

function AffiliatesPage() {
  const essencial = SAAS_PLANS.essencial.price;
  const monthly = Math.round(essencial * RATE * 100) / 100;
  return (
    <div className="dojo-theme min-h-screen bg-[#f6f6f7] text-[#111111]">
      <header className="sticky top-0 z-40 border-b border-black/5 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 md:px-6">
          <Link to="/dojo" aria-label="AMT Dojo Manager" className="flex items-center gap-2">
            <DojoLogo className="h-10 w-auto md:h-11" />
          </Link>
          <div className="flex items-center gap-2">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="hidden text-[#111111] hover:bg-black/5 sm:inline-flex"
            >
              <Link to="/dojo">
                <ArrowLeft className="mr-1 h-4 w-4" /> Voltar ao site
              </Link>
            </Button>
            <Button asChild size="sm" className="bg-[#C1121F] text-white hover:bg-[#a50f1a]">
              <a href="#quero-ser-parceiro">Quero ser parceiro</a>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-10 md:px-6 md:pt-16">
        <section className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center rounded-full border border-[#C1121F]/20 bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#C1121F]">
            Parceiros AMT
          </span>
          <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight md:text-5xl">
            Indique o AMT Dojo Manager e ganhe{" "}
            <span className="text-[#C1121F]">25% por 12 meses</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-[#111111]/65 md:text-lg">
            Para professores, contadores, federações e lojas que conhecem donos de academia. A cada
            academia que assinar pelo seu link, você recebe {RATE * 100}% do que ela pagar nos
            primeiros {MONTHS} meses, por Pix, todo mês.
          </p>
          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button
              asChild
              size="lg"
              className="h-12 bg-[#C1121F] px-6 text-white hover:bg-[#a50f1a]"
            >
              <a href="#quero-ser-parceiro">
                Quero ser parceiro <ArrowRight className="ml-2 h-4 w-4" />
              </a>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-12 border-black/15 bg-white px-6"
            >
              <Link to="/dojo">Conhecer o sistema</Link>
            </Button>
          </div>
        </section>

        <section className="mx-auto mt-12 max-w-3xl rounded-2xl border border-black/[0.07] bg-white p-6 text-center shadow-sm md:p-8">
          <p className="text-sm font-semibold uppercase tracking-wider text-[#111111]/50">
            Exemplo
          </p>
          <p className="mt-2 text-lg md:text-xl">
            Uma academia no plano Essencial (R$ {formatBRL(essencial)}/mês) rende{" "}
            <strong className="text-[#C1121F]">R$ {formatBRL(monthly)} por mês</strong> para você,
            ou <strong>R$ {formatBRL(monthly * MONTHS)}</strong> nos {MONTHS} meses.
          </p>
          <p className="mt-2 text-sm text-[#111111]/55">
            Dez academias indicadas no Essencial somam R$ {formatBRL(monthly * 10)} por mês.
          </p>
        </section>

        <section className="mt-14">
          <h2 className="text-center text-2xl font-bold md:text-3xl">Como funciona</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ Icon, title, text }, i) => (
              <div
                key={title}
                className="rounded-2xl border border-black/[0.07] bg-white p-5 shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-[#C1121F]/10 text-[#C1121F]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-bold text-[#111111]/40">{i + 1}</span>
                </div>
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm text-[#111111]/60">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-14 grid gap-10 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 className="text-2xl font-bold md:text-3xl">Regras do programa</h2>
            <dl className="mt-6 space-y-5">
              {RULES.map(([q, a]) => (
                <div key={q}>
                  <dt className="font-semibold">{q}</dt>
                  <dd className="mt-1 text-sm text-[#111111]/65">{a}</dd>
                </div>
              ))}
            </dl>
          </div>
          <ApplicationForm />
        </section>
      </main>
      <Footer />
    </div>
  );
}

function ApplicationForm() {
  const [form, setForm] = useState({
    name: "",
    whatsapp: "",
    email: "",
    city: "",
    state: "",
    profile: "professor",
    pitch: "",
    website: "",
  });
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (form.name.trim().length < 2) return setError("Informe seu nome.");
    if (!/^[0-9]{10,13}$/.test(form.whatsapp.replace(/\D/g, "")))
      return setError("Informe o WhatsApp com DDD.");
    setSending(true);
    try {
      await applyAmtPartner({ data: form });
      setDone(true);
    } catch (err) {
      setError(
        err instanceof Error && err.message.length < 140
          ? err.message
          : "Não foi possível enviar agora. Tente de novo.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      id="quero-ser-parceiro"
      className="scroll-mt-24 rounded-2xl border border-black/[0.07] bg-white p-6 shadow-[0_24px_60px_-28px_rgba(17,17,17,0.25)] md:p-8"
    >
      {done ? (
        <div className="py-10 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" aria-hidden="true" />
          <h2 className="mt-4 text-xl font-bold">Pedido recebido!</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-[#111111]/65">
            A equipe AMT vai falar com você pelo WhatsApp para aprovar o cadastro e mandar o seu
            link de parceiro.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div>
            <h2 className="text-xl font-bold">Quero ser parceiro</h2>
            <p className="mt-1 text-sm text-[#111111]/60">
              Leva um minuto. Respondemos pelo WhatsApp.
            </p>
          </div>
          <div>
            <Label htmlFor="p-nome">Nome</Label>
            <Input
              id="p-nome"
              value={form.name}
              onChange={set("name")}
              maxLength={120}
              autoComplete="name"
              required
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="p-whats">WhatsApp</Label>
              <Input
                id="p-whats"
                value={form.whatsapp}
                onChange={set("whatsapp")}
                inputMode="tel"
                maxLength={20}
                placeholder="(82) 99999-0000"
                autoComplete="tel"
                required
              />
            </div>
            <div>
              <Label htmlFor="p-email">E-mail (opcional)</Label>
              <Input
                id="p-email"
                type="email"
                value={form.email}
                onChange={set("email")}
                maxLength={160}
                autoComplete="email"
              />
            </div>
          </div>
          <div className="grid grid-cols-[1fr_5.5rem] gap-4">
            <div>
              <Label htmlFor="p-cidade">Cidade</Label>
              <Input
                id="p-cidade"
                value={form.city}
                onChange={set("city")}
                maxLength={80}
                autoComplete="address-level2"
              />
            </div>
            <div>
              <Label htmlFor="p-uf">UF</Label>
              <Input
                id="p-uf"
                value={form.state}
                onChange={set("state")}
                maxLength={2}
                className="uppercase"
                autoComplete="address-level1"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="p-perfil">Você é</Label>
            <select
              id="p-perfil"
              value={form.profile}
              onChange={set("profile")}
              className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {AMT_PARTNER_PROFILES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="p-como">Como você pretende indicar? (opcional)</Label>
            <Textarea
              id="p-como"
              value={form.pitch}
              onChange={set("pitch")}
              maxLength={1000}
              rows={3}
              placeholder="Ex.: dou aula em 3 academias e conheço outros professores da região."
            />
          </div>
          <div className="hidden" aria-hidden="true">
            <label htmlFor="p-site">Site</label>
            <input
              id="p-site"
              tabIndex={-1}
              autoComplete="off"
              value={form.website}
              onChange={set("website")}
            />
          </div>
          {error ? <p className="text-sm font-medium text-[#C1121F]">{error}</p> : null}
          <Button
            type="submit"
            disabled={sending}
            className="h-12 w-full bg-[#C1121F] text-base text-white hover:bg-[#a50f1a]"
          >
            {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Enviar pedido
          </Button>
          <p className="text-xs text-[#111111]/50">
            Usamos estes dados só para falar com você sobre o programa. Veja a{" "}
            <Link to="/dojo/privacidade" className="underline">
              Política de Privacidade
            </Link>
            .
          </p>
        </form>
      )}
    </div>
  );
}
