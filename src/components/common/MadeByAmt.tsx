import { cn } from "@/lib/utils";
import { amtSistemasUrl, type MadeByAmtSource } from "@/lib/amt-sistemas";

// Selo "Desenvolvido pela AMT Sistemas" (link e UTM em src/lib/amt-sistemas.ts). Sem rel="noreferrer": o site de
// destino também vê de onde a pessoa veio.

export function MadeByAmt({
  source,
  tone = "light",
  className,
}: {
  source: MadeByAmtSource;
  /** light: fundo claro; dark: fundo escuro ou colorido. */
  tone?: "light" | "dark";
  className?: string;
}) {
  return (
    <a
      href={amtSistemasUrl(source)}
      target="_blank"
      rel="noopener"
      title="AMT Sistemas: sites, sistemas e automações sob medida"
      className={cn(
        "inline-flex items-center gap-1 text-[11px] transition-colors",
        tone === "light"
          ? "text-[#111111]/45 hover:text-[#C1121F]"
          : "text-white/55 hover:text-white",
        className,
      )}
    >
      Desenvolvido pela <span className="font-semibold">AMT Sistemas</span>
    </a>
  );
}
