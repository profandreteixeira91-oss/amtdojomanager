/**
 * Lista de presença (Check-in › Lista de presença): a "lista escolar" de cada turma num período, com uma coluna por
 * dia de aula e P (presente), F (falta) ou vazio. Função pura (sem banco nem fuso do servidor): recebe as linhas
 * já buscadas por `attendance-sheet.functions.ts` e os dias em `YYYY-MM-DD` do Brasil.
 *
 * Regras:
 * - Dias de aula = dias do período no dia da semana de algum horário da turma (`dojo_class_schedules.weekday`,
 *   0 = domingo). Uma presença numa data fora da grade também abre a coluna (aula extra, reposição).
 * - P: o aluno tem check-in naquele dia nessa turma; check-in sem turma conta para as turmas do aluno que têm aula
 *   no dia. F: dia de aula da grade já passado (antes de hoje) sem check-in; na aula extra, quem não foi fica com "–". Antes da entrada na turma: "–". Hoje (sem presença ainda) e dias futuros: vazio
 *   (a lista impressa serve também para marcar à mão).
 * - R: dia de recesso da academia (Minha conta › Recesso, `recess.ts`) sem presença: não é falta nem entra na
 *   frequência. Presença no recesso (treino livre) continua P.
 * - Alunos: os vínculos ativos da turma (`dojo_class_students`), mais quem fez check-in na turma no período sem
 *   estar matriculado nela (marcado como avulso). Alunos inativos ou trancados ficam de fora, salvo se têm
 *   presença no período.
 */

import { isRecessDay, type RecessPeriod } from "@/lib/dojo/recess";

export type SheetClass = { id: string; name: string; weekdays: number[] };
export type SheetRosterRow = { class_id: string; student_id: string; enrolled_at: string | null };
export type SheetStudent = { id: string; full_name: string; status: string };
export type SheetAttendance = { student_id: string; class_id: string | null; day: string };

export type SheetCell = "P" | "F" | "R" | "-" | "";

export type SheetRow = {
  studentId: string;
  name: string;
  /** Fez check-in na turma sem estar matriculado nela. */
  guest: boolean;
  cells: SheetCell[];
  present: number;
  absent: number;
  /** Frequência em % (presenças / (presenças + faltas)), ou null sem aula no período. */
  rate: number | null;
};

export type SheetTable = { classId: string; className: string; days: string[]; rows: SheetRow[] };

export type SheetInput = {
  from: string;
  to: string;
  today: string;
  classes: SheetClass[];
  roster: SheetRosterRow[];
  students: SheetStudent[];
  attendance: SheetAttendance[];
  /** Recessos da academia: os dias deles viram "R" (sem falta). */
  recess?: RecessPeriod[];
};

/** Período máximo da lista (dias). Acima disso a tabela fica ilegível e a busca, pesada. */
export const SHEET_MAX_DAYS = 93;

function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  while (d <= end && out.length <= 400) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

const weekdayOf = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();

export function buildAttendanceSheet(input: SheetInput): SheetTable[] {
  const { from, to, today } = input;
  const recess = input.recess ?? [];
  const period = eachDay(from, to);
  const studentById = new Map(input.students.map((s) => [s.id, s]));

  // Turmas de cada aluno (para o check-in sem turma).
  const classesOf = new Map<string, Set<string>>();
  for (const r of input.roster) {
    if (!classesOf.has(r.student_id)) classesOf.set(r.student_id, new Set());
    classesOf.get(r.student_id)!.add(r.class_id);
  }
  const weekdaysOf = new Map(input.classes.map((c) => [c.id, new Set(c.weekdays)]));

  // Presenças por turma -> aluno -> dias.
  const present = new Map<string, Map<string, Set<string>>>();
  const mark = (classId: string, studentId: string, day: string) => {
    if (!present.has(classId)) present.set(classId, new Map());
    const byStudent = present.get(classId)!;
    if (!byStudent.has(studentId)) byStudent.set(studentId, new Set());
    byStudent.get(studentId)!.add(day);
  };
  for (const a of input.attendance) {
    if (a.day < from || a.day > to) continue;
    if (a.class_id) {
      mark(a.class_id, a.student_id, a.day);
      continue;
    }
    for (const classId of classesOf.get(a.student_id) ?? []) {
      if (weekdaysOf.get(classId)?.has(weekdayOf(a.day))) mark(classId, a.student_id, a.day);
    }
  }

  const tables: SheetTable[] = [];
  for (const c of input.classes) {
    const byStudent = present.get(c.id) ?? new Map<string, Set<string>>();
    const extraDays = new Set<string>();
    for (const days of byStudent.values()) for (const d of days) extraDays.add(d);
    const weekdays = new Set(c.weekdays);
    const days = period.filter((d) => weekdays.has(weekdayOf(d)) || extraDays.has(d));

    const enrolled = new Map<string, string | null>();
    for (const r of input.roster)
      if (r.class_id === c.id) enrolled.set(r.student_id, r.enrolled_at);

    const ids = new Set<string>([...enrolled.keys(), ...byStudent.keys()]);
    const rows: SheetRow[] = [];
    for (const id of ids) {
      const student = studentById.get(id);
      if (!student) continue;
      const attended = byStudent.get(id) ?? new Set<string>();
      const isEnrolled = enrolled.has(id);
      if (student.status !== "active" && student.status !== "trial" && attended.size === 0)
        continue;
      const since = isEnrolled ? (enrolled.get(id) ?? "").slice(0, 10) : "";
      let p = 0;
      let f = 0;
      const cells: SheetCell[] = days.map((d) => {
        if (attended.has(d)) {
          p += 1;
          return "P";
        }
        if (isRecessDay(d, recess)) return "R";
        // Hoje e depois: a aula pode não ter acontecido ainda (só vira falta a partir de amanhã).
        if (d >= today) return "";
        // Aula extra (dia fora da grade aberto por uma presença): quem não foi não leva falta.
        if (!weekdays.has(weekdayOf(d))) return "-";
        if (!isEnrolled || (since && d < since)) return "-";
        f += 1;
        return "F";
      });
      rows.push({
        studentId: id,
        name: student.full_name,
        guest: !isEnrolled,
        cells,
        present: p,
        absent: f,
        rate: p + f > 0 ? Math.round((p / (p + f)) * 100) : null,
      });
    }
    rows.sort((a, b) => Number(a.guest) - Number(b.guest) || a.name.localeCompare(b.name, "pt-BR"));
    tables.push({ classId: c.id, className: c.name, days, rows });
  }
  return tables;
}

/** Divide as colunas em blocos (para a impressão caber na página). */
export function chunkDays(days: string[], size = 31): { start: number; days: string[] }[] {
  const out: { start: number; days: string[] }[] = [];
  for (let i = 0; i < days.length; i += size) out.push({ start: i, days: days.slice(i, i + size) });
  return out.length ? out : [{ start: 0, days: [] }];
}

/** Atalhos de período: dia, semana (segunda a domingo), mês ou personalizado. */
export type SheetPeriodKind = "day" | "week" | "month" | "custom";

export function sheetPeriod(
  kind: SheetPeriodKind,
  ref: string,
  customTo?: string,
): { from: string; to: string } {
  if (kind === "day") return { from: ref, to: ref };
  if (kind === "week") {
    const d = new Date(`${ref}T12:00:00Z`);
    const back = (d.getUTCDay() + 6) % 7; // segunda = 0
    d.setUTCDate(d.getUTCDate() - back);
    const from = d.toISOString().slice(0, 10);
    d.setUTCDate(d.getUTCDate() + 6);
    return { from, to: d.toISOString().slice(0, 10) };
  }
  if (kind === "month") {
    const [y, m] = ref.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return {
      from: `${y}-${String(m).padStart(2, "0")}-01`,
      to: `${y}-${String(m).padStart(2, "0")}-${last}`,
    };
  }
  return { from: ref, to: customTo && customTo >= ref ? customTo : ref };
}
