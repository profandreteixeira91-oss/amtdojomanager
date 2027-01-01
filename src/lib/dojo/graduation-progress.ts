// Progresso do aluno rumo à próxima graduação (função pura): aulas desde a última graduação (ou desde a matrícula),
// meses corridos e o critério efetivo (o do aluno tem prioridade sobre o da faixa atual). Usada pela tela de
// Graduações (listGraduationProgress) e pela consulta "Graduação" do chatbot da academia: não refaça a conta.

export type GraduationBeltRow = {
  id: string;
  name?: string | null;
  min_months?: number | null;
  min_classes?: number | null;
  criteria_mode?: string | null;
  [k: string]: unknown;
};

export type GraduationStudentRow = {
  id: string;
  full_name?: string | null;
  current_belt_id?: string | null;
  current_degree?: number | null;
  graduation_criteria_mode?: string | null;
  graduation_min_classes?: number | null;
  graduation_min_months?: number | null;
  created_at?: string | null;
};

export type GraduationRow = { student_id: string; belt_id: string; graduation_date: string; degree?: number | null };

export type GraduationProgress<B extends GraduationBeltRow = GraduationBeltRow> = {
  student_id: string;
  full_name: string | null | undefined;
  current_belt: B | null;
  current_degree: number;
  since_date: string;
  attendance_since: number;
  months_since: number;
  criteria_mode: string;
  min_classes: number | null;
  min_months: number | null;
  has_override: boolean;
};

const MES_MS = 1000 * 60 * 60 * 24 * 30.4375;

/** Última graduação aplicada de cada aluno. */
export function lastGraduationByStudent(grads: readonly GraduationRow[]): Map<string, GraduationRow> {
  const last = new Map<string, GraduationRow>();
  for (const g of grads) {
    const cur = last.get(g.student_id);
    if (!cur || new Date(g.graduation_date) > new Date(cur.graduation_date)) last.set(g.student_id, g);
  }
  return last;
}

export function graduationProgress<B extends GraduationBeltRow>(
  s: GraduationStudentRow,
  ctx: {
    beltById: ReadonlyMap<string, B>;
    lastGrad: GraduationRow | undefined;
    /** Datas (ISO) das presenças do aluno. */
    attendance: readonly string[];
    now?: number;
  },
): GraduationProgress<B> {
  const { lastGrad } = ctx;
  const currentBelt =
    (lastGrad ? ctx.beltById.get(lastGrad.belt_id) : s.current_belt_id ? ctx.beltById.get(s.current_belt_id) : null) ??
    null;
  const sinceDate = lastGrad?.graduation_date
    ? new Date(lastGrad.graduation_date)
    : s.created_at
      ? new Date(s.created_at)
      : new Date(0);
  const attendance_since = ctx.attendance.filter((d) => new Date(d) >= sinceDate).length;

  // Critério efetivo: override do aluno tem prioridade
  const criteria_mode = (s.graduation_criteria_mode ?? currentBelt?.criteria_mode ?? "time") as string;
  const min_classes = (s.graduation_min_classes ?? currentBelt?.min_classes ?? null) as number | null;
  const min_months = (s.graduation_min_months ?? currentBelt?.min_months ?? null) as number | null;

  // Meses corridos desde última graduação/matrícula
  const months_since = Math.floor(((ctx.now ?? Date.now()) - sinceDate.getTime()) / MES_MS);

  return {
    student_id: s.id,
    full_name: s.full_name,
    current_belt: currentBelt,
    current_degree: s.current_degree ?? lastGrad?.degree ?? 0,
    since_date: sinceDate.toISOString(),
    attendance_since,
    months_since,
    criteria_mode,
    min_classes,
    min_months,
    has_override: Boolean(
      s.graduation_criteria_mode || s.graduation_min_classes != null || s.graduation_min_months != null,
    ),
  };
}

/** Cumpre o critério: tem meta de aulas e/ou meses e todas as metas definidas foram atingidas. */
export function meetsGraduationCriteria(
  p: Pick<GraduationProgress, "criteria_mode" | "min_classes" | "min_months" | "attendance_since" | "months_since">,
): boolean {
  if (p.criteria_mode !== "classes" && p.criteria_mode !== "time") return false;
  if (p.min_classes == null && p.min_months == null) return false;
  if (p.min_classes != null && p.attendance_since < p.min_classes) return false;
  if (p.min_months != null && p.months_since < p.min_months) return false;
  return true;
}
