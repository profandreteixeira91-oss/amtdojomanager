import { ArrowRight, Handshake, Infinity as InfinityIcon, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FadeIn } from "./Section";

// Chamada do Parceiros AMT na página inicial (decisão do dono em 31/12/2026). As regras e o cadastro ficam em
// /dojo/parceiros: os números aqui (25%, 12 meses, Pix mensal) são os da página e de amt-partners/commission.ts.
export function PartnersBand() {
  return (
    <section id="parceiros" className="scroll-mt-20 px-4 pb-16 pt-6 md:px-6 md:pb-20 md:pt-10">
      <FadeIn>
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-[#111111] px-6 py-10 text-white md:px-12 md:py-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#C1121F]/30 blur-3xl"
          />
          <div className="relative grid items-center gap-10 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <span className="inline-block rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white/80">
                Parceiros AMT
              </span>
              <h2 className="mt-4 text-3xl font-black leading-tight tracking-tight md:text-4xl">
                Conhece donos de academia?{" "}
                <span className="text-[#ff4d58]">Ganhe 25% por 12 meses.</span>
              </h2>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-white/65">
                Professores, contadores, federações, lojas e criadores de conteúdo indicam o AMT
                Dojo Manager e recebem 25% do que cada academia pagar no primeiro ano, por Pix, todo
                mês. A academia indicada ainda testa 30 dias grátis, com a implantação por nossa
                conta.
              </p>
              <Button
                asChild
                size="lg"
                className="group mt-8 min-h-12 w-full rounded-full bg-[#C1121F] px-7 text-base font-extrabold uppercase tracking-wide text-white shadow-lg shadow-[#C1121F]/30 hover:bg-[#a30f1a] sm:w-auto"
              >
                <a href="/dojo/parceiros">
                  Conhecer o programa
                  <ArrowRight
                    className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </a>
              </Button>
            </div>
            <ul className="grid gap-3">
              {[
                {
                  Icon: Handshake,
                  title: "Grátis para participar",
                  text: "Sem CNPJ obrigatório e sem meta.",
                },
                {
                  Icon: Wallet,
                  title: "Pix todo mês",
                  text: "Com o extrato das academias e dos valores.",
                },
                {
                  Icon: InfinityIcon,
                  title: "Sem limite",
                  text: "Cada academia que assinar gera comissão.",
                },
              ].map(({ Icon, title, text }) => (
                <li
                  key={title}
                  className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4"
                >
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#C1121F]/20 text-[#ff4d58]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-bold">{title}</span>
                    <span className="block text-sm text-white/60">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </FadeIn>
    </section>
  );
}
