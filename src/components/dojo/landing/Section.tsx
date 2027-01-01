import { motion } from "framer-motion";
import type { ReactNode } from "react";

type Props = {
  id?: string;
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
  align?: "left" | "center";
  /**
   * Mesmo fundo da seção de cima: só a margem de baixo dela separa as duas (sem isso as duas margens somam ~224px
   * de branco vazio no computador). Faixas de fundo diferente mantêm as duas margens.
   */
  flush?: boolean;
};

export function Section({ id, eyebrow, title, description, children, className = "", align = "center", flush = false }: Props) {
  const spacing = flush ? "pt-6 pb-14 md:pt-10 md:pb-28" : "py-14 md:py-28";
  return (
    <section id={id} className={`px-4 md:px-6 ${spacing} ${className}`}>
      <div className="mx-auto max-w-7xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.5 }}
          className={`mb-8 max-w-3xl md:mb-12 ${align === "center" ? "mx-auto text-center" : ""}`}
        >
          {eyebrow && (
            <span className="inline-block rounded-full border border-[#C1121F]/20 bg-[#C1121F]/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#C1121F]">
              {eyebrow}
            </span>
          )}
          <h2 className="mt-4 text-3xl font-bold tracking-tight md:text-4xl lg:text-5xl">
            {title}
          </h2>
          {description && <p className="mt-4 text-base opacity-70 md:text-lg">{description}</p>}
        </motion.div>
        {children}
      </div>
    </section>
  );
}

export function FadeIn({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
