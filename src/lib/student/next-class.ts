import { addDaysISO, brDateTime, todayISO } from "@/lib/dates";

/** Aula da agenda do aluno (`getMyAgenda`): ocorrência gerada ou derivada do horário semanal. */
export type AgendaItem = {
  id: string;
  class_id: string;
  occurrence_date: string;
  start_time: string | null;
  end_time: string | null;
  status: string;
  dojo_classes?: { name?: string; modality?: string; teacher_name?: string; color?: string } | null;
};

export const isCancelled = (o: Pick<AgendaItem, "status">) => o.status === "cancelled" || o.status === "canceled";

export function startOf(o: AgendaItem): Date {
  return brDateTime(o.occurrence_date, (o.start_time ?? "00:00").slice(0, 5));
}

/** Fim da aula; sem horário final, considera 1h de duração. */
export function endOf(o: AgendaItem): Date {
  if (o.end_time) return brDateTime(o.occurrence_date, o.end_time.slice(0, 5));
  return new Date(startOf(o).getTime() + 60 * 60_000);
}

/** Próxima aula não cancelada que ainda não terminou (a que está acontecendo conta). */
export function nextClass(items: AgendaItem[] | null | undefined, now = new Date()): AgendaItem | null {
  const list = (items ?? [])
    .filter((o) => !isCancelled(o) && endOf(o) > now)
    .sort((a, b) => startOf(a).getTime() - startOf(b).getTime());
  return list[0] ?? null;
}

/** "Hoje", "Amanhã" ou "quarta, 12 de dez." */
export function dayLabel(iso: string): string {
  const today = todayISO();
  if (iso === today) return "Hoje";
  if (iso === addDaysISO(today, 1)) return "Amanhã";
  return new Date(`${iso}T12:00:00-03:00`).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "America/Sao_Paulo",
  });
}

/** "Acontecendo agora", "Começa em 25 min", "Começa em 2h 10min", ou o dia. */
export function countdownLabel(o: AgendaItem, now = new Date()): string {
  const start = startOf(o).getTime();
  const diffMin = Math.round((start - now.getTime()) / 60_000);
  if (diffMin <= 0) return "Acontecendo agora";
  if (diffMin < 60) return `Começa em ${diffMin} min`;
  if (diffMin < 12 * 60) {
    const h = Math.floor(diffMin / 60);
    const m = diffMin % 60;
    return `Começa em ${h}h${m ? ` ${m}min` : ""}`;
  }
  return dayLabel(o.occurrence_date);
}
