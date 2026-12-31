import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Award,
  BellRing,
  CheckCircle2,
  Eye,
  MousePointerClick,
  QrCode,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { HERO_ROTATION, SHOT } from "./shots";

export function Hero() {
  return (
    <section id="top" className="px-4 pt-8 pb-16 md:px-6 md:pt-20 md:pb-28">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* initial={false}: o topo já chega visível no HTML (melhor LCP e leitura pelo Google). */}
        <motion.div
          className="min-w-0"
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          {/* H1 com o termo que as pessoas buscam; a frase grande abaixo é o título visual (SEO, 31/12/2026). */}
          <h1 className="inline-block rounded-full border border-[#C1121F]/20 bg-[#C1121F]/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#C1121F]">
            Sistema para academias de artes marciais
          </h1>
          <p className="mt-4 text-[1.875rem] md:mt-5 md:text-[2rem] font-black leading-[1.08] tracking-tight text-[#111111] sm:text-5xl lg:text-[3.5rem]">
            Seu dojo mais organizado.{" "}
            <span className="text-[#C1121F]">Sua gestão sob controle.</span>
          </p>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-[#111111]/65 md:text-lg">
            Gerencie alunos, aulas, graduações, frequência e financeiro em uma plataforma criada
            para a rotina das academias de artes marciais.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center md:mt-8">
            <Button
              asChild
              size="lg"
              className="group min-h-14 w-full rounded-full bg-[#C1121F] px-4 text-[0.9rem] font-extrabold uppercase sm:px-7 sm:text-base sm:tracking-wide text-white shadow-xl shadow-[#C1121F]/30 hover:bg-[#a30f1a] sm:w-auto"
            >
              <a href="/dojo/planos">
                Começar teste grátis de 14 dias
                <ArrowRight
                  className="ml-1 h-5 w-5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </a>
            </Button>
            {/* Demonstração aberta: o sistema por dentro, sem cadastro (academia de exemplo, nada é salvo). */}
            <Button
              asChild
              size="lg"
              variant="outline"
              className="group min-h-14 w-full rounded-full border-2 border-[#111111] bg-white px-4 text-[0.9rem] font-extrabold uppercase text-[#111111] hover:bg-[#111111] hover:text-white sm:w-auto sm:px-7 sm:text-base sm:tracking-wide"
            >
              <a href="/dojo/demonstracao">
                <Eye className="mr-1 h-5 w-5" aria-hidden="true" />
                Ver o sistema por dentro
              </a>
            </Button>
          </div>
          <p className="mt-4 text-center text-sm font-medium text-[#111111]/60 sm:text-left">
            14 dias grátis • Sem cartão •{" "}
            <a
              href="/dojo/demonstracao"
              className="font-semibold text-[#C1121F] underline-offset-4 hover:underline"
            >
              Demonstração na hora, sem cadastro
            </a>
          </p>
          <a
            href="#quem-criou"
            className="mt-3 flex items-center justify-center gap-2 text-sm text-[#111111]/60 hover:text-[#111111] sm:justify-start"
          >
            <Award className="h-4 w-4 shrink-0 text-[#C1121F]" aria-hidden="true" />
            Desenvolvido por um professor faixa preta com mais de 30 anos de artes marciais
          </a>
        </motion.div>

        <HeroShowcase />
      </div>
    </section>
  );
}

// Avisos ilustrativos que flutuam em volta da tela (o que o sistema faz sozinho); nomes e valores são de exemplo.
const CHIPS = [
  {
    Icon: Wallet,
    title: "Mensalidade paga",
    text: "Pix confirmado · baixa automática",
    cls: "-right-6 top-[16%]",
    delay: 0.5,
  },
  {
    Icon: QrCode,
    title: "Check-in confirmado",
    text: "Turma das 19h · Jiu-Jitsu",
    cls: "-left-8 top-[50%]",
    delay: 0.9,
  },
  {
    Icon: BellRing,
    title: "Lembrete enviado",
    text: "Vencimento amanhã · WhatsApp",
    cls: "-right-6 bottom-[26%]",
    delay: 1.3,
  },
];

/** Telas reais do sistema trocando sozinhas (HERO_ROTATION), com o selo da demonstração aberta. */
function HeroShowcase() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const t = window.setInterval(() => setIndex((i) => (i + 1) % HERO_ROTATION.length), 3800);
    return () => window.clearInterval(t);
  }, [reduce]);
  const current = HERO_ROTATION[index];
  return (
    <motion.div
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.1 }}
      className="relative min-w-0"
    >
      <div
        aria-hidden="true"
        className="absolute -inset-8 rounded-[3rem] bg-[radial-gradient(closest-side,rgba(193,18,31,0.18),transparent)] blur-2xl"
      />
      <figure className="relative min-w-0 overflow-hidden rounded-2xl border border-black/10 bg-white shadow-[0_40px_80px_-40px_rgba(0,0,0,0.45)]">
        <div
          className="flex items-center gap-1.5 border-b border-black/5 bg-neutral-50 px-4 py-2.5"
          aria-hidden="true"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          <span className="ml-3 truncate rounded-md bg-white px-3 py-0.5 text-[11px] text-[#111111]/40">
            amtdojomanager.com.br/dojo/app
          </span>
        </div>
        {/* A imagem é a porta da demonstração: clicar abre o painel de verdade, com uma academia de exemplo. */}
        <a
          href="/dojo/demonstracao"
          className="group relative block aspect-[16/10] overflow-hidden bg-neutral-100"
          aria-label="Abrir a demonstração do painel, sem cadastro"
        >
          <img
            src={SHOT.dashboard}
            alt="Tela real do painel do AMT Dojo Manager"
            className="absolute inset-0 h-full w-full object-cover object-left-top"
            fetchPriority="high"
            decoding="async"
          />
          <AnimatePresence initial={false}>
            {index > 0 ? (
              <motion.img
                key={current.key}
                src={SHOT[current.key]}
                alt=""
                aria-hidden="true"
                initial={{ opacity: 0, scale: 1.03 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.7, ease: "easeOut" }}
                className="absolute inset-0 h-full w-full object-cover object-left-top"
                decoding="async"
              />
            ) : null}
          </AnimatePresence>
          <span className="absolute inset-0 bg-black/0 transition group-hover:bg-black/25" />
          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-[#111111]/85 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white shadow-lg backdrop-blur">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            Demonstração aberta
          </span>
          <span className="absolute inset-x-0 bottom-4 flex justify-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#C1121F] px-5 py-2.5 text-sm font-extrabold uppercase tracking-wide text-white shadow-xl shadow-[#C1121F]/40 transition-transform group-hover:scale-105">
              <MousePointerClick className="h-4 w-4" aria-hidden="true" />
              Clique e explore o painel
            </span>
          </span>
        </a>
        <figcaption className="flex items-center justify-between gap-3 border-t border-black/5 px-4 py-2.5 text-xs font-medium text-[#111111]/60">
          <span className="truncate">Tela real: {current.label}</span>
          <span className="flex shrink-0 gap-1" aria-hidden="true">
            {HERO_ROTATION.map((r, i) => (
              <span
                key={r.key}
                className={`h-1.5 rounded-full transition-all duration-500 ${i === index ? "w-5 bg-[#C1121F]" : "w-1.5 bg-black/15"}`}
              />
            ))}
          </span>
        </figcaption>
      </figure>
      {CHIPS.map(({ Icon, title, text, cls, delay }) => (
        <motion.div
          key={title}
          aria-hidden="true"
          initial={{ opacity: 0, y: 12, scale: 0.95 }}
          animate={
            reduce ? { opacity: 1, y: 0, scale: 1 } : { opacity: 1, y: [0, -6, 0], scale: 1 }
          }
          transition={
            reduce
              ? { duration: 0.3, delay }
              : {
                  opacity: { duration: 0.4, delay },
                  scale: { duration: 0.4, delay },
                  y: { duration: 4, delay, repeat: Infinity, ease: "easeInOut" },
                }
          }
          className={`pointer-events-none absolute hidden items-center gap-2.5 rounded-2xl border border-black/5 bg-white/95 px-3.5 py-2.5 shadow-xl backdrop-blur md:flex ${cls}`}
        >
          <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-50 text-emerald-600">
            <Icon className="h-4 w-4" />
          </span>
          <span className="leading-tight">
            <span className="flex items-center gap-1 text-xs font-bold text-[#111111]">
              {title} <CheckCircle2 className="h-3 w-3 text-emerald-600" />
            </span>
            <span className="text-[11px] text-[#111111]/55">{text}</span>
          </span>
        </motion.div>
      ))}
    </motion.div>
  );
}
