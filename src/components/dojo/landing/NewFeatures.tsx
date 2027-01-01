import {
  ArrowRight,
  BotMessageSquare,
  CalendarOff,
  ClipboardCheck,
  Globe,
  Radar,
  ReceiptText,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Section, FadeIn } from "./Section";

// Recursos lançados por último (dezembro de 2026 e janeiro de 2027), na página inicial. Cada item é um recurso que já está em produção e
// tem o seu pacote em src/lib/dojo/whats-new.ts; ao lançar algo grande, troque o item mais antigo por ele e mantenha
// DOJO_FEATURES (seo.ts, featureList e llms.txt) e as perguntas de landing-faq.ts no mesmo tom.
type Feature = { Icon: LucideIcon; tag: string; title: string; text: string };

const FEATURES: Feature[] = [
  {
    Icon: BotMessageSquare,
    tag: "Chatbot no WhatsApp",
    title: "Um robô que atende no WhatsApp da academia",
    text: "Responde a mensalidade com o Pix, os horários, a faixa e o que falta para a próxima graduação e marca a aula experimental, com os dados do sistema e sem IA. Você assume a conversa quando quiser. Incluso no Premium.",
  },
  {
    Icon: Globe,
    tag: "Site da academia",
    title: "O site da sua academia, pronto em minutos",
    text: "10 modelos com o seu logo e as suas cores, várias páginas e editor de arrastar. Grade, planos e professores entram sozinhos do sistema. Endereço próprio, cobrado à parte.",
  },
  {
    Icon: Radar,
    tag: "Radar da Academia",
    title: "O que precisa de atenção hoje, no topo do painel",
    text: "Mensalidades atrasadas, alunos sumidos, contas a pagar, aulas experimentais, contratos e aniversários, com atalho para resolver cada um.",
  },
  {
    Icon: ReceiptText,
    tag: "Pix com comprovante",
    title: "O comprovante do Pix dá baixa sozinho",
    text: "O lembrete no WhatsApp leva o Pix copia e cola da sua chave, de qualquer banco. O aluno manda o comprovante, o sistema confere valor e recebedor e dá a baixa (ou deixa para você conferir).",
  },
  {
    Icon: ClipboardCheck,
    tag: "Presença",
    title: "Lista de presença em PDF e alunos faltando",
    text: "Presença e falta por dia de aula, pronta para imprimir, e a lista de quem está faltando muito para você chamar antes que ele cancele.",
  },
  {
    Icon: CalendarOff,
    tag: "Recesso",
    title: "Férias da academia sem dor de cabeça",
    text: "Marque o recesso: os avisos de aula param, as faltas não contam e a frequência dos alunos não cai por causa das férias.",
  },
];

export function NewFeatures() {
  return (
    <Section
      id="novidades"
      eyebrow="Novidades"
      title="O que chegou de novo no Dojo Manager."
      description="Recursos lançados nas últimas semanas, já incluídos para as academias que usam o sistema."
      className="bg-[#f6f6f7]"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ Icon, tag, title, text }, i) => (
          <FadeIn key={tag} delay={i * 0.04}>
            <article className="h-full rounded-2xl border border-black/[0.06] bg-white p-6 transition hover:-translate-y-0.5 hover:shadow-lg">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#C1121F]/10 text-[#C1121F]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold uppercase tracking-wider text-[#C1121F]">
                  {tag}
                </span>
              </div>
              <h3 className="mt-4 text-lg font-bold leading-snug text-[#111111]">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#111111]/65">{text}</p>
            </article>
          </FadeIn>
        ))}
      </div>
      <FadeIn className="mt-10 flex flex-col items-center justify-center gap-3 text-center sm:flex-row sm:gap-8">
        <p className="flex items-center gap-2 text-sm font-medium text-[#111111]/70">
          <Wrench className="h-4 w-4 text-[#C1121F]" aria-hidden="true" />
          Implantação assistida grátis: a nossa equipe cadastra planos, turmas e alunos para você.
        </p>
        <a
          href="/dojo/demonstracao"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[#C1121F] underline-offset-4 hover:underline"
        >
          Ver tudo isso por dentro <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </FadeIn>
    </Section>
  );
}
