import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { CalendarDays, LayoutGrid, Rows3, Search, Users } from "lucide-react";

import { listStaffClasses, type StaffClass } from "@/lib/dojo/staff-data.functions";
import { useStaffLevel } from "@/components/dojo/staff/staff-context";
import { StaffEmpty, StaffError, StaffLoading, StaffNoAccess, StaffPageHeader } from "@/components/dojo/staff/StaffShell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { subnavButtonClass } from "@/components/dojo/DojoPageHero";
import { modalityLabel } from "@/lib/dojo/modalities";
import { todayISO, weekdayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dojo/staff/_portal/schedule")({
  head: () => ({
    meta: [
      { title: "Turmas — Portal da Equipe" },
      { name: "description", content: "Turmas e grade de horários do dojo para a equipe autorizada." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffSchedule,
});

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

function StaffSchedule() {
  const level = useStaffLevel("schedule");
  const listFn = useServerFn(listStaffClasses);
  const [view, setView] = useState<"week" | "list">("week");
  const [onlyMine, setOnlyMine] = useState(false);
  const [q, setQ] = useState("");
  const todayWd = weekdayISO(todayISO());

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["staff-classes"],
    queryFn: () => listFn(),
    enabled: level !== "none",
  });

  const classes = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data ?? []).filter(
      (c) =>
        c.status === "active" &&
        (!onlyMine || c.mine) &&
        (!s || [c.name, c.modality, c.teacher_name].filter(Boolean).join(" ").toLowerCase().includes(s)),
    );
  }, [data, onlyMine, q]);
  const hasMine = (data ?? []).some((c) => c.mine);

  const byDay = useMemo(() => {
    const map = new Map<number, { cls: StaffClass; start: string; end: string | null }[]>();
    for (const c of classes)
      for (const s of c.schedules) {
        const arr = map.get(s.weekday) ?? [];
        arr.push({ cls: c, start: s.start_time, end: s.end_time });
        map.set(s.weekday, arr);
      }
    for (const arr of map.values()) arr.sort((a, b) => a.start.localeCompare(b.start));
    return map;
  }, [classes]);

  if (level === "none") return <StaffNoAccess label="Turmas" />;

  return (
    <div className="space-y-4">
      <StaffPageHeader moduleKey="schedule" title="Turmas" subtitle="Grade de horários e turmas ativas do dojo." readOnly />

      <Card className="flex flex-wrap items-center gap-2 border-[color:var(--dojo-border)] p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar turma, modalidade ou professor" className="h-9 pl-8" aria-label="Buscar turma" />
        </div>
        {hasMine && (
          <button type="button" className={subnavButtonClass(onlyMine)} aria-pressed={onlyMine} onClick={() => setOnlyMine((v) => !v)}>
            Minhas turmas
          </button>
        )}
        <div className="flex gap-1" role="group" aria-label="Visualização">
          <button type="button" className={subnavButtonClass(view === "week")} aria-pressed={view === "week"} onClick={() => setView("week")}>
            <LayoutGrid /> Semana
          </button>
          <button type="button" className={subnavButtonClass(view === "list")} aria-pressed={view === "list"} onClick={() => setView("list")}>
            <Rows3 /> Turmas
          </button>
        </div>
      </Card>

      {isLoading ? (
        <StaffLoading />
      ) : error ? (
        <StaffError error={error} onRetry={() => refetch()} />
      ) : classes.length === 0 ? (
        <StaffEmpty icon={CalendarDays} message={q || onlyMine ? "Nenhuma turma neste filtro." : "Nenhuma turma ativa cadastrada."} />
      ) : view === "week" ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {WEEK_ORDER.map((wd) => {
            const items = byDay.get(wd) ?? [];
            const isToday = wd === todayWd;
            if (items.length === 0 && !isToday) return null;
            return (
              <Card key={wd} className={cn("overflow-hidden border-[color:var(--dojo-border)]", isToday && "border-red-300 ring-1 ring-red-200")}>
                <div className={cn("flex items-center justify-between px-4 py-2.5", isToday ? "bg-red-600 text-white" : "border-b border-[color:var(--dojo-border)] bg-neutral-50")}>
                  <span className="text-sm font-bold">{WEEKDAYS[wd]}</span>
                  <span className={cn("text-[11px] font-semibold", isToday ? "text-white/85" : "text-neutral-500")}>
                    {isToday ? "Hoje · " : ""}
                    {items.length} {items.length === 1 ? "aula" : "aulas"}
                  </span>
                </div>
                {items.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-neutral-500">Sem aulas hoje.</p>
                ) : (
                  <ul className="divide-y divide-[color:var(--dojo-border)]">
                    {items.map((it, i) => (
                      <li key={`${it.cls.id}-${it.start}-${i}`} className="flex items-center gap-3 px-4 py-2.5">
                        <span className="w-[74px] shrink-0 font-mono text-xs font-semibold text-neutral-800">
                          {it.start}
                          {it.end ? `–${it.end}` : ""}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-neutral-950">{it.cls.name}</span>
                            {it.cls.mine && <MineBadge />}
                          </div>
                          <div className="truncate text-[11px] text-neutral-500">
                            {[it.cls.modality ? modalityLabel(it.cls.modality) : null, it.cls.teacher_name].filter(Boolean).join(" · ") || "—"}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {classes.map((c) => {
            const full = c.max_students && c.max_students > 0 ? Math.min(100, Math.round((c.students / c.max_students) * 100)) : null;
            return (
              <Card key={c.id} className="space-y-3 border-[color:var(--dojo-border)] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-neutral-950">{c.name}</span>
                      {c.mine && <MineBadge />}
                    </div>
                    <div className="truncate text-xs text-neutral-500">
                      {[c.modality ? modalityLabel(c.modality) : null, c.level, c.teacher_name].filter(Boolean).join(" · ") || "—"}
                    </div>
                  </div>
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-semibold text-neutral-700">
                    <Users className="h-3 w-3" /> {c.students}
                    {c.max_students ? `/${c.max_students}` : ""}
                  </span>
                </div>
                {full !== null && (
                  <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100" aria-label={`Lotação ${full}%`}>
                    <div className={cn("h-full rounded-full", full >= 90 ? "bg-red-600" : full >= 70 ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${full}%` }} />
                  </div>
                )}
                {c.schedules.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {c.schedules.map((s, i) => (
                      <span
                        key={`${s.weekday}-${s.start_time}-${i}`}
                        className={cn(
                          "rounded-md border px-1.5 py-0.5 font-mono text-[11px]",
                          s.weekday === todayWd ? "border-red-200 bg-red-50 text-red-700" : "border-[color:var(--dojo-border)] bg-white text-neutral-600",
                        )}
                      >
                        {WEEKDAYS[s.weekday]?.slice(0, 3)} {s.start_time}
                        {s.end_time ? `–${s.end_time}` : ""}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-neutral-500">Sem horários na grade.</p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MineBadge() {
  return <span className="shrink-0 rounded-full bg-red-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">Sua turma</span>;
}
