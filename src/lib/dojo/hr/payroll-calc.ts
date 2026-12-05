/**
 * Cálculo do holerite de um colaborador numa competência. Função pura: recebe tudo pronto (configuração, aulas da
 * agenda, lançamentos do mês, variáveis do mês e tabela de impostos) e devolve proventos, descontos, bases e encargos.
 * É o mesmo cálculo da prévia da folha, do fechamento e da ficha do colaborador.
 *
 * Regras (CLT e legislação previdenciária/tributária):
 * - CLT e aprendiz: INSS progressivo até o teto; IRRF com a dedução mais vantajosa (legal ou simplificada) e a redução
 *   da Lei 15.270/2025; FGTS de 8% (aprendiz 2%) a cargo da academia; vale-transporte até 6% do salário-base; DSR
 *   sobre aulas (horista), horas extras, adicional noturno e comissões; salário-família por filho até o limite.
 * - Estágio (Lei 11.788/2008): bolsa sem INSS e sem FGTS; só IRRF.
 * - Autônomo (RPA): INSS de 11% até o teto, IRRF e ISS (se o município exigir a retenção).
 * - MEI e PJ: sem retenções; o documento é um recibo.
 * Bônus, comissões e horas extras lançados no mês entram no holerite de quem tem retenção (são salário e pagam
 * imposto): pendentes passam a ser pagos junto com o salário; já pagos voltam como "valores pagos no mês".
 */
import { monthDayCounts } from "./business-days";
import { inssCeiling, inssProgressive, irrfByTable, irrfReduction, round2, type TaxTable } from "./tax-tables";

export { round2 };

export type EmploymentType = "clt" | "intern" | "apprentice" | "autonomous" | "mei" | "pj" | "other";

export const EMPLOYMENT_TYPES: Array<{ key: EmploymentType; label: string; hint: string }> = [
  { key: "clt", label: "CLT", hint: "Carteira assinada: INSS, IRRF, FGTS, vale-transporte e DSR." },
  { key: "intern", label: "Estágio", hint: "Bolsa-estágio (Lei 11.788): sem INSS e sem FGTS; só IRRF." },
  { key: "apprentice", label: "Aprendiz", hint: "Contrato de aprendizagem: como CLT, com FGTS de 2%." },
  { key: "autonomous", label: "Autônomo (RPA)", hint: "Recibo de autônomo: INSS de 11%, IRRF e ISS." },
  { key: "mei", label: "MEI", hint: "Emite nota como MEI: sem retenções." },
  { key: "pj", label: "Pessoa jurídica", hint: "Empresa contratada: sem retenções (paga contra nota fiscal)." },
  { key: "other", label: "Outro", hint: "Sem retenções automáticas." },
];
export const employmentLabel = (t?: string | null) => EMPLOYMENT_TYPES.find((e) => e.key === t)?.label ?? "Não definido";

export type ItemType = "earning" | "deduction";
export type PayslipItem = { code: string; label: string; ref?: string | null; type: ItemType; amount: number };

export type ExtraItem = { label: string; amount: number; type: ItemType; taxable?: boolean; ir_deductible?: boolean };

export type PayslipInputs = {
  absences_days?: number;
  dsr_lost?: number;
  late_hours?: number;
  overtime50_hours?: number;
  overtime100_hours?: number;
  night_hours?: number;
  extra_items?: ExtraItem[];
  notes?: string;
};

export type LaunchedPayment = { id: string; kind: string; amount: number; status: string; description?: string | null };

export type CalcInput = {
  competence: string; // AAAA-MM
  employment: string | null | undefined;
  paymentType: string | null | undefined;
  baseSalary: number;
  hourlyRate: number;
  perClassRate: number;
  hours: number;
  classes: number;
  weeklyHours: number;
  irDependents: number;
  familyChildren: number;
  transportVoucher: boolean;
  transportVoucherCost: number | null;
  issRate: number | null;
  recurring: ExtraItem[];
  inputs: PayslipInputs;
  launched: LaunchedPayment[];
  table: TaxTable;
  employerInssRate: number;
  /** Dias de salário do mês (padrão 30): menos nas férias e no mês da rescisão. */
  baseDays?: number;
  /** Rótulo do salário-base (ex.: "Saldo de salário" na rescisão). */
  baseLabel?: string;
  /**
   * Férias gozadas no mês: o recibo de férias já reteve INSS sobre a parte do mês. O INSS do mês é calculado sobre o
   * total (salário + férias do mês) e desconta o que o recibo reteve, para respeitar as faixas e o teto.
   */
  vacation?: { days: number; inssBase: number; inssWithheld: number } | null;
};

export type DocumentKind = "holerite" | "bolsa" | "rpa" | "recibo" | "ferias" | "decimo" | "rescisao";

export type CalcResult = {
  document: DocumentKind;
  withholds: boolean;
  items: PayslipItem[];
  gross: number;
  totalDeductions: number;
  net: number;
  baseInss: number;
  inss: number;
  baseFgts: number;
  fgts: number;
  baseIrrf: number;
  irrf: number;
  irrfRate: number;
  irrfMethod: "legal" | "simplified" | null;
  /** fine = multa do FGTS na rescisão (40% ou 20%). */
  employer: { fgts: number; inss: number; total: number; fine?: number };
  mergedPaymentIds: string[];
  warnings: string[];
  /** Linhas de informação do documento (período de gozo, avos, aviso prévio…). */
  info?: Array<[string, string]>;
};

const n = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
const fmtH = (h: number) => `${String(round2(h)).replace(".", ",")} h`;

export function documentTitle(doc: CalcResult["document"]) {
  return doc === "holerite" ? "Recibo de pagamento de salário"
    : doc === "bolsa" ? "Recibo de pagamento de bolsa-estágio"
      : doc === "rpa" ? "Recibo de pagamento a autônomo (RPA)"
        : doc === "ferias" ? "Aviso e recibo de férias"
          : doc === "decimo" ? "Recibo de 13º salário"
            : doc === "rescisao" ? "Termo de rescisão do contrato de trabalho"
              : "Recibo de pagamento";
}

/**
 * IRRF de um rendimento: dedução legal (INSS + dependentes + pensão) ou desconto simplificado, o que for melhor;
 * tabela progressiva; redução da Lei 15.270 pelo rendimento tributável; retenção de até R$ 10 dispensada.
 * Serve ao mês, às férias (calculadas em separado) e ao 13º (tributação exclusiva).
 */
export function irrfFor(taxableIncome: number, inss: number, dependents: number, otherDeductions: number, t: TaxTable) {
  if (!(taxableIncome > 0)) return { irrf: 0, base: 0, rate: 0, method: null as CalcResult["irrfMethod"] };
  const legal = n(inss) + n(dependents) * t.irrfDependent + n(otherDeductions);
  const useSimplified = t.irrfSimplified > legal;
  const base = Math.max(0, round2(taxableIncome - (useSimplified ? t.irrfSimplified : legal)));
  const byTable = irrfByTable(base, t);
  const reduced = Math.max(0, round2(byTable.tax - irrfReduction(taxableIncome, byTable.tax, t)));
  return {
    irrf: reduced <= t.irrfMinimum ? 0 : reduced,
    base,
    rate: byTable.rate,
    method: (useSimplified ? "simplified" : "legal") as CalcResult["irrfMethod"],
  };
}

export function computePayslip(c: CalcInput): CalcResult {
  const t = c.table;
  const emp = (c.employment ?? "other") as EmploymentType;
  const isClt = emp === "clt" || emp === "apprentice";
  const isIntern = emp === "intern";
  const isRpa = emp === "autonomous";
  const withholds = isClt || isIntern || isRpa;
  const warnings: string[] = [];
  if (!c.employment) warnings.push("Tipo de vínculo não definido: sem retenções. Defina em Remuneração.");

  const items: PayslipItem[] = [];
  const earn = (code: string, label: string, amount: number, ref?: string | null, taxable = true) => {
    const a = round2(amount);
    if (a > 0) items.push({ code, label, ref: ref ?? null, type: "earning", amount: a });
    return taxable ? a : 0;
  };
  const deduct = (code: string, label: string, amount: number, ref?: string | null) => {
    const a = round2(amount);
    if (a > 0) items.push({ code, label, ref: ref ?? null, type: "deduction", amount: a });
    return a;
  };

  const type = String(c.paymentType ?? "fixed");
  const open = ["contractor", "mei", "autonomous", "other"].includes(type);
  const usesBase = type === "fixed" || open;
  const usesHours = type === "hourly" || open;
  const usesClasses = type === "per_class" || open;
  const { businessDays, restDays } = monthDayCounts(c.competence);
  const dsrFactor = businessDays > 0 ? restDays / businessDays : 0;

  // ---- proventos fixos e da agenda ----
  let taxable = 0;
  const days = c.baseDays == null ? 30 : Math.min(30, Math.max(0, Number(c.baseDays)));
  const fullBase = usesBase ? n(c.baseSalary) : 0;
  const base = round2((fullBase * days) / 30);
  const baseLabel = c.baseLabel ?? (isClt ? "Salário base" : isIntern ? "Bolsa-estágio" : isRpa ? "Serviços prestados" : "Remuneração");
  taxable += earn("001", baseLabel, base, isClt || days < 30 ? `${days} dias` : null);
  const hourly = usesHours ? n(c.hourlyRate) * n(c.hours) : 0;
  taxable += earn("002", "Horas-aula", hourly, fmtH(n(c.hours)));
  const perClass = usesClasses ? n(c.perClassRate) * n(c.classes) : 0;
  taxable += earn("003", "Aulas ministradas", perClass, `${n(c.classes)} ${n(c.classes) === 1 ? "aula" : "aulas"}`);
  const variable = hourly + perClass;
  if (isClt && variable > 0) taxable += earn("004", "DSR sobre aulas", variable * dsrFactor, `${restDays}/${businessDays} dias`);

  // Valor da hora para horas extras, atrasos e adicional noturno.
  const monthlyHours = n(c.weeklyHours || 44) * 5;
  const salaryRef = fullBase > 0 ? fullBase : variable;
  const hourBase = type === "hourly" && n(c.hourlyRate) > 0 ? n(c.hourlyRate) : monthlyHours > 0 ? salaryRef / monthlyHours : 0;

  const inp = c.inputs ?? {};
  let dsrBase = 0;
  if (isClt) {
    const he50 = n(inp.overtime50_hours) * hourBase * 1.5;
    const he100 = n(inp.overtime100_hours) * hourBase * 2;
    const night = n(inp.night_hours) * hourBase * 0.2;
    taxable += earn("010", "Horas extras 50%", he50, fmtH(n(inp.overtime50_hours)));
    taxable += earn("011", "Horas extras 100%", he100, fmtH(n(inp.overtime100_hours)));
    taxable += earn("012", "Adicional noturno 20%", night, fmtH(n(inp.night_hours)));
    dsrBase += he50 + he100 + night;
  }

  // ---- lançamentos do mês (bônus, comissão, hora extra) ----
  const mergedPaymentIds: string[] = [];
  let alreadyPaid = 0;
  const live = (c.launched ?? []).filter((p) => p.status !== "canceled");
  if (withholds) {
    const groups: Array<[string, string, string]> = [["bonus", "020", "Bônus / gratificação"], ["commission", "021", "Comissões"], ["overtime", "022", "Horas extras lançadas"]];
    for (const [kind, code, label] of groups) {
      const rows = live.filter((p) => p.kind === kind);
      const total = rows.reduce((s, p) => s + n(p.amount), 0);
      taxable += earn(code, label, total, rows.length > 1 ? `${rows.length} lançamentos` : null);
      if (isClt && kind !== "bonus") dsrBase += total;
      for (const p of rows) {
        if (p.status === "paid") alreadyPaid += n(p.amount);
        else mergedPaymentIds.push(p.id);
      }
    }
  }
  if (isClt && dsrBase > 0) taxable += earn("013", "DSR sobre variáveis", dsrBase * dsrFactor, `${restDays}/${businessDays} dias`);

  // ---- itens fixos e avulsos do mês ----
  let irDeductibleExtra = 0;
  const others: ExtraItem[] = [...(c.recurring ?? []), ...(inp.extra_items ?? [])].filter((x) => x && n(x.amount) > 0 && String(x.label ?? "").trim());
  let deductionsOther = 0;
  others.forEach((x, i) => {
    if (x.type === "earning") {
      const tx = x.taxable !== false;
      const a = earn(`04${i}`, x.label.trim(), n(x.amount), null, tx);
      taxable += tx ? a : 0;
    } else {
      deductionsOther += deduct(`12${i}`, x.label.trim(), n(x.amount));
      if (x.ir_deductible) irDeductibleExtra += n(x.amount);
    }
  });

  // ---- faltas e atrasos (reduzem a base) ----
  let absences = 0;
  if ((isClt || isIntern) && salaryRef > 0) {
    const day = salaryRef / 30;
    absences += deduct("105", "Faltas", n(inp.absences_days) * day, n(inp.absences_days) ? `${n(inp.absences_days)} dia(s)` : null);
    if (isClt) absences += deduct("106", "DSR das faltas", n(inp.dsr_lost) * day, n(inp.dsr_lost) ? `${n(inp.dsr_lost)} dia(s)` : null);
    absences += deduct("107", "Atrasos", n(inp.late_hours) * hourBase, n(inp.late_hours) ? fmtH(n(inp.late_hours)) : null);
  }
  const taxableIncome = Math.max(0, round2(taxable - absences));

  // ---- salário-família (não é tributável) ----
  if (isClt && n(c.familyChildren) > 0) {
    if (taxableIncome <= t.familyAllowance.incomeLimit) {
      earn("030", "Salário-família", t.familyAllowance.quota * n(c.familyChildren), `${n(c.familyChildren)} filho(s)`, false);
    }
  }

  // ---- INSS ----
  let inss = 0;
  const ceiling = inssCeiling(t);
  const vac = isClt && c.vacation && c.vacation.days > 0 ? c.vacation : null;
  // Com férias no mês, a base do INSS soma a parte das férias (o recibo de férias já reteve a parte dele).
  const baseInss = isClt || isRpa ? Math.min(taxableIncome + (vac ? n(vac.inssBase) : 0), ceiling) : 0;
  if (isClt) inss = Math.max(0, round2(inssProgressive(baseInss, t) - (vac ? n(vac.inssWithheld) : 0)));
  if (isRpa) inss = round2(baseInss * (t.autonomousInssRate / 100));
  deduct("101", vac ? "INSS (descontado o retido nas férias)" : "INSS", inss, isRpa ? `${t.autonomousInssRate}%` : null);

  // ---- IRRF (as férias são tributadas em separado, no recibo delas) ----
  let irrf = 0;
  let irrfRate = 0;
  let baseIrrf = 0;
  let irrfMethod: CalcResult["irrfMethod"] = null;
  if (withholds && taxableIncome > 0) {
    const r = irrfFor(taxableIncome, inss, n(c.irDependents), irDeductibleExtra, t);
    irrf = r.irrf;
    irrfRate = r.rate;
    baseIrrf = r.base;
    irrfMethod = r.method;
  }
  deduct("102", "IRRF", irrf, irrfRate ? `${String(irrfRate).replace(".", ",")}%` : null);

  // ---- ISS do autônomo ----
  if (isRpa && n(c.issRate) > 0) deduct("103", "ISS", taxableIncome * (n(c.issRate) / 100), `${String(n(c.issRate)).replace(".", ",")}%`);

  // ---- vale-transporte (até 6% do salário-base, limitado ao custo) ----
  if (isClt && c.transportVoucher && days > 0) {
    const cap = ((salaryRef * days) / 30) * (t.transportVoucherRate / 100);
    const cost = c.transportVoucherCost == null ? cap : n(c.transportVoucherCost);
    deduct("104", "Vale-transporte", Math.min(cap, cost), `${t.transportVoucherRate}%`);
  }

  // ---- adiantamentos, descontos e valores já pagos ----
  const advances = live.filter((p) => p.kind === "advance").reduce((s, p) => s + n(p.amount), 0);
  const discountRows = live.filter((p) => p.kind === "discount");
  const discounts = discountRows.reduce((s, p) => s + n(p.amount), 0);
  // Desconto lançado é consumido pelo holerite (deixa de ficar "a descontar").
  for (const p of discountRows) if (p.status === "pending") mergedPaymentIds.push(p.id);
  deduct("110", "Adiantamento salarial", advances);
  deduct("111", "Descontos", discounts);
  deduct("112", "Valores pagos no mês", alreadyPaid);
  void deductionsOther;

  // ---- totais ----
  const gross = round2(items.filter((i) => i.type === "earning").reduce((s, i) => s + i.amount, 0));
  const totalDeductions = round2(items.filter((i) => i.type === "deduction").reduce((s, i) => s + i.amount, 0));
  let net = round2(gross - totalDeductions);
  if (net < 0) {
    warnings.push("Os descontos passam dos proventos: o líquido ficou zerado. Confira adiantamentos e descontos.");
    net = 0;
  }

  const baseFgts = isClt ? taxableIncome : 0;
  const fgts = isClt ? round2(baseFgts * ((emp === "apprentice" ? t.apprenticeFgtsRate : t.fgtsRate) / 100)) : 0;
  const employerInss = isClt || isRpa ? round2(taxableIncome * (n(c.employerInssRate) / 100)) : 0;

  if (vac) warnings.push(`Férias no mês: salário de ${days} dias; as férias estão no recibo de férias.`);
  if (isClt && fullBase > 0 && fullBase < t.minWage && n(c.weeklyHours || 44) >= 44) {
    warnings.push("Salário base abaixo do salário mínimo para jornada integral.");
  }

  return {
    document: isClt ? "holerite" : isIntern ? "bolsa" : isRpa ? "rpa" : "recibo",
    withholds,
    items: sortItems(items),
    gross,
    totalDeductions,
    net,
    baseInss: round2(baseInss),
    inss,
    baseFgts: round2(baseFgts),
    fgts,
    baseIrrf,
    irrf,
    irrfRate,
    irrfMethod,
    employer: { fgts, inss: employerInss, total: round2(fgts + employerInss) },
    mergedPaymentIds,
    warnings,
  };
}

function sortItems(items: PayslipItem[]) {
  return items.slice().sort((a, b) => (a.type === b.type ? a.code.localeCompare(b.code) : a.type === "earning" ? -1 : 1));
}

/** Variáveis do mês sanitizadas (vindas do formulário ou do banco). */
export function cleanInputs(raw: unknown): PayslipInputs {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (k: string) => {
    const v = Number(o[k]);
    return Number.isFinite(v) && v > 0 ? round2(v) : undefined;
  };
  const extra = Array.isArray(o.extra_items) ? (o.extra_items as any[]) : [];
  return {
    absences_days: num("absences_days"),
    dsr_lost: num("dsr_lost"),
    late_hours: num("late_hours"),
    overtime50_hours: num("overtime50_hours"),
    overtime100_hours: num("overtime100_hours"),
    night_hours: num("night_hours"),
    extra_items: cleanItems(extra),
    notes: typeof o.notes === "string" ? o.notes.slice(0, 500) : undefined,
  };
}

export function cleanItems(raw: unknown): ExtraItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x: any) => ({
      label: String(x?.label ?? "").trim().slice(0, 60),
      amount: round2(Math.max(0, Number(x?.amount) || 0)),
      type: (x?.type === "deduction" ? "deduction" : "earning") as ItemType,
      taxable: x?.type === "deduction" ? undefined : x?.taxable !== false,
      ir_deductible: x?.type === "deduction" ? !!x?.ir_deductible : undefined,
    }))
    .filter((x) => x.label && x.amount > 0)
    .slice(0, 20);
}
