// Planos de assinatura do AMT Dojo Manager — fonte única (site, assinatura,
// bloqueio de módulos e cobrança). Funções puras: rodam no cliente e no servidor.
//
// Contas criadas antes dos planos ficam em `legacy`: tudo liberado, mesmo valor
// e mesma cobrança de antes. Contas novas escolhem o plano em /dojo/planos,
// testam esse plano por 14 dias e podem trocar ao assinar.
//
// Tabela de preços (dez/2026, decisão do dono): Início, Essencial (agora com o
// WhatsApp da academia), Profissional e Premium com 2 unidades e unidade extra
// paga, mensal ou anual (2 meses grátis). Vale só para clientes NOVOS: cada
// assinatura guarda a tabela em `dojo_subscriptions.price_table` ("2026-11" =
// quem já assinava, continua pagando o mesmo, inclusive ao trocar de plano).
// Todo valor cobrado sai de `planChargeAmount`; não calcule preço em outro lugar.
//
// Os limites (alunos ativos, unidades, usuários do sistema) são garantidos no
// banco por `dojo_plan_limit()` (migration `dojo_planos_saas` no amtfightwear):
// manter os números daqui iguais aos de lá.

export type SaasPlanCode = "inicio" | "essencial" | "profissional" | "premium";
export type BillingPeriod = "monthly" | "annual";
/**
 * Tabela de preços da assinatura: "2026-11" = clientes anteriores à tabela de dez/2026 (preço antigo mantido).
 * "teste" = todo plano a R$ 2 por mês, só para a AMT testar a cobrança de verdade numa conta dela (posta e tirada
 * pela AMT direto no banco; nunca aparece para cliente).
 */
export type PriceTable = "2026-11" | "2026-12" | "teste";
export const CURRENT_PRICE_TABLE: PriceTable = "2026-12";
/** No anual paga-se 10 meses: 2 meses grátis. */
export const ANNUAL_PAID_MONTHS = 10;
export type PlanCode = SaasPlanCode | "legacy";

/** Recursos que nem todo plano libera. O que não está aqui vale para todos. */
export type PlanFeature =
  | "evaluations"
  | "certificates"
  | "lesson_plans"
  | "videos"
  | "ranking"
  | "competitions"
  | "contracts"
  | "team"
  | "whatsapp"
  | "units"
  | "corporate_benefits";

export type PlanLimits = {
  /** Alunos com status "active". `null` = ilimitado. */
  students: number | null;
  /** Unidades ativas. */
  units: number | null;
  /** Logins de equipe ativos (Usuários do Sistema). */
  systemUsers: number | null;
};

export type SaasPlan = {
  code: SaasPlanCode;
  name: string;
  price: number;
  tagline: string;
  features: PlanFeature[];
  limits: PlanLimits;
  /** Unidades incluídas no preço; cada unidade ativa além delas soma `extraUnitPrice` por mês. */
  includedUnits?: number;
  extraUnitPrice?: number;
  /** Itens de vitrine (site e tela de assinatura). */
  highlights: string[];
};

const PRO_FEATURES: PlanFeature[] = [
  "evaluations",
  "certificates",
  "lesson_plans",
  "videos",
  "ranking",
  "competitions",
  "contracts",
  "team",
  "whatsapp",
];

export const SAAS_PLANS: Record<SaasPlanCode, SaasPlan> = {
  inicio: {
    code: "inicio",
    name: "Início",
    price: 69.9,
    tagline: "Para a academia que está começando",
    features: [],
    limits: { students: 40, units: 1, systemUsers: 1 },
    highlights: [
      "Até 40 alunos ativos",
      "Alunos, matrículas e planos de mensalidade",
      "Agenda, turmas e check-in",
      "Financeiro completo e AMT Pay",
      "Modalidades, faixas e graduações",
      "App do Aluno com push e carteirinha",
      "1 unidade · 1 usuário do sistema",
    ],
  },
  essencial: {
    code: "essencial",
    name: "Essencial",
    price: 99.9,
    tagline: "O dia a dia da academia organizado",
    features: ["whatsapp"],
    limits: { students: 100, units: 1, systemUsers: 2 },
    highlights: [
      "Até 100 alunos ativos",
      "Tudo do Início",
      "WhatsApp da academia: lembrete de vencimento e cobrança",
      "Quadro de avisos e vendas avulsas",
      "AMT Store integrada",
      "1 unidade · 2 usuários do sistema",
    ],
  },
  profissional: {
    code: "profissional",
    name: "Profissional",
    price: 159.9,
    tagline: "Ensino, equipe e competição",
    features: PRO_FEATURES,
    limits: { students: 300, units: 1, systemUsers: 5 },
    highlights: [
      "Tudo do Essencial",
      "Até 300 alunos ativos",
      "Avaliações e certificados",
      "Planos de aula e biblioteca de vídeos",
      "Ranking e competições",
      "Central de contratos",
      "Equipe: folha e escalas",
      "1 unidade · 5 usuários do sistema",
    ],
  },
  premium: {
    code: "premium",
    name: "Premium",
    price: 269.9,
    tagline: "Para redes e academias em expansão",
    features: [...PRO_FEATURES, "units", "corporate_benefits"],
    limits: { students: null, units: null, systemUsers: null },
    includedUnits: 2,
    extraUnitPrice: 49.9,
    highlights: [
      "Tudo do Profissional",
      "Alunos ilimitados",
      "2 unidades incluídas · R$ 49,90/mês por unidade extra",
      "Filiais e rede de afiliados",
      "Benefícios corporativos (Gympass, TotalPass)",
      "Chatbot da academia no WhatsApp incluso",
      "Usuários do sistema ilimitados",
    ],
  },
};

/** Códigos dos planos, na ordem de vitrine (também para os validadores: z.enum(SAAS_PLAN_CODES)). */
export const SAAS_PLAN_CODES = ["inicio", "essencial", "profissional", "premium"] as const;
export const SAAS_PLAN_ORDER: SaasPlanCode[] = [...SAAS_PLAN_CODES];

export function isSaasPlanCode(v: unknown): v is SaasPlanCode {
  return v === "inicio" || v === "essencial" || v === "profissional" || v === "premium";
}

export function isBillingPeriod(v: unknown): v is BillingPeriod {
  return v === "monthly" || v === "annual";
}

/**
 * Preços da tabela anterior (clientes que já assinavam antes de dez/2026): mesmo valor de antes, sem unidade extra.
 * O Início não existia: quem vier dela para o Início paga o preço atual dele (que é menor).
 */
const PRICES_2026_11: Partial<Record<SaasPlanCode, number>> = {
  essencial: 99.9,
  profissional: 159.9,
  premium: 229.9,
};

/** Valor mensal de qualquer plano na tabela "teste". */
export const TEST_TABLE_PRICE = 2;

export function normalizePriceTable(v: unknown): PriceTable {
  return v === "2026-11" || v === "teste" ? v : CURRENT_PRICE_TABLE;
}

const cents = (v: number) => Math.round(v * 100) / 100;

/** Unidades ativas cobradas à parte (só a tabela atual tem unidade extra). */
export function extraUnits(code: SaasPlanCode, table: PriceTable, activeUnits: number): number {
  const included = SAAS_PLANS[code].includedUnits;
  if (table !== CURRENT_PRICE_TABLE || included === undefined) return 0;
  return Math.max(0, Math.floor(activeUnits) - included);
}

/** Valor mensal do plano para a tabela da assinatura, com as unidades extras. */
export function planMonthlyPrice(code: SaasPlanCode, table: PriceTable = CURRENT_PRICE_TABLE, activeUnits = 0): number {
  if (table === "teste") return TEST_TABLE_PRICE;
  const base = table === "2026-11" ? (PRICES_2026_11[code] ?? SAAS_PLANS[code].price) : SAAS_PLANS[code].price;
  return cents(base + extraUnits(code, table, activeUnits) * (SAAS_PLANS[code].extraUnitPrice ?? 0));
}

/** Valor de UMA cobrança: o mês, ou o ano com 2 meses grátis. Fonte única do que a AMT cobra do dono. */
export function planChargeAmount(input: {
  planCode: SaasPlanCode;
  priceTable?: PriceTable | string | null;
  billingPeriod?: BillingPeriod | string | null;
  activeUnits?: number;
}): number {
  const monthly = planMonthlyPrice(input.planCode, normalizePriceTable(input.priceTable), input.activeUnits ?? 0);
  return input.billingPeriod === "annual" ? cents(monthly * ANNUAL_PAID_MONTHS) : monthly;
}

/** Preço anual de vitrine (sem unidades extras). */
export function annualPrice(code: SaasPlanCode): number {
  return planChargeAmount({ planCode: code, billingPeriod: "annual" });
}

/** Meses que uma cobrança paga cobre. */
export function periodMonths(period: BillingPeriod | string | null | undefined): number {
  return period === "annual" ? 12 : 1;
}

/** Nome exibido do recurso (tela de upgrade). */
export const PLAN_FEATURE_LABELS: Record<PlanFeature, string> = {
  evaluations: "Avaliações",
  certificates: "Certificados",
  lesson_plans: "Planos de Aula",
  videos: "Vídeos",
  ranking: "Ranking",
  competitions: "Competições",
  contracts: "Central de Contratos",
  team: "Equipe",
  whatsapp: "WhatsApp",
  units: "Unidades e Filiais",
  corporate_benefits: "Benefícios Corporativos",
};

/** Rotas do painel protegidas por cada recurso (prefixo). */
const FEATURE_ROUTES: Record<PlanFeature, string[]> = {
  evaluations: ["/dojo/app/evaluations"],
  certificates: ["/dojo/app/certificates"],
  lesson_plans: ["/dojo/app/lesson-plans"],
  videos: ["/dojo/app/videos"],
  ranking: ["/dojo/app/ranking"],
  competitions: ["/dojo/app/competitions"],
  contracts: ["/dojo/app/contracts", "/dojo/app/contract-templates"],
  team: ["/dojo/app/team"],
  whatsapp: ["/dojo/app/whatsapp"],
  units: ["/dojo/app/units"],
  corporate_benefits: ["/dojo/app/corporate-benefits"],
};

export function featureForPath(pathname: string): PlanFeature | null {
  for (const [feature, routes] of Object.entries(FEATURE_ROUTES) as [PlanFeature, string[]][]) {
    for (const r of routes) {
      if (pathname === r || pathname.startsWith(r + "/") || pathname.startsWith(r + "?"))
        return feature;
    }
  }
  return null;
}

/**
 * Plano que vale agora para os recursos:
 * - `legacy` (contas anteriores aos planos) → tudo liberado;
 * - conta nova (em teste ou paga) → o plano escolhido;
 * - sem assinatura ainda (antes do cadastro criar a linha) → Premium.
 * Bloqueio por falta de pagamento é outro controle (TrialExpiredOverlay).
 */
export function effectivePlanCode(
  sub: { plan_code?: string | null; status?: string | null } | null | undefined,
): PlanCode {
  if (!sub) return "premium";
  const code = sub.plan_code ?? "legacy";
  if (code === "legacy") return "legacy";
  return isSaasPlanCode(code) ? code : "legacy";
}

/** Linha da comparação detalhada (/dojo/planos). */
export type ComparisonRow = {
  label: string;
  hint?: string;
  /** Recurso que define em quais planos aparece; sem ele = todos os planos. */
  feature?: PlanFeature;
  /** Valor por plano (limites); substitui o ✓/✗. */
  values?: Record<SaasPlanCode, string>;
};

const limitText = (v: number | null) => (v === null ? "Ilimitados" : `Até ${v}`);

export const PLAN_COMPARISON: { group: string; rows: ComparisonRow[] }[] = [
  {
    group: "Limites",
    rows: [
      {
        label: "Alunos ativos",
        values: {
          inicio: limitText(SAAS_PLANS.inicio.limits.students),
          essencial: limitText(SAAS_PLANS.essencial.limits.students),
          profissional: limitText(SAAS_PLANS.profissional.limits.students),
          premium: "Ilimitados",
        },
      },
      {
        label: "Unidades",
        hint: "No Premium, 2 incluídas e R$ 49,90/mês por unidade extra",
        values: { inicio: "1", essencial: "1", profissional: "1", premium: "2 + extras" },
      },
      {
        label: "Usuários do sistema",
        hint: "Logins da equipe com permissões por módulo",
        values: {
          inicio: String(SAAS_PLANS.inicio.limits.systemUsers),
          essencial: String(SAAS_PLANS.essencial.limits.systemUsers),
          profissional: String(SAAS_PLANS.profissional.limits.systemUsers),
          premium: "Ilimitados",
        },
      },
    ],
  },
  {
    group: "Gestão do dia a dia",
    rows: [
      { label: "Alunos e matrículas", hint: "Ficha completa, anamnese, importação por planilha" },
      { label: "Agenda e turmas", hint: "Horários, espaços, professores e ocupação" },
      { label: "Check-in", hint: "QR Code, PIN e quiosque em tela cheia" },
      { label: "Quadro de avisos", hint: "Comunicados no App do Aluno" },
      { label: "Modalidades, faixas e graus", hint: "Belt Studio com ilustrações por modalidade" },
      { label: "Graduações", hint: "Cerimônias, critérios e histórico" },
    ],
  },
  {
    group: "Financeiro",
    rows: [
      { label: "Planos de mensalidade e matrículas" },
      { label: "Financeiro completo", hint: "Contas a receber e a pagar, fluxo de caixa, relatórios" },
      { label: "AMT Pay", hint: "PIX, cartão e boleto com 2% por transação" },
      { label: "Vendas avulsas", hint: "Produtos, taxas e serviços" },
      { label: "AMT Store integrada", hint: "Faixas, kimonos e patches com preço de atacado" },
    ],
  },
  {
    group: "App do Aluno",
    rows: [
      { label: "App do Aluno (PWA)", hint: "Carteirinha digital, faturas e agenda" },
      { label: "Notificações push" },
      { label: "WhatsApp da academia", hint: "Lembretes e avisos pelo número da academia", feature: "whatsapp" },
      {
        label: "Chatbot no WhatsApp",
        hint: "Robô que atende com mensalidade e PIX, horários, graduação e planos, sem IA",
        values: { inicio: "—", essencial: "R$ 49,90/mês", profissional: "R$ 49,90/mês", premium: "Incluso" },
      },
    ],
  },
  {
    group: "Ensino e competição",
    rows: [
      { label: "Avaliações", hint: "Provas teóricas e práticas por fundamento", feature: "evaluations" },
      { label: "Certificados", hint: "Editor de modelos e PDF A4", feature: "certificates" },
      { label: "Planos de aula", hint: "Biblioteca e banco de técnicas", feature: "lesson_plans" },
      { label: "Vídeos", hint: "Biblioteca de conteúdos por categoria", feature: "videos" },
      { label: "Ranking", hint: "Classificação por check-ins", feature: "ranking" },
      { label: "Competições", hint: "Calendário, atletas, medalhas e finanças", feature: "competitions" },
    ],
  },
  {
    group: "Equipe e jurídico",
    rows: [
      { label: "Central de contratos", hint: "Modelos, emissão e histórico", feature: "contracts" },
      { label: "Equipe", hint: "Colaboradores, folha e escalas", feature: "team" },
    ],
  },
  {
    group: "Rede",
    rows: [
      { label: "Unidades e filiais", hint: "Rede de afiliados com visão consolidada", feature: "units" },
      { label: "Benefícios corporativos", hint: "Gympass, TotalPass e parceiros", feature: "corporate_benefits" },
    ],
  },
];

export function planHasFeature(plan: PlanCode, feature: PlanFeature): boolean {
  if (plan === "legacy") return true;
  return SAAS_PLANS[plan].features.includes(feature);
}

export function planLimits(plan: PlanCode): PlanLimits {
  if (plan === "legacy") return { students: null, units: null, systemUsers: null };
  return SAAS_PLANS[plan].limits;
}

/** Plano mais barato que libera o recurso. */
export function minPlanForFeature(feature: PlanFeature): SaasPlan {
  const code = SAAS_PLAN_ORDER.find((c) => SAAS_PLANS[c].features.includes(feature)) ?? "premium";
  return SAAS_PLANS[code];
}

export function formatBRL(v: number): string {
  return v.toFixed(2).replace(".", ",");
}
