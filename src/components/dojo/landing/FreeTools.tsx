import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, Calculator, Swords, Timer, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Section, FadeIn } from "./Section";

type FreeTool = {
  to:
    | "/ferramentas/calculadora-ticket-medio"
    | "/ferramentas/cronometro-de-rounds"
    | "/ferramentas/gerador-de-chaves"
    | "/ferramentas/grade-de-horarios";
  title: string;
  description: string;
  cta: string;
  Icon: LucideIcon;
};

// Ferramentas públicas (/ferramentas/*): grátis, sem login e sem salvar nada. Ao criar uma, inclua aqui, no rodapé
// (Footer.tsx) e em DOJO_PUBLIC_PAGES (src/lib/dojo/seo.ts).
const TOOLS: FreeTool[] = [
  {
    to: "/ferramentas/cronometro-de-rounds",
    title: "Cronômetro de Rounds",
    description:
      "Rounds, descanso e aviso de fim de round com gongo e tela cheia para a TV do tatame. Modelos prontos para jiu-jitsu, muay thai, boxe, MMA, judô e tabata.",
    cta: "Abrir o cronômetro",
    Icon: Timer,
  },
  {
    to: "/ferramentas/gerador-de-chaves",
    title: "Gerador de Chaves",
    description:
      "Chave do campeonato interno ou da seletiva em segundos: sorteio, colegas de equipe separados, byes automáticos, resultados, pódio e impressão.",
    cta: "Montar uma chave",
    Icon: Swords,
  },
  {
    to: "/ferramentas/grade-de-horarios",
    title: "Grade de Horários em Imagem",
    description:
      "Monte a grade da semana e baixe uma arte pronta para o story, o feed e o WhatsApp, com a sua logo e as suas cores.",
    cta: "Montar minha grade",
    Icon: CalendarDays,
  },
  {
    to: "/ferramentas/calculadora-ticket-medio",
    title: "Calculadora de Ticket Médio",
    description:
      "Descubra quanto cada aluno gera de receita para sua academia e estime quanto você precisa cobrar para cobrir os custos e alcançar seu objetivo de lucro.",
    cta: "Calcular meu ticket médio",
    Icon: Calculator,
  },
];

/** Seção "Ferramentas gratuitas" da landing do Dojo Manager. */
export function FreeTools() {
  return (
    <Section
      flush
      id="ferramentas"
      eyebrow="Grátis"
      title="Ferramentas gratuitas para o seu dojo."
      description="Use à vontade, sem cadastro: ferramentas práticas para o treino e para entender os números da sua academia."
      className="bg-[#FAFAFA]"
    >
      <div className="mx-auto grid max-w-7xl gap-5 md:grid-cols-2 xl:grid-cols-4">
        {TOOLS.map(({ to, title, description, cta, Icon }, index) => (
          <FadeIn key={to} delay={index * 0.08} className="h-full">
            <article className="flex h-full flex-col gap-5 rounded-3xl border border-black/10 bg-white p-7 shadow-sm md:p-8">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#C1121F]/10 text-[#C1121F]">
                <Icon className="h-7 w-7" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-xl font-bold tracking-tight">{title}</h3>
                <p className="mt-2 text-sm text-[#111111]/65 md:text-base">{description}</p>
              </div>
              <Button
                asChild
                size="lg"
                className="group min-h-12 self-start rounded-full bg-[#C1121F] px-6 font-bold text-white hover:bg-[#a30f1a]"
              >
                <Link to={to}>
                  {cta}
                  <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </Button>
            </article>
          </FadeIn>
        ))}
      </div>
    </Section>
  );
}
