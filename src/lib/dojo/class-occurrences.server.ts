/**
 * Ocorrências de aula (dojo_class_occurrences) são a base da escala da equipe e da folha (hora/aula, por aula).
 * Elas só existiam por ~8 semanas a partir de quando a turma era salva — depois disso a escala ficava vazia e a folha
 * dos professores por hora/aula saía zerada. Aqui elas são criadas sob demanda para o período consultado.
 *
 * Regra para não inventar aulas no passado: cada horário (dojo_class_schedules) só gera ocorrências a partir do dia
 * em que foi criado. Ao editar a grade de uma turma, os horários são recriados — as ocorrências passadas do horário
 * antigo continuam valendo e o novo horário só vale dali em diante. Idempotente (chave class_id+data+horário).
 */
import { dayISO, eachDayISO, weekdayISO } from "@/lib/dates";

const MAX_DAYS = 400;

export async function materializeOccurrences(
  supabase: any,
  ownerId: string,
  from: string,
  to: string,
  opts: { classId?: string | null } = {},
): Promise<number> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) return 0;
  const days = eachDayISO(from, to).slice(0, MAX_DAYS);

  let q = supabase
    .from("dojo_class_schedules")
    .select("id, class_id, weekday, start_time, end_time, created_at, dojo_classes!inner(status, created_at)")
    .eq("owner_id", ownerId);
  if (opts.classId) q = q.eq("class_id", opts.classId);
  const { data: schedules, error } = await q;
  if (error) throw new Error(error.message);

  const rows: any[] = [];
  for (const s of (schedules ?? []) as any[]) {
    if (s.dojo_classes?.status !== "active") continue;
    const since = [dayISO(s.created_at), s.dojo_classes?.created_at ? dayISO(s.dojo_classes.created_at) : ""]
      .filter(Boolean)
      .sort()
      .pop() as string;
    for (const d of days) {
      if (since && d < since) continue;
      if (weekdayISO(d) !== Number(s.weekday)) continue;
      rows.push({
        owner_id: ownerId,
        class_id: s.class_id,
        schedule_id: s.id,
        occurrence_date: d,
        start_time: s.start_time,
        end_time: s.end_time,
        status: "scheduled",
      });
    }
  }
  if (rows.length === 0) return 0;

  for (let i = 0; i < rows.length; i += 500) {
    const { error: upErr } = await supabase
      .from("dojo_class_occurrences")
      .upsert(rows.slice(i, i + 500), { onConflict: "class_id,occurrence_date,schedule_id", ignoreDuplicates: true });
    if (upErr) throw new Error(upErr.message);
  }
  return rows.length;
}
