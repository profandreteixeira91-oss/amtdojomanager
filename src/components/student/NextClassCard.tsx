import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarClock, Clock, QrCode, User } from "lucide-react";
import { countdownLabel, dayLabel, startOf, type AgendaItem } from "@/lib/student/next-class";
import { hhmm } from "./ui";

/** Relógio que atualiza a cada 30 s (contagem regressiva da próxima aula). */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/**
 * Destaque da próxima aula do aluno (só das turmas dele). O botão de check-in aparece a partir de
 * 1 h antes do início, quando a academia usa check-in pelo app.
 */
export function NextClassCard({
  next,
  loading,
  checkinEnabled,
  showLinkToClasses = true,
}: {
  next: AgendaItem | null;
  loading?: boolean;
  checkinEnabled: boolean;
  showLinkToClasses?: boolean;
}) {
  const now = useNow();

  if (loading) return <div className="h-[168px] animate-pulse rounded-[26px] bg-neutral-200/70" />;

  if (!next) {
    return (
      <section className="rounded-[26px] bg-white p-5 shadow-[0_10px_30px_-18px_rgba(0,0,0,0.25)] ring-1 ring-black/[0.05]">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-neutral-100 text-neutral-400">
            <CalendarClock className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-neutral-800">Nenhuma aula nos próximos dias</p>
            <p className="text-[13px] text-neutral-500">Quando você estiver em uma turma, a próxima aula aparece aqui.</p>
          </div>
        </div>
      </section>
    );
  }

  const cls = next.dojo_classes ?? {};
  const minutesToStart = (startOf(next).getTime() - now.getTime()) / 60_000;
  const canCheckin = checkinEnabled && minutesToStart <= 60;
  const live = minutesToStart <= 0;

  return (
    <section
      className="relative overflow-hidden rounded-[26px] p-5 text-white shadow-[0_24px_50px_-28px_rgba(0,0,0,0.7)]"
      style={{
        background:
          "linear-gradient(140deg, #0c0c0e 0%, #18181b 55%, color-mix(in oklab, var(--sa-primary, #dc2626) 45%, #18181b) 100%)",
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-14 -top-16 h-48 w-48 rounded-full blur-3xl"
        style={{ background: "color-mix(in oklab, var(--sa-primary, #dc2626) 45%, transparent)" }}
      />
      <div className="relative">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white/80 ring-1 ring-white/10">
            {live ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> : <Clock className="h-3 w-3" />}
            Próxima aula
          </span>
          <span className={`text-[12px] font-semibold ${live ? "text-emerald-300" : "text-white/70"}`}>{countdownLabel(next, now)}</span>
        </div>

        <h2 className="mt-3 line-clamp-2 text-[22px] font-extrabold leading-tight tracking-tight">{cls.name ?? "Aula"}</h2>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-white/75">
          <span className="font-semibold text-white">
            {dayLabel(next.occurrence_date)} · {hhmm(next.start_time)}
            {next.end_time ? `–${hhmm(next.end_time)}` : ""}
          </span>
          {cls.teacher_name && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <User className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{cls.teacher_name}</span>
            </span>
          )}
        </div>

        <div className="mt-4 flex gap-2">
          {canCheckin && (
            <Link
              to="/app/checkin"
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl text-[14px] font-bold text-white shadow-lg transition active:scale-[0.98]"
              style={{ background: "var(--sa-button, var(--sa-primary, #dc2626))" }}
            >
              <QrCode className="h-4 w-4" /> Fazer check-in
            </Link>
          )}
          {showLinkToClasses && (
            <Link
              to="/app/schedule"
              className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-white/10 px-4 text-[13px] font-semibold text-white ring-1 ring-white/15 transition active:scale-[0.98] ${canCheckin ? "" : "flex-1"}`}
            >
              Minhas turmas <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
