/**
 * Formas de pagamento aceitas por TIPO de cobrança (Financeiro › Formas de pagamento).
 *
 * Fonte única: o dono escolhe, para cada tipo (mensalidades, taxa de matrícula, taxa de graduação, vendas avulsas,
 * outras cobranças), quais das 4 formas do catálogo (`PAYMENT_METHODS`) o aluno/cliente pode usar. Antes isso ficava
 * em cada plano (`dojo_plans.payment_methods`), que continua no banco só para leitura antiga e para a implantação
 * assistida: quando a academia ainda não salvou a regra, as mensalidades partem do que os planos aceitavam.
 *
 * Persistência: `dojo_payment_settings.extras.charge_methods`. O tipo de cada fatura vem de `dojo_invoices.charge_kind`
 * (preenchido pelo banco quando o código não grava).
 */
import type { PaymentMethodCode } from "./payment-methods";

export type ChargeKind = "tuition" | "enrollment_fee" | "graduation_fee" | "sale" | "other";
/** Tipos gravados em `dojo_invoices.charge_kind` (filial usa a regra de "outras cobranças"). */
export type InvoiceChargeKind = ChargeKind | "affiliate";

export const CHARGE_KINDS: Array<{ kind: ChargeKind; label: string; hint: string }> = [
  { kind: "tuition", label: "Mensalidades", hint: "Cobranças do plano: 1ª mensalidade, recorrentes e antecipadas. Vale para a matrícula e a matrícula online." },
  { kind: "enrollment_fee", label: "Taxa de matrícula", hint: "Quando a taxa é cobrada separada da 1ª mensalidade." },
  { kind: "graduation_fee", label: "Taxa de graduação", hint: "Gerada ao registrar ou agendar uma graduação com taxa." },
  { kind: "sale", label: "Vendas avulsas", hint: "Vendas de produtos (kimono, faixa, camiseta) pela tela Vendas e pelo Portal da Equipe." },
  { kind: "other", label: "Outras cobranças", hint: "Cobranças avulsas lançadas no perfil do aluno ou em Contas a receber (evento, seminário...)." },
];

export const CHARGE_KIND_LABEL: Record<InvoiceChargeKind, string> = {
  tuition: "Mensalidade",
  enrollment_fee: "Taxa de matrícula",
  graduation_fee: "Taxa de graduação",
  sale: "Venda",
  other: "Outra cobrança",
  affiliate: "Filial",
};

const ALL_METHODS: PaymentMethodCode[] = ["cash", "pix", "card_machine", "payment_link"];

export type ChargeMethodsConfig = Record<ChargeKind, PaymentMethodCode[]>;

/** Tipo da regra que vale para uma fatura (filial e desconhecidos seguem "outras cobranças"). */
export function ruleKindFor(kind: string | null | undefined): ChargeKind {
  if (kind === "tuition" || kind === "enrollment_fee" || kind === "graduation_fee" || kind === "sale") return kind;
  return "other";
}

/**
 * Converte o código gravado em faturas, vendas e matrículas para uma das 4 formas do catálogo.
 * `null` = registro manual (sempre permitido: é só a baixa do que já aconteceu).
 */
export function canonicalMethod(code: string | null | undefined): PaymentMethodCode | null {
  const c = String(code ?? "").toLowerCase();
  if (c === "cash" || c === "dinheiro") return "cash";
  if (c === "pix" || c === "pix_direct") return "pix";
  if (c === "card_machine" || c === "debit_direct" || c === "credit_direct" || c === "cartao") return "card_machine";
  if (c === "payment_link" || c === "credit_card" || c === "debit_card" || c === "boleto" || c === "recurring") return "payment_link";
  return null;
}

function cleanList(raw: unknown): PaymentMethodCode[] | null {
  if (!Array.isArray(raw)) return null;
  const set = new Set<PaymentMethodCode>();
  for (const x of raw) {
    const code = typeof x === "string" ? x : (x as { code?: string; enabled?: boolean })?.enabled === false ? null : (x as { code?: string })?.code;
    if (code && (ALL_METHODS as string[]).includes(code)) set.add(code as PaymentMethodCode);
  }
  return ALL_METHODS.filter((m) => set.has(m));
}

/** Formas que os planos ativos aceitavam (ponto de partida das mensalidades antes da 1ª configuração). */
export function methodsFromPlans(plans: Array<{ payment_methods?: unknown; active?: boolean | null }>): PaymentMethodCode[] {
  const set = new Set<PaymentMethodCode>();
  for (const p of plans) {
    if (p.active === false) continue;
    for (const m of cleanList(p.payment_methods) ?? []) set.add(m);
  }
  return ALL_METHODS.filter((m) => set.has(m));
}

/**
 * Regra efetiva. Sem nada salvo: mensalidades = o que os planos aceitavam (todas, se nenhum plano tinha);
 * os demais tipos aceitam todas as formas, que era o comportamento antes desta configuração.
 */
export function normalizeChargeMethods(
  raw: unknown,
  plans: Array<{ payment_methods?: unknown; active?: boolean | null }> = [],
): ChargeMethodsConfig & { saved: boolean } {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const kinds = obj && typeof obj.kinds === "object" && obj.kinds ? (obj.kinds as Record<string, unknown>) : null;
  const fromPlans = methodsFromPlans(plans);
  const out = {} as ChargeMethodsConfig;
  for (const { kind } of CHARGE_KINDS) {
    const saved = kinds ? cleanList(kinds[kind]) : null;
    if (saved) out[kind] = saved;
    else if (kind === "tuition") out[kind] = fromPlans.length ? fromPlans : [...ALL_METHODS];
    else out[kind] = [...ALL_METHODS];
  }
  return { ...out, saved: !!kinds };
}

/** Formas aceitas para um tipo de fatura. */
export function methodsForKind(cfg: ChargeMethodsConfig, kind: string | null | undefined): PaymentMethodCode[] {
  return cfg[ruleKindFor(kind)] ?? [...ALL_METHODS];
}

/** A forma (em qualquer código usado no sistema) é aceita para o tipo? Registro manual sempre passa. */
export function isMethodAllowed(cfg: ChargeMethodsConfig, kind: string | null | undefined, code: string | null | undefined): boolean {
  const c = canonicalMethod(code);
  if (!c) return true;
  return methodsForKind(cfg, kind).includes(c);
}

const CANONICAL_LABEL: Record<PaymentMethodCode, string> = {
  cash: "Dinheiro",
  pix: "PIX",
  card_machine: "Cartão na maquininha",
  payment_link: "Link de pagamento (cartão e boleto)",
};

/** Rótulo curto da forma, para mensagens ("PIX", "Dinheiro"...). */
export function paymentMethodLabelFor(code: string | null | undefined): string {
  const c = canonicalMethod(code);
  return c ? CANONICAL_LABEL[c] : "Registro manual";
}
