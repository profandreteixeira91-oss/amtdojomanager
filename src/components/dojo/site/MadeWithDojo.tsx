import { cn } from "@/lib/utils";

// Crédito "feito com AMT Dojo Manager" nas páginas que a academia manda para alunos e pais: o site da academia
// (Comercial › Site da academia), a matrícula online, a página da cobrança e a validação do certificado. Divulgação
// orgânica do Dojo Manager: cada lugar leva o seu utm_source (utm_medium=selo) e, quando há, a academia no
// utm_content, que o funil grava na visita e no cadastro (Control Center › Sistemas › Dojo Manager). Sem
// rel="noreferrer": o Dojo Manager também vê de onde a pessoa veio. O texto do link é a marca, nunca palavras-chave.

export type DojoCreditPlace = "site" | "matricula" | "pagamento" | "certificado";

const PLACES: Record<DojoCreditPlace, { source: string; campaign: string; label: string }> = {
  // o site mantém a campanha de 30/12/2026 para não quebrar o relatório
  site: { source: "site-academia", campaign: "site-feito-com-dojo", label: "Site feito com" },
  matricula: {
    source: "matricula-online",
    campaign: "feito-com-dojo",
    label: "Matrícula online por",
  },
  pagamento: {
    source: "pagina-cobranca",
    campaign: "feito-com-dojo",
    label: "Cobrança enviada pelo",
  },
  certificado: {
    source: "certificado",
    campaign: "feito-com-dojo",
    label: "Certificado emitido pelo",
  },
};

export function dojoCreditUrl(place: DojoCreditPlace, academySlug?: string | null): string {
  const p = PLACES[place];
  const params = new URLSearchParams({
    utm_source: p.source,
    utm_medium: "selo",
    utm_campaign: p.campaign,
  });
  if (academySlug) params.set("utm_content", academySlug.slice(0, 60));
  return `https://amtdojomanager.com.br/dojo?${params.toString()}`;
}

export function dojoSiteCreditUrl(academySlug?: string | null): string {
  return dojoCreditUrl("site", academySlug);
}

export function MadeWithDojo({
  place = "site",
  academySlug,
  tone = "light",
  className,
}: {
  place?: DojoCreditPlace;
  academySlug?: string | null;
  /** light: fundo claro; dark: fundo escuro ou colorido. */
  tone?: "light" | "dark";
  className?: string;
}) {
  return (
    <a
      href={dojoCreditUrl(place, academySlug)}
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
      {PLACES[place].label} <span className="font-semibold">AMT Dojo Manager</span>
    </a>
  );
}
