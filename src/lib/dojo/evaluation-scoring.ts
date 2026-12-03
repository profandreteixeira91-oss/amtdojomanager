// Avaliações: regras de nota — fonte ÚNICA para a tela (aplicação ao vivo) e para o servidor (o que fica gravado).
// Funções puras, sem banco.
//
// Modelo de dados:
//  - Cada critério tem min_score..max_score (pontos), peso e flags (obrigatório, eliminatório).
//  - A nota de um critério é sempre gravada em PONTOS (número entre min e max), seja qual for o método: o método
//    só muda a forma de dar a nota na tela (checklist = máximo/mínimo, escala 1–5, conceito A–D…).
//  - Percentual final = média ponderada das categorias (peso da categoria), e cada categoria = média ponderada dos
//    critérios (peso do critério), com cada critério normalizado em 0..1. Com todos os pesos 1 e mínimo 0, é igual a
//    pontos obtidos ÷ pontos possíveis.
//  - Nota mínima do modelo (passing_score) é em PONTOS sobre o total do modelo; vira percentual para comparar.
//  - Critério eliminatório reprova quando fica abaixo desse mesmo percentual mínimo.

export type EvalMethod = "numeric" | "checklist" | "pass_fail" | "scale" | "rubric" | "concept";
export type EvalResult = "approved" | "failed" | "review" | "conditional";

export type Criterion = {
  id: string;
  name: string;
  description?: string | null;
  weight: number;
  max_score: number;
  min_score: number;
  required: boolean;
  eliminatory: boolean;
  techniques?: string[];
  library_id?: string | null;
};
export type Category = { id: string; name: string; weight: number; criteria: Criterion[]; library_id?: string | null };
export type Structure = { categories: Category[] };

/** Cópia do modelo guardada na avaliação (o que foi aplicado não muda se o modelo for editado ou excluído). */
export type TemplateSnapshot = {
  template_id: string | null;
  title: string;
  method: EvalMethod;
  modality: string | null;
  version: number | null;
  passing_score: number | null;
  total_score: number;
  structure: Structure;
  belt_id: string | null;
  end_belt_id: string | null;
  degree: number;
  auto_graduate: boolean;
};

export const METHOD_INFO: Record<EvalMethod, { label: string; help: string }> = {
  numeric: { label: "Nota numérica", help: "O professor digita a nota de cada critério (de 0 até os pontos do critério)." },
  checklist: { label: "Checklist", help: "Executou ou não executou: vale todos os pontos do critério ou nenhum." },
  pass_fail: { label: "Aprovado / Reprovado por critério", help: "Cada critério é aprovado (pontos cheios) ou reprovado (zero)." },
  scale: { label: "Escala de 1 a 5", help: "Nota de 1 a 5 em cada critério, convertida proporcionalmente para os pontos." },
  concept: { label: "Conceito (A, B, C, D)", help: "A = 100%, B = 75%, C = 50%, D = 25% dos pontos do critério." },
  rubric: { label: "Rubrica (Insuficiente a Excelente)", help: "Excelente = 100%, Bom = 75%, Regular = 50%, Insuficiente = 25% dos pontos." },
};

export const RESULT_INFO: Record<EvalResult, { label: string; tone: "green" | "red" | "amber" | "blue" }> = {
  approved: { label: "Aprovado", tone: "green" },
  conditional: { label: "Aprovado com ressalvas", tone: "blue" },
  review: { label: "Em revisão", tone: "amber" },
  failed: { label: "Reprovado", tone: "red" },
};

export const STATUS_INFO: Record<string, string> = {
  draft: "A aplicar",
  scheduled: "Agendada",
  in_progress: "Em andamento",
  done: "Concluída",
};

/** Opções de nota por método (rótulo → fração 0..1 dos pontos). `null` = entrada numérica livre. */
export function methodOptions(method: EvalMethod): Array<{ label: string; short: string; frac: number }> | null {
  switch (method) {
    case "checklist":
      return [
        { label: "Executou", short: "✓", frac: 1 },
        { label: "Não executou", short: "✗", frac: 0 },
      ];
    case "pass_fail":
      return [
        { label: "Aprovado", short: "✓", frac: 1 },
        { label: "Reprovado", short: "✗", frac: 0 },
      ];
    case "scale":
      return [1, 2, 3, 4, 5].map((n) => ({ label: String(n), short: String(n), frac: (n - 1) / 4 }));
    case "concept":
      return [
        { label: "A", short: "A", frac: 1 },
        { label: "B", short: "B", frac: 0.75 },
        { label: "C", short: "C", frac: 0.5 },
        { label: "D", short: "D", frac: 0.25 },
      ];
    case "rubric":
      return [
        { label: "Excelente", short: "Exc", frac: 1 },
        { label: "Bom", short: "Bom", frac: 0.75 },
        { label: "Regular", short: "Reg", frac: 0.5 },
        { label: "Insuficiente", short: "Ins", frac: 0.25 },
      ];
    default:
      return null;
  }
}

export function isMethod(v: unknown): v is EvalMethod {
  return typeof v === "string" && v in METHOD_INFO;
}

const num = (v: unknown, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

export function normalizeStructure(raw: unknown): Structure {
  const cats = (raw as { categories?: unknown[] } | null)?.categories;
  if (!Array.isArray(cats)) return { categories: [] };
  return {
    categories: cats.map((c: any, ci) => ({
      id: String(c?.id ?? `c${ci}`),
      name: String(c?.name ?? "Categoria"),
      weight: Math.max(0, num(c?.weight, 1)),
      library_id: c?.library_id ?? null,
      criteria: (Array.isArray(c?.criteria) ? c.criteria : []).map((cr: any, i: number) => {
        const min = num(cr?.min_score, 0);
        const max = Math.max(min, num(cr?.max_score, 10));
        return {
          id: String(cr?.id ?? `${ci}-${i}`),
          name: String(cr?.name ?? "Critério"),
          description: cr?.description ?? null,
          weight: Math.max(0, num(cr?.weight, 1)),
          min_score: min,
          max_score: max,
          required: !!cr?.required,
          eliminatory: !!cr?.eliminatory,
          techniques: Array.isArray(cr?.techniques) ? cr.techniques.map(String) : [],
          library_id: cr?.library_id ?? null,
        };
      }),
    })),
  };
}

export function totalPoints(structure: Structure) {
  return structure.categories.reduce((s, c) => s + c.criteria.reduce((sc, cr) => sc + cr.max_score, 0), 0);
}

export function criteriaCount(structure: Structure) {
  return structure.categories.reduce((s, c) => s + c.criteria.length, 0);
}

/** Converte uma fração 0..1 em pontos do critério (arredonda a 0,5). */
export function fracToScore(cr: Criterion, frac: number) {
  const v = cr.min_score + (cr.max_score - cr.min_score) * frac;
  return Math.round(v * 2) / 2;
}

/** Limita a nota digitada ao intervalo do critério; vazio/ inválido = sem nota. */
export function clampScore(cr: Criterion, v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.min(cr.max_score, Math.max(cr.min_score, Math.round(n * 100) / 100));
}

/** Notas gravadas só para critérios que existem, sempre dentro do intervalo. */
export function sanitizeScores(structure: Structure, raw: unknown): Record<string, number> {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (const c of structure.categories) {
    for (const cr of c.criteria) {
      const v = src[cr.id];
      const val = v && typeof v === "object" && "score" in (v as object) ? (v as { score: unknown }).score : v;
      const s = clampScore(cr, val);
      if (s !== null) out[cr.id] = s;
    }
  }
  return out;
}

export type CategoryResult = { id: string; name: string; percentage: number; points: number; max: number; answered: number; count: number };

export type ScoreSummary = {
  points: number;
  maxPoints: number;
  /** Percentual ponderado (0..100, 1 casa). */
  percentage: number;
  answered: number;
  count: number;
  categories: CategoryResult[];
  /** Nota mínima em percentual (null = modelo sem nota mínima). */
  passingPct: number | null;
  requiredMissing: Criterion[];
  eliminatoryFailed: Criterion[];
  /** Resultado sugerido pelas regras; null quando não há como sugerir (sem nota mínima). */
  suggested: EvalResult | null;
};

export function summarize(structure: Structure, scores: Record<string, number>, passingScore: number | null | undefined): ScoreSummary {
  const maxPoints = totalPoints(structure);
  const passingPct = passingScore != null && maxPoints > 0 ? Math.min(100, (Number(passingScore) / maxPoints) * 100) : null;
  let points = 0;
  let answered = 0;
  let count = 0;
  let wSum = 0;
  let wAcc = 0;
  const categories: CategoryResult[] = [];
  const requiredMissing: Criterion[] = [];
  const eliminatoryFailed: Criterion[] = [];

  for (const c of structure.categories) {
    let cw = 0;
    let ca = 0;
    let cp = 0;
    let cm = 0;
    let cans = 0;
    for (const cr of c.criteria) {
      count++;
      cm += cr.max_score;
      const s = scores[cr.id];
      const has = typeof s === "number";
      if (has) {
        answered++;
        cans++;
        points += s;
        cp += s;
      } else if (cr.required) {
        requiredMissing.push(cr);
      }
      const range = cr.max_score - cr.min_score;
      const frac = has && range > 0 ? (s - cr.min_score) / range : has ? 1 : 0;
      cw += cr.weight;
      ca += cr.weight * frac;
      if (cr.eliminatory && has && passingPct != null && frac * 100 < passingPct) eliminatoryFailed.push(cr);
    }
    const pct = cw > 0 ? (ca / cw) * 100 : 0;
    categories.push({ id: c.id, name: c.name, percentage: Math.round(pct * 10) / 10, points: cp, max: cm, answered: cans, count: c.criteria.length });
    if (c.criteria.length > 0) {
      wSum += c.weight;
      wAcc += c.weight * pct;
    }
  }

  const percentage = wSum > 0 ? Math.round((wAcc / wSum) * 10) / 10 : 0;
  let suggested: EvalResult | null = null;
  if (eliminatoryFailed.length > 0) suggested = "failed";
  else if (passingPct != null) suggested = percentage >= passingPct ? "approved" : "failed";

  return { points, maxPoints, percentage, answered, count, categories, passingPct, requiredMissing, eliminatoryFailed, suggested };
}

/** Cópia do modelo para gravar na avaliação. */
export function snapshotOf(tpl: Record<string, any>): TemplateSnapshot {
  const structure = normalizeStructure(tpl.structure);
  return {
    template_id: tpl.id ?? null,
    title: String(tpl.title ?? "Avaliação"),
    method: isMethod(tpl.method) ? tpl.method : "numeric",
    modality: tpl.modality ?? null,
    version: tpl.version ?? null,
    passing_score: tpl.passing_score == null ? null : Number(tpl.passing_score),
    total_score: totalPoints(structure),
    structure,
    belt_id: tpl.belt_id ?? null,
    end_belt_id: tpl.end_belt_id ?? null,
    degree: Number(tpl.degree ?? 0),
    auto_graduate: !!tpl.auto_graduate,
  };
}

/** Modelo efetivo de uma avaliação: a cópia guardada ou, em avaliações antigas sem cópia, o modelo atual. */
export function sessionTemplate(sess: { template_snapshot?: unknown; template?: unknown }): TemplateSnapshot | null {
  const snap = sess.template_snapshot as TemplateSnapshot | null | undefined;
  if (snap && snap.structure) return { ...snap, structure: normalizeStructure(snap.structure) };
  const tpl = sess.template as Record<string, any> | null | undefined;
  return tpl ? snapshotOf(tpl) : null;
}
