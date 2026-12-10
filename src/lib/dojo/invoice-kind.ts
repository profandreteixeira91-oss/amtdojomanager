/**
 * Tipo de cada cobrança (`dojo_invoices`).
 *
 * Mensalidades, taxas, vendas e cobranças de filiais ficam na mesma tabela e aparecem juntas em
 * Financeiro › Contas a receber, com filtro por tipo. O tipo vem de `charge_kind` (o banco deduz quando o
 * código não grava; ver `@/lib/dojo/charge-methods`). Linhas antigas sem ele caem no `source`: o que vem do
 * plano do aluno usa o padrão do banco, `source = 'student'`; os demais gravam `other` (taxa de graduação),
 * `sale` (venda) ou `affiliate` (filial).
 */
import type { InvoiceChargeKind } from "./charge-methods";

type WithKind = { source?: string | null; charge_kind?: string | null };

const KINDS: InvoiceChargeKind[] = ["tuition", "enrollment_fee", "graduation_fee", "sale", "other", "affiliate"];
const BY_SOURCE: Record<string, InvoiceChargeKind> = {
  student: "tuition",
  other: "graduation_fee",
  sale: "sale",
  affiliate: "affiliate",
};

/** Tipo da cobrança, de `charge_kind` ou, nas linhas antigas, do `source`. */
export function invoiceChargeKind(row: WithKind): InvoiceChargeKind {
  const k = row.charge_kind as InvoiceChargeKind | null | undefined;
  if (k && KINDS.includes(k)) return k;
  return BY_SOURCE[row.source ?? "student"] ?? "other";
}

export function isTuitionInvoice(row: WithKind): boolean {
  return invoiceChargeKind(row) === "tuition";
}

const SHORT_LABEL: Record<InvoiceChargeKind, string> = {
  tuition: "Mensalidade",
  enrollment_fee: "Matrícula",
  graduation_fee: "Graduação",
  sale: "Venda",
  other: "Outros",
  affiliate: "Filial",
};

/** Rótulo curto do tipo da cobrança ("Mensalidade", "Graduação", "Venda"...). */
export function invoiceKindLabel(row: WithKind): string {
  return SHORT_LABEL[invoiceChargeKind(row)];
}

/** Filtro "Tipo" de Contas a receber (na ordem em que aparece). */
export const RECEIVABLE_KIND_FILTERS: Array<{ value: "all" | InvoiceChargeKind; label: string }> = [
  { value: "all", label: "Todos os tipos" },
  { value: "tuition", label: "Mensalidades" },
  { value: "enrollment_fee", label: "Taxas de matrícula" },
  { value: "graduation_fee", label: "Taxas de graduação" },
  { value: "sale", label: "Vendas" },
  { value: "other", label: "Outras cobranças" },
  { value: "affiliate", label: "Filiais" },
];
