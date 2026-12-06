import { Swords, Smartphone, FileSignature, ShieldCheck, Award } from "lucide-react";
import { Section, FadeIn } from "./Section";

const items = [
  { icon: Swords, title: "Feito para artes marciais", desc: "Faixas, graus, modalidades e graduações fazem parte do sistema." },
  { icon: Smartphone, title: "App do aluno incluso", desc: "Check-in, mensalidades, contratos e avisos no celular do aluno." },
  { icon: FileSignature, title: "Contratos e certificados", desc: "Editores próprios, sem depender de outros programas." },
  { icon: ShieldCheck, title: "Acesso por função", desc: "Dono, professores e recepção veem apenas o que precisam." },
];

export function Differentiators() {
  return (
    <Section id="diferenciais" eyebrow="Diferenciais" title="Pensado para a rotina do tatame." className="bg-[#111111] text-white">
      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((it, i) => (
          <FadeIn key={it.title} delay={i * 0.05}>
            <it.icon className="h-6 w-6 text-[#C1121F]" strokeWidth={1.8} aria-hidden="true" />
            <h3 className="mt-4 text-lg font-semibold">{it.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-white/60">{it.desc}</p>
          </FadeIn>
        ))}
      </div>

      {/* Quem desenvolveu o sistema (texto aprovado pelo dono; também resumido no Hero). */}
      <FadeIn className="mt-14 md:mt-20">
        <figure id="quem-criou" className="mx-auto flex max-w-4xl flex-col items-center gap-6 rounded-3xl border border-white/10 bg-white/[0.04] p-7 text-center md:flex-row md:p-10 md:text-left">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-[#C1121F]/15 text-[#C1121F] ring-1 ring-[#C1121F]/30">
            <Award className="h-10 w-10" strokeWidth={1.6} aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C1121F]">Feito por quem é do tatame</p>
            <blockquote className="mt-3 text-xl font-semibold leading-snug md:text-2xl">
              O AMT Dojo Manager foi desenvolvido por um professor faixa preta com mais de 30 anos de experiência nas artes
              marciais e 20 anos dando aulas.
            </blockquote>
            <figcaption className="mt-3 text-sm leading-relaxed text-white/60">
              Por isso o sistema fala a língua da academia: faixas, graus, exames, competições e a rotina de quem está no
              tatame todos os dias.
            </figcaption>
          </div>
        </figure>
      </FadeIn>
    </Section>
  );
}
