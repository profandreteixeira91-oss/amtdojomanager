/**
 * Agenda do colaborador: próximas aulas (titular ou substituto, das próximas 4 semanas) e as turmas em que é o
 * professor titular.
 */
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarClock, CalendarDays, ExternalLink, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { modalityLabel } from "@/lib/dojo/modalities";
import { todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { EmptyState, Panel } from "@/components/dojo/student-profile/ui";

const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const hhmm = (t?: string | null) => String(t ?? "").slice(0, 5);
const LEVEL_LABEL: Record<string, string> = {
  beginner: "Iniciante", intermediate: "Intermediário", advanced: "Avançado", all: "Todos os níveis", kids: "Kids", competition: "Competição",
};
const levelLabel = (l?: string | null) => (l ? LEVEL_LABEL[l] ?? l : null);

/** Aula dada por este colaborador (titular sem substituto, ou substituto). */
export function teachesOccurrence(o: any, memberId: string) {
  if (o.status === "canceled") return false;
  return (o.effective_teacher_id ?? (o.substitute_teacher_id || o.original_teacher_id || o.class_teacher_id)) === memberId;
}

function dayTitle(iso: string) {
  const today = todayISO();
  const d = new Date(`${iso}T12:00:00`);
  const tomorrow = new Date(`${today}T12:00:00`);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const label = d.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
  if (iso === today) return `Hoje · ${label}`;
  if (d.toDateString() === tomorrow.toDateString()) return `Amanhã · ${label}`;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function UpcomingClassRow({ o, memberId, compact }: { o: any; memberId: string; compact?: boolean }) {
  const canceled = o.status === "canceled";
  const coversOther = !!o.substitute_teacher_id && o.substitute_teacher_id === memberId;
  const substitutedOut = !!o.substitute_teacher_id && o.substitute_teacher_id !== memberId;
  return (
    <div className={cn("flex items-center gap-3", (canceled || substitutedOut) && "opacity-60")}>
      <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: o.color || "#dc2626" }} />
      <div className="w-[84px] shrink-0 font-mono text-[13px] tabular-nums text-neutral-700">
        {hhmm(o.start_time)}–{hhmm(o.end_time)}
      </div>
      <div className="min-w-0 flex-1">
        <div className={cn("truncate text-sm font-medium text-neutral-900", canceled && "line-through")}>{o.class_name ?? "Aula"}</div>
        {!compact && (
          <div className="truncate text-[11px] text-neutral-500">
            {[modalityLabel(o.modality), levelLabel(o.level)].filter(Boolean).join(" · ")}
          </div>
        )}
      </div>
      {canceled ? (
        <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-500">Cancelada</span>
      ) : coversOther ? (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 ring-1 ring-sky-200">
          <CalendarClock className="h-3 w-3" /> Substituto
        </span>
      ) : substitutedOut ? (
        <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">Substituído</span>
      ) : null}
    </div>
  );
}

export function MemberUpcoming({
  memberId, occurrences, loading,
}: {
  memberId: string;
  occurrences: any[];
  loading: boolean;
}) {
  const byDay = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const o of occurrences) {
      const k = String(o.occurrence_date ?? "");
      if (!k) continue;
      map.set(k, [...(map.get(k) ?? []), o]);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [occurrences]);
  const teaching = occurrences.filter((o) => teachesOccurrence(o, memberId)).length;

  return (
    <Panel
      title="Próximas aulas"
      icon={CalendarDays}
      description={loading ? "Próximas 4 semanas" : `Próximas 4 semanas · ${teaching} ${teaching === 1 ? "aula" : "aulas"} para dar`}
      action={
        <Button size="sm" variant="outline" asChild>
          <Link to="/dojo/app/team/schedules"><ExternalLink className="mr-1 h-4 w-4" /> Escalas</Link>
        </Button>
      }
    >
      {loading ? (
        <div className="space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
      ) : byDay.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Nenhuma aula nas próximas 4 semanas"
          hint="Aparecem aqui as turmas em que o colaborador é o professor (em Turmas) e as aulas em que ele substitui alguém (em Escalas)."
        />
      ) : (
        <div className="space-y-4">
          {byDay.map(([day, rows]) => (
            <div key={day}>
              <div className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-500">{dayTitle(day)}</div>
              <div className="space-y-2 rounded-xl border border-neutral-200/80 bg-white p-3">
                {rows.map((o) => <UpcomingClassRow key={o.occurrence_id ?? `${o.class_id}-${o.start_time}`} o={o} memberId={memberId} />)}
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

export function scheduleSummary(schedules?: any[] | null) {
  const list = (schedules ?? []).slice().sort((a, b) => (a.weekday - b.weekday) || String(a.start_time).localeCompare(String(b.start_time)));
  if (!list.length) return "Sem horário definido";
  return list.map((s) => `${WEEKDAY_SHORT[s.weekday] ?? "?"} ${hhmm(s.start_time)}`).join(" · ");
}

export function MemberClasses({ classes, loading }: { classes: any[]; loading: boolean }) {
  const active = classes.filter((c) => c.status !== "inactive");
  return (
    <Panel
      title="Turmas"
      icon={Users}
      description="Turmas em que é o professor titular."
      action={
        <Button size="sm" variant="outline" asChild>
          <Link to="/dojo/app/classes"><ExternalLink className="mr-1 h-4 w-4" /> Turmas</Link>
        </Button>
      }
    >
      {loading ? (
        <div className="space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
      ) : classes.length === 0 ? (
        <EmptyState icon={Users} title="Nenhuma turma" hint="Escolha este colaborador como professor ao criar ou editar uma turma, em Turmas." />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {classes.map((c) => {
            const students = (c.students ?? []).filter((s: any) => (s.status ?? "active") === "active").length;
            const inactive = !active.includes(c);
            return (
              <li key={c.id} className={cn("flex items-center gap-3 rounded-xl border border-neutral-200/80 bg-white px-3 py-2.5", inactive && "opacity-60")}>
                <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: c.color || "#dc2626" }} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-neutral-900">{c.name}</div>
                  <div className="truncate text-[11px] text-neutral-500">
                    {[modalityLabel(c.modality), scheduleSummary(c.schedules)].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-sm font-semibold tabular-nums text-neutral-900">
                    {students}{c.max_students ? <span className="font-normal text-neutral-400">/{c.max_students}</span> : null}
                  </div>
                  <div className="text-[10px] text-neutral-500">{inactive ? "inativa" : students === 1 ? "aluno" : "alunos"}</div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
