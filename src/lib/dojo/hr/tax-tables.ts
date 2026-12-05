/**
 * Tabelas oficiais usadas na folha (por ano). A academia pode sobrescrever qualquer valor em Folha de Pagamento ›
 * Tabelas e encargos (dojo_hr_settings.tax_tables[ano]); o que não for sobrescrito vem daqui.
 *
 * 2026:
 * - INSS e salário-família: Portaria Interministerial MPS/MF nº 13, de 09/01/2026.
 * - IRRF: tabela progressiva mensal vigente desde 05/2025 (Lei 15.191/2025) com a redução da Lei 15.270/2025
 *   (imposto zerado até R$ 5.000,00 de rendimento tributável; redução decrescente até R$ 7.350,00).
 * - Retenção de IRRF de até R$ 10,00 é dispensada (Lei 9.430/1996, art. 67).
 */

export type InssBracket = { upTo: number; rate: number };
export type IrrfBracket = { upTo: number | null; rate: number; deduction: number };

export type TaxTable = {
  year: number;
  minWage: number;
  inss: InssBracket[]; // a última faixa termina no teto
  irrf: IrrfBracket[]; // a última faixa tem upTo = null
  irrfDependent: number;
  irrfSimplified: number;
  irrfReduction: { fullUpTo: number; fullMax: number; phaseOutUpTo: number; a: number; b: number } | null;
  irrfMinimum: number;
  familyAllowance: { quota: number; incomeLimit: number };
  fgtsRate: number;
  apprenticeFgtsRate: number;
  autonomousInssRate: number;
  transportVoucherRate: number;
};

export const TAX_TABLES: Record<number, TaxTable> = {
  2026: {
    year: 2026,
    minWage: 1621.0,
    inss: [
      { upTo: 1621.0, rate: 7.5 },
      { upTo: 2902.84, rate: 9 },
      { upTo: 4354.27, rate: 12 },
      { upTo: 8475.55, rate: 14 },
    ],
    irrf: [
      { upTo: 2428.8, rate: 0, deduction: 0 },
      { upTo: 2826.65, rate: 7.5, deduction: 182.16 },
      { upTo: 3751.05, rate: 15, deduction: 394.16 },
      { upTo: 4664.68, rate: 22.5, deduction: 675.49 },
      { upTo: null, rate: 27.5, deduction: 908.73 },
    ],
    irrfDependent: 189.59,
    irrfSimplified: 607.2,
    irrfReduction: { fullUpTo: 5000, fullMax: 312.89, phaseOutUpTo: 7350, a: 978.62, b: 0.133145 },
    irrfMinimum: 10,
    familyAllowance: { quota: 67.54, incomeLimit: 1980.38 },
    fgtsRate: 8,
    apprenticeFgtsRate: 2,
    autonomousInssRate: 11,
    transportVoucherRate: 6,
  },
};

const YEARS = Object.keys(TAX_TABLES).map(Number).sort((a, b) => a - b);

/** Tabela do ano (ou a mais próxima disponível) com os ajustes da academia por cima. */
export function taxTableFor(year: number, overrides?: Record<string, unknown> | null): TaxTable {
  const baseYear = YEARS.filter((y) => y <= year).pop() ?? YEARS[0];
  const base = TAX_TABLES[baseYear];
  const o = (overrides && typeof overrides === "object" ? (overrides as any)[String(year)] : null) as Partial<TaxTable> | null;
  if (!o || typeof o !== "object") return { ...base, year };
  return {
    ...base,
    ...pickNumbers(o, ["minWage", "irrfDependent", "irrfSimplified", "irrfMinimum", "fgtsRate", "apprenticeFgtsRate", "autonomousInssRate", "transportVoucherRate"]),
    inss: validInss(o.inss) ?? base.inss,
    irrf: validIrrf(o.irrf) ?? base.irrf,
    familyAllowance: o.familyAllowance && isNum(o.familyAllowance.quota) && isNum(o.familyAllowance.incomeLimit)
      ? { quota: o.familyAllowance.quota, incomeLimit: o.familyAllowance.incomeLimit }
      : base.familyAllowance,
    irrfReduction: o.irrfReduction === null ? null : o.irrfReduction && isNum(o.irrfReduction.fullUpTo) ? o.irrfReduction : base.irrfReduction,
    year,
  };
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
function pickNumbers(o: any, keys: string[]) {
  const out: Record<string, number> = {};
  for (const k of keys) if (isNum(o[k])) out[k] = o[k];
  return out;
}
function validInss(v: unknown): InssBracket[] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const list = v.filter((b) => isNum(b?.upTo) && isNum(b?.rate)) as InssBracket[];
  return list.length === v.length ? list.slice().sort((a, b) => a.upTo - b.upTo) : null;
}
function validIrrf(v: unknown): IrrfBracket[] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const ok = v.every((b, i) => isNum(b?.rate) && isNum(b?.deduction) && (b.upTo === null ? i === v.length - 1 : isNum(b.upTo)));
  return ok ? (v as IrrfBracket[]) : null;
}

/** Arredonda para centavos, meio centavo para cima (121,575 → 121,58). */
export const round2 = (n: number) => Math.round(n * 100 + (n >= 0 ? 1e-7 : -1e-7)) / 100;

/** INSS do empregado: alíquota de cada faixa sobre a parte do salário dentro dela, até o teto. */
export function inssProgressive(base: number, t: TaxTable): number {
  let prev = 0;
  let total = 0;
  for (const b of t.inss) {
    if (base <= prev) break;
    const slice = Math.min(base, b.upTo) - prev;
    total += slice * (b.rate / 100);
    prev = b.upTo;
  }
  return round2(total);
}
export const inssCeiling = (t: TaxTable) => t.inss[t.inss.length - 1]?.upTo ?? 0;

/** Imposto pela tabela progressiva (antes da redução da Lei 15.270). */
export function irrfByTable(base: number, t: TaxTable): { tax: number; rate: number } {
  if (base <= 0) return { tax: 0, rate: 0 };
  const b = t.irrf.find((x) => x.upTo === null || base <= x.upTo) ?? t.irrf[t.irrf.length - 1];
  return { tax: Math.max(0, round2(base * (b.rate / 100) - b.deduction)), rate: b.rate };
}

/** Redução da Lei 15.270/2025 sobre o imposto, calculada pelo rendimento tributável do mês. */
export function irrfReduction(taxableIncome: number, tax: number, t: TaxTable): number {
  const r = t.irrfReduction;
  if (!r || tax <= 0) return 0;
  if (taxableIncome <= r.fullUpTo) return Math.min(tax, r.fullMax);
  if (taxableIncome <= r.phaseOutUpTo) return Math.min(tax, Math.max(0, round2(r.a - r.b * taxableIncome)));
  return 0;
}
