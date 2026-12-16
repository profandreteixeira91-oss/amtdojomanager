/**
 * Radar da Academia (card da página inicial do painel do dono): o que pede atenção hoje, em alertas curtos com
 * os nomes e o atalho para a tela certa. Função pura (sem banco nem fuso do servidor): recebe as linhas já
 * filtradas por `radar.functions.ts` e o dia de hoje (`YYYY-MM-DD`, Brasil).
 *
 * Regras (mudou uma, atualize o Assistente virtual, entrada "radar"):
 * - Mensalidades em atraso: faturas de aluno em aberto vencidas ANTES de hoje (quem vence hoje está no prazo).
 * - Alunos sumidos: aluno ativo sem check-in há ABSENT_DAYS dias ou mais. Só aparece se a academia usa o check-in
 *   (MIN_CHECKINS presenças nos últimos 60 dias); aluno matriculado há menos de ABSENT_DAYS dias não entra.
 * - Contas a pagar: atrasadas (vencidas antes de hoje) e as dos próximos PAYABLE_DAYS dias.
 * - Mensalidades vencendo: de hoje até TUITION_DAYS dias.
 * - Comprovantes de PIX "A conferir", contratos enviados sem assinatura, experimentais há TRIAL_DAYS dias ou mais,
 *   aniversariantes dos próximos 7 dias e quem volta do trancamento nos próximos 7 dias.
 */

import { daysWithoutRecess, shiftDay, type RecessPeriod } from "@/lib/dojo/recess";

export const ABSENT_DAYS = 14;
export const ATTENDANCE_WINDOW_DAYS = 60;
export const MIN_CHECKINS = 5;
export const PAYABLE_DAYS = 7;
export const TUITION_DAYS = 3;
export const TRIAL_DAYS = 3;
export const SOON_DAYS = 7;

export type RadarTone = "critical" | "warning" | "info" | "good";

export type RadarAlertId =
  | "overdue_tuition"
  | "payables_overdue"
  | "absent_students"
  | "proofs_review"
  | "payables_due"
  | "tuition_due"
  | "trial_students"
  | "contracts_unsigned"
  | "back_from_freeze"
  | "birthdays";

/** Um nome da lista do alerta: aluno (abre a ficha) ou conta a pagar (sem ficha). */
export type RadarItem = { studentId: string | null; name: string; detail: string };

export type RadarAlert = {
  id: RadarAlertId;
  tone: RadarTone;
  title: string;
  summary: string;
  count: number;
  amount: number | null;
  /** Os mais urgentes primeiro (a tela mostra os primeiros). */
  items: RadarItem[];
};

export type RadarStudent = {
  id: string;
  full_name: string;
  status: string;
  birth_date: string | null;
  created_at: string;
  frozen_until: string | null;
};

export type RadarInput = {
  today: string;
  students: RadarStudent[];
  /** Faturas em aberto (nem pagas nem canceladas) que vencem até hoje + TUITION_DAYS. */
  invoices: { student_id: string | null; amount: number; due_date: string }[];
  /** Contas a pagar em aberto que vencem até hoje + PAYABLE_DAYS. */
  expenses: { description: string; amount: number; due_date: string }[];
  /** Última presença de cada aluno nos últimos ATTENDANCE_WINDOW_DAYS dias (dia `YYYY-MM-DD`). */
  lastCheckin: Record<string, string>;
  /** Presenças registradas nos últimos ATTENDANCE_WINDOW_DAYS dias (a academia usa o check-in?). */
  checkinsInWindow: number;
  proofsToReview: number;
  /** Contratos de aluno enviados e ainda sem assinatura. */
  contractsUnsigned: { student_id: string; sent_at: string | null }[];
  /** Recessos da academia (recess.ts): os dias deles não contam como dias sem treinar. */
  recess?: RecessPeriod[];
};

const TONE_ORDER: Record<RadarTone, number> = { critical: 0, warning: 1, info: 2, good: 3 };

const day = (s: string) => String(s).slice(0, 10);

/** Dias de `a` até `b` (datas `YYYY-MM-DD`). */
export function daysBetween(a: string, b: string): number {
  const ms = (s: string) =>
    Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Math.round((ms(day(b)) - ms(day(a))) / 86_400_000);
}

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function whenLabel(today: string, iso: string): string {
  const d = daysBetween(today, iso);
  if (d === 0) return "hoje";
  if (d === 1) return "amanhã";
  return dm(iso);
}

/** Próximo aniversário (dia `YYYY-MM-DD`) a partir de hoje; 29/02 vira 28/02 em ano comum. */
export function nextBirthday(today: string, birth: string): { date: string; age: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(birth ?? "");
  if (!m) return null;
  const year = Number(today.slice(0, 4));
  const at = (y: number) => {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const dd = m[2] === "02" && m[3] === "29" && !leap ? "28" : m[3];
    return `${y}-${m[2]}-${dd}`;
  };
  let date = at(year);
  if (date < today) date = at(year + 1);
  return { date, age: Number(date.slice(0, 4)) - Number(m[1]) };
}

export function buildRadar(input: RadarInput): RadarAlert[] {
  const { today } = input;
  const byId = new Map(input.students.map((s) => [s.id, s]));
  const nameOf = (id: string | null) => (id ? (byId.get(id)?.full_name ?? "Aluno") : "Aluno");
  const alerts: RadarAlert[] = [];

  // Mensalidades em atraso, por aluno (a mais antiga diz há quanto tempo).
  const late = new Map<string, { amount: number; oldest: string; count: number }>();
  for (const i of input.invoices) {
    if (!i.student_id || day(i.due_date) >= today) continue;
    const cur = late.get(i.student_id) ?? { amount: 0, oldest: day(i.due_date), count: 0 };
    cur.amount += Number(i.amount) || 0;
    cur.count += 1;
    if (day(i.due_date) < cur.oldest) cur.oldest = day(i.due_date);
    late.set(i.student_id, cur);
  }
  if (late.size) {
    const rows = [...late.entries()].sort((a, b) => a[1].oldest.localeCompare(b[1].oldest));
    const total = rows.reduce((s, [, r]) => s + r.amount, 0);
    alerts.push({
      id: "overdue_tuition",
      tone: "critical",
      title: "Mensalidades em atraso",
      summary: `${plural(late.size, "aluno", "alunos")} · ${brl(total)}`,
      count: late.size,
      amount: total,
      items: rows.map(([id, r]) => ({
        studentId: id,
        name: nameOf(id),
        detail: `${brl(r.amount)} · ${plural(daysBetween(r.oldest, today), "dia", "dias")}`,
      })),
    });
  }

  // Contas a pagar: atrasadas e as próximas.
  const openExpenses = [...input.expenses].sort((a, b) =>
    day(a.due_date).localeCompare(day(b.due_date)),
  );
  const expOverdue = openExpenses.filter((e) => day(e.due_date) < today);
  const expSoon = openExpenses.filter(
    (e) => day(e.due_date) >= today && daysBetween(today, e.due_date) <= PAYABLE_DAYS,
  );
  const sum = (list: { amount: number }[]) => list.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  if (expOverdue.length) {
    alerts.push({
      id: "payables_overdue",
      tone: "critical",
      title: "Contas a pagar atrasadas",
      summary: `${plural(expOverdue.length, "conta", "contas")} · ${brl(sum(expOverdue))}`,
      count: expOverdue.length,
      amount: sum(expOverdue),
      items: expOverdue.map((e) => ({
        studentId: null,
        name: e.description,
        detail: `${brl(Number(e.amount) || 0)} · venceu ${dm(day(e.due_date))}`,
      })),
    });
  }

  // Alunos sumidos (só para quem usa o check-in).
  if (input.checkinsInWindow >= MIN_CHECKINS) {
    const absent = findAbsentStudents(
      input.students,
      input.lastCheckin,
      today,
      ABSENT_DAYS,
      input.recess,
    );
    if (absent.length) {
      alerts.push({
        id: "absent_students",
        tone: "warning",
        title: "Alunos sumidos",
        summary: `${plural(absent.length, "aluno", "alunos")} há ${ABSENT_DAYS} dias ou mais sem treinar`,
        count: absent.length,
        amount: null,
        items: absent.map((a) => ({ studentId: a.s.id, name: a.s.full_name, detail: a.detail })),
      });
    }
  }

  if (input.proofsToReview > 0) {
    alerts.push({
      id: "proofs_review",
      tone: "warning",
      title: "Comprovantes de PIX a conferir",
      summary: `${plural(input.proofsToReview, "comprovante esperando", "comprovantes esperando")} a sua conferência`,
      count: input.proofsToReview,
      amount: null,
      items: [],
    });
  }

  if (expSoon.length) {
    alerts.push({
      id: "payables_due",
      tone: "warning",
      title: `Contas a pagar nos próximos ${PAYABLE_DAYS} dias`,
      summary: `${plural(expSoon.length, "conta", "contas")} · ${brl(sum(expSoon))}`,
      count: expSoon.length,
      amount: sum(expSoon),
      items: expSoon.map((e) => ({
        studentId: null,
        name: e.description,
        detail: `${brl(Number(e.amount) || 0)} · vence ${whenLabel(today, day(e.due_date))}`,
      })),
    });
  }

  // Mensalidades vencendo (de hoje até TUITION_DAYS dias).
  const due = input.invoices
    .filter(
      (i) =>
        i.student_id && day(i.due_date) >= today && daysBetween(today, i.due_date) <= TUITION_DAYS,
    )
    .sort((a, b) => day(a.due_date).localeCompare(day(b.due_date)));
  if (due.length) {
    alerts.push({
      id: "tuition_due",
      tone: "info",
      title: "Mensalidades vencendo",
      summary: `${plural(due.length, "fatura", "faturas")} até ${dm(addDays(today, TUITION_DAYS))} · ${brl(sum(due))}`,
      count: due.length,
      amount: sum(due),
      items: due.map((i) => ({
        studentId: i.student_id,
        name: nameOf(i.student_id),
        detail: `${brl(Number(i.amount) || 0)} · vence ${whenLabel(today, day(i.due_date))}`,
      })),
    });
  }

  // Experimentais esperando a matrícula.
  const trials = input.students
    .filter((s) => s.status === "trial" && daysBetween(day(s.created_at), today) >= TRIAL_DAYS)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  if (trials.length) {
    alerts.push({
      id: "trial_students",
      tone: "info",
      title: "Experimentais para matricular",
      summary: `${plural(trials.length, "aluno", "alunos")} em aula experimental: hora de oferecer o plano`,
      count: trials.length,
      amount: null,
      items: trials.map((s) => ({
        studentId: s.id,
        name: s.full_name,
        detail: `experimental há ${daysBetween(day(s.created_at), today)} dias`,
      })),
    });
  }

  if (input.contractsUnsigned.length) {
    const list = [...input.contractsUnsigned].sort((a, b) =>
      String(a.sent_at ?? "").localeCompare(String(b.sent_at ?? "")),
    );
    alerts.push({
      id: "contracts_unsigned",
      tone: "info",
      title: "Contratos sem assinatura",
      summary: `${plural(list.length, "contrato enviado", "contratos enviados")} e ainda não assinado${list.length === 1 ? "" : "s"}`,
      count: list.length,
      amount: null,
      items: list.map((c) => ({
        studentId: c.student_id,
        name: nameOf(c.student_id),
        detail: c.sent_at
          ? `enviado há ${plural(Math.max(0, daysBetween(day(c.sent_at), today)), "dia", "dias")}`
          : "enviado",
      })),
    });
  }

  const back = input.students
    .filter(
      (s) =>
        s.status === "frozen" &&
        s.frozen_until &&
        day(s.frozen_until) >= today &&
        daysBetween(today, s.frozen_until) <= SOON_DAYS,
    )
    .sort((a, b) => String(a.frozen_until).localeCompare(String(b.frozen_until)));
  if (back.length) {
    alerts.push({
      id: "back_from_freeze",
      tone: "info",
      title: "Voltam do trancamento",
      summary: `${plural(back.length, "aluno volta", "alunos voltam")} nos próximos ${SOON_DAYS} dias`,
      count: back.length,
      amount: null,
      items: back.map((s) => ({
        studentId: s.id,
        name: s.full_name,
        detail: `volta ${whenLabel(today, day(s.frozen_until!))}`,
      })),
    });
  }

  const birthdays = input.students
    .filter((s) => s.status === "active" || s.status === "trial" || s.status === "frozen")
    .map((s) => ({ s, b: s.birth_date ? nextBirthday(today, s.birth_date) : null }))
    .filter(
      (x): x is { s: RadarStudent; b: { date: string; age: number } } =>
        !!x.b && daysBetween(today, x.b.date) <= SOON_DAYS,
    )
    .sort((a, b) => a.b.date.localeCompare(b.b.date));
  if (birthdays.length) {
    alerts.push({
      id: "birthdays",
      tone: "good",
      title: "Aniversariantes da semana",
      summary: `${plural(birthdays.length, "aluno faz", "alunos fazem")} aniversário nos próximos ${SOON_DAYS} dias`,
      count: birthdays.length,
      amount: null,
      items: birthdays.map(({ s, b }) => ({
        studentId: s.id,
        name: s.full_name,
        detail: `${whenLabel(today, b.date)}${b.age > 0 && b.age < 120 ? ` · ${b.age} anos` : ""}`,
      })),
    });
  }

  return alerts.sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone]);
}

function addDays(iso: string, days: number): string {
  const d = new Date(
    Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)) + days),
  );
  return d.toISOString().slice(0, 10);
}

export type AbsentStudent<S extends RadarStudent = RadarStudent> = {
  s: S;
  /** Dias sem treinar (para quem nunca treinou na janela: dias desde a matrícula, ou janela + 1). */
  days: number;
  /** Última presença (`YYYY-MM-DD`), ou null se não treinou na janela. */
  last: string | null;
  detail: string;
};

/**
 * Alunos sumidos: ativos, matriculados há ABSENT_DAYS dias ou mais e sem check-in há ABSENT_DAYS dias ou mais
 * (`lastCheckin` = última presença de cada aluno nos últimos ATTENDANCE_WINDOW_DAYS dias). Do mais sumido para o
 * menos. Usada pelo Radar e pela aba Ausências do Check-in, para as duas mostrarem a mesma lista.
 */
export function findAbsentStudents<S extends RadarStudent>(
  students: S[],
  lastCheckin: Record<string, string>,
  today: string,
  minDays: number = ABSENT_DAYS,
  recess: readonly RecessPeriod[] = [],
): AbsentStudent<S>[] {
  const absent: AbsentStudent<S>[] = [];
  // Dias de recesso (Minha conta › Recesso) não contam como dias sem treinar.
  const windowDays = daysWithoutRecess(
    shiftDay(today, -(ATTENDANCE_WINDOW_DAYS + 1)),
    today,
    recess,
  );
  for (const s of students) {
    if (s.status !== "active") continue;
    const enrolledDays = daysWithoutRecess(day(s.created_at), today, recess);
    if (enrolledDays < minDays) continue;
    const last = lastCheckin[s.id] ?? null;
    if (last) {
      const d = daysWithoutRecess(last, today, recess);
      const real = daysBetween(last, today);
      if (d >= minDays) {
        const detail =
          d === real
            ? `última aula há ${d} dias`
            : `última aula há ${real} dias (${d} sem contar o recesso)`;
        absent.push({ s, days: d, last, detail });
      }
    } else if (daysBetween(day(s.created_at), today) > ATTENDANCE_WINDOW_DAYS) {
      if (windowDays < minDays) continue;
      absent.push({
        s,
        days: windowDays,
        last: null,
        detail: `mais de ${ATTENDANCE_WINDOW_DAYS} dias sem treinar`,
      });
    } else {
      absent.push({ s, days: enrolledDays, last: null, detail: "não treinou desde a matrícula" });
    }
  }
  return absent.sort((a, b) => b.days - a.days);
}
