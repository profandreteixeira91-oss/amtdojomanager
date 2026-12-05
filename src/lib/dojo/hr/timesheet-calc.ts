/**
 * Espelho de ponto do mês (Folha de Pagamento › Ponto). Função pura: recebe a jornada contratual, as marcações do mês
 * e os dias de férias e devolve o resultado de cada dia e o resumo que vai para as variáveis do holerite.
 *
 * Regras (CLT):
 * - Registro por exceção (art. 74, §4º): dia útil sem marcação conta como jornada cumprida; só faltas, atrasos e
 *   horas a mais precisam ser lançados.
 * - Tolerância de 5 minutos por marcação, até 10 por dia, sem desconto nem hora extra (art. 58, §1º).
 * - Hora extra em dia de trabalho ou de folga compensada: 50% (art. 59); em domingo ou feriado: 100% (Lei 605/1949).
 * - Hora noturna das 22h às 5h, reduzida para 52min30s (art. 73).
 * - Falta injustificada na semana tira o descanso remunerado daquela semana (Lei 605/1949, art. 6º).
 * - Avisos: intervalo de 1 h acima de 6 h de trabalho (art. 71), 11 h entre jornadas (art. 66) e no máximo 2 h
 *   extras por dia (art. 59).
 */
import { nationalHolidays } from "./business-days";
import { round2 } from "./tax-tables";

export type DaySchedule = { start?: string | null; minutes: number };
/** Chave = dia da semana (0 = domingo … 6 = sábado). */
export type WorkSchedule = Record<string, DaySchedule>;

export type AttendanceStatus = "present" | "absent" | "late" | "justified" | "leave" | "holiday" | "day_off";
export const ATTENDANCE_STATUS: Array<{ key: AttendanceStatus; label: string; hint: string }> = [
  { key: "present", label: "Trabalhou", hint: "Marque entrada e saída." },
  { key: "absent", label: "Falta", hint: "Desconta o dia e o descanso da semana." },
  { key: "justified", label: "Falta justificada", hint: "Atestado ou falta legal: sem desconto." },
  { key: "leave", label: "Afastado", hint: "Licença ou afastamento: sem desconto na folha." },
  { key: "holiday", label: "Feriado local", hint: "Feriado estadual ou municipal: sem jornada (trabalho vale 100%)." },
  { key: "day_off", label: "Folga compensada", hint: "Dia de folga combinado: sem jornada (trabalho vale 50%)." },
];
export const attendanceLabel = (s?: string | null) =>
  s === "late" ? "Atraso" : ATTENDANCE_STATUS.find((x) => x.key === s)?.label ?? "—";

export type AttendanceEntry = {
  work_date: string;
  status: string;
  entry_1?: string | null;
  exit_1?: string | null;
  entry_2?: string | null;
  exit_2?: string | null;
  justification?: string | null;
};

const WEEKDAY_LABEL = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const weekdayShort = (d: number) => WEEKDAY_LABEL[d] ?? "";

/** Jornada padrão a partir das horas semanais: 44 h = 8 h de segunda a sexta + 4 h no sábado. */
export function defaultSchedule(weeklyHours: number): WorkSchedule {
  const total = Math.round(Math.max(1, Number(weeklyHours) || 44) * 60);
  const out: WorkSchedule = {};
  if (total > 2400) {
    for (const d of [1, 2, 3, 4, 5]) out[String(d)] = { start: "08:00", minutes: 480 };
    out["6"] = { start: "08:00", minutes: Math.min(480, total - 2400) };
  } else {
    for (const d of [1, 2, 3, 4, 5]) out[String(d)] = { start: "08:00", minutes: Math.round(total / 5) };
  }
  return out;
}

/** Jornada gravada (se houver) ou a padrão. */
export function scheduleFrom(raw: unknown, weeklyHours: number): WorkSchedule {
  if (raw && typeof raw === "object" && Object.keys(raw as object).length > 0) {
    const out: WorkSchedule = {};
    for (const [k, v] of Object.entries(raw as Record<string, any>)) {
      const minutes = Math.max(0, Math.min(720, Math.round(Number(v?.minutes) || 0)));
      if (/^[0-6]$/.test(k) && minutes > 0) out[k] = { start: typeof v?.start === "string" ? v.start : null, minutes };
    }
    return out;
  }
  return defaultSchedule(weeklyHours);
}

export const scheduleWeeklyMinutes = (s: WorkSchedule) => Object.values(s).reduce((a, d) => a + (d?.minutes || 0), 0);

const toMin = (t?: string | null) => {
  if (!t) return null;
  const [h, m] = String(t).split(":").map(Number);
  return Number.isFinite(h) ? h * 60 + (m || 0) : null;
};
export const fmtMinutes = (m: number) => {
  const sign = m < 0 ? "−" : "";
  const a = Math.abs(Math.round(m));
  return `${sign}${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")}`;
};

/** Intervalos trabalhados no dia, em minutos desde 0h (saída antes da entrada = virou o dia). */
function intervals(e: AttendanceEntry): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [a, b] of [[e.entry_1, e.exit_1], [e.entry_2, e.exit_2]] as const) {
    const s = toMin(a);
    let f = toMin(b);
    if (s == null || f == null) continue;
    if (f <= s) f += 1440;
    out.push([s, f]);
  }
  return out;
}
/** Minutos noturnos (22h–5h) de um intervalo. */
function nightMinutes([s, f]: [number, number]) {
  let total = 0;
  for (const [ns, nf] of [[-120, 300], [1320, 1740], [2760, 3180]]) total += Math.max(0, Math.min(f, nf) - Math.max(s, ns));
  return total;
}

export type DayKind = "work" | "rest" | "off" | "vacation" | "out";
export type DayRow = {
  date: string;
  weekday: number;
  kind: DayKind;
  status: string | null;
  entry: AttendanceEntry | null;
  expected: number;
  worked: number;
  extra50: number;
  extra100: number;
  night: number; // minutos noturnos já reduzidos (52min30s = 1 h)
  late: number;
  absence: boolean;
  assumed: boolean; // dia útil sem marcação (registro por exceção)
  warnings: string[];
};

export type TimesheetSummary = {
  expected: number;
  worked: number;
  extra50: number;
  extra100: number;
  night: number;
  late: number;
  absences: number;
  justified: number;
  dsrLost: number;
  recorded: number;
};

export function computeTimesheet(opts: {
  month: string; // AAAA-MM
  schedule: WorkSchedule;
  entries: AttendanceEntry[];
  vacationDays?: Set<string>;
  admission?: string | null;
  termination?: string | null;
}): { days: DayRow[]; summary: TimesheetSummary } {
  const [y, m] = opts.month.split("-").map(Number);
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const byDate = new Map(opts.entries.map((e) => [String(e.work_date).slice(0, 10), e]));
  const holidays = nationalHolidays(y);
  const days: DayRow[] = [];
  const absenceWeeks = new Set<number>();
  let prevEnd: number | null = null; // fim da jornada anterior (minutos absolutos) para o intervalo de 11 h

  for (let d = 1; d <= total; d++) {
    const date = `${opts.month}-${String(d).padStart(2, "0")}`;
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const entry = byDate.get(date) ?? null;
    const status = entry?.status ?? null;
    const warnings: string[] = [];
    let kind: DayKind;
    if ((opts.admission && date < opts.admission.slice(0, 10)) || (opts.termination && date > opts.termination.slice(0, 10))) kind = "out";
    else if (opts.vacationDays?.has(date)) kind = "vacation";
    else if (weekday === 0 || holidays.has(date) || status === "holiday") kind = "rest";
    else if (status === "day_off" || !(opts.schedule[String(weekday)]?.minutes > 0)) kind = "off";
    else kind = "work";

    const expected = kind === "work" ? opts.schedule[String(weekday)].minutes : 0;
    const iv = entry ? intervals(entry) : [];
    const marked = iv.reduce((s, [a, b]) => s + (b - a), 0);
    const row: DayRow = {
      date, weekday, kind, status, entry, expected, worked: 0, extra50: 0, extra100: 0, night: 0, late: 0,
      absence: false, assumed: false, warnings,
    };

    if (kind === "out" || kind === "vacation") {
      days.push(row);
      prevEnd = null;
      continue;
    }
    if (status === "absent") {
      if (expected > 0) {
        row.absence = true;
        absenceWeeks.add(Math.floor((Date.UTC(y, m - 1, d) / 86_400_000 + 4) / 7)); // semana de domingo a sábado
      }
      days.push(row);
      prevEnd = null;
      continue;
    }
    if (status === "justified" || status === "leave") {
      row.worked = expected;
      days.push(row);
      prevEnd = null;
      continue;
    }
    if (!entry || iv.length === 0) {
      // registro por exceção: dia útil sem marcação = jornada cumprida
      row.worked = expected;
      row.assumed = kind === "work";
      days.push(row);
      continue;
    }

    row.worked = marked;
    row.night = round2(iv.reduce((s, x) => s + nightMinutes(x), 0) * (60 / 52.5));
    const diff = marked - expected;
    if (kind === "rest") row.extra100 = marked;
    else if (kind === "off") row.extra50 = marked;
    else if (Math.abs(diff) > 10) {
      if (diff > 0) row.extra50 = diff;
      else row.late = -diff;
    }

    if (marked > 360 && iv.length === 1) warnings.push("Mais de 6 h sem intervalo de 1 h (art. 71).");
    if (iv.length === 2 && marked > 360 && iv[1][0] - iv[0][1] < 60) warnings.push("Intervalo menor que 1 h (art. 71).");
    if (row.extra50 + row.extra100 > 120 && kind === "work") warnings.push("Mais de 2 h extras no dia (art. 59).");
    const dayStart = (d - 1) * 1440;
    if (prevEnd != null && dayStart + iv[0][0] - prevEnd < 660) warnings.push("Menos de 11 h desde a jornada anterior (art. 66).");
    prevEnd = dayStart + iv[iv.length - 1][1];
    days.push(row);
  }

  const sum = (k: keyof DayRow) => days.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  return {
    days,
    summary: {
      expected: sum("expected"),
      worked: sum("worked"),
      extra50: sum("extra50"),
      extra100: sum("extra100"),
      night: round2(sum("night")),
      late: sum("late"),
      absences: days.filter((r) => r.absence).length,
      justified: days.filter((r) => r.status === "justified" || r.status === "leave").length,
      dsrLost: absenceWeeks.size,
      recorded: days.filter((r) => r.entry).length,
    },
  };
}

/** Resumo do ponto nas variáveis do holerite (horas com 2 casas). */
export function timesheetToInputs(s: TimesheetSummary) {
  const h = (min: number) => round2(min / 60);
  return {
    absences_days: s.absences,
    dsr_lost: s.dsrLost,
    late_hours: h(s.late),
    overtime50_hours: h(s.extra50),
    overtime100_hours: h(s.extra100),
    night_hours: h(s.night),
  };
}

