import {
  addMonths,
  counts,
  periodOf,
  previousPeriod,
  statement,
  type Payment,
  type Payout,
  type PayoutItem,
  type Referral,
} from "../../../../supabase/functions/amt-partners/commission.ts";
import { partnerAdmin, type PartnerRow } from "./session.server";
import { partnerLink, referralStage, type ReferralStage } from "./shared";

/**
 * Dados da área do parceiro. As contas da comissão saem só de amt-partners/commission.ts (a mesma função do extrato
 * do Control Center e do registro do repasse): aqui só se buscam as linhas do parceiro da sessão.
 */

const PAYMENT_COLS = "id, owner_id, kind, status, method, amount, paid_amount, paid_at";

type Row = Record<string, unknown>;

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function toPayment(p: Row): Payment {
  return {
    id: String(p.id),
    owner_id: String(p.owner_id),
    kind: (p.kind as string | null) ?? null,
    status: String(p.status),
    method: (p.method as string | null) ?? null,
    amount: Number(p.amount),
    paid_amount: num(p.paid_amount),
    paid_at: (p.paid_at as string | null) ?? null,
  };
}

export type PortalReferral = {
  id: string;
  academy: string;
  city: string | null;
  state: string | null;
  created_at: string;
  stage: ReferralStage;
  trial_ends_at: string | null;
  first_paid_at: string | null;
  /** Fim da janela da comissão (1º pagamento + meses), ou null antes do 1º pagamento. */
  window_ends_at: string | null;
};

export type PortalLine = {
  payment_id: string;
  academy: string;
  paid_at: string | null;
  base: number;
  commission: number;
  reversal: boolean;
};

export type PortalPayout = {
  id: string;
  period: string;
  amount: number;
  paid_at: string;
  note: string | null;
  items: Array<PayoutItem & { academy: string }>;
};

export type PortalData = {
  partner: {
    id: string;
    code: string | null;
    name: string;
    email: string | null;
    city: string | null;
    state: string | null;
    profile: string | null;
    pix_key: string | null;
    document: string | null;
    status: string;
    commission_rate: number;
    commission_months: number;
    approved_at: string | null;
    link: string | null;
  };
  referrals: PortalReferral[];
  payouts: PortalPayout[];
  current: { period: string; lines: PortalLine[]; total: number };
  previous: { period: string; lines: PortalLine[]; total: number; paid: boolean };
  totals: {
    referrals: number;
    paying: number;
    trial: number;
    paid_total: number;
  };
};

async function loadRows(affiliateId: string) {
  const db = await partnerAdmin();
  const [refs, payouts] = await Promise.all([
    db
      .from("dojo_amt_partner_referrals")
      .select("id, referred_owner_id, status, created_at")
      .eq("affiliate_id", affiliateId)
      .order("created_at", { ascending: false }),
    db
      .from("dojo_amt_partner_payouts")
      .select("id, period, amount, items, note, paid_at")
      .eq("affiliate_id", affiliateId)
      .order("period", { ascending: false }),
  ]);
  if (refs.error || payouts.error) throw new Error("Não foi possível carregar seus dados agora.");
  const refRows = (refs.data ?? []) as Row[];
  const owners = [...new Set(refRows.map((r) => String(r.referred_owner_id)))];
  let payments: Row[] = [];
  let academies: Row[] = [];
  let subs: Row[] = [];
  if (owners.length) {
    const [p, a, s] = await Promise.all([
      db.from("dojo_subscription_payments").select(PAYMENT_COLS).in("owner_id", owners),
      db
        .from("dojo_academy_profile")
        .select("owner_id, trade_name, city, state")
        .in("owner_id", owners),
      db
        .from("dojo_subscriptions")
        .select("owner_id, status, trial_ends_at")
        .in("owner_id", owners),
    ]);
    if (p.error) throw new Error("Não foi possível carregar seus dados agora.");
    payments = (p.data ?? []) as Row[];
    academies = (a.data ?? []) as Row[];
    subs = (s.data ?? []) as Row[];
  }
  return { refRows, payoutRows: (payouts.data ?? []) as Row[], payments, academies, subs };
}

export async function loadPortal(partner: PartnerRow): Promise<PortalData> {
  const rows = await loadRows(partner.id);
  const terms = { rate: partner.commission_rate, months: partner.commission_months };
  const referrals: Referral[] = rows.refRows.map((r) => ({
    owner_id: String(r.referred_owner_id),
    created_at: String(r.created_at),
    status: (r.status as string | null) ?? null,
  }));
  const payments = rows.payments.map(toPayment);
  const payouts: Payout[] = rows.payoutRows.map((p) => ({
    period: String(p.period),
    items: Array.isArray(p.items) ? (p.items as PayoutItem[]) : [],
  }));

  const academyOf = new Map(rows.academies.map((a) => [String(a.owner_id), a]));
  const subOf = new Map(rows.subs.map((s) => [String(s.owner_id), s]));
  const nameOf = (owner: string) =>
    (academyOf.get(owner)?.trade_name as string | undefined) || "Academia sem nome";

  // 1º pagamento que conta, por academia (a mesma regra `counts` da comissão).
  const firstPaid = new Map<string, string>();
  for (const p of payments) {
    if (!counts(p) || !p.paid_at) continue;
    const cur = firstPaid.get(p.owner_id);
    if (!cur || p.paid_at < cur) firstPaid.set(p.owner_id, p.paid_at);
  }

  const portalReferrals: PortalReferral[] = rows.refRows.map((r) => {
    const owner = String(r.referred_owner_id);
    const sub = subOf.get(owner);
    const first = firstPaid.get(owner) ?? null;
    return {
      id: String(r.id),
      academy: nameOf(owner),
      city: (academyOf.get(owner)?.city as string | null) ?? null,
      state: (academyOf.get(owner)?.state as string | null) ?? null,
      created_at: String(r.created_at),
      stage: referralStage(sub?.status as string | undefined, r.status as string | null),
      trial_ends_at: (sub?.trial_ends_at as string | null) ?? null,
      first_paid_at: first,
      window_ends_at: first ? addMonths(first, terms.months) : null,
    };
  });

  const withNames = (lines: ReturnType<typeof statement>["lines"]): PortalLine[] =>
    lines.map((l) => ({
      payment_id: l.payment_id,
      academy: nameOf(l.owner_id),
      paid_at: l.paid_at,
      base: l.base,
      commission: l.commission,
      reversal: l.reversal,
    }));

  const now = new Date().toISOString();
  const currentPeriod = periodOf(now);
  const prevPeriod = previousPeriod(now);
  const cur = statement(currentPeriod, referrals, payments, payouts, terms);
  const prev = statement(prevPeriod, referrals, payments, payouts, terms);

  const portalPayouts: PortalPayout[] = rows.payoutRows.map((p) => ({
    id: String(p.id),
    period: String(p.period),
    amount: Number(p.amount),
    paid_at: String(p.paid_at),
    note: (p.note as string | null) ?? null,
    items: (Array.isArray(p.items) ? (p.items as PayoutItem[]) : []).map((it) => ({
      ...it,
      academy: nameOf(it.owner_id),
    })),
  }));
  const paidPrev = portalPayouts.find((p) => p.period === prevPeriod);

  return {
    partner: {
      id: partner.id,
      code: partner.code,
      name: partner.name,
      email: partner.email,
      city: partner.city,
      state: partner.state,
      profile: partner.profile,
      pix_key: partner.pix_key,
      document: partner.document,
      status: partner.status,
      commission_rate: partner.commission_rate,
      commission_months: partner.commission_months,
      approved_at: partner.approved_at,
      link: partnerLink(partner.code),
    },
    referrals: portalReferrals,
    payouts: portalPayouts,
    current: { period: currentPeriod, lines: withNames(cur.lines), total: cur.total },
    // Mês fechado já pago: mostra o que foi repassado (o extrato do mês ignora o próprio repasse).
    previous: paidPrev
      ? {
          period: prevPeriod,
          lines: paidPrev.items.map((it) => ({
            payment_id: it.payment_id,
            academy: it.academy,
            paid_at: payments.find((p) => p.id === it.payment_id)?.paid_at ?? null,
            base: it.base,
            commission: it.commission,
            reversal: it.commission < 0,
          })),
          total: paidPrev.amount,
          paid: true,
        }
      : { period: prevPeriod, lines: withNames(prev.lines), total: prev.total, paid: false },
    totals: {
      referrals: portalReferrals.filter((r) => r.stage !== "encerrada").length,
      paying: portalReferrals.filter((r) => r.stage === "assinante").length,
      trial: portalReferrals.filter((r) => r.stage === "teste").length,
      paid_total: portalPayouts.reduce((s, p) => s + p.amount, 0),
    },
  };
}

export type PortalMaterial = {
  id: string;
  title: string;
  description: string | null;
  kind: "arquivo" | "link" | "texto";
  file_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  url: string | null;
  body: string | null;
};

/** Material que a AMT subiu no Control Center (só os ativos). Arquivo sai por link assinado de 1 hora. */
export async function loadMaterials(): Promise<PortalMaterial[]> {
  const db = await partnerAdmin();
  const { data, error } = await db
    .from("dojo_amt_partner_materials")
    .select(
      "id, title, description, kind, storage_path, file_name, mime_type, size_bytes, url, body",
    )
    .eq("active", true)
    .order("sort", { ascending: true })
    .order("created_at", { ascending: false });
  if (error) throw new Error("Não foi possível carregar o material agora.");
  const rows = (data ?? []) as Row[];
  const paths = rows
    .filter((r) => r.kind === "arquivo" && r.storage_path)
    .map((r) => String(r.storage_path));
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data: urls } = await db.storage
      .from("dojo-partner-materials")
      .createSignedUrls(paths, 60 * 60, { download: true });
    for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl);
  }
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    description: (r.description as string | null) ?? null,
    kind: r.kind as PortalMaterial["kind"],
    file_name: (r.file_name as string | null) ?? null,
    mime_type: (r.mime_type as string | null) ?? null,
    size_bytes: num(r.size_bytes),
    url:
      r.kind === "arquivo"
        ? (signed.get(String(r.storage_path)) ?? null)
        : ((r.url as string | null) ?? null),
    body: (r.body as string | null) ?? null,
  }));
}
