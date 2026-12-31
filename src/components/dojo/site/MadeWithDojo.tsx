import { cn } from "@/lib/utils";

// Crédito no rodapé do site da academia (Comercial › Site da academia): "Site feito com AMT Dojo Manager", com link
// para a página do sistema. Divulgação orgânica do Dojo Manager: cada site leva a academia no utm_content, que o funil
// grava na visita e no cadastro (Control Center › Sistemas › Dojo Manager). Sem rel="noreferrer": o Dojo Manager também
// vê de que site a pessoa veio. O texto do link é a marca, nunca palavras-chave.

export function dojoSiteCreditUrl(academySlug?: string | null): string {
  const params = new URLSearchParams({
    utm_source: "site-academia",
    utm_medium: "selo",
    utm_campaign: "site-feito-com-dojo",
  });
  if (academySlug) params.set("utm_content", academySlug.slice(0, 60));
  return `https://amtdojomanager.com.br/dojo?${params.toString()}`;
}

export function MadeWithDojo({
  academySlug,
  tone = "light",
  className,
}: {
  academySlug?: string | null;
  /** light: fundo claro; dark: fundo escuro ou colorido. */
  tone?: "light" | "dark";
  className?: string;
}) {
  return (
    <a
      href={dojoSiteCreditUrl(academySlug)}
      target="_blank"
      rel="noopener"
      title="AMT Dojo Manager: sistema de gestão para academias de artes marciais"
      className={cn(
        "inline-flex items-center gap-1 text-[11px] transition-colors",
        tone === "light"
          ? "text-[#111111]/50 hover:text-[#C1121F]"
          : "text-white/60 hover:text-white",
        className,
      )}
    >
      Site feito com <span className="font-semibold">AMT Dojo Manager</span>
    </a>
  );
}
