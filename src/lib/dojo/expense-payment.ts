/**
 * Formas de pagamento de uma conta a pagar (Financeiro › Contas a pagar › Pagar).
 * Os valores são os do check em `dojo_expenses.payment_method`: mudar exige migration.
 */
export const EXPENSE_PAYMENT_METHODS = [
  "pix",
  "boleto",
  "transfer",
  "debit_card",
  "credit_card",
  "cash",
  "auto_debit",
  "check",
  "other",
] as const;

export type ExpensePaymentMethod = (typeof EXPENSE_PAYMENT_METHODS)[number];

export const EXPENSE_PAYMENT_METHOD_LABELS: Record<ExpensePaymentMethod, string> = {
  pix: "PIX",
  boleto: "Boleto",
  transfer: "Transferência (TED/DOC)",
  debit_card: "Cartão de débito",
  credit_card: "Cartão de crédito",
  cash: "Dinheiro",
  auto_debit: "Débito automático",
  check: "Cheque",
  other: "Outra",
};

/** Dica do campo "Nº do documento / comprovante" conforme a forma escolhida. */
export const EXPENSE_REFERENCE_HINT: Record<ExpensePaymentMethod, string> = {
  pix: "ID da transação (E2E) ou chave usada",
  boleto: "Linha digitável ou código de barras",
  transfer: "Nº do comprovante / autenticação",
  debit_card: "Nº da autorização (NSU)",
  credit_card: "Nº da autorização e parcelas",
  cash: "Nº do recibo",
  auto_debit: "Identificação no extrato",
  check: "Nº do cheque",
  other: "Nº do documento ou comprovante",
};

export function expensePaymentMethodLabel(m?: string | null): string | null {
  if (!m) return null;
  return EXPENSE_PAYMENT_METHOD_LABELS[m as ExpensePaymentMethod] ?? m;
}
