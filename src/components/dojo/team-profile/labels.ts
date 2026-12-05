/**
 * Rótulos e regras de apresentação da ficha do colaborador (/dojo/app/team/$id). Sem acesso a dados.
 */
import { TEAM_STATUS_LABEL } from "@/lib/dojo/team.functions";

export const ROLE_OPTIONS = [
  ["teacher", "Professor"],
  ["instructor", "Instrutor"],
  ["assistant", "Auxiliar"],
  ["receptionist", "Recepção"],
  ["finance", "Financeiro"],
  ["admin", "Administrador"],
  ["manager", "Gerente"],
  ["other", "Outro"],
] as const;
export const roleLabel = (r?: string | null) => ROLE_OPTIONS.find(([k]) => k === r)?.[1] ?? "Colaborador";

export const PAYMENT_TYPES = [
  ["fixed", "Salário fixo"],
  ["hourly", "Hora/aula"],
  ["per_class", "Por aula"],
  ["percentage", "Percentual"],
  ["commission", "Comissão"],
  ["contractor", "Prestador de serviço"],
  ["mei", "MEI"],
  ["autonomous", "Autônomo"],
  ["other", "Outro"],
] as const;
export const paymentTypeLabel = (t?: string | null) => PAYMENT_TYPES.find(([k]) => k === t)?.[1] ?? "—";

export const PAYMENT_TYPE_HINT: Record<string, string> = {
  fixed: "Valor fixo por mês.",
  hourly: "Valor por hora de aula dada (conta as aulas da agenda).",
  per_class: "Valor por aula dada (conta as aulas da agenda).",
  percentage: "Percentual sobre receita: entra como lançamento de comissão.",
  commission: "Comissões por matrícula, renovação e venda: entram como lançamento de comissão.",
  contractor: "Prestador (PJ/RPA): informe o CPF/CNPJ e os valores contratados.",
  mei: "MEI: informe o CNPJ e os valores contratados.",
  autonomous: "Autônomo: informe o CPF e os valores acordados.",
  other: "Preencha os campos que se aplicam.",
};

/** Campos que cada tipo de pagamento usa (os demais ficam escondidos e não entram no cálculo). */
export function payrollFields(type: string) {
  const open = ["contractor", "mei", "autonomous", "other"].includes(type);
  return {
    base_salary: type === "fixed" || open,
    hourly_rate: type === "hourly" || open,
    per_class_rate: type === "per_class" || open,
    commission_percent: ["percentage", "commission", "other"].includes(type),
    commissions: ["percentage", "commission", "other"].includes(type),
    tax_id_required: ["contractor", "mei", "autonomous"].includes(type),
  };
}

export const PAYMENT_KINDS = [
  ["salary", "Salário"],
  ["advance", "Adiantamento"],
  ["bonus", "Bônus"],
  ["commission", "Comissão"],
  ["overtime", "Hora extra"],
  ["reimbursement", "Reembolso"],
  ["discount", "Desconto"],
  ["other", "Outro"],
] as const;
/** Tipos lançados só pela folha (documento próprio): não aparecem no formulário de lançamento. */
const DOC_PAYMENT_KINDS: Record<string, string> = { vacation: "Férias", thirteenth: "13º salário", termination: "Rescisão" };
export const paymentKindLabel = (k?: string | null) =>
  PAYMENT_KINDS.find(([x]) => x === k)?.[1] ?? (k ? DOC_PAYMENT_KINDS[k] : undefined) ?? k ?? "—";

export const METHOD_LABEL: Record<string, string> = {
  pix: "PIX", transfer: "Transferência", cash: "Dinheiro", card: "Cartão", other: "Outro",
};

export const PIX_KEY_TYPES: Record<string, string> = {
  cpf: "CPF", cnpj: "CNPJ", email: "E-mail", phone: "Telefone", random: "Chave aleatória",
};

export const DOC_KINDS = [
  ["contract", "Contrato"],
  ["rg", "RG"],
  ["cpf", "CPF"],
  ["proof", "Comprovante"],
  ["certificate", "Certificado"],
  ["course", "Curso"],
  ["diploma", "Diploma"],
  ["other", "Outro"],
] as const;
export const docKindLabel = (k?: string | null) => DOC_KINDS.find(([x]) => x === k)?.[1] ?? k ?? "Documento";

export const HISTORY_LABEL: Record<string, string> = {
  profile_change: "Cadastro", salary_change: "Remuneração", payment: "Pagamento", log: "Acesso",
};

export const STATUS_OPTIONS = Object.entries(TEAM_STATUS_LABEL) as Array<[string, string]>;
export const statusLabel = (s?: string | null) => TEAM_STATUS_LABEL[s ?? "active"] ?? s ?? "—";
export const STATUS_TONE: Record<string, { cls: string; dot: string }> = {
  active: { cls: "border-emerald-200 bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
  inactive: { cls: "border-neutral-200 bg-neutral-50 text-neutral-600", dot: "bg-neutral-400" },
  leave: { cls: "border-amber-200 bg-amber-50 text-amber-800", dot: "bg-amber-500" },
  vacation: { cls: "border-sky-200 bg-sky-50 text-sky-700", dot: "bg-sky-500" },
  terminated: { cls: "border-red-200 bg-red-50 text-red-700", dot: "bg-red-500" },
};

export const GENDER_LABEL: Record<string, string> = {
  masculino: "Masculino", feminino: "Feminino", outro: "Outro", prefiro_nao_informar: "Prefiro não informar",
};
export const MARITAL_LABEL: Record<string, string> = {
  solteiro: "Solteiro(a)", casado: "Casado(a)", uniao_estavel: "União estável", divorciado: "Divorciado(a)", viuvo: "Viúvo(a)",
};
export const EDUCATION_OPTIONS = [
  "Ensino Fundamental", "Ensino Médio", "Ensino Técnico", "Ensino Superior incompleto", "Ensino Superior",
  "Pós-graduação", "Mestrado", "Doutorado",
];
export const UF = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

export const brl = (n: number | string | null | undefined) =>
  Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** "2026-12-01" → "dezembro de 2026" (meio-dia local: AAAA-MM-DD puro vira o dia anterior no Brasil). */
export function monthLabel(ref?: string | null) {
  if (!ref) return "—";
  return new Date(`${String(ref).slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}

/** Data escolhida (AAAA-MM-DD) → meio-dia no Brasil, para não virar o dia anterior. */
export const noonBR = (d: string) => new Date(`${d}T12:00:00-03:00`).toISOString();

/** wa.me exige DDI: números brasileiros (10/11 dígitos) ganham o 55. */
export function whatsAppUrl(phone?: string | null) {
  const d = String(phone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.length < 10) return null;
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}`;
}

/** "3 meses", "1 ano e 2 meses"… a partir de dias corridos. */
export function durationLabel(days: number) {
  if (days < 1) return "Hoje";
  if (days < 31) return `${days} ${days === 1 ? "dia" : "dias"}`;
  const months = Math.floor(days / 30.4375);
  if (months < 12) return `${months} ${months === 1 ? "mês" : "meses"}`;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return `${y} ${y === 1 ? "ano" : "anos"}${m ? ` e ${m} ${m === 1 ? "mês" : "meses"}` : ""}`;
}

/** Modalidades do cadastro (texto livre antigo ou id do catálogo) sem repetição. */
export function memberModalities(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.map((x) => String(x ?? "").trim()).filter(Boolean) : [];
}

/** Resumo do que o colaborador recebe, conforme o tipo de pagamento. */
export function payrollSummary(cfg: any): string | null {
  if (!cfg?.payment_type) return null;
  const f = payrollFields(cfg.payment_type);
  const parts: string[] = [];
  if (f.base_salary && Number(cfg.base_salary) > 0) parts.push(`${brl(cfg.base_salary)}/mês`);
  if (f.hourly_rate && Number(cfg.hourly_rate) > 0) parts.push(`${brl(cfg.hourly_rate)}/hora`);
  if (f.per_class_rate && Number(cfg.per_class_rate) > 0) parts.push(`${brl(cfg.per_class_rate)}/aula`);
  if (f.commission_percent && Number(cfg.commission_percent) > 0) parts.push(`${String(cfg.commission_percent).replace(".", ",")}%`);
  return parts.length ? parts.join(" + ") : null;
}
