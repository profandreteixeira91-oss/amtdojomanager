// Limite diário de check-ins por aluno (Check-in › Configurações › "Limite de check-ins por aluno por dia").
// Vale para TODO caminho que grava presença: app do aluno (QR fixo, GPS), kiosk (PIN/QR), check-in manual e
// retroativo do dono, foto da turma, registro de aula (Planos de Aula), Portal da Equipe e parceiros
// (Gympass/TotalPass). O dia vira à meia-noite no fuso do Brasil.
//
// Usa o cliente service-role: quem chama já validou o acesso (as regras de leitura do aluno não importam aqui).
import { brDayStart, dayISO, todayISO } from "@/lib/dates";
import { PRESENT_STATUSES } from "@/lib/dojo/attendance-status";
import { dailyCheckinLimitOf, dailyLimitLabel } from "@/lib/dojo/checkin-rules";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

/** Limite diário da academia (`null` = sem limite). */
export async function getDailyCheckinLimit(ownerId: string): Promise<number | null> {
  const sb = await admin();
  const { data } = await sb
    .from("dojo_checkin_settings")
    .select("extras, allow_multiple_daily")
    .eq("owner_id", ownerId)
    .maybeSingle();
  return dailyCheckinLimitOf(data);
}

/** Quantos check-ins válidos cada aluno já tem no dia (`YYYY-MM-DD`, fuso do Brasil). */
export async function checkinsOnDay(studentIds: string[], day: string = todayISO()): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (studentIds.length === 0) return out;
  const sb = await admin();
  const start = brDayStart(day);
  const { data, error } = await sb
    .from("dojo_attendance")
    .select("student_id")
    .in("student_id", studentIds)
    .in("status", PRESENT_STATUSES as unknown as string[])
    .gte("checked_in_at", start.toISOString())
    .lt("checked_in_at", new Date(start.getTime() + 86400000).toISOString());
  if (error) throw new Error(error.message);
  for (const r of (data ?? []) as Array<{ student_id: string | null }>) {
    if (r.student_id) out.set(r.student_id, (out.get(r.student_id) ?? 0) + 1);
  }
  return out;
}

/**
 * Se o aluno já atingiu o limite diário no dia de `when` (padrão: agora), devolve a mensagem de bloqueio
 * (para o aluno ou para o dono/equipe); senão `null`.
 */
export async function dailyLimitError(
  ownerId: string,
  studentId: string,
  audience: "student" | "staff",
  when: Date | string = new Date(),
): Promise<string | null> {
  const limit = await getDailyCheckinLimit(ownerId);
  if (limit == null) return null;
  const day = dayISO(when);
  const count = (await checkinsOnDay([studentId], day)).get(studentId) ?? 0;
  if (count < limit) return null;
  return audience === "student"
    ? `${limit === 1 ? "Você já fez o check-in de hoje." : "Você já atingiu o limite de check-ins de hoje."} Esta academia permite ${dailyLimitLabel(limit)}; o limite renova à meia-noite.`
    : `Este aluno já atingiu o limite de check-ins deste dia (${dailyLimitLabel(limit)}, definido em Check-in › Configurações).`;
}

/**
 * Para gravações em lote (registro de aula): ids dos alunos que ainda não atingiram o limite no dia.
 */
export async function filterByDailyLimit(ownerId: string, studentIds: string[], day: string): Promise<string[]> {
  const limit = await getDailyCheckinLimit(ownerId);
  if (limit == null) return studentIds;
  const counts = await checkinsOnDay(studentIds, day);
  return studentIds.filter((id) => (counts.get(id) ?? 0) < limit);
}
