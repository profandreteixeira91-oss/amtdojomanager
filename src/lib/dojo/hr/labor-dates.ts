/**
 * Datas e prazos da CLT usados em férias, 13º salário e rescisão. Funções puras sobre datas "AAAA-MM-DD" (UTC, sem
 * fuso: só calendário).
 *
 * - Período aquisitivo de férias: 12 meses a partir da admissão; período concessivo: os 12 meses seguintes
 *   (arts. 130 e 134). Férias fora do concessivo são pagas em dobro (art. 137).
 * - Dias de férias conforme as faltas injustificadas no período aquisitivo (art. 130).
 * - Avos do 13º: mês do ano com 15 dias ou mais de contrato (Lei 4.090/1962, art. 1º, §2º).
 * - Avos de férias proporcionais: mês de serviço ou fração superior a 14 dias (art. 146, parágrafo único).
 * - Aviso prévio proporcional: 30 dias + 3 por ano completo de serviço, até 90 (Lei 12.506/2011).
 */
import { isBusinessDay } from "./business-days";

const pad = (n: number) => String(n).padStart(2, "0");
const parse = (iso: string) => {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fmt = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};
const DAY = 86_400_000;

export const addDays = (iso: string, n: number) => fmt(parse(iso) + n * DAY);
/** Dias de a até b (b − a). */
export const diffDays = (a: string, b: string) => Math.round((parse(b) - parse(a)) / DAY);
export const minISO = (a: string, b: string) => (a < b ? a : b);
export const maxISO = (a: string, b: string) => (a > b ? a : b);

/** Mesmo dia N anos depois (29/02 vira 28/02 em ano não bissexto). */
export function addYears(iso: string, n: number) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const last = new Date(Date.UTC(y + n, m, 0)).getUTCDate();
  return `${y + n}-${pad(m)}-${pad(Math.min(d, last))}`;
}
export function addMonths(iso: string, n: number) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(Math.min(d, last))}`;
}
export const monthEnd = (iso: string) => {
  const [y, m] = iso.slice(0, 10).split("-").map(Number);
  return fmt(Date.UTC(y, m, 0));
};

/** Volta para o dia útil anterior (prazo de pagamento nunca passa do limite legal). */
export function previousBusinessDay(iso: string) {
  let d = iso;
  for (let i = 0; i < 10 && !isBusinessDay(d); i++) d = addDays(d, -1);
  return d;
}

/** Anos completos de serviço entre a admissão e a data. */
export function fullYears(admission: string, until: string) {
  let n = 0;
  while (addYears(admission, n + 1) <= addDays(until, 1)) n++;
  return n;
}

export type AcquisitionPeriod = {
  index: number;
  start: string;
  end: string; // último dia do período aquisitivo
  concessiveEnd: string; // último dia para gozar sem pagar em dobro
  complete: boolean; // período aquisitivo completo até a data de referência
};

/** Períodos aquisitivos desde a admissão até a data (inclui o período em curso). */
export function acquisitionPeriods(admission: string, until: string): AcquisitionPeriod[] {
  const out: AcquisitionPeriod[] = [];
  for (let i = 0; i < 80; i++) {
    const start = addYears(admission, i);
    if (start > until) break;
    const end = addDays(addYears(admission, i + 1), -1);
    out.push({ index: i + 1, start, end, concessiveEnd: addDays(addYears(admission, i + 2), -1), complete: end <= until });
  }
  return out;
}

/** Dias de férias conforme as faltas injustificadas no período aquisitivo (art. 130). */
export function vacationEntitlement(absences: number) {
  const a = Math.max(0, Math.floor(Number(absences) || 0));
  if (a <= 5) return 30;
  if (a <= 14) return 24;
  if (a <= 23) return 18;
  if (a <= 32) return 12;
  return 0;
}

/** Avos do 13º no ano: meses com 15 dias ou mais de contrato entre o início e o fim informados. */
export function thirteenthAvos(year: number, contractStart: string | null | undefined, contractEnd: string) {
  let avos = 0;
  for (let m = 1; m <= 12; m++) {
    const first = `${year}-${pad(m)}-01`;
    const last = monthEnd(first);
    const from = contractStart ? maxISO(first, contractStart.slice(0, 10)) : first;
    const to = minISO(last, contractEnd);
    if (to < from) continue;
    if (diffDays(from, to) + 1 >= 15) avos++;
  }
  return avos;
}

/** Avos de férias proporcionais: meses de serviço contados do início do período, fração acima de 14 dias vira 1. */
export function vacationAvos(periodStart: string, until: string) {
  if (until < periodStart) return 0;
  let months = 0;
  while (months < 12 && addDays(addMonths(periodStart, months + 1), -1) <= until) months++;
  if (months >= 12) return 12;
  const fracStart = addMonths(periodStart, months);
  const rest = diffDays(fracStart, until) + 1;
  return Math.min(12, months + (rest > 14 ? 1 : 0));
}

/** Dias de aviso prévio dado pelo empregador (Lei 12.506/2011). */
export function noticeDays(admission: string | null | undefined, lastDay: string) {
  if (!admission) return 30;
  return Math.min(90, 30 + 3 * fullYears(admission.slice(0, 10), lastDay));
}

/** Quantos dias de um intervalo [start, start + days − 1] caem em cada mês ("AAAA-MM"). */
export function daysByMonth(start: string, days: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (let i = 0; i < days; i++) {
    const k = addDays(start, i).slice(0, 7);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}
