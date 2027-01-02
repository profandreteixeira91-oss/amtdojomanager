import { useMemo, useState, type ComponentType, type FormEvent, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Calculator,
  CalendarCheck,
  CheckCircle2,
  Clapperboard,
  GraduationCap,
  Handshake,
  Infinity as InfinityIcon,
  Link2,
  Loader2,
  MessageCircle,
  Rocket,
  ShieldCheck,
  Store,
  Trophy,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { DojoLogo } from "@/components/dojo/DojoLogo";
import { Footer } from "@/components/dojo/landing/Footer";
import { AMT_PARTNER_PROFILES, applyAmtPartner } from "@/lib/dojo/amt-partner.functions";
import { REFERRAL_TRIAL_DAYS } from "@/lib/dojo/referral";
import { SAAS_PLANS, type SaasPlanCode } from "@/lib/dojo/saas-plans";
import { dojoPageHead } from "@/lib/dojo/seo";

// Parceiros AMT (fase 1, 31/12/2026, decisões do dono): quem conhece donos de academia indica o AMT Dojo Manager e
// ganha 25% do que a academia pagar nos 12 meses a partir do 1º pagamento, por Pix manual da AMT todo mês. O pedido
// fica pendente até a AMT aprovar no Control Center (as boas-vindas com o link saem sozinhas no WhatsApp); o link é o
// do Indique e ganhe (?indicacao=CODIGO) e a academia ganha 30 dias de teste. As regras da conta ficam em
// supabase/functions/amt-partners/commission.ts: este texto não promete nada além delas. O parceiro acompanha tudo na
// área do parceiro (/parceiro, fase 2: indicações, extrato, repasses, dados do Pix e material de divulgação).

const RATE = 0.25;
const MONTHS = 12;
const PCT = `${RATE * 100}%`;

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
  component: PartnersPage,
});

type IconT = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>;

const PLAN_ORDER: SaasPlanCode[] = ["inicio", "essencial", "profissional", "premium"];
const commissionOf = (code: SaasPlanCode) => Math.round(SAAS_PLANS[code].price * RATE * 100) / 100;
const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });

const AUDIENCE: Array<{ Icon: IconT; title: string; text: string }> = [
  {
    Icon: GraduationCap,
    title: "Professores e faixas-pretas",
    text: "Você conhece outros professores e donos de academia da sua modalidade e da sua região.",
  },
  {
    Icon: Briefcase,
    title: "Contadores",
    text: "Atende academias e sabe quanto tempo elas perdem com cobrança, planilha e inadimplência.",
  },
  {
    Icon: Trophy,
    title: "Federações, ligas e eventos",
    text: "Fala com dezenas de academias filiadas e quer oferecer algo útil para elas.",
  },
  {
    Icon: Store,
    title: "Lojas de artigos de luta",
    text: "Atende donos de academia todos os dias e pode indicar junto com o kimono e a faixa.",
  },
  {
    Icon: Clapperboard,
    title: "Criadores de conteúdo",
    text: "Tem audiência de professores e atletas e quer uma renda recorrente com o que já fala.",
  },
];

const STEPS: Array<{ Icon: IconT; title: string; text: string }> = [
  {
    Icon: Handshake,
    title: "Peça para ser parceiro",
    text: "Preencha o formulário. A equipe AMT confere o pedido e aprova o seu cadastro.",
  },
  {
    Icon: Link2,
    title: "Receba o seu link",
    text: "Na aprovação, o seu link e o seu código chegam no WhatsApp. Mande para os donos de academia que você conhece.",
  },
  {
    Icon: CalendarCheck,
    title: `A academia testa ${REFERRAL_TRIAL_DAYS} dias grátis`,
    text: `Quem cria a conta pelo seu link testa ${REFERRAL_TRIAL_DAYS} dias, e não 14, com a implantação feita pela nossa equipe sem custo.`,
  },
  {
    Icon: Wallet,
    title: "Assinou, você recebe",
    text: `${PCT} de cada mensalidade paga nos primeiros ${MONTHS} meses, por Pix, todo mês, com o extrato das academias.`,
  },
];

const EASY_SELL: Array<{ Icon: IconT; title: string; text: string }> = [
  {
    Icon: CalendarCheck,
    title: `${REFERRAL_TRIAL_DAYS} dias grátis, sem cartão`,
    text: "A academia testa o dobro do teste normal antes de decidir.",
  },
  {
    Icon: Wrench,
    title: "Implantação por nossa conta",
    text: "A equipe AMT cadastra planos, turmas e alunos. O dono não precisa começar do zero.",
  },
  {
    Icon: MessageCircle,
    title: "A equipe AMT tira as dúvidas",
    text: "A academia indicada fala direto com a equipe no WhatsApp e testa 30 dias grátis, com implantação gratuita.",
  },
  {
    Icon: ShieldCheck,
    title: "Feito por quem é do tatame",
    text: "Criado por um professor faixa-preta com mais de 30 anos de artes marciais.",
  },
];

const APPLY_POINTS: Array<{ Icon: IconT; title: string; text: string }> = [
  {
    Icon: BadgeCheck,
    title: "Aprovação pela equipe AMT",
    text: "Cada pedido é conferido por uma pessoa.",
  },
  {
    Icon: MessageCircle,
    title: "Link pelo WhatsApp",
    text: "Link e código chegam junto com as regras.",
  },
  {
    Icon: Rocket,
    title: "Comece no mesmo dia",
    text: "Mande o link e acompanhe pelo extrato mensal.",
  },
  {
    Icon: InfinityIcon,
    title: "Sem limite",
    text: "Quantas academias você indicar, tantas comissões.",
  },
];

const FAQ = [
  [
    "Sobre o que é calculada a comissão?",
    `Sobre o valor que a academia pagar de verdade pela assinatura do AMT Dojo Manager, nos ${MONTHS} meses contados a partir do 1º pagamento. Mês grátis, crédito e o site da academia (cobrado à parte) não entram.`,
  ],
  [
    "Como a academia fica ligada a mim?",
    "Ela precisa criar a conta pelo seu link. O código fica guardado no navegador dela, então pode abrir o link hoje e se cadastrar dias depois no mesmo aparelho.",
  ],
  [
    "Quando e como eu recebo?",
    "Uma vez por mês, por Pix na sua chave, sobre os pagamentos do mês anterior. Junto vai o extrato com as academias e os valores.",
  ],
  [
    "Onde acompanho as minhas indicações?",
    "Na área do parceiro (amtdojomanager.com.br/parceiro). Você entra com o WhatsApp cadastrado, recebe um código no WhatsApp e vê as academias indicadas, o extrato do mês e os repasses com o demonstrativo. Lá também ficam a sua chave Pix e o material de divulgação pronto com o seu link e QR Code.",
  ],
  [
    "Tem limite de academias?",
    `Não. Cada academia que assinar pelo seu link gera comissão pelos ${MONTHS} meses dela.`,
  ],
  [
    "E se a academia cancelar ou o pagamento for estornado?",
    "A comissão vale para o que foi pago. Cancelou, para de gerar comissão. Pagamento estornado depois do repasse é descontado no extrato seguinte.",
  ],
  [
    "Preciso ter CNPJ ou pagar alguma coisa?",
    "Não. Participar é gratuito. Para receber, basta a sua chave Pix; a AMT pode pedir seu CPF ou CNPJ para o recibo.",
  ],
  [
    "Já tenho academia no sistema. Posso participar?",
    "Quem é cliente tem o Indique e ganhe, no próprio painel: cada academia indicada que pagar vale 1 mês grátis. Cada academia nova fica ligada a um programa só.",
  ],
] as const;

const UFS =
  "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

function PartnersPage() {
  return (
    <div className="dojo-theme min-h-screen bg-white text-[#111111]">
      <header className="sticky top-0 z-40 border-b border-black/5 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 md:px-6">
          <Link to="/dojo" aria-label="AMT Dojo Manager" className="flex items-center gap-2">
            <DojoLogo className="h-10 w-auto md:h-11" />
          </Link>
          <nav
            aria-label="Nesta página"
            className="hidden items-center gap-7 text-sm font-medium text-[#111111]/70 lg:flex"
          >
            <a href="#simulador" className="hover:text-[#111111]">
              Simulador
            </a>
            <a href="#como-funciona" className="hover:text-[#111111]">
              Como funciona
            </a>
            <a href="#perguntas" className="hover:text-[#111111]">
              Perguntas
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="hidden text-[#111111] hover:bg-black/5 sm:inline-flex"
            >
              <Link to="/dojo">
                <ArrowLeft className="mr-1 h-4 w-4" /> Site
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-full border-black/15 bg-white px-4 font-semibold text-[#111111] hover:bg-black/5 hover:text-[#111111]"
            >
              <Link to="/parceiro/entrar">Área do parceiro</Link>
            </Button>
            <Button
              asChild
              size="sm"
              className="hidden rounded-full bg-[#C1121F] px-4 font-bold text-white hover:bg-[#a50f1a] sm:inline-flex"
            >
              <a href="#quero-ser-parceiro">Quero ser parceiro</a>
            </Button>
          </div>
        </div>
      </header>

      <main>
        <Hero />
        <Numbers />
        <Simulator />
        <Audience />
        <HowItWorks />
        <EasyToSell />
        <Questions />
        <Apply />
      </main>
      <Footer />
    </div>
  );
}

function Eyebrow({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <span
      className={`inline-block rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wider ${dark ? "border-white/15 bg-white/5 text-white/80" : "border-[#C1121F]/20 bg-[#C1121F]/5 text-[#C1121F]"}`}
    >
      {children}
    </span>
  );
}

function SectionTitle({
  eyebrow,
  title,
  text,
  dark = false,
}: {
  eyebrow: string;
  title: ReactNode;
  text?: string;
  dark?: boolean;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <Eyebrow dark={dark}>{eyebrow}</Eyebrow>
      <h2
        className={`mt-4 text-3xl font-black leading-tight tracking-tight md:text-4xl ${dark ? "text-white" : ""}`}
      >
        {title}
      </h2>
      {text ? (
        <p
          className={`mt-4 text-base leading-relaxed md:text-lg ${dark ? "text-white/65" : "text-[#111111]/60"}`}
        >
          {text}
        </p>
      ) : null}
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden bg-[#f6f6f7] px-4 pb-20 pt-10 md:px-6 md:pb-28 md:pt-20">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 -top-40 h-[32rem] w-[32rem] rounded-full bg-[#C1121F]/10 blur-3xl"
      />
      <div className="relative mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <Eyebrow>Parceiros AMT</Eyebrow>
          <h1 className="mt-5 text-[2rem] font-black leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.5rem]">
            Indique academias.{" "}
            <span className="text-[#C1121F]">
              Ganhe {PCT} por {MONTHS} meses.
            </span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-[#111111]/65 md:text-lg">
            Para professores, contadores, federações, lojas e criadores de conteúdo que conhecem
            donos de academia. A cada academia que assinar o AMT Dojo Manager pelo seu link, você
            recebe {PCT} do que ela pagar no primeiro ano, por Pix, todo mês.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button
              asChild
              size="lg"
              className="group min-h-14 w-full rounded-full bg-[#C1121F] px-7 text-base font-extrabold uppercase tracking-wide text-white shadow-xl shadow-[#C1121F]/30 hover:bg-[#a30f1a] sm:w-auto"
            >
              <a href="#quero-ser-parceiro">
                Quero ser parceiro
                <ArrowRight
                  className="ml-1 h-5 w-5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </a>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="min-h-14 w-full rounded-full border-2 border-[#111111] bg-white px-7 text-base font-extrabold uppercase tracking-wide text-[#111111] hover:bg-[#111111] hover:text-white sm:w-auto"
            >
              <a href="#simulador">
                <Calculator className="mr-1 h-5 w-5" aria-hidden="true" />
                Simular ganhos
              </a>
            </Button>
          </div>
          <ul className="mt-7 flex flex-col gap-2.5 text-sm font-medium text-[#111111]/70 sm:flex-row sm:flex-wrap sm:gap-x-6">
            {["Grátis para participar", "Pix todo mês", "Sem limite de academias"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#C1121F]" aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>
        </div>

        <StatementMock />
      </div>
    </section>
  );
}

/** Extrato ilustrativo: valores dos preços atuais, academias de exemplo (a legenda diz que é exemplo). */
function StatementMock() {
  const rows: Array<[string, SaasPlanCode]> = [
    ["Academia de exemplo A", "essencial"],
    ["Academia de exemplo B", "profissional"],
    ["Academia de exemplo C", "essencial"],
    ["Academia de exemplo D", "inicio"],
  ];
  const total = rows.reduce((s, [, p]) => s + commissionOf(p), 0);
  return (
    <figure className="mx-auto w-full min-w-0 max-w-lg">
      <div className="relative">
        <div className="rounded-3xl bg-[#111111] p-6 text-white shadow-[0_40px_80px_-40px_rgba(0,0,0,0.55)] md:p-8">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white/50">
                Extrato do mês
              </p>
              <p className="mt-1 text-lg font-bold">Parceiro AMT</p>
            </div>
            <span className="rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-bold text-emerald-300">
              Pix enviado
            </span>
          </div>
          <ul className="mt-6 divide-y divide-white/10">
            {rows.map(([name, plan]) => (
              <li key={name} className="flex items-center justify-between gap-4 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{name}</span>
                  <span className="text-xs text-white/45">
                    Plano {SAAS_PLANS[plan].name} · pagou {brl(SAAS_PLANS[plan].price)}
                  </span>
                </span>
                <span className="shrink-0 font-semibold text-emerald-300">
                  + {brl(commissionOf(plan))}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-end justify-between rounded-2xl bg-white/5 px-4 py-4">
            <span className="text-sm text-white/60">Total do mês</span>
            <span className="text-3xl font-black tracking-tight">{brl(total)}</span>
          </div>
        </div>
        <div className="relative -mt-4 mx-4 flex items-center gap-3 rounded-2xl border border-black/5 bg-white px-4 py-3 shadow-xl sm:absolute sm:-bottom-6 sm:right-[-1rem] sm:mx-0 sm:mt-0 sm:w-72">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#C1121F]/10 text-[#C1121F]">
            <Wallet className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-sm leading-snug">
            <strong>{brl(commissionOf("essencial"))} por mês</strong>
            <span className="block text-xs text-[#111111]/55">por academia no plano Essencial</span>
          </span>
        </div>
      </div>
      <figcaption className="mt-4 text-center sm:mt-10 text-xs text-[#111111]/45">
        Exemplo ilustrativo com os preços atuais dos planos.
      </figcaption>
    </figure>
  );
}

function Numbers() {
  const items = [
    [PCT, "de comissão sobre cada mensalidade paga"],
    [`${MONTHS} meses`, "de comissão por academia indicada"],
    [`${REFERRAL_TRIAL_DAYS} dias`, "de teste grátis para quem chega pelo seu link"],
    ["R$ 0", "para participar, sem CNPJ obrigatório"],
  ];
  return (
    <section className="border-y border-black/5 bg-white px-4 py-10 md:px-6 md:py-12">
      <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-8 md:grid-cols-4">
        {items.map(([value, label]) => (
          <div key={label} className="flex flex-col-reverse justify-end text-center">
            <dd className="mx-auto mt-1 max-w-[14rem] text-sm text-[#111111]/60">{label}</dd>
            <dt className="text-3xl font-black tracking-tight text-[#C1121F] md:text-4xl">
              {value}
            </dt>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Simulator() {
  const [plan, setPlan] = useState<SaasPlanCode>("essencial");
  const [count, setCount] = useState(5);
  const per = commissionOf(plan);
  const monthly = per * count;
  return (
    <section id="simulador" className="scroll-mt-20 px-4 py-16 md:px-6 md:py-24">
      <SectionTitle
        eyebrow="Simulador"
        title="Quanto você pode ganhar"
        text="Escolha o plano e quantas academias assinam pelo seu link. A conta usa os preços atuais da assinatura."
      />
      <div className="mx-auto mt-12 grid max-w-5xl overflow-hidden rounded-3xl border border-black/[0.07] bg-white shadow-[0_30px_70px_-40px_rgba(17,17,17,0.35)] lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-8 p-6 md:p-10">
          <div>
            <p id="sim-plano" className="text-sm font-semibold">
              Plano das academias
            </p>
            <div
              role="radiogroup"
              aria-labelledby="sim-plano"
              className="mt-3 grid grid-cols-2 gap-2"
            >
              {PLAN_ORDER.map((code) => {
                const on = code === plan;
                return (
                  <button
                    key={code}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setPlan(code)}
                    className={`rounded-xl border px-3 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C1121F] ${on ? "border-[#C1121F] bg-[#C1121F]/5 ring-1 ring-[#C1121F]" : "border-black/10 hover:border-black/25"}`}
                  >
                    <span className="block text-sm font-bold">{SAAS_PLANS[code].name}</span>
                    <span className="block text-xs text-[#111111]/55">
                      {brl(SAAS_PLANS[code].price)}/mês
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <p id="sim-qtd" className="text-sm font-semibold">
                Academias indicadas
              </p>
              <span className="text-2xl font-black text-[#C1121F]">{count}</span>
            </div>
            <Slider
              className="mt-4"
              min={1}
              max={50}
              step={1}
              value={[count]}
              onValueChange={([v]) => setCount(v)}
              aria-labelledby="sim-qtd"
            />
            <div className="mt-2 flex justify-between text-xs text-[#111111]/45">
              <span>1</span>
              <span>50</span>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-[#111111]/50">
            {PCT} de {brl(SAAS_PLANS[plan].price)} = {brl(per)} por academia por mês, durante{" "}
            {MONTHS} meses a partir do 1º pagamento de cada uma. O valor real depende do que cada
            academia pagar.
          </p>
        </div>
        <div className="flex flex-col justify-center gap-6 bg-[#111111] p-6 text-white md:p-10">
          <div>
            <p className="text-sm text-white/55">Você recebe por mês</p>
            <p className="mt-1 text-4xl font-black tracking-tight md:text-5xl" aria-live="polite">
              {brl(monthly)}
            </p>
          </div>
          <div className="h-px bg-white/10" />
          <div>
            <p className="text-sm text-white/55">Em {MONTHS} meses</p>
            <p className="mt-1 text-3xl font-black tracking-tight text-emerald-300 md:text-4xl">
              {brl(monthly * MONTHS)}
            </p>
          </div>
          <Button
            asChild
            size="lg"
            className="mt-2 min-h-12 rounded-full bg-[#C1121F] font-extrabold uppercase tracking-wide text-white hover:bg-[#a30f1a]"
          >
            <a href="#quero-ser-parceiro">
              Quero começar <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
            </a>
          </Button>
        </div>
      </div>
    </section>
  );
}

function Audience() {
  return (
    <section className="bg-[#f6f6f7] px-4 py-16 md:px-6 md:py-24">
      <SectionTitle
        eyebrow="Para quem é"
        title="Você já conhece quem precisa do sistema"
        text="O parceiro não precisa vender nem dar suporte: é só apresentar. A demonstração, o teste e a implantação ficam com a equipe AMT."
      />
      <div className="mx-auto mt-12 grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {AUDIENCE.map(({ Icon, title, text }) => (
          <div
            key={title}
            className="rounded-2xl border border-black/[0.06] bg-white p-6 transition hover:-translate-y-0.5 hover:shadow-lg"
          >
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#C1121F]/10 text-[#C1121F]">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="mt-4 font-bold leading-snug">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#111111]/60">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="como-funciona" className="scroll-mt-20 px-4 py-16 md:px-6 md:py-24">
      <SectionTitle eyebrow="Como funciona" title="Do pedido ao primeiro Pix, em 4 passos" />
      <div className="relative mx-auto mt-14 max-w-6xl">
        <div
          aria-hidden="true"
          className="absolute left-[12.5%] right-[12.5%] top-7 hidden h-0.5 bg-gradient-to-r from-[#C1121F]/10 via-[#C1121F]/40 to-[#C1121F]/10 md:block"
        />
        <ol className="relative grid gap-10 md:grid-cols-4 md:gap-6">
          {STEPS.map(({ Icon, title, text }, i) => (
            <li key={title} className="text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#C1121F] text-white shadow-lg shadow-[#C1121F]/30 ring-8 ring-white">
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <p className="mt-5 text-xs font-bold uppercase tracking-wider text-[#C1121F]">
                Passo {i + 1}
              </p>
              <h3 className="mt-1 text-lg font-bold">{title}</h3>
              <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-[#111111]/60">
                {text}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function EasyToSell() {
  return (
    <section className="bg-[#111111] px-4 py-16 text-white md:px-6 md:py-24">
      <SectionTitle
        dark
        eyebrow="Por que é fácil indicar"
        title={
          <>
            A academia ganha mais do que <span className="text-[#ff4d58]">um teste grátis</span>
          </>
        }
        text="Quem chega pelo seu link entra com condições melhores do que quem chega sozinho."
      />
      <div className="mx-auto mt-12 grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {EASY_SELL.map(({ Icon, title, text }) => (
          <div key={title} className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
            <Icon className="h-6 w-6 text-[#ff4d58]" aria-hidden="true" />
            <h3 className="mt-4 font-bold">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-white/60">{text}</p>
          </div>
        ))}
      </div>
      <div className="mt-10 text-center">
        <a
          href="/dojo"
          className="inline-flex items-center gap-2 text-sm font-semibold text-white/80 underline-offset-4 hover:text-white hover:underline"
        >
          Conhecer o AMT Dojo Manager <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}

function Questions() {
  return (
    <section id="perguntas" className="scroll-mt-20 px-4 py-16 md:px-6 md:py-24">
      <SectionTitle eyebrow="Regras do programa" title="Perguntas frequentes" />
      <div className="mx-auto mt-10 max-w-3xl">
        <Accordion type="single" collapsible className="space-y-3">
          {FAQ.map(([q, a], i) => (
            <AccordionItem
              key={q}
              value={`q-${i}`}
              className="overflow-hidden rounded-xl border border-black/[0.07] bg-white px-5"
            >
              <AccordionTrigger className="text-left text-base font-semibold hover:no-underline">
                {q}
              </AccordionTrigger>
              <AccordionContent className="text-sm leading-relaxed text-[#111111]/65">
                {a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

function Apply() {
  return (
    <section
      id="quero-ser-parceiro"
      className="scroll-mt-16 bg-[#f6f6f7] px-4 py-16 md:px-6 md:py-24"
    >
      <div className="mx-auto grid max-w-6xl items-start gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
        <div className="lg:sticky lg:top-28">
          <Eyebrow>Cadastro</Eyebrow>
          <h2 className="mt-4 text-3xl font-black leading-tight tracking-tight md:text-4xl">
            Peça agora o seu link de parceiro
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#111111]/60 md:text-lg">
            Leva um minuto. A equipe AMT confere o pedido e, na aprovação, o seu link chega no
            WhatsApp.
          </p>
          <ul className="mt-8 space-y-4">
            {APPLY_POINTS.map(({ Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-[#C1121F] shadow-sm">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-sm text-[#111111]/60">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <ApplicationForm />
      </div>
    </section>
  );
}

/** (82) 99999-0000 enquanto digita; o servidor guarda só os dígitos. */
function maskPhone(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

type FormKey = "name" | "whatsapp" | "email" | "city" | "state" | "profile" | "pitch" | "website";

function ApplicationForm() {
  const [form, setForm] = useState<Record<FormKey, string>>({
    name: "",
    whatsapp: "",
    email: "",
    city: "",
    state: "",
    profile: "",
    pitch: "",
    website: "",
  });
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<FormKey | "form", string>>>({});
  const set = (k: FormKey, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const firstName = useMemo(() => form.name.trim().split(/\s+/)[0] ?? "", [form.name]);

  function validate() {
    const e: Partial<Record<FormKey, string>> = {};
    if (!form.profile) e.profile = "Escolha uma opção.";
    if (form.name.trim().length < 2) e.name = "Informe seu nome.";
    const digits = form.whatsapp.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 11) e.whatsapp = "Informe o WhatsApp com DDD.";
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      e.email = "Confira o e-mail.";
    return e;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) {
      document.getElementById(`p-${first}`)?.focus();
      return;
    }
    setSending(true);
    try {
      await applyAmtPartner({ data: form });
      setDone(true);
    } catch {
      setErrors({ form: "Não foi possível enviar agora. Confira os dados e tente de novo." });
    } finally {
      setSending(false);
    }
  }

  const fieldError = (k: FormKey) =>
    errors[k] ? (
      <p id={`p-${k}-erro`} className="mt-1.5 text-xs font-medium text-[#C1121F]">
        {errors[k]}
      </p>
    ) : null;
  const aria = (k: FormKey) => ({
    "aria-invalid": errors[k] ? true : undefined,
    "aria-describedby": errors[k] ? `p-${k}-erro` : undefined,
  });
  const inputCls = "mt-1.5 h-11 rounded-lg";

  return (
    <div className="rounded-3xl border border-black/[0.07] bg-white p-6 shadow-[0_30px_70px_-35px_rgba(17,17,17,0.35)] md:p-9">
      {done ? (
        <div className="py-8 text-center" role="status">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-50">
            <CheckCircle2 className="h-9 w-9 text-emerald-600" aria-hidden="true" />
          </span>
          <h3 className="mt-5 text-2xl font-black">
            Pedido recebido{firstName ? `, ${firstName}` : ""}!
          </h3>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[#111111]/65">
            A equipe AMT vai conferir o seu cadastro. Na aprovação, o seu link de parceiro chega no
            WhatsApp {form.whatsapp}.
          </p>
          <ol className="mx-auto mt-8 max-w-sm space-y-3 text-left text-sm">
            {[
              "Conferimos o pedido",
              "Você recebe o link e o código no WhatsApp",
              "Manda o link para os donos de academia",
            ].map((t, i) => (
              <li key={t} className="flex items-center gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#C1121F]/10 text-xs font-bold text-[#C1121F]">
                  {i + 1}
                </span>
                {t}
              </li>
            ))}
          </ol>
          <Button asChild variant="outline" className="mt-8 rounded-full">
            <a href="/dojo">
              Conhecer o AMT Dojo Manager <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
            </a>
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <div>
            <h3 className="text-xl font-black">Quero ser parceiro</h3>
            <p className="mt-1 text-sm text-[#111111]/55">Campos com * são obrigatórios.</p>
          </div>

          <div>
            <p id="p-profile-rotulo" className="text-sm font-medium">
              Você é *
            </p>
            <div
              role="radiogroup"
              id="p-profile"
              tabIndex={-1}
              aria-labelledby="p-profile-rotulo"
              {...aria("profile")}
              className="mt-2 grid grid-cols-2 gap-2 outline-none sm:grid-cols-3"
            >
              {AMT_PARTNER_PROFILES.map(([value, label]) => {
                const on = form.profile === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => set("profile", value)}
                    className={`min-h-11 rounded-lg border px-3 py-2 text-left text-sm font-medium leading-snug transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C1121F] ${on ? "border-[#C1121F] bg-[#C1121F]/5 text-[#111111] ring-1 ring-[#C1121F]" : "border-black/10 text-[#111111]/75 hover:border-black/25"}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {fieldError("profile")}
          </div>

          <div>
            <Label htmlFor="p-name">Nome completo *</Label>
            <Input
              id="p-name"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              maxLength={120}
              autoComplete="name"
              className={inputCls}
              {...aria("name")}
            />
            {fieldError("name")}
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <Label htmlFor="p-whatsapp">WhatsApp *</Label>
              <Input
                id="p-whatsapp"
                value={form.whatsapp}
                onChange={(e) => set("whatsapp", maskPhone(e.target.value))}
                inputMode="tel"
                maxLength={16}
                placeholder="(82) 99999-0000"
                autoComplete="tel-national"
                className={inputCls}
                {...aria("whatsapp")}
              />
              {fieldError("whatsapp")}
            </div>
            <div>
              <Label htmlFor="p-email">E-mail</Label>
              <Input
                id="p-email"
                type="email"
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
                maxLength={160}
                autoComplete="email"
                className={inputCls}
                {...aria("email")}
              />
              {fieldError("email")}
            </div>
          </div>
          <div className="grid grid-cols-[1fr_6.5rem] gap-5">
            <div>
              <Label htmlFor="p-city">Cidade</Label>
              <Input
                id="p-city"
                value={form.city}
                onChange={(e) => set("city", e.target.value)}
                maxLength={80}
                autoComplete="address-level2"
                className={inputCls}
              />
            </div>
            <div>
              <Label htmlFor="p-state">UF</Label>
              <select
                id="p-state"
                value={form.state}
                onChange={(e) => set("state", e.target.value)}
                autoComplete="address-level1"
                className="mt-1.5 flex h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="">—</option>
                {UFS.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <Label htmlFor="p-pitch">Como você pretende indicar?</Label>
            <Textarea
              id="p-pitch"
              value={form.pitch}
              onChange={(e) => set("pitch", e.target.value)}
              maxLength={1000}
              rows={3}
              className="mt-1.5 rounded-lg"
              placeholder="Ex.: dou aula em 3 academias e conheço outros professores da região."
            />
          </div>
          <div className="hidden" aria-hidden="true">
            <label htmlFor="p-website">Site</label>
            <input
              id="p-website"
              tabIndex={-1}
              autoComplete="off"
              value={form.website}
              onChange={(e) => set("website", e.target.value)}
            />
          </div>
          {errors.form ? (
            <p
              className="rounded-lg bg-[#C1121F]/5 px-3 py-2 text-sm font-medium text-[#C1121F]"
              role="alert"
            >
              {errors.form}
            </p>
          ) : null}
          <Button
            type="submit"
            disabled={sending}
            className="h-14 w-full rounded-full bg-[#C1121F] text-base font-extrabold uppercase tracking-wide text-white shadow-lg shadow-[#C1121F]/25 hover:bg-[#a50f1a]"
          >
            {sending ? (
              <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <Users className="mr-2 h-5 w-5" aria-hidden="true" />
            )}
            {sending ? "Enviando…" : "Enviar pedido de parceria"}
          </Button>
          <p className="text-center text-xs text-[#111111]/50">
            Usamos estes dados só para falar com você sobre o programa.{" "}
            <Link to="/dojo/privacidade" className="underline">
              Política de Privacidade
            </Link>
          </p>
        </form>
      )}
    </div>
  );
}
