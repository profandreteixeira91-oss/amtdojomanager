/**
 * Recesso da academia (Minha conta › Recesso): períodos de uma data até outra, dias de Brasília, inclusive.
 * Fonte única das regras, usada pelos envios ao aluno, pela lista de presença, pelo Radar, pelas Ausências e pela
 * análise do atleta. Funções puras (datas `YYYY-MM-DD`); as linhas vêm de `dojo_recess_periods`.
 *
 * No recesso:
 *  - os avisos automáticos de aula não saem (RECESS_BLOCKED_CATEGORIES); financeiro e os avisos que o dono manda na
 *    mão (quadro de avisos, contratos, graduações…) saem normalmente;
 *  - as faltas não contam: o dia aparece como "R" na lista de presença e não entra nos dias sem treinar;
 *  - presença registrada no recesso (treino livre) conta normalmente.
 */

export type RecessPeriod = { id?: string; title: string; start_date: string; end_date: string };

/** Maior recesso aceito, em dias (o banco também barra). */
export const RECESS_MAX_DAYS = 121;

/** Avisos automáticos de aula que não saem no recesso. Cobranças e pagamentos nunca entram aqui. */
export const RECESS_BLOCKED_CATEGORIES: ReadonlySet<string> = new Set([
  "class_reminder",
  "schedule_change",
  "attendance_confirmed",
]);

const day = (s: string) => String(s).slice(0, 10);
const ms = (s: string) =>
  Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const diffDays = (a: string, b: string) => Math.round((ms(day(b)) - ms(day(a))) / 86_400_000);
const addDays = (iso: string, n: number) =>
  new Date(ms(day(iso)) + n * 86_400_000).toISOString().slice(0, 10);
/** `iso` mais `n` dias (datas `YYYY-MM-DD`, sem fuso). */
export const shiftDay = addDays;

/** O recesso que cobre o dia, ou null. */
export function recessOn(date: string, periods: readonly RecessPeriod[]): RecessPeriod | null {
  const d = day(date);
  return periods.find((p) => p.start_date <= d && d <= p.end_date) ?? null;
}

export const isRecessDay = (date: string, periods: readonly RecessPeriod[]) =>
  recessOn(date, periods) !== null;

/** Quantos dias de recesso há entre `from` e `to`, os dois inclusive (períodos sobrepostos contam uma vez só). */
export function recessDaysBetween(
  from: string,
  to: string,
  periods: readonly RecessPeriod[],
): number {
  const a = day(from);
  const b = day(to);
  if (b < a) return 0;
  const ranges = periods
    .map((p) => [p.start_date < a ? a : p.start_date, p.end_date > b ? b : p.end_date] as const)
    .filter(([s, e]) => s <= e)
    .sort((x, y) => x[0].localeCompare(y[0]));
  let total = 0;
  let curEnd: string | null = null;
  for (const [s, e] of ranges) {
    const start: string = curEnd && s <= curEnd ? addDays(curEnd, 1) : s;
    if (start <= e) total += diffDays(start, e) + 1;
    if (!curEnd || e > curEnd) curEnd = e;
  }
  return total;
}

/**
 * Dias sem treinar de `last` até `today`, sem contar o recesso (o próprio dia da última aula não conta, como em
 * `daysBetween`).
 */
export function daysWithoutRecess(
  last: string,
  today: string,
  periods: readonly RecessPeriod[],
): number {
  const total = diffDays(last, today);
  if (total <= 0) return total;
  return total - recessDaysBetween(addDays(last, 1), today, periods);
}

/** Aviso automático de aula para um dia de recesso: não sai. */
export function blockedByRecess(
  category: string | null | undefined,
  date: string,
  periods: readonly RecessPeriod[],
) {
  return !!category && RECESS_BLOCKED_CATEGORIES.has(category) && isRecessDay(date, periods);
}

/** Recesso em andamento ou o próximo que começa em até `aheadDays` dias (aviso no app do aluno). */
export function currentOrUpcomingRecess(
  today: string,
  periods: readonly RecessPeriod[],
  aheadDays = 15,
): { period: RecessPeriod; active: boolean } | null {
  const t = day(today);
  const active = recessOn(t, periods);
  if (active) return { period: active, active: true };
  const limit = addDays(t, aheadDays);
  const next = periods
    .filter((p) => p.start_date > t && p.start_date <= limit)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
  return next ? { period: next, active: false } : null;
}

/** Erro do formulário, ou null. */
export function validateRecess(p: {
  title: string;
  start_date: string;
  end_date: string;
}): string | null {
  if (!p.title.trim()) return "Dê um nome ao recesso (ex.: Recesso de fim de ano).";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.start_date) || !/^\d{4}-\d{2}-\d{2}$/.test(p.end_date))
    return "Informe as duas datas.";
  if (p.end_date < p.start_date) return "A data final vem antes da inicial.";
  if (diffDays(p.start_date, p.end_date) + 1 > RECESS_MAX_DAYS)
    return `O recesso pode ter no máximo ${RECESS_MAX_DAYS} dias.`;
  return null;
}

/** "22/12 a 05/01" (com o ano quando os dois anos são diferentes do ano de `today`). */
export function recessRangeLabel(
  p: Pick<RecessPeriod, "start_date" | "end_date">,
  today?: string,
): string {
  const year = today ? day(today).slice(0, 4) : null;
  const fmt = (iso: string) =>
    `${iso.slice(8, 10)}/${iso.slice(5, 7)}${year && iso.slice(0, 4) !== year ? `/${iso.slice(0, 4)}` : ""}`;
  return p.start_date === p.end_date
    ? fmt(p.start_date)
    : `${fmt(p.start_date)} a ${fmt(p.end_date)}`;
}

/** Dia seguinte ao fim do recesso ("voltamos em"). */
export const recessReturnDay = (p: Pick<RecessPeriod, "end_date">) => addDays(p.end_date, 1);
