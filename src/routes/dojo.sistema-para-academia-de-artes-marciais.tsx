import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CalendarCheck,
  Check,
  ChevronDown,
  ClipboardList,
  FileSignature,
  Gauge,
  Medal,
  MessageCircle,
  PauseCircle,
  Smartphone,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { dojoWhatsappUrl } from "@/lib/dojo/contact";
import { DojoLogo } from "@/components/dojo/DojoLogo";
import { Comparison } from "@/components/dojo/landing/Comparison";
import { FinalCTA } from "@/components/dojo/landing/FinalCTA";
import { Footer } from "@/components/dojo/landing/Footer";
import { FadeIn, Section } from "@/components/dojo/landing/Section";
import { ShotFrame } from "@/components/dojo/landing/ShotFrame";
import { SHOT } from "@/components/dojo/landing/shots";
import { dojoCanonical } from "@/lib/dojo-hosts";
import { SAAS_PLANS, formatBRL } from "@/lib/dojo/saas-plans";
import { DOJO_ORGANIZATION, dojoPageHead, dojoSoftwareApplication } from "@/lib/dojo/seo";

// Página de busca "sistema para academia de artes marciais" (Search Console, dez/2026: a busca existia e só a
// landing aparecia, na posição 62). Explica o que um sistema para academia de luta precisa ter e mostra como o
// Dojo Manager resolve cada ponto. Só recursos que existem hoje: ao mudar um recurso, plano ou preço citado aqui,
// atualize o texto e o `lastmod` da página em DOJO_PUBLIC_PAGES (src/lib/dojo/seo.ts).

const PATH = "/dojo/sistema-para-academia-de-artes-marciais";
const TITLE = "Sistema para Academia de Artes Marciais: o que precisa ter | AMT Dojo Manager";
const DESC =
  "Faixas e graus, critério de graduação, presença, mensalidades no PIX e app do aluno: veja o que um sistema para academia de artes marciais precisa ter. Teste grátis.";

const startingPrice = `R$ ${formatBRL(SAAS_PLANS.inicio.price)}`;

const FAQS: Array<{ q: string; a: string }> = [
  {
    q: "O que é um sistema para academia de artes marciais?",
    a: "É um programa de gestão feito para a rotina de uma academia de luta: além de alunos, turmas e mensalidades, ele controla faixas, graus e graduações por modalidade, a frequência que conta para a próxima faixa, exames, certificados e competições. O AMT Dojo Manager funciona no navegador e no celular, para o dono, a equipe e os alunos.",
  },
  {
    q: "Qual a diferença para um sistema de academia de musculação?",
    a: "Os sistemas de academia em geral foram pensados para musculação e fitness: catraca, ficha de treino e avaliação física. Numa academia de artes marciais o centro é a graduação. Faixa e grau por modalidade, tempo e aulas desde a última graduação, exame de faixa, certificado e campeonato raramente existem nesses sistemas e acabam indo para a planilha.",
  },
  {
    q: "Serve para Jiu-Jitsu, Judô, Karatê, Muay Thai e Taekwondo?",
    a: "Sim. Judô, Jiu-Jitsu, Karatê, Taekwondo, Muay Thai e Kickboxing já vêm com as faixas cadastradas, que você pode ajustar. Boxe e MMA funcionam sem graduação, e qualquer outra modalidade pode ser criada com as faixas da sua escola. O mesmo aluno pode treinar mais de uma modalidade, com uma faixa em cada.",
  },
  {
    q: "Quanto custa um sistema para academia de artes marciais?",
    a: `No AMT Dojo Manager os planos começam em ${startingPrice} por mês, sem fidelidade e sem multa. O app do aluno está incluído, sem custo para os alunos. Você testa 14 dias grátis, sem cartão de crédito, no plano que escolher.`,
  },
  {
    q: "Dá para sair da planilha sem perder os dados?",
    a: "Dá. Você pode importar a planilha de alunos e graduações ou pedir a implantação assistida, que é gratuita: a equipe da AMT recebe as informações da academia e deixa alunos, planos e turmas cadastrados para você.",
  },
  {
    q: "Os alunos conseguem ver a própria faixa e pagar pelo celular?",
    a: "Sim. No App do Aluno ele vê a faixa atual de cada modalidade e a linha do tempo das graduações, faz check-in pelo QR Code da academia, usa a carteirinha, recebe avisos e paga as mensalidades.",
  },
];

export const Route = createFileRoute("/dojo/sistema-para-academia-de-artes-marciais")({
  head: () =>
    dojoPageHead({
      title: TITLE,
      description: DESC,
      path: PATH,
      jsonLd: [
        {
          "@type": "WebPage",
          "@id": dojoCanonical(`${PATH}#webpage`),
          name: TITLE,
          url: dojoCanonical(PATH),
          description: DESC,
          inLanguage: "pt-BR",
          about: { "@id": dojoCanonical("/dojo#software") },
          publisher: { "@id": DOJO_ORGANIZATION["@id"] },
        },
        dojoSoftwareApplication(),
        {
          "@type": "FAQPage",
          mainEntity: FAQS.map((item) => ({
            "@type": "Question",
            name: item.q,
            acceptedAnswer: { "@type": "Answer", text: item.a },
          })),
        },
      ],
      breadcrumb: [
        { name: "AMT Dojo Manager", path: "/dojo" },
        { name: "Sistema para academia de artes marciais", path: PATH },
      ],
    }),
  component: MartialArtsSystemPage,
});

const DIFFERENCES = [
  {
    Icon: Medal,
    title: "A graduação é o centro",
    text: "Faixa e grau por modalidade, tempo e número de aulas desde a última graduação, exame e certificado. É isso que o aluno acompanha e o que mais dá trabalho no papel.",
  },
  {
    Icon: CalendarCheck,
    title: "A presença vale para a faixa",
    text: "Na luta, frequência não é só controle de acesso: as aulas contam para a próxima graduação, e quem some precisa de um chamado antes de cancelar.",
  },
  {
    Icon: Trophy,
    title: "O calendário tem exames e campeonatos",
    text: "Exame de faixa, campeonato, inscrição de atleta e recesso de fim de ano fazem parte do ano da academia e precisam caber no mesmo sistema.",
  },
];

type Feature = {
  Icon: typeof Medal;
  eyebrow: string;
  title: string;
  points: string[];
  shot: string;
  alt: string;
};

const FEATURES: Feature[] = [
  {
    Icon: Award,
    eyebrow: "Faixas e graduações",
    title: "Saiba quem está pronto para a próxima faixa.",
    points: [
      "Faixas prontas para Judô, Jiu-Jitsu, Karatê, Taekwondo, Muay Thai e Kickboxing, com graus e Dan, e você ajusta os nomes e as cores da sua escola.",
      "Critério de cada faixa por tempo, aulas, avaliação ou mérito, com o filtro “Critério cumprido” para ver só quem já atingiu as metas.",
      "Aluno com mais de uma modalidade tem uma faixa em cada, no painel e no app.",
      "Certificados de graduação com editor próprio e verificação online.",
    ],
    shot: SHOT.graduations,
    alt: "Tela real de graduações do AMT Dojo Manager",
  },
  {
    Icon: CalendarCheck,
    eyebrow: "Presença e check-in",
    title: "A frequência registrada sozinha.",
    points: [
      "Check-in pelo QR Code da academia, no app do aluno, ou lançado pelo professor.",
      "Lista de presença por turma, com P e F por dia de aula, pronta para imprimir.",
      "Lista de ausências: quem está faltando muito, antes de virar cancelamento.",
      "Recesso da academia: os dias de férias não contam como falta.",
    ],
    shot: SHOT.checkin,
    alt: "Tela real de check-in do AMT Dojo Manager",
  },
  {
    Icon: Wallet,
    eyebrow: "Mensalidades",
    title: "Mensalidade cobrada sem você correr atrás.",
    points: [
      "Mensalidades geradas todo mês, no dia de vencimento de cada aluno.",
      "PIX, cartão e boleto com cobrança recorrente pelo AMT Pay, ou PIX direto na chave da academia.",
      "Lembrete de vencimento e de atraso no WhatsApp da academia.",
      "Comprovante de PIX conferido pelo sistema antes da baixa.",
    ],
    shot: SHOT.finance,
    alt: "Tela real do financeiro do AMT Dojo Manager",
  },
  {
    Icon: Trophy,
    eyebrow: "Competições e avaliações",
    title: "Exames e campeonatos no mesmo lugar.",
    points: [
      "Competições com inscrição dos atletas da academia.",
      "Avaliações técnicas com modelos, biblioteca de técnicas e histórico do aluno.",
      "Planos de aula e biblioteca de vídeos para a equipe.",
      "Ranking para motivar a turma.",
    ],
    shot: SHOT.competitions,
    alt: "Tela real de competições do AMT Dojo Manager",
  },
];

const EXTRAS = [
  {
    Icon: Smartphone,
    title: "App do Aluno incluído",
    text: "Faixa atual, graduações, carteirinha, check-in, avisos e pagamento, sem custo para o aluno.",
  },
  {
    Icon: Gauge,
    title: "Radar da Academia",
    text: "Na abertura do painel: atrasos, alunos sumidos, contas a pagar, experimentais, contratos e aniversários do dia.",
  },
  {
    Icon: FileSignature,
    title: "Contratos digitais",
    text: "Contrato de matrícula assinado pelo aluno no celular, guardado com o cadastro.",
  },
  {
    Icon: Users,
    title: "Portal da Equipe",
    text: "Professores e recepção com acesso só ao que você liberar, e a folha da equipe no mesmo sistema.",
  },
  {
    Icon: PauseCircle,
    title: "Trancamento e recesso",
    text: "Aluno trancado e férias da academia sem bagunçar a cobrança nem a frequência.",
  },
  {
    Icon: ClipboardList,
    title: "Matrícula online",
    text: "Link de matrícula da academia para o aluno preencher os dados antes da primeira aula.",
  },
];

// Com `href`: a modalidade tem página própria (src/lib/dojo/modality-pages.ts).
const MODALITIES: Array<{ name: string; text: string; href?: string }> = [
  {
    name: "Jiu-Jitsu",
    text: "Faixas de adulto e infantis por idade, graus e a faixa preta com os graus.",
    href: "/dojo/sistema-para-academia-de-jiu-jitsu",
  },
  {
    name: "Judô",
    text: "Faixas e Dan, com o termo certo em todo o sistema.",
    href: "/dojo/sistema-para-academia-de-judo",
  },
  {
    name: "Karatê",
    text: "Faixas prontas, ajustáveis ao estilo e à federação.",
    href: "/dojo/sistema-para-academia-de-karate",
  },
  {
    name: "Taekwondo",
    text: "Faixas com ponta, com critério por tempo e exame.",
    href: "/dojo/sistema-para-academia-de-taekwondo",
  },
  {
    name: "Muay Thai",
    text: "Graduação por graus, com os nomes e as cores da sua escola.",
    href: "/dojo/sistema-para-academia-de-muay-thai",
  },
  { name: "Kickboxing", text: "Faixas prontas, ajustáveis à sua federação." },
  { name: "Boxe e MMA", text: "Turmas, presença e mensalidade, sem graduação." },
  { name: "Outras artes", text: "Kung fu, capoeira, krav maga: crie a modalidade e as faixas." },
];

const STEPS = [
  {
    title: "Tire suas dúvidas",
    text: "Fale com a equipe AMT no WhatsApp: mostramos como o sistema funciona na sua academia.",
  },
  {
    title: "Teste 14 dias grátis",
    text: "Escolha o plano e use tudo o que ele inclui, sem cartão de crédito.",
  },
  {
    title: "Peça a implantação",
    text: "Grátis: mande os dados da academia e a equipe da AMT deixa alunos, planos e turmas prontos.",
  },
];

function Bullet({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <Check
        className="mt-0.5 h-5 w-5 shrink-0 text-[#C1121F]"
        strokeWidth={2.6}
        aria-hidden="true"
      />
      <span className="text-[#111111]/75">{children}</span>
    </li>
  );
}

function MartialArtsSystemPage() {
  return (
    <div className="dojo-theme min-h-screen overflow-x-clip bg-white text-[#111111] antialiased hyphens-none break-normal [overflow-wrap:normal] [&_*]:hyphens-none">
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
                <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" /> Voltar ao site
              </Link>
            </Button>
            <Button
              asChild
              size="sm"
              className="rounded-full bg-[#C1121F] font-bold text-white hover:bg-[#a30f1a]"
            >
              <a href="/dojo/planos">Teste grátis</a>
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="px-4 pb-14 pt-10 md:px-6 md:pb-24 md:pt-16">
          <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
            <div className="min-w-0">
              <span className="inline-block rounded-full border border-[#C1121F]/20 bg-[#C1121F]/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#C1121F]">
                Guia para donos de academia
              </span>
              <h1 className="mt-4 text-[2rem] font-black leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.25rem]">
                Sistema para academia de artes marciais
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-[#111111]/65 md:text-lg">
                Uma academia de luta não funciona como uma academia de musculação. Veja o que um
                sistema precisa ter para cuidar de faixas, presença, mensalidades e alunos, e como o
                AMT Dojo Manager resolve cada ponto.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <Button
                  asChild
                  size="lg"
                  className="group min-h-14 w-full rounded-full bg-[#C1121F] px-7 text-base font-extrabold uppercase text-white shadow-xl shadow-[#C1121F]/30 hover:bg-[#a30f1a] sm:w-auto"
                >
                  <a href="/dojo/planos">
                    Testar 14 dias grátis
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
                  className="min-h-14 w-full rounded-full border-2 border-[#111111] bg-white px-7 text-base font-extrabold uppercase text-[#111111] hover:bg-[#111111] hover:text-white sm:w-auto"
                >
                  <a href={dojoWhatsappUrl()} target="_blank" rel="noreferrer">
                    <MessageCircle className="mr-1 h-5 w-5" aria-hidden="true" />
                    Tirar dúvidas
                  </a>
                </Button>
              </div>
              <p className="mt-4 text-sm font-medium text-[#111111]/60">
                A partir de {startingPrice}/mês · sem cartão para testar · sem fidelidade
              </p>
            </div>
            <figure className="min-w-0 overflow-hidden rounded-2xl border border-black/10 bg-white shadow-[0_40px_80px_-40px_rgba(0,0,0,0.35)]">
              <img
                src={SHOT.graduations}
                alt="Tela real de graduações do AMT Dojo Manager"
                className="aspect-[16/10] h-full w-full object-cover object-left-top"
                fetchPriority="high"
                decoding="async"
              />
              <figcaption className="border-t border-black/5 px-4 py-2.5 text-xs font-medium text-[#111111]/60">
                Graduações no AMT Dojo Manager: a faixa de cada aluno e quem já cumpriu o critério
              </figcaption>
            </figure>
          </div>
        </section>

        <Section
          className="bg-[#F7F7F7]"
          eyebrow="Por que é diferente"
          title="O que muda numa academia de luta."
          description="Sistemas de academia em geral foram feitos para catraca e ficha de treino. Na luta, três coisas pesam mais:"
        >
          <div className="grid gap-5 md:grid-cols-3">
            {DIFFERENCES.map(({ Icon, title, text }, index) => (
              <FadeIn key={title} delay={index * 0.05}>
                <div className="h-full rounded-3xl border border-black/5 bg-white p-7 shadow-sm">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#C1121F]/10 text-[#C1121F]">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 text-xl font-bold">{title}</h3>
                  <p className="mt-3 leading-relaxed text-[#111111]/65">{text}</p>
                </div>
              </FadeIn>
            ))}
          </div>
        </Section>

        <Section
          id="o-que-precisa-ter"
          eyebrow="Checklist"
          title="O que um sistema para academia de artes marciais precisa ter."
          description="Use esta lista para avaliar qualquer sistema. Ao lado, as telas reais do AMT Dojo Manager."
        >
          <div className="space-y-16 md:space-y-24">
            {FEATURES.map(({ Icon, eyebrow, title, points, shot, alt }, index) => (
              <FadeIn key={eyebrow}>
                <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
                  <div className={`min-w-0 ${index % 2 === 1 ? "lg:order-2" : ""}`}>
                    <span className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#C1121F]">
                      <Icon className="h-5 w-5" aria-hidden="true" /> {eyebrow}
                    </span>
                    <h3 className="mt-3 text-2xl font-bold tracking-tight md:text-3xl">{title}</h3>
                    <ul className="mt-6 space-y-3 text-base leading-relaxed">
                      {points.map((point) => (
                        <Bullet key={point}>{point}</Bullet>
                      ))}
                    </ul>
                  </div>
                  <ShotFrame
                    src={shot}
                    alt={alt}
                    zoom="md"
                    className="overflow-hidden rounded-2xl border border-black/10 shadow-[0_30px_60px_-35px_rgba(0,0,0,0.35)]"
                  />
                </div>
              </FadeIn>
            ))}
          </div>

          <div className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 md:mt-24">
            {EXTRAS.map(({ Icon, title, text }, index) => (
              <FadeIn key={title} delay={index * 0.04}>
                <div className="flex h-full gap-4 rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
                  <Icon className="mt-0.5 h-6 w-6 shrink-0 text-[#C1121F]" aria-hidden="true" />
                  <div>
                    <h3 className="font-bold">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#111111]/65">{text}</p>
                  </div>
                </div>
              </FadeIn>
            ))}
          </div>
          <p className="mt-6 text-center text-xs text-[#111111]/50">
            Alguns recursos dependem do plano: compare em{" "}
            <a
              href="/dojo/planos"
              className="font-semibold text-[#C1121F] underline-offset-4 hover:underline"
            >
              Planos e preços
            </a>
            .
          </p>
        </Section>

        <Section
          className="bg-[#111111] text-white"
          eyebrow="Modalidades"
          title="Para a sua arte, com a graduação da sua escola."
          description="Cada modalidade com as próprias faixas e o termo certo (faixa, grau, Dan). O mesmo aluno pode treinar mais de uma."
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {MODALITIES.map(({ name, text, href }, index) => (
              <FadeIn key={name} delay={index * 0.03}>
                {href ? (
                  <a
                    href={href}
                    className="group block h-full rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition-colors hover:border-[#C1121F]"
                  >
                    <h3 className="flex items-center gap-1 text-lg font-bold">
                      {name}
                      <ArrowRight
                        className="h-4 w-4 text-[#ff4d5a] transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-white/65">{text}</p>
                  </a>
                ) : (
                  <div className="h-full rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                    <h3 className="text-lg font-bold">{name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-white/65">{text}</p>
                  </div>
                )}
              </FadeIn>
            ))}
          </div>
        </Section>

        <Comparison />

        <Section
          className="bg-[#F7F7F7]"
          eyebrow="Como começar"
          title="Da planilha ao sistema sem parar a academia."
        >
          <ol className="grid gap-5 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <FadeIn key={step.title} delay={index * 0.05}>
                <li className="h-full rounded-3xl border border-black/5 bg-white p-7 shadow-sm">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-[#C1121F] text-lg font-black text-white">
                    {index + 1}
                  </span>
                  <h3 className="mt-5 text-xl font-bold">{step.title}</h3>
                  <p className="mt-2 leading-relaxed text-[#111111]/65">{step.text}</p>
                </li>
              </FadeIn>
            ))}
          </ol>
          <p className="mx-auto mt-8 max-w-2xl text-center text-sm text-[#111111]/60">
            Desenvolvido por um professor faixa preta com mais de 30 anos de artes marciais, com
            suporte humano por WhatsApp e e-mail, tutorial guiado e assistente virtual dentro do
            painel.
          </p>
        </Section>

        <Section
          id="faq"
          eyebrow="Perguntas frequentes"
          title="Dúvidas de quem está escolhendo um sistema."
        >
          <div className="mx-auto max-w-3xl divide-y divide-black/10 rounded-3xl border border-black/10 bg-white">
            {FAQS.map((item) => (
              <details key={item.q} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-base font-semibold md:text-lg [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <ChevronDown
                    className="h-5 w-5 shrink-0 text-[#111111]/40 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <p className="mt-3 leading-relaxed text-[#111111]/70">{item.a}</p>
              </details>
            ))}
          </div>
        </Section>

        <FinalCTA />
      </main>
      <Footer />
    </div>
  );
}
