import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/**
 * Base visual do app do aluno: cabeçalho de tela, cartões, títulos de seção, estados vazios e
 * esqueletos. Todas as telas usam estes blocos para manter o mesmo acabamento no celular.
 * A cor da academia vem de `--sa-primary` (StudentThemeProvider).
 */

export const brand = "var(--sa-primary, #dc2626)";
/** Fundo suave na cor da academia (ex.: 12% → chip, ícone). */
export const brandTint = (pct = 12) => `color-mix(in oklab, var(--sa-primary, #dc2626) ${pct}%, transparent)`;

export function PageHeader({
  title,
  subtitle,
  icon: Icon,
  action,
}: {
  title: string;
  subtitle?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
}) {
  return (
    <header className="flex min-w-0 items-start gap-3 pt-1">
      {Icon && (
        <span
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl"
          style={{ background: brandTint(12), color: brand }}
        >
          <Icon className="h-5 w-5" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[22px] font-extrabold leading-tight tracking-tight" style={{ color: "var(--sa-title, #0a0a0a)" }}>
          {title}
        </h1>
        {subtitle && <p className="mt-0.5 text-[13px] leading-snug text-neutral-500">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}

export function Card({
  children,
  className = "",
  as: As = "div",
  style,
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "li" | "article";
  style?: React.CSSProperties;
}) {
  return (
    <As
      className={`min-w-0 rounded-[22px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04),0_10px_30px_-18px_rgba(0,0,0,0.18)] ring-1 ring-black/[0.05] ${className}`}
      style={{ background: "var(--sa-card, #ffffff)", ...style }}
    >
      {children}
    </As>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
      <h2 className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-400">
        {children}
      </h2>
      {action}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Card className="px-6 py-10 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-neutral-100 text-neutral-400">
        <Icon className="h-6 w-6" />
      </span>
      <p className="mt-4 text-[15px] font-semibold text-neutral-800">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-xs text-[13px] leading-relaxed text-neutral-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}

export function ListSkeleton({ rows = 3, height = 76 }: { rows?: number; height?: number }) {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="animate-pulse rounded-[22px] bg-neutral-200/60" style={{ height }} />
      ))}
    </div>
  );
}

type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "brand";
const TONES: Record<Exclude<Tone, "brand">, string> = {
  neutral: "bg-neutral-100 text-neutral-600",
  success: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100",
  warning: "bg-amber-50 text-amber-800 ring-1 ring-amber-100",
  danger: "bg-red-50 text-red-700 ring-1 ring-red-100",
  info: "bg-sky-50 text-sky-700 ring-1 ring-sky-100",
};

export function Pill({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  if (tone === "brand") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide" style={{ background: brandTint(12), color: brand }}>
        {children}
      </span>
    );
  }
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${TONES[tone]}`}>
      {children}
    </span>
  );
}

/** Abas em formato de pílula, com área de toque confortável no celular. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string; badge?: number }>;
}) {
  return (
    <div className="grid w-full gap-1 rounded-2xl bg-neutral-200/60 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={`flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-semibold transition ${
              active ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500"
            }`}
          >
            <span className="truncate">{o.label}</span>
            {o.badge ? (
              <span className="rounded-full px-1.5 text-[10px] font-bold text-white" style={{ background: brand }}>
                {o.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export const brl = (v: number | string | null | undefined) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v ?? 0));

export const WEEKDAYS = [
  { i: 1, short: "Seg", long: "Segunda-feira" },
  { i: 2, short: "Ter", long: "Terça-feira" },
  { i: 3, short: "Qua", long: "Quarta-feira" },
  { i: 4, short: "Qui", long: "Quinta-feira" },
  { i: 5, short: "Sex", long: "Sexta-feira" },
  { i: 6, short: "Sáb", long: "Sábado" },
  { i: 0, short: "Dom", long: "Domingo" },
] as const;

export const hhmm = (v: string | null | undefined) => (v ? v.slice(0, 5) : "");
