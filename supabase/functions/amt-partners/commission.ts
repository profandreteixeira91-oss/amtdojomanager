// Comissão dos Parceiros AMT (fase 1, 31/12/2026, decisões do dono): função pura, usada pelo extrato do Control Center
// e pelo registro do pagamento (a Edge Function busca as linhas e chama estas funções; não recalcule em outro lugar).
//
// Regras:
// - entra só o que a academia indicada pagou de verdade pela assinatura do sistema: cobrança `paga`, `kind` ciclo ou
//   avulsa (o site da academia fica fora), método diferente de `credito` (mês grátis) e valor pago maior que zero;
// - a janela é de `months` meses a partir do 1º pagamento que conta, e só pagamentos feitos depois da indicação;
// - comissão = valor pago × taxa, arredondada em centavos, por pagamento;
// - o mês do extrato é o mês do pagamento no horário de Brasília;
// - pagamento que já entrou num repasse não entra de novo; se depois ele for estornado/cancelado, o extrato seguinte
//   desconta (linha negativa), uma vez só.

export type Payment = {
  id: string;
  owner_id: string;
  kind: string | null;
  status: string;
  method: string | null;
  amount: number;
  paid_amount: number | null;
  paid_at: string | null;
};

export type Referral = { owner_id: string; created_at: string; status?: string | null };

export type PayoutItem = { payment_id: string; owner_id: string; base: number; commission: number };
export type Payout = { period: string; items: PayoutItem[] };

export type Line = PayoutItem & { paid_at: string | null; reversal: boolean };

export type Terms = { rate: number; months: number };

const COUNTED_KINDS = new Set(["ciclo", "avulsa"]);

export const cents = (v: number) => Math.round(v * 100) / 100;

/** "YYYY-MM" do instante no horário de Brasília (UTC-3, sem horário de verão desde 2019). */
export function periodOf(iso: string): string {
  const d = new Date(new Date(iso).getTime() - 3 * 60 * 60 * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function addMonths(iso: string, months: number): string {
  const d = new Date(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString();
}

/** Cobrança que conta para a comissão (sem olhar a janela). */
export function counts(p: Payment): boolean {
  return (
    p.status === "paga" &&
    COUNTED_KINDS.has(p.kind ?? "ciclo") &&
    p.method !== "credito" &&
    Number(p.paid_amount ?? 0) > 0 &&
    Boolean(p.paid_at)
  );
}

/** Início e fim da janela de comissão de cada academia (null = ainda não pagou). */
export function windows(
  referrals: Referral[],
  payments: Payment[],
  terms: Terms,
): Map<string, { start: string; end: string } | null> {
  const out = new Map<string, { start: string; end: string } | null>();
  for (const r of referrals) {
    if (r.status === "cancelado") continue;
    const firsts = payments
      .filter((p) => p.owner_id === r.owner_id && counts(p) && p.paid_at! >= r.created_at)
      .map((p) => p.paid_at!)
      .sort();
    out.set(r.owner_id, firsts.length ? { start: firsts[0], end: addMonths(firsts[0], terms.months) } : null);
  }
  return out;
}

/** Todos os pagamentos que geram comissão (de qualquer mês), com o valor da comissão. */
export function eligible(referrals: Referral[], payments: Payment[], terms: Terms): Line[] {
  const win = windows(referrals, payments, terms);
  const lines: Line[] = [];
  for (const p of payments) {
    const w = win.get(p.owner_id);
    if (!w || !counts(p) || p.paid_at! < w.start || p.paid_at! >= w.end) continue;
    const base = cents(Number(p.paid_amount));
    lines.push({
      payment_id: p.id,
      owner_id: p.owner_id,
      base,
      commission: cents(base * terms.rate),
      paid_at: p.paid_at,
      reversal: false,
    });
  }
  return lines.sort((a, b) => (a.paid_at ?? "").localeCompare(b.paid_at ?? ""));
}

export type Statement = { period: string; lines: Line[]; total: number };

/**
 * Extrato de um mês: pagamentos do mês ainda não repassados + desconto dos que entraram num repasse anterior e depois
 * foram estornados. `payouts` = os repasses já feitos (de outros meses; o do próprio mês, se existir, é ignorado
 * para o extrato poder ser mostrado igual ao que foi pago).
 */
export function statement(
  period: string,
  referrals: Referral[],
  payments: Payment[],
  payouts: Payout[],
  terms: Terms,
): Statement {
  const previous = payouts.filter((p) => p.period < period);
  const paidIds = new Set<string>();
  const reversedIds = new Set<string>();
  for (const po of previous) {
    for (const it of po.items) {
      if (it.commission < 0) reversedIds.add(it.payment_id);
      else paidIds.add(it.payment_id);
    }
  }
  const lines: Line[] = eligible(referrals, payments, terms).filter(
    (l) => periodOf(l.paid_at!) === period && !paidIds.has(l.payment_id),
  );
  const byId = new Map(payments.map((p) => [p.id, p]));
  for (const po of previous) {
    for (const it of po.items) {
      if (it.commission <= 0 || reversedIds.has(it.payment_id)) continue;
      const now = byId.get(it.payment_id);
      if (now && now.status === "paga") continue;
      lines.push({ ...it, commission: -it.commission, paid_at: now?.paid_at ?? null, reversal: true });
      reversedIds.add(it.payment_id);
    }
  }
  return { period, lines, total: cents(lines.reduce((s, l) => s + l.commission, 0)) };
}

export function previousPeriod(nowIso: string): string {
  const [y, m] = periodOf(nowIso).split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}
