/**
 * Blocos visuais do perfil do aluno (/dojo/app/students/$id): painéis, campos de leitura, navegação por seções e
 * indicadores. Sem regra de negócio — só apresentação.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Painel padrão das seções do perfil (título + ação opcional à direita). */
export function Panel({
  title, icon: Icon, action, description, children, className, bodyClassName,
}: {
  title: string;
  icon?: any;
  action?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("rounded-2xl border border-neutral-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]", className)}>
      <header className="flex items-start justify-between gap-3 px-4 pb-2 pt-4 sm:px-5">
        <div className="flex min-w-0 items-start gap-2.5">
          {Icon && (
            <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-red-50 text-red-600 ring-1 ring-red-100">
              <Icon className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-semibold tracking-tight text-neutral-900">{title}</h3>
            {description && <p className="mt-0.5 text-xs text-neutral-500">{description}</p>}
          </div>
        </div>
        {action && <div className="flex shrink-0 items-center gap-1.5">{action}</div>}
      </header>
      <div className={cn("px-4 pb-4 pt-2 sm:px-5 sm:pb-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function InfoGrid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3", cols === 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2")}>
      {children}
    </dl>
  );
}

/** Campo de leitura: rótulo pequeno em cima, valor embaixo. Vazio vira "—" esmaecido. */
export function Info({ label, value, wide }: { label: string; value: unknown; wide?: boolean }) {
  const v = value === true ? "Sim" : value === false ? "Não" : value;
  const empty = v === null || v === undefined || v === "" || (typeof v === "object" && !isNode(v));
  return (
    <div className={cn("min-w-0", wide && "sm:col-span-full")}>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">{label}</dt>
      <dd className={cn("mt-0.5 break-words text-sm", empty ? "text-neutral-300" : "text-neutral-900")}>
        {empty ? "—" : isNode(v) ? (v as ReactNode) : String(v)}
      </dd>
    </div>
  );
}
function isNode(v: unknown) {
  return typeof v === "object" && v !== null && "$$typeof" in (v as object);
}

export function EmptyState({ icon: Icon, title, hint, action }: { icon?: any; title: string; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-neutral-200 bg-neutral-50/60 px-4 py-8 text-center">
      {Icon && <Icon className="mb-2 h-7 w-7 text-neutral-300" />}
      <div className="text-sm font-medium text-neutral-700">{title}</div>
      {hint && <p className="mt-1 max-w-sm text-xs text-neutral-500">{hint}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function MiniStat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "ok" | "warn" | "danger" }) {
  const valueCls = tone === "ok" ? "text-emerald-700" : tone === "warn" ? "text-amber-700" : tone === "danger" ? "text-red-700" : "text-neutral-900";
  return (
    <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/50 px-3 py-2.5">
      <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">{label}</div>
      <div className={cn("mt-1 text-lg font-bold leading-tight tabular-nums", valueCls)}>{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-neutral-500">{hint}</div>}
    </div>
  );
}

/** Indicador do topo. Clicável quando leva a uma seção. */
export function Kpi({
  icon: Icon, label, value, hint, tone, onClick,
}: {
  icon: any; label: string; value: ReactNode; hint?: ReactNode; tone?: "ok" | "warn" | "danger"; onClick?: () => void;
}) {
  const iconCls =
    tone === "ok" ? "bg-emerald-50 text-emerald-600" : tone === "warn" ? "bg-amber-50 text-amber-600"
      : tone === "danger" ? "bg-red-50 text-red-600" : "bg-neutral-100 text-neutral-600";
  const valueCls =
    tone === "ok" ? "text-emerald-700" : tone === "warn" ? "text-amber-700" : tone === "danger" ? "text-red-700" : "text-neutral-950";
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "group flex w-[150px] shrink-0 snap-start flex-col rounded-2xl sm:w-auto sm:min-w-0 border border-neutral-200/80 bg-white p-3.5 text-left shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition",
        onClick && "hover:-translate-y-0.5 hover:border-red-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={cn("grid h-8 w-8 place-items-center rounded-lg", iconCls)}><Icon className="h-4 w-4" /></span>
        {onClick && <ChevronRight className="h-4 w-4 text-neutral-300 transition group-hover:translate-x-0.5 group-hover:text-red-500" />}
      </div>
      <div className={cn("mt-3 truncate text-xl font-bold leading-none tracking-tight tabular-nums sm:text-2xl", valueCls)}>{value ?? "—"}</div>
      <div className="mt-1.5 truncate text-[11px] font-medium text-neutral-500">{label}</div>
      {hint && <div className="mt-0.5 truncate text-[11px] text-neutral-400">{hint}</div>}
    </Tag>
  );
}

export type NavItem<K extends string> = { key: K; label: string; icon?: any; badge?: number | null; badgeTone?: "danger" | "neutral" };

/** Barra de seções principal do perfil (rolagem horizontal no celular). */
export function SectionNav<K extends string>({ items, value, onChange, id }: { items: NavItem<K>[]; value: K; onChange: (k: K) => void; id?: string }) {
  const rowRef = useRef<HTMLDivElement>(null);
  // No celular a barra rola na horizontal: mantém a seção ativa à vista.
  useEffect(() => {
    const row = rowRef.current;
    const el = row?.querySelector<HTMLElement>("[aria-selected='true']");
    if (!row || !el) return;
    const left = el.offsetLeft; // a linha é `relative`: offsetLeft já é relativo a ela
    if (left < row.scrollLeft || left + el.offsetWidth > row.scrollLeft + row.clientWidth) {
      row.scrollTo({ left: Math.max(0, left - 12), behavior: "smooth" });
    }
  }, [value]);
  return (
    <nav
      id={id}
      role="tablist"
      aria-label="Seções do perfil"
      className="scroll-mt-20 rounded-2xl border border-neutral-200/80 bg-white p-1.5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
    >
      <div ref={rowRef} className="relative flex snap-x gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((it) => {
          const active = it.key === value;
          const Icon = it.icon;
          return (
            <button
              key={it.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(it.key)}
              className={cn(
                "relative inline-flex shrink-0 snap-start items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition",
                active
                  ? "bg-neutral-900 text-white shadow-sm"
                  : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
              )}
            >
              {Icon && <Icon className={cn("h-4 w-4", active ? "text-white" : "text-neutral-400")} />}
              {it.label}
              {!!it.badge && (
                <span
                  className={cn(
                    "min-w-[1.25rem] rounded-full px-1.5 text-center text-[10px] font-bold leading-[1.25rem]",
                    it.badgeTone === "danger"
                      ? "bg-red-500 text-white"
                      : active ? "bg-white/20 text-white" : "bg-neutral-200 text-neutral-700",
                  )}
                >
                  {it.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** Subseções (controle segmentado) dentro de uma seção. */
export function SubNav<K extends string>({ items, value, onChange }: { items: NavItem<K>[]; value: K; onChange: (k: K) => void }) {
  if (items.length < 2) return null;
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto rounded-xl bg-neutral-100/80 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:inline-flex">
      {items.map((it) => {
        const active = it.key === value;
        const Icon = it.icon;
        return (
          <button
            key={it.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.key)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition",
              active ? "bg-white text-neutral-900 shadow-sm ring-1 ring-neutral-200/70" : "text-neutral-500 hover:text-neutral-800",
            )}
          >
            {Icon && <Icon className={cn("h-3.5 w-3.5", active ? "text-red-600" : "")} />}
            {it.label}
            {!!it.badge && (
              <span className={cn("rounded-full px-1.5 text-[10px] font-bold leading-4", it.badgeTone === "danger" ? "bg-red-500 text-white" : "bg-neutral-200 text-neutral-600")}>
                {it.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Link discreto "Ver tudo →" para rodapé/topo de cartões da visão geral. */
export function MoreLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-0.5 text-xs font-semibold text-red-600 hover:text-red-700">
      {children} <ChevronRight className="h-3.5 w-3.5" />
    </button>
  );
}

export const SELECT_CLS =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function Field({ label, children, className, hint }: { label: string; children: ReactNode; className?: string; hint?: ReactNode }) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="text-xs font-medium text-neutral-600">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-neutral-500">{hint}</span>}
    </label>
  );
}
