import { useEffect, useRef, useState } from "react";
import {
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { Laptop, MonitorSmartphone, Smartphone } from "lucide-react";

import { cn } from "@/lib/utils";

// "No computador e no celular": um notebook que abre com a rolagem e um celular que sobe ao lado, os dois mostrando a
// mesma tela real do painel (public/dojo-shots: computador 2880×1800 e celular 540×1169, capturados da demonstração
// aberta). As telas trocam sozinhas depois que o notebook abre; os botões escolhem uma. Com "reduzir movimento", tudo
// aparece aberto e parado. Ao trocar uma tela do painel, capture de novo o par (computador e celular).

const SCREENS = [
  {
    id: "painel",
    label: "Painel",
    desktop: "/dojo-shots/dashboard.webp",
    mobile: "/dojo-shots/mobile-dashboard.webp",
  },
  {
    id: "alunos",
    label: "Alunos",
    desktop: "/dojo-shots/students.webp",
    mobile: "/dojo-shots/mobile-students.webp",
  },
  {
    id: "financeiro",
    label: "Financeiro",
    desktop: "/dojo-shots/finance.webp",
    mobile: "/dojo-shots/mobile-finance.webp",
  },
  {
    id: "checkin",
    label: "Check-in",
    desktop: "/dojo-shots/checkin.webp",
    mobile: "/dojo-shots/mobile-checkin.webp",
  },
] as const;

const ROTATE_MS = 4200;

export function DevicesShowcase() {
  const reduce = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: stage, offset: ["start 0.95", "start 0.3"] });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 24, mass: 0.4 });
  // Tampa: deitada (fechada) -> em pé. O celular sobe depois que a tampa passa da metade.
  const lid = useTransform(progress, [0.05, 0.75], [-92, 0]);
  const lidShade = useTransform(progress, [0.05, 0.6], [0.85, 0]);
  const phoneY = useTransform(progress, [0.45, 1], [160, 0]);
  const phoneRotate = useTransform(progress, [0.45, 1], [10, -4]);
  const phoneOpacity = useTransform(progress, [0.45, 0.75], [0, 1]);
  const glow = useTransform(progress, [0.4, 1], [0, 1]);

  const opened = useInView(stage, { amount: 0.6 });
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (reduce || paused || !opened) return;
    const t = window.setInterval(() => setActive((i) => (i + 1) % SCREENS.length), ROTATE_MS);
    return () => window.clearInterval(t);
  }, [reduce, paused, opened]);

  const still = !!reduce;

  return (
    <section
      id="multiplataforma"
      aria-labelledby="multiplataforma-titulo"
      className="relative overflow-hidden bg-gradient-to-b from-white via-neutral-50 to-white py-20 md:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 md:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-[#C1121F]">
            <MonitorSmartphone className="h-3.5 w-3.5" /> Computador e celular
          </p>
          <h2
            id="multiplataforma-titulo"
            className="mt-4 text-3xl font-black tracking-tight text-[#111111] md:text-5xl"
          >
            A academia inteira na palma da mão.
          </h2>
          <p className="mt-4 text-base leading-7 text-[#111111]/65 md:text-lg">
            O mesmo painel, com os mesmos dados, no computador da recepção ou no celular, no tatame.
            Abre no navegador, sem instalar nada, e pode virar um app na tela inicial do celular.
          </p>
        </div>

        <div
          ref={stage}
          className="relative mx-auto mt-14 max-w-5xl md:mt-20"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          {/* Brilho atrás dos aparelhos */}
          <motion.div
            aria-hidden
            style={still ? undefined : { opacity: glow }}
            className="pointer-events-none absolute inset-x-[8%] top-[12%] bottom-0 rounded-full bg-[radial-gradient(closest-side,rgba(193,18,31,0.18),transparent)] blur-2xl"
          />

          {/* Notebook */}
          <div className="relative mx-auto w-[92%] md:w-[84%]" style={{ perspective: "2200px" }}>
            <motion.div
              style={
                still
                  ? undefined
                  : { rotateX: lid, transformOrigin: "50% 100%", transformStyle: "preserve-3d" }
              }
              className="relative"
            >
              <div className="rounded-t-[18px] rounded-b-md border border-black/80 bg-[#0d0d0d] p-[1.6%] pb-[2.2%] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.55)]">
                <div
                  className="mx-auto mb-[0.8%] h-1.5 w-1.5 rounded-full bg-neutral-700"
                  aria-hidden
                />
                <div className="relative aspect-[16/10] overflow-hidden rounded-[4px] bg-neutral-100">
                  {SCREENS.map((s, i) => (
                    <img
                      key={s.id}
                      src={s.desktop}
                      alt={`Tela real do AMT Dojo Manager no computador: ${s.label}`}
                      width={2880}
                      height={1800}
                      loading="lazy"
                      decoding="async"
                      className={cn(
                        "absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-700",
                        i === active ? "opacity-100" : "opacity-0",
                      )}
                    />
                  ))}
                  {/* Sombra da tampa ainda fechando */}
                  <motion.div
                    aria-hidden
                    style={still ? { opacity: 0 } : { opacity: lidShade }}
                    className="absolute inset-0 bg-black"
                  />
                </div>
              </div>
            </motion.div>
            {/* Base com teclado (vista de frente) */}
            <div className="relative -mx-[7%]">
              <div className="h-3 rounded-b-[18px] bg-gradient-to-b from-neutral-300 via-neutral-200 to-neutral-400 shadow-[0_24px_40px_-18px_rgba(0,0,0,0.5)] md:h-4" />
              <div
                aria-hidden
                className="absolute left-1/2 top-0 h-1.5 w-[16%] -translate-x-1/2 rounded-b-lg bg-neutral-400/80"
              />
            </div>
          </div>

          {/* Celular */}
          <motion.div
            style={still ? undefined : { y: phoneY, rotate: phoneRotate, opacity: phoneOpacity }}
            className="absolute -bottom-6 right-0 w-[28%] max-w-[230px] sm:right-[2%] md:-bottom-10 md:right-[4%] md:w-[22%]"
          >
            <div className="rounded-[2.1rem] border border-black/80 bg-[#0d0d0d] p-[5%] shadow-[0_40px_70px_-25px_rgba(0,0,0,0.6)]">
              <div className="relative aspect-[540/1169] overflow-hidden rounded-[1.6rem] bg-white">
                {SCREENS.map((s, i) => (
                  <img
                    key={s.id}
                    src={s.mobile}
                    alt={`Tela real do AMT Dojo Manager no celular: ${s.label}`}
                    width={540}
                    height={1169}
                    loading="lazy"
                    decoding="async"
                    className={cn(
                      "absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-700",
                      i === active ? "opacity-100" : "opacity-0",
                    )}
                  />
                ))}
                <div
                  aria-hidden
                  className="absolute left-1/2 top-[1.2%] h-[2.6%] w-[30%] -translate-x-1/2 rounded-full bg-[#0d0d0d]"
                />
              </div>
            </div>
          </motion.div>
        </div>

        {/* Escolha da tela */}
        <div className="mt-16 flex flex-col items-center gap-4 md:mt-20">
          <div
            role="tablist"
            aria-label="Telas do sistema"
            className="inline-flex max-w-full gap-0.5 rounded-full border border-black/10 bg-white p-1 shadow-sm sm:gap-1"
          >
            {SCREENS.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i === active}
                onClick={() => {
                  setActive(i);
                  setPaused(true);
                }}
                className={cn(
                  "relative shrink-0 overflow-hidden rounded-full px-3 py-2 text-[13px] font-semibold transition-colors sm:px-4 sm:text-sm",
                  i === active
                    ? "bg-[#111111] text-white"
                    : "text-[#111111]/65 hover:text-[#111111]",
                )}
              >
                {s.label}
                {i === active && !still && !paused && opened ? (
                  <motion.span
                    key={`bar-${active}`}
                    aria-hidden
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: ROTATE_MS / 1000, ease: "linear" }}
                    className="absolute inset-x-3 bottom-1 h-0.5 origin-left rounded-full bg-[#C1121F]"
                  />
                ) : null}
              </button>
            ))}
          </div>
          <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center text-xs text-[#111111]/50">
            <span className="inline-flex items-center gap-1.5">
              <Laptop className="h-3.5 w-3.5" /> Computador
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5" /> Celular
            </span>
            <span>Telas reais, com uma academia de demonstração</span>
          </p>
        </div>
      </div>
    </section>
  );
}
