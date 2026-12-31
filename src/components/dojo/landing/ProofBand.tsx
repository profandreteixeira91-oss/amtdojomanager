import { useEffect, useRef, useState } from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";

// Números do produto logo abaixo do hero, com contagem animada ao aparecer. Só fatos verificáveis do sistema e da
// oferta (nada de "clientes" ou "faturamento" sem fonte): ao mudar teste, modelos ou implantação, mude aqui também.
type Stat = { value: number; prefix?: string; suffix?: string; label: string };

const STATS: Stat[] = [
  { value: 14, label: "dias de teste grátis, sem cartão de crédito" },
  { value: 0, prefix: "R$ ", label: "de implantação: a nossa equipe cadastra tudo para você" },
  { value: 30, suffix: "+", label: "anos de artes marciais de quem criou o sistema" },
  { value: 10, label: "modelos prontos para o site da sua academia" },
];

function Counter({ value, prefix = "", suffix = "" }: Omit<Stat, "label">) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!inView || reduce || value === 0) return;
    const controls = animate(0, value, {
      duration: 1.4,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setShown(Math.round(v)),
    });
    return () => controls.stop();
  }, [inView, reduce, value]);
  return (
    <span ref={ref} className="tabular-nums">
      {prefix}
      {shown}
      {suffix}
    </span>
  );
}

export function ProofBand() {
  return (
    <section
      aria-label="O Dojo Manager em números"
      className="border-y border-black/5 bg-white px-4 py-10 md:px-6 md:py-14"
    >
      <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4">
        {STATS.map((s) => (
          <div key={s.label} className="flex flex-col-reverse items-center justify-end text-center">
            <dd className="mt-2 max-w-[15rem] text-sm leading-snug text-[#111111]/60">{s.label}</dd>
            <dt className="text-4xl font-black tracking-tight text-[#C1121F] md:text-5xl">
              <Counter value={s.value} prefix={s.prefix} suffix={s.suffix} />
            </dt>
          </div>
        ))}
      </dl>
    </section>
  );
}
