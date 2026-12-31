import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowRight, BotMessageSquare, MessageCircle, Rocket, Wrench } from "lucide-react";

// "Você não começa sozinho": o caminho depois do cadastro (teste, implantação assistida, tutorial/assistente e suporte).
// A linha vermelha se desenha conforme a rolagem. As regras de cada passo: implantação em /dojo/app/implantacao
// (AGENTS.md › Implantação assistida), Assistente virtual em src/lib/dojo/assistant.
const STEPS = [
  {
    Icon: Rocket,
    title: "Crie a conta em 2 minutos",
    text: "Teste grátis de 14 dias com tudo do plano escolhido, sem cartão de crédito.",
  },
  {
    Icon: Wrench,
    title: "A gente coloca a academia no sistema",
    text: "Na implantação assistida, grátis, você manda a lista de alunos, planos e turmas e a nossa equipe cadastra.",
  },
  {
    Icon: BotMessageSquare,
    title: "Aprenda usando",
    text: "O Tutorial guiado mostra o caminho tela por tela e o Assistente virtual responde as dúvidas na hora.",
  },
  {
    Icon: MessageCircle,
    title: "Suporte de gente de verdade",
    text: "Atendimento humano pelo WhatsApp, com quem conhece a rotina de uma academia de luta.",
  },
];

export function Onboarding() {
  const ref = useRef<HTMLOListElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 80%", "end 60%"] });
  const scale = useTransform(scrollYProgress, [0, 1], reduce ? [1, 1] : [0, 1]);
  return (
    <section id="comecar" className="scroll-mt-20 bg-white px-4 py-16 md:px-6 md:py-28">
      <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[0.85fr_1fr] lg:gap-20">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <span className="inline-block rounded-full border border-[#C1121F]/20 bg-[#C1121F]/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#C1121F]">
            Do teste ao dia a dia
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#111111] md:text-4xl lg:text-5xl">
            Você não começa sozinho.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#111111]/65 md:text-lg">
            Trocar de sistema (ou largar a planilha) dá trabalho. Por isso a parte pesada fica com a
            nossa equipe, sem custo.
          </p>
          <a
            href="/dojo/planos"
            className="group mt-8 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#C1121F] px-7 text-sm font-extrabold uppercase tracking-wide text-white shadow-lg shadow-[#C1121F]/25 transition-colors hover:bg-[#a30f1a]"
          >
            Começar teste grátis
            <ArrowRight
              className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </a>
        </div>
        <ol ref={ref} className="relative space-y-10 pl-16">
          <div
            aria-hidden="true"
            className="absolute bottom-6 left-[1.4rem] top-6 w-0.5 bg-black/10"
          />
          <motion.div
            aria-hidden="true"
            style={{ scaleY: scale }}
            className="absolute bottom-6 left-[1.4rem] top-6 w-0.5 origin-top bg-[#C1121F]"
          />
          {STEPS.map(({ Icon, title, text }, i) => (
            <motion.li
              key={title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.5, delay: i * 0.05 }}
              className="relative"
            >
              <span className="absolute -left-16 top-0 grid h-12 w-12 place-items-center rounded-full bg-[#C1121F] text-white shadow-lg shadow-[#C1121F]/25 ring-8 ring-white">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="text-xs font-bold uppercase tracking-wider text-[#C1121F]">
                Passo {i + 1}
              </p>
              <h3 className="mt-1 text-xl font-bold text-[#111111]">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#111111]/65 md:text-base">{text}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
