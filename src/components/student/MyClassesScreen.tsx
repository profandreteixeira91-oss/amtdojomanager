import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarDays, CalendarX2, Clock, MapPin, User, Users } from "lucide-react";
import { getMyAgenda, getMyClasses, type MyClass } from "@/lib/student/student.functions";
import { getStudentAppConfig } from "@/lib/student-app/config.functions";
import { DEFAULT_CONFIG } from "@/lib/student-app/schema";
import { studentSupabase as supabase } from "@/lib/student-auth/student-client";
import { dayLabel, isCancelled, nextClass, startOf, type AgendaItem } from "@/lib/student/next-class";
import { NextClassCard, useNow } from "./NextClassCard";
import { Card, EmptyState, ListSkeleton, PageHeader, Pill, SectionTitle, Segmented, WEEKDAYS, brandTint, hhmm } from "./ui";

export type MyClassesTab = "upcoming" | "classes";

/** Consultas da agenda e das turmas do aluno, com atualização em tempo real quando a academia muda a grade. */
export function useMyAgenda() {
  const fn = useServerFn(getMyAgenda);
  return useQuery({ queryKey: ["student", "agenda"], queryFn: () => fn({}) as Promise<AgendaItem[]>, staleTime: 60_000 });
}

function useScheduleRealtime() {
  const qc = useQueryClient();
  useEffect(() => {
    const refresh = () => {
      qc.invalidateQueries({ queryKey: ["student", "agenda"] });
      qc.invalidateQueries({ queryKey: ["student", "my-classes"] });
    };
    const chan = supabase
      .channel("student-my-classes")
      .on("postgres_changes", { event: "*", schema: "public", table: "dojo_classes" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "dojo_class_schedules" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "dojo_class_occurrences" }, refresh)
      .subscribe();
    return () => {
      supabase.removeChannel(chan);
    };
  }, [qc]);
}

/**
 * Minhas turmas: só as turmas em que o aluno está matriculado (nunca a grade da academia inteira).
 * "Próximas aulas" mostra os próximos 14 dias, inclusive cancelamentos; "Turmas" mostra cada turma
 * com dias, horários, professor e local.
 */
export function MyClassesScreen({ initialTab = "upcoming" }: { initialTab?: MyClassesTab }) {
  const [tab, setTab] = useState<MyClassesTab>(initialTab);
  const classesFn = useServerFn(getMyClasses);
  const cfgFn = useServerFn(getStudentAppConfig);
  const agenda = useMyAgenda();
  const classes = useQuery({ queryKey: ["student", "my-classes"], queryFn: () => classesFn({}), staleTime: 60_000 });
  const { data: cfg } = useQuery({ queryKey: ["student", "app-config"], queryFn: () => cfgFn({}), staleTime: 30_000 });
  const config = cfg?.config ?? DEFAULT_CONFIG;
  useScheduleRealtime();
  const now = useNow();

  const next = useMemo(() => nextClass(agenda.data, now), [agenda.data, now]);
  const count = classes.data?.length ?? 0;
  const loading = agenda.isLoading || classes.isLoading;
  const noClasses = !classes.isLoading && count === 0;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <PageHeader
        title="Minhas turmas"
        icon={CalendarDays}
        subtitle={
          classes.isLoading ? "Carregando suas turmas…" : count === 0 ? "Você ainda não está em nenhuma turma." : `Você treina em ${count} ${count === 1 ? "turma" : "turmas"}.`
        }
      />

      {noClasses ? (
        <EmptyState
          icon={Users}
          title="Nenhuma turma por enquanto"
          description="Assim que a academia colocar você em uma turma, os dias, horários e a próxima aula aparecem aqui."
        />
      ) : (
        <>
          <NextClassCard next={next} loading={loading} checkinEnabled={config.features.checkin !== false} showLinkToClasses={false} />
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "upcoming", label: "Próximas aulas" },
              { value: "classes", label: "Turmas", badge: count || undefined },
            ]}
          />
          {tab === "upcoming" ? (
            agenda.isLoading ? <ListSkeleton rows={4} height={72} /> : <UpcomingList items={agenda.data ?? []} now={now} />
          ) : classes.isLoading ? (
            <ListSkeleton rows={2} height={150} />
          ) : (
            <div className="space-y-3">
              {(classes.data ?? []).map((c) => (
                <ClassCard key={c.id} c={c} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function UpcomingList({ items, now }: { items: AgendaItem[]; now: Date }) {
  const groups = useMemo(() => {
    const map = new Map<string, AgendaItem[]>();
    for (const o of items) {
      if (!o?.occurrence_date) continue;
      // Aula que já terminou hoje sai da lista.
      if (!isCancelled(o) && startOf(o).getTime() + 3 * 3600_000 < now.getTime()) continue;
      const arr = map.get(o.occurrence_date) ?? [];
      arr.push(o);
      map.set(o.occurrence_date, arr);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [items, now]);

  if (groups.length === 0) {
    return <EmptyState icon={CalendarX2} title="Sem aulas nos próximos 14 dias" description="Confira com a academia se houve mudança nos horários." />;
  }

  return (
    <div className="space-y-5">
      {groups.map(([date, list]) => (
        <section key={date}>
          <SectionTitle>{dayLabel(date)}</SectionTitle>
          <Card as="section" className="divide-y divide-neutral-100 overflow-hidden">
            {list.map((o) => {
              const cls = o.dojo_classes ?? {};
              const cancelled = isCancelled(o);
              return (
                <div key={o.id} className="grid grid-cols-[56px_minmax(0,1fr)] items-center gap-3 px-4 py-3.5">
                  <div className={`text-center ${cancelled ? "opacity-50" : ""}`}>
                    <div className="text-[15px] font-extrabold tabular-nums leading-none text-neutral-900">{hhmm(o.start_time)}</div>
                    {o.end_time && <div className="mt-1 text-[11px] font-medium tabular-nums text-neutral-400">{hhmm(o.end_time)}</div>}
                  </div>
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="h-10 w-1 shrink-0 rounded-full" style={{ background: cls.color || "var(--sa-primary, #dc2626)" }} />
                    <div className="min-w-0 flex-1">
                      <div className={`truncate text-[14px] font-semibold ${cancelled ? "text-neutral-400 line-through" : "text-neutral-900"}`}>{cls.name ?? "Aula"}</div>
                      <div className="truncate text-[12px] text-neutral-500">{[cls.modality, cls.teacher_name].filter(Boolean).join(" · ") || " "}</div>
                    </div>
                    {cancelled && <Pill tone="danger">Cancelada</Pill>}
                  </div>
                </div>
              );
            })}
          </Card>
        </section>
      ))}
    </div>
  );
}

function ClassCard({ c }: { c: MyClass }) {
  const color = c.color || "var(--sa-primary, #dc2626)";
  const days = new Set(c.schedules.map((s) => s.weekday));
  const place = [c.unit_name, c.space_name].filter(Boolean).join(" · ");
  return (
    <Card as="article" className="overflow-hidden">
      <div className="h-1.5 w-full" style={{ background: color }} />
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-[17px] font-extrabold tracking-tight text-neutral-900">{c.name}</h3>
            <p className="truncate text-[12.5px] text-neutral-500">{[c.modality, c.level].filter(Boolean).join(" · ") || "Turma"}</p>
          </div>
          {c.enrolled_at && (
            <span className="shrink-0 text-right text-[11px] leading-tight text-neutral-400">
              desde
              <br />
              <span className="font-semibold text-neutral-600">
                {new Date(c.enrolled_at).toLocaleDateString("pt-BR", { month: "short", year: "numeric" })}
              </span>
            </span>
          )}
        </div>

        {/* Dias da semana em que a turma treina */}
        <div className="mt-3 grid grid-cols-7 gap-1">
          {WEEKDAYS.map((w) => {
            const on = days.has(w.i);
            return (
              <span
                key={w.i}
                className={`grid h-8 place-items-center rounded-lg text-[11px] font-bold ${on ? "" : "bg-neutral-100 text-neutral-300"}`}
                style={on ? { background: brandTint(14), color: "var(--sa-primary, #dc2626)" } : undefined}
              >
                {w.short}
              </span>
            );
          })}
        </div>

        {c.schedules.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {c.schedules.map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-[13px] text-neutral-700">
                <Clock className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                <span className="w-24 shrink-0 font-semibold">{WEEKDAYS.find((w) => w.i === s.weekday)?.long.split("-")[0]}</span>
                <span className="tabular-nums">
                  {hhmm(s.start_time)}
                  {s.end_time ? ` – ${hhmm(s.end_time)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}

        {(c.teacher_name || place) && (
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-neutral-100 pt-3 text-[12.5px] text-neutral-600">
            {c.teacher_name && (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <User className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                <span className="truncate">{c.teacher_name}</span>
              </span>
            )}
            {place && (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                <span className="truncate">{place}</span>
              </span>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
