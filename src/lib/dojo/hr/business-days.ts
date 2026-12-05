/**
 * Dias úteis para a folha: feriados nacionais e a regra da CLT de pagar o salário até o 5º dia útil do mês seguinte
 * (art. 459, §1º). Sábado conta como dia útil (Instrução Normativa SIT/MTE); domingo e feriado não.
 * Feriados estaduais e municipais não entram: quem quiser folga maior escolhe "dia fixo".
 */

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
function easter(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

const cache = new Map<number, Set<string>>();

/** Feriados nacionais do ano (Lei 662/1949, Lei 6.802/1980, Lei 14.759/2023 e Sexta-feira Santa). */
export function nationalHolidays(year: number): Set<string> {
  const hit = cache.get(year);
  if (hit) return hit;
  const goodFriday = easter(year);
  goodFriday.setUTCDate(goodFriday.getUTCDate() - 2);
  const set = new Set([
    iso(year, 1, 1), iso(year, 4, 21), iso(year, 5, 1), iso(year, 9, 7), iso(year, 10, 12),
    iso(year, 11, 2), iso(year, 11, 15), iso(year, 11, 20), iso(year, 12, 25),
    goodFriday.toISOString().slice(0, 10),
  ]);
  cache.set(year, set);
  return set;
}

const weekday = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Dia útil = segunda a sábado que não seja feriado nacional. */
export function isBusinessDay(dateISO: string): boolean {
  const [y, m, d] = dateISO.split("-").map(Number);
  if (weekday(y, m, d) === 0) return false;
  return !nationalHolidays(y).has(dateISO);
}

/** Dias úteis e dias de descanso (domingos e feriados) do mês "AAAA-MM". Base do DSR. */
export function monthDayCounts(month: string): { businessDays: number; restDays: number; totalDays: number } {
  const [y, m] = month.split("-").map(Number);
  const total = daysIn(y, m);
  let business = 0;
  for (let d = 1; d <= total; d++) if (isBusinessDay(iso(y, m, d))) business++;
  return { businessDays: business, restDays: total - business, totalDays: total };
}

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1 };
}

/**
 * Data de pagamento do salário de uma competência ("AAAA-MM").
 * - business_day: Nº dia útil do mês seguinte (padrão CLT: 5º).
 * - fixed_day: dia N do mês seguinte; fixed_day_same: dia N do próprio mês.
 *   Dia fixo que cai em domingo ou feriado volta para o dia útil anterior (nunca paga depois do combinado).
 */
export function payDateFor(competence: string, rule: string | null | undefined, day: number | null | undefined): string {
  const n = Math.min(31, Math.max(1, Number(day) || 5));
  if (rule === "fixed_day" || rule === "fixed_day_same") {
    const { y, m } = shiftMonth(competence, rule === "fixed_day" ? 1 : 0);
    let d = Math.min(n, daysIn(y, m));
    while (d > 1 && !isBusinessDay(iso(y, m, d))) d--;
    return iso(y, m, d);
  }
  const { y, m } = shiftMonth(competence, 1);
  let count = 0;
  const total = daysIn(y, m);
  for (let d = 1; d <= total; d++) {
    if (isBusinessDay(iso(y, m, d))) {
      count++;
      if (count === Math.min(n, 22)) return iso(y, m, d);
    }
  }
  return iso(y, m, total);
}

/** Dia bancário: segunda a sexta que não seja feriado nacional (as guias são pagas no banco). */
export function isBankDay(dateISO: string): boolean {
  const [y, m, d] = dateISO.split("-").map(Number);
  const w = weekday(y, m, d);
  return w !== 0 && w !== 6 && !nationalHolidays(y).has(dateISO);
}

/** Dia N do mês ("AAAA-MM"), antecipado para o dia bancário anterior. */
export function bankDayOnOrBefore(month: string, day: number): string {
  const [y, m] = month.split("-").map(Number);
  let d = Math.min(day, daysIn(y, m));
  while (d > 1 && !isBankDay(iso(y, m, d))) d--;
  return iso(y, m, d);
}

/** Vencimento das guias (FGTS Digital e DCTFWeb): dia 20 do mês seguinte, antecipado se não for dia bancário. */
export function taxGuideDueDate(competence: string): string {
  const { y, m } = shiftMonth(competence, 1);
  return bankDayOnOrBefore(`${y}-${pad(m)}`, 20);
}

export function payDayRuleLabel(rule: string | null | undefined, day: number | null | undefined): string {
  const n = Number(day) || 5;
  if (rule === "fixed_day") return `Dia ${n} do mês seguinte`;
  if (rule === "fixed_day_same") return `Dia ${n} do próprio mês`;
  return `${n}º dia útil do mês seguinte`;
}
