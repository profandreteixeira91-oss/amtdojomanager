// Ranking de check-ins — fonte ÚNICA para o painel do dono (/dojo/app/ranking) e para o app do aluno
// (/app/ranking e o resumo da tela inicial). Os dois chamam estas funções, então os números são sempre os mesmos.
// Antes cada lado tinha a sua cópia da consulta e elas se afastaram (o painel cortava em 1000 linhas e o app não).
//
// Regra de contagem: todos os check-ins válidos (PRESENT_STATUSES) do aluno no período, em qualquer turma.
// Usa o cliente service-role: quem chama já validou o acesso (dono da turma ou aluno matriculado).
import { PRESENT_STATUSES } from "@/lib/dojo/attendance-status";
import { resolvePeriodRange, type RankingPeriod } from "@/lib/dojo/periods";

export type RankingStudent = {
  id: string;
  full_name: string;
  photo_url: string | null;
  current_belt_id: string | null;
  current_degree: number | null;
  status: string | null;
};

export type RankingResult = { students: RankingStudent[]; counts: Record<string, number> };

const PAGE = 1000;
const STUDENT_FIELDS = "id, full_name, photo_url, current_belt_id, current_degree, status";

type Admin = any;

/** Lê todas as linhas paginando (o PostgREST devolve no máximo 1000 por requisição). */
async function collect(build: () => any): Promise<Array<{ student_id: string | null }>> {
  const out: Array<{ student_id: string | null }> = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Array<{ student_id: string | null }>;
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

/**
 * Check-ins válidos dos alunos no período. Mesma consulta para o ranking da turma e o geral (o número de um
 * aluno é idêntico nos dois). Ids em lotes para a URL não estourar em academias grandes.
 */
async function attendanceOf(admin: Admin, ids: string[], since: string | null, until: string | null) {
  const CHUNK = 150;
  const out: Array<{ student_id: string | null }> = [];
  for (let i = 0; i < ids.length; i += CHUNK) {
    const part = ids.slice(i, i + CHUNK);
    out.push(
      ...(await collect(() => {
        let q = admin
          .from("dojo_attendance")
          .select("student_id")
          .in("student_id", part)
          .in("status", PRESENT_STATUSES as unknown as string[])
          .order("id", { ascending: true });
        if (since) q = q.gte("checked_in_at", since);
        if (until) q = q.lt("checked_in_at", until);
        return q;
      })),
    );
  }
  return out;
}

function countBy(rows: Array<{ student_id: string | null }>, ids: string[]) {
  const counts: Record<string, number> = {};
  for (const id of ids) counts[id] = 0;
  for (const r of rows) {
    if (r.student_id && r.student_id in counts) counts[r.student_id] += 1;
  }
  return counts;
}

function toStudent(s: any): RankingStudent {
  return {
    id: s.id,
    full_name: s.full_name,
    photo_url: s.photo_url ?? null,
    current_belt_id: s.current_belt_id ?? null,
    current_degree: s.current_degree ?? null,
    status: s.status ?? null,
  };
}

/** Ranking de uma turma: alunos matriculados nela, contando todos os check-ins de cada um no período. */
export async function computeClassRanking(
  admin: Admin,
  classId: string,
  period: RankingPeriod | undefined,
  reference?: string,
): Promise<RankingResult> {
  const { since, until } = resolvePeriodRange(period, reference);
  const { data: enr, error: enrErr } = await admin.from("dojo_class_students").select("student_id").eq("class_id", classId);
  if (enrErr) throw new Error(enrErr.message);
  const ids = Array.from(new Set(((enr ?? []) as Array<{ student_id: string | null }>).map((r) => r.student_id).filter(Boolean))) as string[];
  if (ids.length === 0) return { students: [], counts: {} };

  const { data: studentRows, error: stErr } = await admin.from("dojo_students").select(STUDENT_FIELDS).in("id", ids);
  if (stErr) throw new Error(stErr.message);

  const rows = await attendanceOf(admin, ids, since, until);
  return { students: (studentRows ?? []).map(toStudent), counts: countBy(rows, ids) };
}

/** Ranking geral da academia: todos os alunos não cancelados do dono, contando todos os check-ins no período. */
export async function computeAcademyRanking(
  admin: Admin,
  ownerId: string,
  period: RankingPeriod | undefined,
  reference?: string,
): Promise<RankingResult> {
  const { since, until } = resolvePeriodRange(period, reference);
  const { data: studentRows, error: stErr } = await admin
    .from("dojo_students")
    .select(STUDENT_FIELDS)
    .eq("owner_id", ownerId)
    .is("cancelled_at", null);
  if (stErr) throw new Error(stErr.message);
  const students = (studentRows ?? []).map(toStudent);
  const ids = students.map((s: RankingStudent) => s.id);

  const rows = await attendanceOf(admin, ids, since, until);
  return { students, counts: countBy(rows, ids) };
}

/** Total de check-ins válidos de um aluno (todos os períodos). */
export async function countStudentCheckins(admin: Admin, studentId: string): Promise<number> {
  const { count, error } = await admin
    .from("dojo_attendance")
    .select("id", { count: "exact", head: true })
    .eq("student_id", studentId)
    .in("status", PRESENT_STATUSES as unknown as string[]);
  if (error) throw new Error(error.message);
  return count ?? 0;
}
