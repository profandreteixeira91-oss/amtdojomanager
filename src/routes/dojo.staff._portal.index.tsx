import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Award,
  CalendarDays,
  ChevronRight,
  Clock,
  Megaphone,
  QrCode,
  ShieldCheck,
  Trophy,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";

import { getStaffDashboard } from "@/lib/dojo/staff-data.functions";
import { useStaff } from "@/components/dojo/staff/staff-context";
import {
  STAFF_ICONS,
  StaffError,
  StaffLoading,
  StaffPageHeader,
  StaffStat,
} from "@/components/dojo/staff/StaffShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { HeroChip } from "@/components/dojo/DojoPageHero";
import { canAccess } from "@/lib/dojo/permissions";
import { staffRoleLabel, visibleStaffModules } from "@/lib/dojo/staff-modules";
import { formatBR, formatBRDateTime, nowTimeBR, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { modalityLabel } from "@/lib/dojo/modalities";

export const Route = createFileRoute("/dojo/staff/_portal/")({
  head: () => ({
    meta: [
      { title: "Início — Portal da Equipe" },
      { name: "description", content: "Resumo do dia e atalhos de trabalho da equipe do dojo." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffHome,
});

const WEEKDAY_LONG = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

function greeting() {
  const h = Number(nowTimeBR().slice(0, 2));
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

function StaffHome() {
  const staff = useStaff();
  const statsFn = useServerFn(getStaffDashboard);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["staff-dashboard"],
    queryFn: () => statsFn(),
    refetchInterval: 60_000,
  });

  const perms = staff.permissions;
  const can = (k: string, lvl: "read" | "write" = "read") => canAccess(perms, k, lvl);
  const modules = visibleStaffModules(perms, staff.role);
  const today = todayISO();
  const weekday = WEEKDAY_LONG[new Date(`${today}T12:00:00-03:00`).getDay()];
  const now = nowTimeBR();

  const quick = [
    can("checkin", "write") && { to: "/dojo/staff/checkin", icon: QrCode, label: "Registrar presença", hint: "Check-in manual do aluno" },
    can("graduations", "write") && { to: "/dojo/staff/graduations", icon: Award, label: "Registrar graduação", hint: "Nova faixa ou grau" },
    can("sales", "write") && { to: "/dojo/staff/sales", icon: STAFF_ICONS.sales, label: "Registrar venda", hint: "Paga na hora" },
    can("announcements", "write") && { to: "/dojo/staff/announcements", icon: Megaphone, label: "Publicar aviso", hint: "No app dos alunos" },
  ].filter(Boolean) as { to: string; icon: typeof QrCode; label: string; hint: string }[];

  return (
    <div className="space-y-4 md:space-y-5">
      <StaffPageHeader
        title={`${greeting()}${staff.full_name ? `, ${staff.full_name.split(" ")[0]}` : ""}`}
        subtitle={`Hoje é ${weekday}, ${formatBR(today)}. Aqui está o resumo do que foi liberado para você.`}
        meta={
          <>
            <HeroChip tone="red">
              <ShieldCheck /> {staffRoleLabel(staff.role)}
            </HeroChip>
            <HeroChip>{modules.length} {modules.length === 1 ? "módulo liberado" : "módulos liberados"}</HeroChip>
          </>
        }
      />

      {modules.length === 0 && (
        <Card className="border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <div className="font-semibold">Nenhum módulo liberado ainda</div>
          <p className="mt-1 text-amber-800">
            Sua conta está ativa, mas o dono do dojo ainda não liberou nenhum módulo para você. Assim que ele liberar, os
            módulos aparecem aqui automaticamente.
          </p>
        </Card>
      )}

      {quick.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          {quick.map((q) => (
            <Link
              key={q.to + q.label}
              to={q.to}
              className="group flex items-center gap-3 rounded-xl border border-red-200 bg-gradient-to-br from-red-600 to-red-700 p-3 text-white shadow-[0_10px_24px_-14px_rgb(185_28_28_/_0.9)] transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/60 sm:p-4"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/15">
                <q.icon className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold leading-tight">{q.label}</span>
                <span className="hidden truncate text-[11px] text-white/80 sm:block">{q.hint}</span>
              </span>
            </Link>
          ))}
        </div>
      )}

      {isLoading ? (
        <StaffLoading label="Carregando o resumo do dia…" />
      ) : error ? (
        <StaffError error={error} onRetry={() => refetch()} />
      ) : data ? (
        <>
          {(data.students !== null || data.checkinsToday !== null || data.classes !== null || data.graduationsMonth !== null) && (
            <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
              {data.checkinsToday !== null && (
                <StaffStat icon={QrCode} label="Presenças hoje" value={data.checkinsToday} hint="Ver frequência" to="/dojo/staff/checkin" />
              )}
              {data.students !== null && (
                <StaffStat icon={Users} label="Alunos ativos" value={data.students} hint="Ver alunos" to="/dojo/staff/students" />
              )}
              {data.classes !== null && (
                <StaffStat icon={CalendarDays} label="Turmas ativas" value={data.classes} hint="Ver turmas" to="/dojo/staff/schedule" />
              )}
              {data.graduationsMonth !== null && (
                <StaffStat icon={Award} label="Graduações no mês" value={data.graduationsMonth} hint="Ver graduações" to="/dojo/staff/graduations" />
              )}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-5">
            {can("schedule") && (
              <Panel
                className="lg:col-span-3"
                icon={CalendarDays}
                title="Aulas de hoje"
                action={<PanelLink to="/dojo/staff/schedule">Grade completa</PanelLink>}
              >
                {data.todayClasses.length === 0 ? (
                  <PanelEmpty>Nenhuma aula na grade de hoje.</PanelEmpty>
                ) : (
                  <ul className="divide-y divide-[color:var(--dojo-border)]">
                    {data.todayClasses.map((c) => {
                      const state = c.end_time && now >= c.end_time ? "done" : now >= c.start_time ? "now" : "next";
                      return (
                        <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                          <div
                            className={cn(
                              "w-14 shrink-0 rounded-lg border px-1.5 py-1 text-center font-mono text-xs font-semibold",
                              state === "now"
                                ? "border-red-300 bg-red-50 text-red-700"
                                : state === "done"
                                  ? "border-neutral-200 bg-neutral-50 text-neutral-400"
                                  : "border-neutral-200 bg-white text-neutral-800",
                            )}
                          >
                            {c.start_time}
                            {c.end_time && <div className="text-[10px] font-normal opacity-80">{c.end_time}</div>}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className={cn("truncate text-sm font-semibold", state === "done" ? "text-neutral-500" : "text-neutral-950")}>
                                {c.name}
                              </span>
                              {c.mine && (
                                <span className="shrink-0 rounded-full bg-red-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                                  Sua turma
                                </span>
                              )}
                            </div>
                            <div className="truncate text-[11px] text-neutral-500">
                              {[c.modality ? modalityLabel(c.modality) : null, c.teacher_name].filter(Boolean).join(" · ") || "—"}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            {state === "now" && <div className="text-[10px] font-bold uppercase text-red-600">Agora</div>}
                            {c.present !== null && (
                              <div className="text-[11px] text-neutral-500">
                                <b className="text-neutral-900">{c.present}</b> presentes
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Panel>
            )}

            {can("checkin") && (
              <Panel
                className={can("schedule") ? "lg:col-span-2" : "lg:col-span-5"}
                icon={Clock}
                title="Últimas presenças"
                action={<PanelLink to="/dojo/staff/checkin">Ver todas</PanelLink>}
              >
                {data.recentCheckins.length === 0 ? (
                  <PanelEmpty>Nenhuma presença registrada hoje.</PanelEmpty>
                ) : (
                  <ul className="divide-y divide-[color:var(--dojo-border)]">
                    {data.recentCheckins.map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-neutral-900">{a.student_name}</div>
                          <div className="truncate text-[11px] text-neutral-500">{a.class_name ?? "Sem turma"}</div>
                        </div>
                        <span className="shrink-0 font-mono text-xs text-neutral-500">{formatBRDateTime(a.checked_in_at).slice(-5)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            )}

            {can("announcements") && (
              <Panel
                className={can("competitions") ? "lg:col-span-3" : "lg:col-span-5"}
                icon={Megaphone}
                title="Avisos recentes"
                action={<PanelLink to="/dojo/staff/announcements">Quadro de avisos</PanelLink>}
              >
                {data.announcements.length === 0 ? (
                  <PanelEmpty>Nenhum aviso publicado.</PanelEmpty>
                ) : (
                  <ul className="divide-y divide-[color:var(--dojo-border)]">
                    {data.announcements.map((a) => (
                      <li key={a.id} className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {(a.priority === "high" || a.priority === "urgent") && (
                            <span className="shrink-0 rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-red-700">
                              {a.priority === "urgent" ? "Urgente" : "Importante"}
                            </span>
                          )}
                          <span className="truncate text-sm font-semibold text-neutral-950">{a.title}</span>
                        </div>
                        {a.summary && <p className="mt-0.5 line-clamp-2 text-xs text-neutral-600">{a.summary}</p>}
                        <div className="mt-1 text-[11px] text-neutral-400">{formatBR(a.publish_at)}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            )}

            {can("competitions") && (
              <Panel
                className={can("announcements") ? "lg:col-span-2" : "lg:col-span-5"}
                icon={Trophy}
                title="Próximas competições"
                action={<PanelLink to="/dojo/staff/competitions">Calendário</PanelLink>}
              >
                {data.competitions.length === 0 ? (
                  <PanelEmpty>Nenhuma competição marcada.</PanelEmpty>
                ) : (
                  <ul className="divide-y divide-[color:var(--dojo-border)]">
                    {data.competitions.map((c) => (
                      <li key={c.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-neutral-900">{c.name}</div>
                          <div className="truncate text-[11px] text-neutral-500">{[c.city, c.state].filter(Boolean).join(" / ") || "—"}</div>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-neutral-700">{formatBR(c.starts_at)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            )}
          </div>
        </>
      ) : null}

      {modules.length > 0 && (
        <section aria-labelledby="staff-modules-title" className="space-y-2">
          <h2 id="staff-modules-title" className="text-xs font-bold uppercase tracking-[0.12em] text-neutral-500">
            Seus módulos
          </h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((m) => {
              const Icon = STAFF_ICONS[m.icon];
              const write = perms[m.key] === "write";
              return (
                <Link
                  key={m.key}
                  to={m.to}
                  className="group flex items-center gap-3 rounded-xl border border-[color:var(--dojo-border)] bg-white p-3 transition-all hover:-translate-y-px hover:border-red-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-red-50 text-red-600">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-neutral-950">{m.label}</span>
                    <span className="block truncate text-[11px] text-neutral-500">{write ? m.write : m.read}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-neutral-300 transition-colors group-hover:text-red-500" />
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function Panel({
  icon: Icon,
  title,
  action,
  children,
  className,
}: {
  icon: typeof QrCode;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("overflow-hidden border-[color:var(--dojo-border)]", className)}>
      <div className="flex items-center justify-between gap-2 border-b border-[color:var(--dojo-border)] px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-bold text-neutral-950">
          <Icon className="h-4 w-4 text-red-600" /> {title}
        </h2>
        {action}
      </div>
      {children}
    </Card>
  );
}

function PanelLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-xs text-red-600 hover:bg-red-50 hover:text-red-700">
      <Link to={to}>
        {children} <ChevronRight className="ml-0.5 h-3 w-3" />
      </Link>
    </Button>
  );
}

function PanelEmpty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-8 text-center text-sm text-neutral-500">{children}</p>;
}
