import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { adminClient, assertControlCenterAdmin, corsHeaders, errorResponse, HttpError, json, withCors } from "../_shared/control-center.ts";
import { periodOf, previousPeriod, statement, type Payment, type Payout, type Referral } from "./commission.ts";
import { sendWelcome, type WelcomeResult } from "./welcome.ts";
import { deleteMaterial, listMaterials, materialUploadUrl, saveMaterial } from "./materials.ts";

// Parceiros AMT (fase 1, 31/12/2026) para o Control Center da AMT (amtsistemas.com.br/admin › Parceiros).
//
// Parceiro indica o AMT Dojo Manager com o link do Indique e ganhe (amtdojomanager.com.br/?indicacao=CODIGO). Entra
// cadastrado aqui pela AMT (já ativo) ou pedindo na página /dojo/parceiros (pendente até a AMT aprovar; o código nasce
// na aprovação). A academia que chega pelo link ganha 30 dias de teste (banco). A comissão (25% por 12 meses, regras em
// ./commission.ts) é calculada aqui e paga por Pix manual da AMT, registrado em dojo_amt_partner_payouts.
//
// POST { action: "counters" }                         -> { pending }
// POST { action: "list" }                             -> { affiliates, period }
// POST { action: "get", id, period? }                 -> { affiliate, referrals, payouts, statement }
// POST { action: "save", id?, ...campos }             -> { affiliate, whatsapp } (sem id = cadastro pela AMT, já ativo)
// POST { action: "welcome", id }                      -> { whatsapp }    (reenvia as boas-vindas)
//
// Boas-vindas (welcome.ts): saem sozinhas pelo WhatsApp do suporte na 1ª aprovação (approved_at vazio -> ativo) e no
// cadastro pela AMT; `whatsapp` diz se saiu ({ sent, error? }) ou é null quando não era hora de mandar.
// POST { action: "pay", id, period, note? }           -> { payout }      (o valor é recalculado aqui)
// POST { action: "unpay", id, period }                -> { ok }
//
// Material de divulgação (fase 2, materials.ts; aparece em amtdojomanager.com.br/parceiro › Material):
// POST { action: "materials" }                        -> { materials }   (arquivos com file_url assinado de 1 hora)
// POST { action: "material_upload_url", file_name, mime_type, size_bytes } -> { path, token, signedUrl }
// POST { action: "material_save", id?, title, description?, kind, storage_path?|url?|body?, active, sort } -> { material }
// POST { action: "material_delete", id }              -> { ok }
//
// Deploy: npx supabase functions deploy amt-partners --project-ref gudjmkiyprgwgxmzbgji --use-api --no-verify-jwt

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PERIOD_RE = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
const CODE_RE = /^[A-Z0-9]{6,12}$/;
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const PROFILES = ["professor", "contador", "federacao", "loja", "influenciador", "outro"];
const STATUSES = ["pendente", "ativo", "pausado", "recusado"];
const AFFILIATE_COLS =
  "id, code, name, whatsapp, email, city, state, profile, pitch, pix_key, document, status, source, commission_rate, commission_months, admin_notes, created_at, approved_at, updated_at";
const PAYMENT_COLS = "id, owner_id, kind, status, method, amount, paid_amount, paid_at, due_date";

type Row = Record<string, any>;

function requireId(body: Row): string {
  const id = String(body.id ?? "");
  if (!UUID_RE.test(id)) throw new HttpError(400, "Parceiro inválido.");
  return id;
}

function requirePeriod(body: Row, fallback?: string): string {
  const period = String(body.period ?? fallback ?? "");
  if (!PERIOD_RE.test(period)) throw new HttpError(400, "Mês inválido (AAAA-MM).");
  return period;
}

const terms = (a: Row) => ({ rate: Number(a.commission_rate), months: Number(a.commission_months) });
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function toPayment(p: Row): Payment {
  return {
    id: p.id,
    owner_id: p.owner_id,
    kind: p.kind,
    status: p.status,
    method: p.method,
    amount: Number(p.amount),
    paid_amount: num(p.paid_amount),
    paid_at: p.paid_at,
  };
}

async function loadData(admin: SupabaseClient, affiliateIds: string[] | null) {
  let refQuery = admin.from("dojo_amt_partner_referrals").select("id, affiliate_id, referred_owner_id, code, status, created_at");
  let payoutQuery = admin.from("dojo_amt_partner_payouts").select("id, affiliate_id, period, amount, items, note, paid_by, paid_at");
  if (affiliateIds) {
    refQuery = refQuery.in("affiliate_id", affiliateIds);
    payoutQuery = payoutQuery.in("affiliate_id", affiliateIds);
  }
  const [refs, payouts] = await Promise.all([refQuery, payoutQuery.order("period", { ascending: false })]);
  if (refs.error || payouts.error) throw new Error("dados");
  const owners = [...new Set((refs.data ?? []).map((r: Row) => r.referred_owner_id))];
  const payments = owners.length
    ? await admin.from("dojo_subscription_payments").select(PAYMENT_COLS).in("owner_id", owners)
    : { data: [], error: null };
  if (payments.error) throw new Error("pagamentos");
  return { refs: (refs.data ?? []) as Row[], payouts: (payouts.data ?? []) as Row[], payments: (payments.data ?? []) as Row[] };
}

function affiliateStatement(a: Row, data: Awaited<ReturnType<typeof loadData>>, period: string) {
  const refs: Referral[] = data.refs
    .filter((r) => r.affiliate_id === a.id)
    .map((r) => ({ owner_id: r.referred_owner_id, created_at: r.created_at, status: r.status }));
  const owners = new Set(refs.map((r) => r.owner_id));
  const payments = data.payments.filter((p) => owners.has(p.owner_id)).map(toPayment);
  const payouts: Payout[] = data.payouts
    .filter((p) => p.affiliate_id === a.id)
    .map((p) => ({ period: p.period, items: Array.isArray(p.items) ? p.items : [] }));
  return { refs, payments, payouts, statement: statement(period, refs, payments, payouts, terms(a)) };
}

async function list(admin: SupabaseClient) {
  const { data, error } = await admin.from("dojo_amt_partners").select(AFFILIATE_COLS).order("created_at", { ascending: false });
  if (error) throw new Error(error.code);
  const affiliates = (data ?? []) as Row[];
  const all = await loadData(admin, null);
  const now = new Date().toISOString();
  const period = previousPeriod(now);
  const current = periodOf(now);
  return {
    period,
    affiliates: affiliates.map((a) => {
      const prev = affiliateStatement(a, all, period);
      const cur = affiliateStatement(a, all, current);
      const payingOwners = new Set(prev.payments.filter((p) => p.status === "paga" && (p.paid_amount ?? 0) > 0 && p.method !== "credito").map((p) => p.owner_id));
      const paidPeriods = all.payouts.filter((p) => p.affiliate_id === a.id);
      return {
        ...a,
        referrals: prev.refs.filter((r) => r.status !== "cancelado").length,
        paying: payingOwners.size,
        due_previous: prev.statement.total,
        previous_paid: paidPeriods.some((p) => p.period === period),
        running_current: cur.statement.total,
        paid_total: paidPeriods.reduce((s, p) => s + Number(p.amount), 0),
      };
    }),
  };
}

async function get(admin: SupabaseClient, id: string, period: string) {
  const { data: a, error } = await admin.from("dojo_amt_partners").select(AFFILIATE_COLS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.code);
  if (!a) throw new HttpError(404, "Parceiro não encontrado.");
  const data = await loadData(admin, [id]);
  const st = affiliateStatement(a, data, period);
  const owners = data.refs.map((r) => r.referred_owner_id);
  const [academies, subs] = owners.length
    ? await Promise.all([
        admin.from("dojo_academy_profile").select("owner_id, trade_name, city, state, whatsapp").in("owner_id", owners),
        admin.from("dojo_subscriptions").select("owner_id, status, plan_code, billing_period, trial_ends_at").in("owner_id", owners),
      ])
    : [{ data: [] }, { data: [] }];
  const acad = new Map(((academies as any).data ?? []).map((r: Row) => [r.owner_id, r]));
  const sub = new Map(((subs as any).data ?? []).map((r: Row) => [r.owner_id, r]));
  const firstPaid = new Map<string, string>();
  for (const p of st.payments) {
    if (p.status === "paga" && p.method !== "credito" && (p.paid_amount ?? 0) > 0 && p.paid_at) {
      const cur = firstPaid.get(p.owner_id);
      if (!cur || p.paid_at < cur) firstPaid.set(p.owner_id, p.paid_at);
    }
  }
  const nameOf = (owner: string) => (acad.get(owner) as Row | undefined)?.trade_name || "(academia sem nome)";
  return {
    affiliate: a,
    referrals: data.refs.map((r) => ({
      id: r.id,
      owner_id: r.referred_owner_id,
      status: r.status,
      created_at: r.created_at,
      academy: acad.get(r.referred_owner_id) ?? null,
      subscription: sub.get(r.referred_owner_id) ?? null,
      first_paid_at: firstPaid.get(r.referred_owner_id) ?? null,
    })),
    payouts: data.payouts,
    statement: { ...st.statement, lines: st.statement.lines.map((l) => ({ ...l, academy: nameOf(l.owner_id) })) },
  };
}

function clean(v: unknown, max: number): string | null {
  const s = String(v ?? "").trim().replace(/\s+/g, " ");
  return s ? s.slice(0, max) : null;
}

async function uniqueCode(admin: SupabaseClient): Promise<string> {
  for (let i = 0; i < 20; i++) {
    let code = "";
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    for (const b of bytes) code += ALPHABET[b % ALPHABET.length];
    const [a, r] = await Promise.all([
      admin.from("dojo_amt_partners").select("id").eq("code", code).maybeSingle(),
      admin.from("dojo_referral_codes").select("owner_id").eq("code", code).maybeSingle(),
    ]);
    if (!a.data && !r.data) return code;
  }
  throw new Error("codigo");
}

async function save(admin: SupabaseClient, body: Row) {
  const id = body.id ? requireId(body) : null;
  const patch: Row = {};
  if ("name" in body || !id) {
    const name = clean(body.name, 120);
    if (!name || name.length < 2) throw new HttpError(400, "Informe o nome do parceiro.");
    patch.name = name;
  }
  if ("whatsapp" in body || !id) {
    const w = String(body.whatsapp ?? "").replace(/\D/g, "");
    if (!/^[0-9]{10,13}$/.test(w)) throw new HttpError(400, "WhatsApp inválido (DDD + número).");
    patch.whatsapp = w;
  }
  if ("email" in body) {
    const e = clean(body.email, 160)?.toLowerCase() ?? null;
    if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new HttpError(400, "E-mail inválido.");
    patch.email = e;
  }
  if ("city" in body) patch.city = clean(body.city, 80);
  if ("state" in body) {
    const uf = clean(body.state, 2)?.toUpperCase() ?? null;
    if (uf && !/^[A-Z]{2}$/.test(uf)) throw new HttpError(400, "UF inválida.");
    patch.state = uf;
  }
  if ("profile" in body) {
    if (!PROFILES.includes(String(body.profile))) throw new HttpError(400, "Perfil inválido.");
    patch.profile = body.profile;
  }
  if ("pix_key" in body) patch.pix_key = clean(body.pix_key, 140);
  if ("document" in body) {
    const d = String(body.document ?? "").replace(/\D/g, "");
    if (d && d.length !== 11 && d.length !== 14) throw new HttpError(400, "CPF ou CNPJ inválido.");
    patch.document = d || null;
  }
  if ("admin_notes" in body) patch.admin_notes = clean(body.admin_notes, 2000);
  if ("commission_rate" in body) {
    const r = Number(body.commission_rate);
    if (!(r > 0 && r <= 0.5)) throw new HttpError(400, "Comissão entre 1% e 50%.");
    patch.commission_rate = r;
  }
  if ("commission_months" in body) {
    const m = Number(body.commission_months);
    if (!Number.isInteger(m) || m < 1 || m > 60) throw new HttpError(400, "Meses de comissão entre 1 e 60.");
    patch.commission_months = m;
  }
  if ("code" in body && body.code) {
    const code = String(body.code).trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!CODE_RE.test(code)) throw new HttpError(400, "Código: 6 a 12 letras e números.");
    patch.code = code;
  }
  if ("status" in body || !id) {
    const status = id ? String(body.status) : "ativo";
    if (!STATUSES.includes(status)) throw new HttpError(400, "Situação inválida.");
    patch.status = status;
  }

  let current: Row | null = null;
  if (id) {
    const { data } = await admin.from("dojo_amt_partners").select("code, status, approved_at").eq("id", id).maybeSingle();
    if (!data) throw new HttpError(404, "Parceiro não encontrado.");
    current = data;
  } else {
    const { data: dup } = await admin.from("dojo_amt_partners").select("id, name").eq("whatsapp", patch.whatsapp).neq("status", "recusado").maybeSingle();
    if (dup) throw new HttpError(409, `Esse WhatsApp já é do parceiro ${dup.name}.`);
    patch.source = "amt";
  }
  const status = patch.status ?? current?.status;
  if ((status === "ativo" || status === "pausado") && !(patch.code ?? current?.code)) patch.code = await uniqueCode(admin);

  const query = id
    ? admin.from("dojo_amt_partners").update(patch).eq("id", id).select(AFFILIATE_COLS).single()
    : admin.from("dojo_amt_partners").insert(patch).select(AFFILIATE_COLS).single();
  const { data, error } = await query;
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "Esse código já está em uso (por um parceiro ou uma academia).");
    throw new Error(error.code);
  }
  // 1ª aprovação (ou cadastro pela AMT, que já nasce ativo): boas-vindas com o link no WhatsApp.
  const firstApproval = data.status === "ativo" && (!current || (!current.approved_at && current.status !== "ativo"));
  const whatsapp: WelcomeResult | null = firstApproval ? await sendWelcome(data) : null;
  return { affiliate: data, whatsapp };
}

async function welcome(admin: SupabaseClient, id: string) {
  const { data: a } = await admin.from("dojo_amt_partners").select(AFFILIATE_COLS).eq("id", id).maybeSingle();
  if (!a) throw new HttpError(404, "Parceiro não encontrado.");
  if (a.status !== "ativo") throw new HttpError(400, "Só parceiro ativo recebe as boas-vindas.");
  return { whatsapp: await sendWelcome(a) };
}

async function pay(admin: SupabaseClient, id: string, period: string, note: unknown, userId: string) {
  if (period >= periodOf(new Date().toISOString())) throw new HttpError(400, "Só dá para pagar um mês que já terminou.");
  const { data: a } = await admin.from("dojo_amt_partners").select(AFFILIATE_COLS).eq("id", id).maybeSingle();
  if (!a) throw new HttpError(404, "Parceiro não encontrado.");
  const data = await loadData(admin, [id]);
  if (data.payouts.some((p) => p.period === period)) throw new HttpError(409, "Esse mês já foi pago.");
  const st = affiliateStatement(a, data, period).statement;
  if (st.total <= 0) throw new HttpError(400, "Não há comissão a pagar nesse mês.");
  const items = st.lines.map(({ payment_id, owner_id, base, commission }) => ({ payment_id, owner_id, base, commission }));
  const { data: payout, error } = await admin
    .from("dojo_amt_partner_payouts")
    .insert({ affiliate_id: id, period, amount: st.total, items, note: clean(note, 500), paid_by: userId })
    .select("id, affiliate_id, period, amount, items, note, paid_by, paid_at")
    .single();
  if (error) throw new Error(error.code);
  return { payout };
}

async function unpay(admin: SupabaseClient, id: string, period: string) {
  const { data: later } = await admin.from("dojo_amt_partner_payouts").select("period").eq("affiliate_id", id).gt("period", period).limit(1);
  if (later?.length) throw new HttpError(409, "Desfaça antes os pagamentos dos meses seguintes.");
  const { error } = await admin.from("dojo_amt_partner_payouts").delete().eq("affiliate_id", id).eq("period", period);
  if (error) throw new Error(error.code);
  return { ok: true };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
  try {
    if (req.method !== "POST") throw new HttpError(405, "Use POST.");
    const userId = await assertControlCenterAdmin(req);
    const admin = adminClient();
    const body = (await req.json().catch(() => ({}))) as Row;
    const action = String(body.action ?? "");
    let out: unknown;
    if (action === "counters") {
      const { count, error } = await admin.from("dojo_amt_partners").select("id", { count: "exact", head: true }).eq("status", "pendente");
      if (error) throw new Error(error.code);
      out = { pending: count ?? 0 };
    } else if (action === "list") out = await list(admin);
    else if (action === "get") out = await get(admin, requireId(body), requirePeriod(body, previousPeriod(new Date().toISOString())));
    else if (action === "save") out = await save(admin, body);
    else if (action === "welcome") out = await welcome(admin, requireId(body));
    else if (action === "pay") out = await pay(admin, requireId(body), requirePeriod(body), body.note, userId);
    else if (action === "unpay") out = await unpay(admin, requireId(body), requirePeriod(body));
    else if (action === "materials") out = await listMaterials(admin);
    else if (action === "material_upload_url") out = await materialUploadUrl(admin, body);
    else if (action === "material_save") {
      if (body.id) requireId(body);
      out = await saveMaterial(admin, body);
    } else if (action === "material_delete") out = await deleteMaterial(admin, requireId(body));
    else throw new HttpError(400, "Ação desconhecida.");
    return withCors(req, json(out));
  } catch (error) {
    return withCors(req, errorResponse("amt-partners", error));
  }
});
