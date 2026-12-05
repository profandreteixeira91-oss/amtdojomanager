/**
 * Férias, 13º salário e rescisão (CLT). Funções puras, no mesmo formato do holerite (CalcResult), usadas pela prévia,
 * pelo fechamento e pela impressão. Só se aplicam a CLT e aprendiz.
 *
 * Férias (arts. 129 a 145 da CLT):
 * - Remuneração das férias = salário do mês + média das variáveis (horas extras, aulas, comissões) dos últimos 12 meses.
 * - 1/3 constitucional (CF, art. 7º, XVII). Abono pecuniário: venda de até 1/3 dos dias (art. 143), com o 1/3 dele,
 *   sem INSS, sem FGTS e sem IRRF.
 * - INSS sobre férias + 1/3, separado pelo mês de gozo (cada mês soma com o salário do mês no holerite, que desconta o
 *   que o recibo reteve). IRRF em separado dos demais rendimentos do mês. FGTS sobre férias + 1/3.
 * - Pagamento até 2 dias antes do início (art. 145); aviso com 30 dias de antecedência (art. 135).
 *
 * 13º salário (Leis 4.090/1962 e 4.749/1965):
 * - Avos: mês com 15 dias ou mais de contrato. 1ª parcela (adiantamento): metade, até 30/11, sem INSS e sem IRRF,
 *   com FGTS. 2ª parcela: até 20/12; INSS e IRRF (tributação exclusiva) sobre o 13º inteiro; desconta a 1ª parcela.
 *
 * Rescisão (arts. 477 a 487 e 484-A da CLT):
 * - Saldo de salário (holerite do mês até o último dia), aviso prévio indenizado (projeta o contrato para 13º e
 *   férias), 13º proporcional, férias vencidas (em dobro se passou o concessivo) e proporcionais, sempre com 1/3.
 * - Justa causa: só saldo de salário e férias vencidas + 1/3. Pedido de demissão: sem aviso indenizado e sem multa;
 *   aviso não cumprido pode ser descontado (art. 487, §2º). Acordo (484-A): metade do aviso indenizado e multa de 20%.
 * - Aviso indenizado e férias indenizadas não têm INSS nem IRRF; o aviso tem FGTS. Multa do FGTS: 40% (sem justa
 *   causa) ou 20% (acordo) sobre o saldo do FGTS somado ao FGTS da rescisão.
 * - Pagamento em até 10 dias do término (art. 477, §6º).
 */
import {
  acquisitionPeriods, addDays, daysByMonth, noticeDays, previousBusinessDay, thirteenthAvos, vacationAvos,
  vacationEntitlement,
} from "./labor-dates";
import { irrfFor, type CalcResult, type PayslipItem } from "./payroll-calc";
import { inssCeiling, inssProgressive, round2, type TaxTable } from "./tax-tables";

const n = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
const br = (iso?: string | null) => (iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : "—");
const money = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Códigos do holerite mensal que entram na média de variáveis (aulas, horas, DSR, horas extras, comissões). */
export const VARIABLE_CODES = ["002", "003", "004", "010", "011", "012", "013", "021", "022"];

/** Média mensal das variáveis dos holerites mensais fechados (itens com os códigos acima). */
export function variableAverage(payslips: Array<{ items: unknown }>) {
  if (!payslips.length) return 0;
  const total = payslips.reduce((s, p) => {
    const items = (Array.isArray(p.items) ? p.items : []) as PayslipItem[];
    return s + items.filter((i) => i.type === "earning" && VARIABLE_CODES.includes(i.code)).reduce((a, i) => a + n(i.amount), 0);
  }, 0);
  return round2(total / payslips.length);
}

/** Remuneração de referência: salário fixo (se houver) + média das variáveis. */
export function referencePay(paymentType: string | null | undefined, baseSalary: number, average: number) {
  const type = String(paymentType ?? "fixed");
  const usesBase = type === "fixed" || ["contractor", "mei", "autonomous", "other"].includes(type);
  return round2((usesBase ? n(baseSalary) : 0) + n(average));
}

export const isCltLike = (e?: string | null) => e === "clt" || e === "apprentice";

function builder() {
  const items: PayslipItem[] = [];
  const earn = (code: string, label: string, amount: number, ref?: string | null) => {
    const a = round2(amount);
    if (a > 0) items.push({ code, label, ref: ref ?? null, type: "earning", amount: a });
    return a > 0 ? a : 0;
  };
  const deduct = (code: string, label: string, amount: number, ref?: string | null) => {
    const a = round2(amount);
    if (a > 0) items.push({ code, label, ref: ref ?? null, type: "deduction", amount: a });
    return a > 0 ? a : 0;
  };
  const totals = () => {
    const sorted = items.slice().sort((a, b) => (a.type === b.type ? a.code.localeCompare(b.code) : a.type === "earning" ? -1 : 1));
    const gross = round2(items.filter((i) => i.type === "earning").reduce((s, i) => s + i.amount, 0));
    const totalDeductions = round2(items.filter((i) => i.type === "deduction").reduce((s, i) => s + i.amount, 0));
    return { items: sorted, gross, totalDeductions, net: round2(gross - totalDeductions) };
  };
  return { items, earn, deduct, totals };
}

const pct = (v: number) => `${String(v).replace(".", ",")}%`;

// ================================================================== férias

export type VacationInput = {
  employment: string | null | undefined;
  remuneration: number; // salário + média das variáveis
  average: number; // parte da média (só para informação)
  start: string; // primeiro dia de gozo
  days: number; // dias de gozo
  soldDays: number; // abono pecuniário
  acquisition: { start: string; end: string; concessiveEnd: string; entitled: number };
  irDependents: number;
  table: TaxTable;
  employerInssRate: number;
};

export type VacationResult = CalcResult & {
  end: string;
  payDate: string;
  /** Parte das férias + 1/3 e o INSS retido, por mês de gozo ("AAAA-MM"). */
  byMonth: Record<string, { days: number; base: number; inss: number }>;
};

export function computeVacation(v: VacationInput): VacationResult {
  const t = v.table;
  const warnings: string[] = [];
  const days = Math.max(0, Math.floor(n(v.days)));
  const sold = Math.max(0, Math.floor(n(v.soldDays)));
  const R = n(v.remuneration);
  const daily = R / 30;
  const b = builder();
  const ferias = b.earn("201", "Férias", daily * days, `${days} dias`);
  const third = b.earn("202", "1/3 constitucional de férias", ferias / 3);
  const abono = b.earn("205", "Abono pecuniário", daily * sold, sold ? `${sold} dias` : null);
  b.earn("206", "1/3 sobre o abono pecuniário", abono / 3);

  // INSS por mês de gozo (cada mês tem a própria faixa e teto, somando com o salário do mês).
  const gozo = round2(ferias + third);
  const split = daysByMonth(v.start, days);
  const byMonth: VacationResult["byMonth"] = {};
  const ceiling = inssCeiling(t);
  let inss = 0;
  let allocated = 0;
  const months = Object.keys(split).sort();
  months.forEach((m, i) => {
    const base = i === months.length - 1 ? round2(gozo - allocated) : round2((gozo * split[m]) / Math.max(1, days));
    allocated = round2(allocated + base);
    const value = inssProgressive(Math.min(base, ceiling), t);
    byMonth[m] = { days: split[m], base, inss: value };
    inss = round2(inss + value);
  });
  b.deduct("101", "INSS sobre férias", inss);
  const ir = irrfFor(gozo, inss, n(v.irDependents), 0, t);
  b.deduct("102", "IRRF sobre férias", ir.irrf, ir.rate ? pct(ir.rate) : null);

  const tot = b.totals();
  const end = addDays(v.start, Math.max(0, days - 1));
  const payDate = previousBusinessDay(addDays(v.start, -2));
  const fgts = round2(gozo * ((v.employment === "apprentice" ? t.apprenticeFgtsRate : t.fgtsRate) / 100));
  const employerInss = round2(gozo * (n(v.employerInssRate) / 100));

  if (days + sold > v.acquisition.entitled) warnings.push(`Passa do direito do período (${v.acquisition.entitled} dias).`);
  if (sold > Math.floor(v.acquisition.entitled / 3)) warnings.push("O abono pecuniário é de no máximo 1/3 das férias (art. 143).");
  if (days > 0 && days < 5) warnings.push("Nenhum período de férias pode ter menos de 5 dias (art. 134, §1º).");
  if (v.start > v.acquisition.concessiveEnd) warnings.push("Início depois do período concessivo: a lei manda pagar em dobro (art. 137). Confira com o contador.");
  if (v.start <= v.acquisition.end) warnings.push("Período aquisitivo ainda não completo: são férias antecipadas.");

  return {
    document: "ferias",
    withholds: true,
    ...tot,
    baseInss: gozo,
    inss,
    baseFgts: gozo,
    fgts,
    baseIrrf: ir.base,
    irrf: ir.irrf,
    irrfRate: ir.rate,
    irrfMethod: ir.method,
    employer: { fgts, inss: employerInss, total: round2(fgts + employerInss) },
    mergedPaymentIds: [],
    warnings,
    info: [
      ["Período aquisitivo", `${br(v.acquisition.start)} a ${br(v.acquisition.end)}`],
      ["Período de gozo", days ? `${br(v.start)} a ${br(end)} (${days} dias)` : "—"],
      ["Retorno ao trabalho", days ? br(addDays(end, 1)) : "—"],
      ["Remuneração base", `${money(R)}${v.average > 0 ? ` (inclui média de ${money(v.average)})` : ""}`],
      ...(sold ? [["Abono pecuniário", `${sold} dias vendidos`] as [string, string]] : []),
    ],
    end,
    payDate,
    byMonth,
  };
}

// ================================================================== 13º salário

export type ThirteenthInput = {
  part: 1 | 2;
  employment: string | null | undefined;
  remuneration: number;
  average: number;
  avos: number;
  firstPaid: number; // 1ª parcela já paga (só na 2ª)
  irDependents: number;
  table: TaxTable;
  employerInssRate: number;
};

export function computeThirteenth(x: ThirteenthInput): CalcResult {
  const t = x.table;
  const b = builder();
  const avos = Math.min(12, Math.max(0, Math.floor(n(x.avos))));
  const full = round2((n(x.remuneration) * avos) / 12);
  const fgtsRate = (x.employment === "apprentice" ? t.apprenticeFgtsRate : t.fgtsRate) / 100;
  const info: Array<[string, string]> = [
    ["Avos", `${avos}/12`],
    ["Remuneração base", `${money(n(x.remuneration))}${x.average > 0 ? ` (inclui média de ${money(x.average)})` : ""}`],
  ];

  if (x.part === 1) {
    const first = b.earn("301", "13º salário — 1ª parcela (adiantamento)", full / 2, `${avos}/12 avos`);
    const tot = b.totals();
    const fgts = round2(first * fgtsRate);
    return {
      document: "decimo", withholds: true, ...tot,
      baseInss: 0, inss: 0, baseFgts: first, fgts, baseIrrf: 0, irrf: 0, irrfRate: 0, irrfMethod: null,
      employer: { fgts, inss: 0, total: fgts }, mergedPaymentIds: [], warnings: [],
      info: [["Parcela", "1ª parcela (sem INSS e sem IRRF)"], ...info],
    };
  }

  b.earn("302", "13º salário", full, `${avos}/12 avos`);
  const inss = inssProgressive(Math.min(full, inssCeiling(t)), t);
  b.deduct("101", "INSS sobre 13º", inss);
  const ir = irrfFor(full, inss, n(x.irDependents), 0, t);
  b.deduct("102", "IRRF sobre 13º", ir.irrf, ir.rate ? pct(ir.rate) : null);
  b.deduct("310", "Adiantamento do 13º (1ª parcela)", n(x.firstPaid));
  const tot = b.totals();
  const warnings: string[] = [];
  if (tot.net < 0) warnings.push("A 1ª parcela paga passa do 13º devido: confira os avos e a remuneração.");
  const fgtsBase = Math.max(0, round2(full - n(x.firstPaid)));
  const fgts = round2(fgtsBase * fgtsRate);
  const employerInss = round2(full * (n(x.employerInssRate) / 100));
  return {
    document: "decimo", withholds: true, ...tot, net: Math.max(0, tot.net),
    baseInss: Math.min(full, inssCeiling(t)), inss, baseFgts: fgtsBase, fgts, baseIrrf: ir.base, irrf: ir.irrf,
    irrfRate: ir.rate, irrfMethod: ir.method,
    employer: { fgts, inss: employerInss, total: round2(fgts + employerInss) }, mergedPaymentIds: [], warnings,
    info: [["Parcela", "2ª parcela (INSS e IRRF sobre o 13º inteiro)"], ...info],
  };
}

// ================================================================== rescisão

export type TerminationType = "without_cause" | "resignation" | "with_cause" | "agreement" | "contract_end";
export type NoticeMode = "worked" | "indemnified" | "waived" | "not_worked" | "none";

export const TERMINATION_TYPES: Array<{ key: TerminationType; label: string; hint: string; notices: NoticeMode[] }> = [
  { key: "without_cause", label: "Dispensa sem justa causa", hint: "Aviso prévio proporcional, 13º e férias proporcionais, multa de 40% do FGTS.", notices: ["indemnified", "worked"] },
  { key: "resignation", label: "Pedido de demissão", hint: "13º e férias proporcionais. Sem multa do FGTS. O aviso não cumprido pode ser descontado.", notices: ["worked", "waived", "not_worked"] },
  { key: "agreement", label: "Acordo (art. 484-A)", hint: "Metade do aviso indenizado e multa de 20% do FGTS; demais verbas inteiras.", notices: ["indemnified", "worked"] },
  { key: "contract_end", label: "Fim do contrato por prazo (experiência)", hint: "Termina na data combinada: sem aviso e sem multa.", notices: ["none"] },
  { key: "with_cause", label: "Justa causa (art. 482)", hint: "Só saldo de salário e férias vencidas + 1/3.", notices: ["none"] },
];
export const NOTICE_LABEL: Record<NoticeMode, string> = {
  worked: "Trabalhado",
  indemnified: "Indenizado",
  waived: "Dispensado pela academia",
  not_worked: "Não cumprido (descontar)",
  none: "Não se aplica",
};
export const terminationLabel = (k?: string | null) => TERMINATION_TYPES.find((x) => x.key === k)?.label ?? "Rescisão";

export type TerminationInput = {
  type: TerminationType;
  notice: NoticeMode;
  employment: string | null | undefined;
  admission: string | null | undefined;
  lastDay: string;
  remuneration: number;
  average: number;
  /** Holerite do mês da rescisão até o último dia (saldo de salário, variáveis, lançamentos do mês). */
  saldo: CalcResult;
  thirteenthFirstPaid: number;
  /** 2ª parcela do 13º do ano já fechada: o 13º do ano está quitado (só a projeção no ano seguinte entra). */
  thirteenthSecondPaid?: boolean;
  /** Dias de férias já gozados ou vendidos por período aquisitivo (chave = início do período). */
  usedByPeriod: Record<string, number>;
  /** Faltas injustificadas por período aquisitivo (chave = início do período). */
  absencesByPeriod: Record<string, number>;
  fgtsBalance: number;
  irDependents: number;
  table: TaxTable;
  employerInssRate: number;
};

export type TerminationResult = CalcResult & {
  payDate: string;
  noticeDays: number;
  projectedEnd: string;
  thirteenthAvos: number;
  fgtsRescission: number;
};

export function computeTermination(x: TerminationInput): TerminationResult {
  const t = x.table;
  const b = builder();
  const warnings = [...x.saldo.warnings.filter((w) => !w.startsWith("Férias no mês"))];
  const R = n(x.remuneration);
  const daily = R / 30;
  const employer = x.type === "without_cause" || x.type === "agreement";
  const fullNotice = employer ? noticeDays(x.admission, x.lastDay) : x.type === "resignation" ? 30 : 0;
  const indemnified = employer && x.notice === "indemnified";
  const projectedEnd = indemnified ? addDays(x.lastDay, fullNotice) : x.lastDay;
  const year = Number(x.lastDay.slice(0, 4));

  // 1) saldo de salário: itens do holerite do mês (salário dos dias, variáveis, INSS e IRRF do mês, descontos).
  for (const i of x.saldo.items) {
    if (i.type === "earning") b.earn(i.code, i.label, i.amount, i.ref);
    else b.deduct(i.code, i.label, i.amount, i.ref);
  }

  // 2) aviso prévio
  let notice = 0;
  if (indemnified) {
    notice = b.earn("402", x.type === "agreement" ? "Aviso prévio indenizado (metade, art. 484-A)" : "Aviso prévio indenizado", daily * fullNotice * (x.type === "agreement" ? 0.5 : 1), `${fullNotice} dias`);
  }
  if (x.type === "resignation" && x.notice === "not_worked") {
    b.deduct("420", "Aviso prévio não cumprido (art. 487, §2º)", daily * 30, "30 dias");
  }

  const info: Array<[string, string]> = [];

  // 3) 13º proporcional (com a projeção do aviso indenizado no ano)
  let avos13 = 0;
  let full13 = 0;
  let inss13 = 0;
  let ir13 = { irrf: 0, base: 0, rate: 0, method: null as CalcResult["irrfMethod"] };
  if (x.type !== "with_cause") {
    // A projeção do aviso pode entrar no ano seguinte: os avos de lá também são devidos.
    const crosses = projectedEnd.slice(0, 4) !== String(year);
    avos13 = (x.thirteenthSecondPaid ? 0 : thirteenthAvos(year, x.admission ?? null, crosses ? `${year}-12-31` : projectedEnd))
      + (crosses ? thirteenthAvos(year + 1, null, projectedEnd) : 0);
    if (x.thirteenthSecondPaid) info.push(["13º de " + year, "Já pago nas duas parcelas"]);
    full13 = b.earn("403", "13º salário proporcional", (R * avos13) / 12, `${avos13}/12 avos`);
    inss13 = inssProgressive(Math.min(full13, inssCeiling(t)), t);
    b.deduct("413", "INSS sobre 13º", inss13);
    ir13 = irrfFor(full13, inss13, n(x.irDependents), 0, t);
    b.deduct("414", "IRRF sobre 13º", ir13.irrf, ir13.rate ? pct(ir13.rate) : null);
    if (!x.thirteenthSecondPaid) b.deduct("411", "Adiantamento do 13º (1ª parcela)", Math.min(n(x.thirteenthFirstPaid), full13));
  }

  // 4) férias vencidas e proporcionais (+ 1/3), sem INSS, IRRF e FGTS
  let vacationBase = 0;
  const periods = x.admission ? acquisitionPeriods(x.admission.slice(0, 10), projectedEnd) : [];
  let expiredDays = 0;
  let doubledDays = 0;
  let propDays = 0;
  let propAvos = 0;
  for (const p of periods) {
    const entitled = vacationEntitlement(x.absencesByPeriod[p.start] ?? 0);
    const used = n(x.usedByPeriod[p.start]);
    if (p.complete) {
      const left = Math.max(0, entitled - used);
      if (left <= 0) continue;
      expiredDays += left;
      if (p.concessiveEnd < x.lastDay) doubledDays += left;
    } else if (x.type !== "with_cause") {
      propAvos = vacationAvos(p.start, projectedEnd);
      propDays = Math.max(0, round2((entitled * propAvos) / 12 - used));
    }
  }
  if (expiredDays > 0) vacationBase += b.earn("405", "Férias vencidas", daily * expiredDays, `${expiredDays} dias`);
  if (doubledDays > 0) vacationBase += b.earn("406", "Dobra de férias vencidas (art. 137)", daily * doubledDays, `${doubledDays} dias`);
  if (propDays > 0) vacationBase += b.earn("407", "Férias proporcionais", daily * propDays, `${propAvos}/12 avos`);
  b.earn("408", "1/3 constitucional sobre férias", vacationBase / 3);
  if (!x.admission) warnings.push("Sem data de admissão: férias, avos e aviso proporcional não puderam ser calculados.");

  const tot = b.totals();
  let net = tot.net;
  if (net < 0) {
    warnings.push("Os descontos passam das verbas: o líquido ficou zerado. Confira adiantamentos e o aviso não cumprido.");
    net = 0;
  }

  // 5) FGTS da rescisão, multa e encargos
  const fgtsRate = (x.employment === "apprentice" ? t.apprenticeFgtsRate : t.fgtsRate) / 100;
  // A 1ª parcela do 13º já teve FGTS quando foi paga.
  const baseFgts = round2(x.saldo.baseFgts + notice + Math.max(0, full13 - (x.thirteenthSecondPaid ? 0 : n(x.thirteenthFirstPaid))));
  const fgts = round2(baseFgts * fgtsRate);
  const fineRate = x.type === "without_cause" ? 0.4 : x.type === "agreement" ? 0.2 : 0;
  const fine = round2((n(x.fgtsBalance) + fgts) * fineRate);
  const employerInss = round2(x.saldo.employer.inss + full13 * (n(x.employerInssRate) / 100));
  const payDate = previousBusinessDay(addDays(x.lastDay, 10));

  info.unshift(
    ["Tipo de desligamento", terminationLabel(x.type)],
    ["Admissão", br(x.admission)],
    ["Último dia trabalhado", br(x.lastDay)],
    ["Aviso prévio", fullNotice && x.notice !== "none" ? `${NOTICE_LABEL[x.notice]} · ${fullNotice} dias` : "Não se aplica"],
    ...(indemnified ? [["Projeção do aviso", br(projectedEnd)] as [string, string]] : []),
    ["Remuneração base", `${money(R)}${x.average > 0 ? ` (inclui média de ${money(x.average)})` : ""}`],
    ["Pagamento até", br(payDate)],
  );
  if (fine > 0) info.push(["Multa do FGTS", `${money(fine)} (${fineRate * 100}% sobre ${money(round2(n(x.fgtsBalance) + fgts))})`]);

  return {
    document: "rescisao",
    withholds: true,
    ...tot,
    net,
    baseInss: round2(x.saldo.baseInss + Math.min(full13, inssCeiling(t))),
    inss: round2(x.saldo.inss + inss13),
    baseFgts,
    fgts,
    baseIrrf: round2(x.saldo.baseIrrf + ir13.base),
    irrf: round2(x.saldo.irrf + ir13.irrf),
    irrfRate: Math.max(x.saldo.irrfRate, ir13.rate),
    irrfMethod: x.saldo.irrfMethod,
    employer: { fgts, inss: employerInss, total: round2(fgts + fine + employerInss), fine },
    mergedPaymentIds: x.saldo.mergedPaymentIds,
    warnings,
    info,
    payDate,
    noticeDays: fullNotice,
    projectedEnd,
    thirteenthAvos: avos13,
    fgtsRescission: fgts,
  };
}
