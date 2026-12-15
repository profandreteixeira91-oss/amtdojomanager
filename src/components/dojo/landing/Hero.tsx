import { motion } from "framer-motion";
import { ArrowRight, Award, Eye, MousePointerClick } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SHOT } from "./shots";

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
          <span className="inline-block rounded-full border border-[#C1121F]/20 bg-[#C1121F]/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#C1121F]">
            Gestão para academias de artes marciais
          </span>
          <h1 className="mt-4 text-[1.875rem] md:mt-5 md:text-[2rem] font-black leading-[1.08] tracking-tight text-[#111111] sm:text-5xl lg:text-[3.5rem]">
            Seu dojo mais organizado.{" "}
            <span className="text-[#C1121F]">Sua gestão sob controle.</span>
          </h1>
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

        <motion.figure
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="min-w-0 overflow-hidden rounded-2xl border border-black/10 bg-white shadow-[0_40px_80px_-40px_rgba(0,0,0,0.35)]"
        >
          {/* A imagem é a porta da demonstração: clicar abre o painel de verdade, com uma academia de exemplo. */}
          <a
            href="/dojo/demonstracao"
            className="group relative block aspect-[16/10] bg-neutral-100"
            aria-label="Abrir a demonstração do painel, sem cadastro"
          >
            <img
              src={SHOT.dashboard}
              alt="Tela real do painel do AMT Dojo Manager"
              className="h-full w-full object-cover object-left-top transition duration-300 group-hover:scale-[1.015] group-hover:brightness-75"
              fetchPriority="high"
              decoding="async"
            />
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
          <figcaption className="border-t border-black/5 px-4 py-2.5 text-xs font-medium text-[#111111]/60">
            Painel do dono da academia · abra a demonstração e navegue à vontade: academia de
            exemplo, sem cadastro e sem salvar nada
          </figcaption>
        </motion.figure>
      </div>
    </section>
  );
}
