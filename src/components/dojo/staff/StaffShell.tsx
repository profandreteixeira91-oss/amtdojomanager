import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChevronRight,
  Eye,
  Loader2,
  LogOut,
  MoreHorizontal,
  ShieldAlert,
  UserCircle,
} from "lucide-react";
import { useState, type ComponentType, type ReactNode } from "react";

import { staffSupabase as supabase } from "@/lib/dojo/staff-auth/staff-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { DojoLogo } from "@/components/dojo/DojoLogo";
import { DojoThemeSwitcher } from "@/components/dojo/DojoThemeSwitcher";
import { useApplyDojoPanelTheme } from "@/hooks/useDojoPanelTheme";
import { DojoPageHero, HeroChip } from "@/components/dojo/DojoPageHero";
import {
  STAFF_HOME,
  staffModule,
  staffRoleLabel,
  visibleStaffModules,
  type StaffIcon,
} from "@/lib/dojo/staff-modules";
import { useStaff } from "@/components/dojo/staff/staff-context";
import { STAFF_ICONS } from "@/components/dojo/staff/staff-icons";

export { STAFF_ICONS };

type NavItem = { key: string; label: string; to: string; icon: StaffIcon; write: boolean };

function initials(name?: string | null) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "EQ";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function StaffShell({ children }: { children: ReactNode }) {
  useApplyDojoPanelTheme();
  const staff = useStaff();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [moreOpen, setMoreOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // A sessão traz o mapa efetivo (o mesmo que o servidor exige).
  const items: NavItem[] = [
    { key: "home", label: STAFF_HOME.label, to: STAFF_HOME.to, icon: STAFF_HOME.icon, write: false },
    ...visibleStaffModules(staff.permissions, staff.role).map((m) => ({
      key: m.key,
      label: m.label,
      to: m.to,
      icon: m.icon,
      write: staff.permissions[m.key] === "write",
    })),
  ];
  // Celular: Início + 3 primeiros módulos na barra; o resto em "Mais".
  const primary = items.slice(0, 4);
  const overflow = items.slice(4);

  const isActive = (to: string) => (to === "/dojo/staff" ? pathname === to || pathname === "/dojo/staff/" : pathname.startsWith(to));
  const overflowActive = overflow.some((i) => isActive(i.to));

  const academyName = staff.academy?.trade_name ?? staff.academy?.legal_name ?? "Portal da Equipe";
  const firstName = staff.full_name?.split(" ")[0] ?? null;

  const signOut = async () => {
    setSigningOut(true);
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut().catch(() => {});
    navigate({ to: "/dojo/staff/auth", replace: true });
  };

  return (
    <div className="dojo-theme min-h-screen bg-[color:var(--dojo-canvas)] text-foreground">
      <a
        href="#staff-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow"
      >
        Ir para o conteúdo
      </a>

      <header className="sticky top-0 z-30 border-b border-[color:var(--dojo-border)] bg-white/90 backdrop-blur-md supports-[backdrop-filter]:bg-white/75">
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-red-700 via-red-600 to-red-500" />
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-3 md:h-16 md:px-5">
          <Link to="/dojo/staff" className="flex min-w-0 flex-1 items-center gap-3" aria-label="Início do Portal da Equipe">
            {staff.academy?.logo_url ? (
              <img
                src={staff.academy.logo_url}
                alt=""
                className="h-9 w-9 shrink-0 rounded-lg border border-[color:var(--dojo-border)] bg-white object-contain"
              />
            ) : (
              <DojoLogo className="h-9 w-auto shrink-0" />
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-bold tracking-tight text-neutral-950">{academyName}</div>
              <div className="truncate text-[11px] font-semibold uppercase tracking-[0.12em] text-red-600">
                Portal da Equipe
              </div>
            </div>
          </Link>

          <DojoThemeSwitcher />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-2 rounded-full border border-[color:var(--dojo-border)] bg-white py-1 pl-1 pr-1 text-left transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50 sm:pr-3"
                aria-label="Menu da conta"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-red-500 to-red-700 text-xs font-bold text-white">
                  {initials(staff.full_name ?? staff.email)}
                </span>
                <span className="hidden min-w-0 sm:block">
                  <span className="block max-w-[140px] truncate text-xs font-semibold text-neutral-900">
                    {firstName ?? staff.email}
                  </span>
                  <span className="block text-[10px] text-neutral-500">{staffRoleLabel(staff.role)}</span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="space-y-0.5">
                <div className="truncate text-sm font-semibold">{staff.full_name ?? "Equipe"}</div>
                <div className="truncate text-xs font-normal text-muted-foreground">{staff.email}</div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/dojo/staff/profile">
                  <UserCircle className="mr-2 h-4 w-4" /> Meu perfil e acessos
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={signOut} className="text-red-600 focus:text-red-700">
                {signingOut ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogOut className="mr-2 h-4 w-4" />}
                Sair do portal
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-6 px-3 pb-28 pt-4 md:px-5 md:pb-10 md:pt-6">
        <nav className="hidden w-60 shrink-0 md:block" aria-label="Módulos do Portal da Equipe">
          <div className="sticky top-24 space-y-3">
            <div
              className="rounded-2xl p-2 text-white shadow-[0_12px_28px_-14px_rgb(127_29_29_/_0.7)]"
              style={{ background: "var(--dojo-sidebar-bg)" }}
            >
              <div className="px-2.5 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white/65">
                Módulos liberados
              </div>
              <ul className="space-y-0.5">
                {items.map((m) => {
                  const Icon = STAFF_ICONS[m.icon];
                  const active = isActive(m.to);
                  return (
                    <li key={m.key}>
                      <Link
                        to={m.to}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
                          active
                            ? "bg-white text-red-600 shadow-[0_4px_12px_-4px_rgb(60_0_0_/_0.45)]"
                            : "text-white hover:bg-white/15",
                        )}
                      >
                        <Icon className={cn("h-4 w-4 shrink-0", active ? "text-red-600" : "text-white")} />
                        <span className="flex-1 truncate">{m.label}</span>
                        {m.key !== "home" && !m.write && (
                          <Eye
                            className={cn("h-3.5 w-3.5 shrink-0", active ? "text-red-400" : "text-white/55")}
                            aria-label="Somente consulta"
                          />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
            {items.length === 1 && (
              <p className="px-1 text-xs leading-relaxed text-neutral-500">
                Nenhum módulo foi liberado para a sua conta ainda. Peça ao dono do dojo.
              </p>
            )}
            <p className="flex items-center gap-1.5 px-1 text-[11px] text-neutral-500">
              <Eye className="h-3 w-3" /> = somente consulta
            </p>
          </div>
        </nav>

        <main id="staff-main" className="min-w-0 flex-1">
          {children}
        </main>
      </div>

      {/* Navegação do celular — a equipe usa o portal durante a aula */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[color:var(--dojo-border)] bg-white/95 backdrop-blur-md md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Módulos do Portal da Equipe"
      >
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${primary.length + (overflow.length ? 1 : 0)}, minmax(0, 1fr))` }}>
          {primary.map((m) => (
            <li key={m.key}>
              <BottomItem icon={STAFF_ICONS[m.icon]} label={m.label} to={m.to} active={isActive(m.to)} />
            </li>
          ))}
          {overflow.length > 0 && (
            <li>
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                className={cn(
                  "flex w-full flex-col items-center gap-1 px-1 pb-2 pt-2.5 text-[10px] font-semibold",
                  overflowActive ? "text-red-600" : "text-neutral-500",
                )}
                aria-haspopup="dialog"
              >
                <span className={cn("grid h-7 w-11 place-items-center rounded-full", overflowActive ? "bg-red-50" : "")}>
                  <MoreHorizontal className="h-4 w-4" />
                </span>
                Mais
              </button>
            </li>
          )}
        </ul>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="dojo-theme max-h-[80dvh] rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))]">
          <SheetHeader className="text-left">
            <SheetTitle>Todos os módulos</SheetTitle>
          </SheetHeader>
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {items.map((m) => {
              const Icon = STAFF_ICONS[m.icon];
              const active = isActive(m.to);
              return (
                <li key={m.key}>
                  <Link
                    to={m.to}
                    onClick={() => setMoreOpen(false)}
                    className={cn(
                      "flex h-full flex-col items-center gap-1.5 rounded-xl border p-3 text-center text-xs font-semibold transition-colors",
                      active
                        ? "border-red-300 bg-red-50 text-red-700"
                        : "border-[color:var(--dojo-border)] bg-white text-neutral-700 hover:border-red-200",
                    )}
                  >
                    <Icon className={cn("h-5 w-5", active ? "text-red-600" : "text-neutral-500")} />
                    {m.label}
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button asChild variant="outline" size="sm" onClick={() => setMoreOpen(false)}>
              <Link to="/dojo/staff/profile">
                <UserCircle className="mr-1.5 h-4 w-4" /> Meu perfil
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={signOut} className="text-red-600">
              <LogOut className="mr-1.5 h-4 w-4" /> Sair
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function BottomItem({
  icon: Icon,
  label,
  to,
  active,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  to: string;
  active: boolean;
}) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex flex-col items-center gap-1 px-1 pb-2 pt-2.5 text-[10px] font-semibold transition-colors",
        active ? "text-red-600" : "text-neutral-500",
      )}
    >
      <span className={cn("grid h-7 w-11 place-items-center rounded-full transition-colors", active ? "bg-red-50" : "")}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="max-w-full truncate">{label}</span>
    </Link>
  );
}

/* ------------------------------------------------------------ Peças comuns */

/** Cabeçalho das páginas do portal, no mesmo padrão do painel do dono. */
export function StaffPageHeader({
  moduleKey,
  title,
  subtitle,
  readOnly,
  action,
  meta,
}: {
  /** Chave do módulo: define o ícone e o selo de nível. */
  moduleKey?: string;
  title: string;
  subtitle?: ReactNode;
  readOnly?: boolean;
  action?: ReactNode;
  meta?: ReactNode;
}) {
  const mod = moduleKey ? staffModule(moduleKey) : undefined;
  const Icon = STAFF_ICONS[mod?.icon ?? "dashboard"];
  return (
    <DojoPageHero
      className="mb-4 md:mb-5"
      icon={Icon}
      eyebrow="Portal da Equipe"
      title={title}
      description={subtitle}
      meta={
        readOnly || meta ? (
          <>
            {readOnly && (
              <HeroChip>
                <Eye /> Somente consulta
              </HeroChip>
            )}
            {meta}
          </>
        ) : undefined
      }
      actions={action}
    />
  );
}

export function StaffNoAccess({ label }: { label?: string }) {
  return (
    <Card className="flex flex-col items-center gap-2 border-[color:var(--dojo-border)] p-8 text-center">
      <div className="mb-1 grid h-12 w-12 place-items-center rounded-xl bg-red-50 text-red-600">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <div className="text-sm font-semibold">Módulo não liberado</div>
      <p className="max-w-sm text-xs text-muted-foreground">
        {label ? `O módulo "${label}" não foi liberado para a sua conta. ` : ""}
        Só o dono do dojo pode mudar os seus acessos.
      </p>
      <Button asChild variant="outline" size="sm" className="mt-2">
        <Link to="/dojo/staff">Voltar ao início</Link>
      </Button>
    </Card>
  );
}

export function StaffEmpty({
  icon: Icon,
  title,
  message,
  action,
}: {
  icon?: ComponentType<{ className?: string }>;
  title?: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center gap-2 border-dashed border-[color:var(--dojo-border)] p-10 text-center shadow-none">
      {Icon && (
        <div className="mb-1 grid h-11 w-11 place-items-center rounded-xl bg-neutral-100 text-neutral-500">
          <Icon className="h-5 w-5" />
        </div>
      )}
      {title && <div className="text-sm font-semibold text-neutral-900">{title}</div>}
      <p className="max-w-sm text-sm text-muted-foreground">{message}</p>
      {action}
    </Card>
  );
}

export function StaffLoading({ label = "Carregando…" }: { label?: string }) {
  return (
    <Card className="flex items-center justify-center gap-2 border-[color:var(--dojo-border)] p-10 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin text-red-600" /> {label}
    </Card>
  );
}

export function StaffError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : "Não foi possível carregar.";
  return (
    <Card className="flex flex-col items-center gap-2 border-red-200 bg-red-50/60 p-6 text-center">
      <ShieldAlert className="h-5 w-5 text-red-600" />
      <p className="max-w-md text-sm text-red-800">{msg}</p>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          Tentar de novo
        </Button>
      )}
    </Card>
  );
}

/** Indicador numérico (Início e topo das telas). */
export function StaffStat({
  icon: Icon,
  label,
  value,
  hint,
  to,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: ReactNode;
  hint?: string;
  to?: string;
}) {
  const body = (
    <Card
      className={cn(
        "h-full border-[color:var(--dojo-border)] p-4 transition-all",
        to && "hover:-translate-y-px hover:border-red-200 hover:shadow-md",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-neutral-500">{label}</span>
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-red-50 text-red-600">
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-2 text-2xl font-bold tracking-tight text-neutral-950">{value}</div>
      {hint && <div className="mt-0.5 flex items-center gap-1 text-[11px] text-neutral-500">{hint}{to && <ChevronRight className="h-3 w-3" />}</div>}
    </Card>
  );
  return to ? (
    <Link to={to} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50 rounded-xl">
      {body}
    </Link>
  ) : (
    body
  );
}

/** Avatar do aluno (foto ou iniciais). */
export function StudentAvatar({ name, photo, className }: { name: string; photo?: string | null; className?: string }) {
  return (
    <div className={cn("grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-neutral-100 text-[11px] font-bold text-neutral-500", className)}>
      {photo ? <img src={photo} alt="" className="h-full w-full object-cover" loading="lazy" /> : initials(name)}
    </div>
  );
}

/** Bolinha com a cor da faixa. */
export function BeltDot({ color, className }: { color?: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/15", className)}
      style={{ background: color ?? "#e5e5e5" }}
    />
  );
}

export const STUDENT_STATUS: Record<string, { label: string; cls: string }> = {
  active: { label: "Ativo", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  frozen: { label: "Congelado", cls: "border-sky-200 bg-sky-50 text-sky-700" },
  inactive: { label: "Inativo", cls: "border-neutral-200 bg-neutral-100 text-neutral-600" },
  blocked: { label: "Bloqueado", cls: "border-red-200 bg-red-50 text-red-700" },
  cancelled: { label: "Cancelado", cls: "border-neutral-200 bg-neutral-100 text-neutral-600" },
};

export function StudentStatusBadge({ status }: { status?: string | null }) {
  const s = STUDENT_STATUS[status ?? ""] ?? { label: status ?? "—", cls: "border-neutral-200 bg-neutral-100 text-neutral-600" };
  return <span className={cn("inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold", s.cls)}>{s.label}</span>;
}
