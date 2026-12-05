/**
 * Férias, 13º salário e rescisão (Equipe › Folha de Pagamento e ficha do colaborador). Só o dono da academia (RLS por
 * owner_id). Os documentos ficam em dojo_team_payslips (kind vacation, thirteenth_1, thirteenth_2, termination), com o
 * cálculo de labor-calc.ts e uma cópia dos dados para a reimpressão.
 *
 * - Férias: programar (rascunho, com prévia) → fechar (recibo; o líquido vai para Contas a pagar 2 dias antes do
 *   início). Também dá para registrar férias já pagas fora do sistema, para o saldo dos períodos ficar certo.
 * - 13º: fecha a 1ª ou a 2ª parcela de vários colaboradores de uma vez, com a data de pagamento.
 * - Rescisão: prévia e fechamento do termo; o líquido vence em 10 dias, o FGTS da rescisão com a multa vira guia
 *   própria e o colaborador passa a Desligado (acesso ao portal revogado).
 * Reabrir desfaz o fechamento enquanto o pagamento não foi feito.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { ensureExpenseForPayment } from "@/lib/dojo/team.functions";
import { todayISO } from "@/lib/dates";
import {
  academySnapshot, calcColumns, compLabel, configSnapshot, guideMonthsOf, liveCalc, loadMonth, memberSnapshot,
  refreshGuides, storedResult, type Sb,
} from "./payroll.functions";
import { cleanInputs, documentTitle, type CalcResult } from "./payroll-calc";
import {
  computeTermination, computeThirteenth, computeVacation, isCltLike, referencePay, variableAverage,
  type NoticeMode, type TerminationType,
} from "./labor-calc";
import {
  acquisitionPeriods, addDays, addMonths, previousBusinessDay, thirteenthAvos, vacationEntitlement,
} from "./labor-dates";
import { taxTableFor, round2 } from "./tax-tables";

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, "Identificador inválido");
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida");
const MERGE_MARK = "holerite:";
const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const br = (d?: string | null) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—");

// ============ contexto do colaborador ============

async function loadMember(sb: Sb, ownerId: string, memberId: string) {
  const [m, cfg, settings, slips] = await Promise.all([
    sb.from("dojo_team_members").select("*").eq("id", memberId).maybeSingle(),
    sb.from("dojo_team_payroll_config").select("*").eq("member_id", memberId).maybeSingle(),
    sb.from("dojo_hr_settings").select("*").eq("owner_id", ownerId).maybeSingle(),
    sb.from("dojo_team_payslips")
      .select("id, kind, status, competence, period_start, period_end, pay_date, gross, total_deductions, net, fgts, items, inputs, details, team_payment_id, closed_at")
      .eq("member_id", memberId).neq("status", "canceled").order("competence", { ascending: true }),
  ]);
  if (m.error) throw new Error(m.error.message);
  if (!m.data) throw new Error("Colaborador não encontrado");
  return {
    member: m.data as any,
    cfg: (cfg.data ?? null) as any,
    settings: (settings.data ?? null) as any,
    slips: (slips.data ?? []) as any[],
  };
}
type MemberCtx = Awaited<ReturnType<typeof loadMember>>;

const tableFor = (ctx: { settings: any }, date: string) => taxTableFor(Number(date.slice(0, 4)), ctx.settings?.tax_tables);
const employerRate = (ctx: { settings: any }) => Number(ctx.settings?.employer_inss_rate || 0);

/** Média das variáveis dos holerites mensais fechados entre duas competências ("AAAA-MM", inclusive). */
function averageBetween(slips: any[], from: string, to: string) {
  const list = slips.filter((s) => s.kind === "monthly" && s.status === "closed" && String(s.competence).slice(0, 7) >= from && String(s.competence).slice(0, 7) <= to);
  return variableAverage(list);
}

function reference(ctx: MemberCtx, from: string, to: string) {
  const average = averageBetween(ctx.slips, from, to);
  const remuneration = referencePay(ctx.cfg?.payment_type, Number(ctx.cfg?.base_salary || 0), average);
  return { average, remuneration };
}

/** Faltas injustificadas (holerites mensais fechados) por período aquisitivo. */
function absencesByPeriod(slips: any[], periods: Array<{ start: string; end: string }>) {
  const out: Record<string, number> = {};
  for (const p of periods) {
    out[p.start] = slips
      .filter((s) => s.kind === "monthly" && s.status === "closed")
      .filter((s) => String(s.competence) >= p.start.slice(0, 7) + "-01" && String(s.competence) <= p.end)
      .reduce((a, s) => a + Number(cleanInputs(s.inputs).absences_days || 0), 0);
  }
  return out;
}

/** Dias de férias usados (gozo + abono) por período aquisitivo; `includeDrafts` reserva os programados. */
function usedByPeriod(slips: any[], includeDrafts: boolean, exceptId?: string) {
  const out: Record<string, number> = {};
  for (const s of slips) {
    if (s.kind !== "vacation" || s.id === exceptId) continue;
    if (s.status !== "closed" && !(includeDrafts && s.status === "draft")) continue;
    const k = s.details?.acq_start;
    if (!k) continue;
    out[k] = (out[k] ?? 0) + Number(s.details?.days || 0) + Number(s.details?.sold_days || 0);
  }
  return out;
}

function periodsOverview(ctx: MemberCtx, today: string) {
  const adm = ctx.member.admission_date ? String(ctx.member.admission_date).slice(0, 10) : null;
  if (!adm) return [];
  const until = ctx.member.termination_date ? String(ctx.member.termination_date).slice(0, 10) : today;
  const periods = acquisitionPeriods(adm, until);
  const abs = absencesByPeriod(ctx.slips, periods);
  const used = usedByPeriod(ctx.slips, false);
  const planned = usedByPeriod(ctx.slips, true);
  return periods.map((p) => {
    const entitled = vacationEntitlement(abs[p.start] ?? 0);
    const taken = used[p.start] ?? 0;
    const reserved = (planned[p.start] ?? 0) - taken;
    const balance = Math.max(0, entitled - taken - reserved);
    const state = !p.complete ? "acquiring" : balance <= 0 ? (reserved > 0 ? "planned" : "done") : p.concessiveEnd < today ? "expired" : "due";
    return { ...p, absences: abs[p.start] ?? 0, entitled, taken, reserved, balance, state };
  });
}

function docSummary(s: any) {
  return {
    id: s.id as string, kind: s.kind as string, status: s.status as string, competence: String(s.competence),
    period_start: s.period_start as string | null, period_end: s.period_end as string | null, pay_date: s.pay_date as string | null,
    gross: Number(s.gross), net: Number(s.net), details: (s.details ?? {}) as any, team_payment_id: s.team_payment_id as string | null,
  };
}

async function paymentStatuses(sb: Sb, ids: string[]) {
  if (!ids.length) return new Map<string, any>();
  const { data } = await sb.from("dojo_team_payments").select("id, status, paid_at").in("id", ids);
  return new Map(((data ?? []) as any[]).map((p) => [p.id, p]));
}

/** Lançamento em Contas a pagar para o documento fechado. */
async function createDocPayment(sb: Sb, ownerId: string, memberId: string, kind: string, amount: number, description: string, refMonth: string, due: string) {
  if (!(amount > 0)) return null;
  const { data: pay, error } = await sb.from("dojo_team_payments").insert({
    owner_id: ownerId, member_id: memberId, kind, reference_month: `${refMonth}-01`, description, amount,
    due_date: due, status: "pending",
  }).select("id").single();
  if (error) throw new Error(error.message);
  await ensureExpenseForPayment(sb, ownerId, pay.id);
  return pay.id as string;
}

async function history(sb: Sb, ownerId: string, memberId: string, description: string, type = "payment") {
  await sb.from("dojo_team_history").insert({ owner_id: ownerId, member_id: memberId, event_type: type, description, actor_user_id: ownerId });
}

// ============ visão do colaborador (ficha › Férias e 13º) ============

export const getMemberLabor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ member_id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const sb: Sb = context.supabase;
    const ctx = await loadMember(sb, context.userId, data.member_id);
    const today = todayISO();
    const year = Number(today.slice(0, 4));
    const ref = reference(ctx, addMonths(`${today.slice(0, 7)}-01`, -12).slice(0, 7), today.slice(0, 7));
    const docs = ctx.slips.filter((s) => s.kind !== "monthly");
    const pays = await paymentStatuses(sb, docs.map((d) => d.team_payment_id).filter(Boolean));
    const withPay = (s: any) => ({ ...docSummary(s), payment: s.team_payment_id ? pays.get(s.team_payment_id) ?? null : null });
    const end = ctx.member.termination_date ? String(ctx.member.termination_date).slice(0, 10) : `${year}-12-31`;
    return {
      member: {
        id: ctx.member.id as string, full_name: ctx.member.full_name as string, status: ctx.member.status as string,
        admission_date: ctx.member.admission_date as string | null, termination_date: ctx.member.termination_date as string | null,
      },
      employment: (ctx.cfg?.employment_type ?? null) as string | null,
      has_config: !!ctx.cfg,
      clt: isCltLike(ctx.cfg?.employment_type),
      reference: ref,
      periods: periodsOverview(ctx, today),
      vacations: docs.filter((s) => s.kind === "vacation").map(withPay).reverse(),
      thirteenth: {
        year,
        avos: thirteenthAvos(year, ctx.member.admission_date, end),
        docs: docs.filter((s) => s.kind.startsWith("thirteenth")).map(withPay).reverse(),
      },
      termination: (() => {
        const t = docs.filter((s) => s.kind === "termination").pop();
        return t ? withPay(t) : null;
      })(),
    };
  });

// ============ férias ============

const vacationSchema = z.object({
  id: uuid.optional(),
  member_id: uuid,
  acq_start: dateSchema,
  start: dateSchema,
  days: z.number().int().min(0).max(30),
  sold_days: z.number().int().min(0).max(10),
  notice_date: dateSchema.nullable().optional(),
  historical: z.boolean().optional(),
});

function vacationCalc(ctx: MemberCtx, input: z.infer<typeof vacationSchema>) {
  const adm = ctx.member.admission_date ? String(ctx.member.admission_date).slice(0, 10) : null;
  if (!adm) throw new Error("Informe a data de admissão no cadastro para calcular férias.");
  const periods = acquisitionPeriods(adm, input.acq_start);
  const p = periods.find((x) => x.start === input.acq_start);
  if (!p) throw new Error("Período aquisitivo inválido.");
  const abs = absencesByPeriod(ctx.slips, [p]);
  const entitled = vacationEntitlement(abs[p.start] ?? 0);
  const used = usedByPeriod(ctx.slips, true, input.id)[p.start] ?? 0;
  const startMonth = input.start.slice(0, 7);
  const ref = reference(ctx, addMonths(`${startMonth}-01`, -12).slice(0, 7), addMonths(`${startMonth}-01`, -1).slice(0, 7));
  const calc = computeVacation({
    employment: ctx.cfg?.employment_type, remuneration: ref.remuneration, average: ref.average,
    start: input.start, days: input.days, soldDays: input.sold_days,
    acquisition: { start: p.start, end: p.end, concessiveEnd: p.concessiveEnd, entitled: Math.max(0, entitled - used) },
    irDependents: Number(ctx.cfg?.ir_dependents || 0), table: tableFor(ctx, input.start), employerInssRate: employerRate(ctx),
  });
  const notice = input.notice_date ?? null;
  if (notice && addDays(notice, 30) > input.start) calc.warnings.push("O aviso de férias deve ser dado com 30 dias de antecedência (art. 135).");
  if (notice) calc.info = [...(calc.info ?? []), ["Aviso de férias", `Comunicado em ${br(notice)}`]];
  return { calc, period: p, entitled, used };
}

export const previewVacation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => vacationSchema.parse(i))
  .handler(async ({ data, context }) => {
    const ctx = await loadMember(context.supabase, context.userId, data.member_id);
    if (!isCltLike(ctx.cfg?.employment_type)) throw new Error("Férias com recibo são para CLT e aprendiz. Defina o vínculo em Remuneração.");
    const { calc, entitled, used } = vacationCalc(ctx, data);
    return { calc: calc as unknown as Json, entitled, used, pay_date: calc.payDate, end: calc.end };
  });

/** Programa (rascunho) ou registra férias já pagas fora do sistema. */
export const saveVacation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => vacationSchema.parse(i))
  .handler(async ({ data, context }) => {
    const sb: Sb = context.supabase;
    const ctx = await loadMember(sb, context.userId, data.member_id);
    if (!isCltLike(ctx.cfg?.employment_type)) throw new Error("Férias com recibo são para CLT e aprendiz. Defina o vínculo em Remuneração.");
    if (data.days + data.sold_days <= 0) throw new Error("Informe os dias de férias.");
    if (data.id) {
      const cur = ctx.slips.find((s) => s.id === data.id);
      if (!cur || cur.kind !== "vacation" || cur.status !== "draft") throw new Error("Só dá para alterar férias programadas (não fechadas).");
    }
    const { calc, period } = vacationCalc(ctx, data);
    const academy = await academySnapshot(sb, context.userId);
    const historical = !!data.historical;
    const details = {
      acq_start: period.start, acq_end: period.end, concessive_end: period.concessiveEnd,
      days: data.days, sold_days: data.sold_days, notice_date: data.notice_date ?? null,
      by_month: historical ? {} : calc.byMonth, info: calc.info, warnings: calc.warnings, historical,
    };
    const snapshot = {
      document: "ferias", title: documentTitle("ferias"), withholds: true, irrfRate: calc.irrfRate, irrfMethod: calc.irrfMethod,
      info: calc.info, member: memberSnapshot(ctx.member), config: configSnapshot(ctx.cfg), company: academy,
    };
    const base = {
      owner_id: context.userId, member_id: data.member_id, kind: "vacation", competence: `${data.start.slice(0, 7)}-01`,
      period_start: data.start, period_end: calc.end, employment_type: ctx.cfg?.employment_type ?? null,
      pay_date: calc.payDate, inputs: {} as Json, details: details as unknown as Json, snapshot: snapshot as unknown as Json,
    };
    const row = historical
      ? { ...base, status: "closed", closed_at: new Date().toISOString(), items: [] as unknown as Json, gross: 0, total_deductions: 0, net: 0, employer_costs: {} as Json }
      : { ...base, status: "draft", ...calcColumns(calc) };
    const res = data.id
      ? await sb.from("dojo_team_payslips").update(row).eq("id", data.id).select("id").single()
      : await sb.from("dojo_team_payslips").insert(row).select("id").single();
    if (res.error) throw new Error(res.error.message);
    await history(sb, context.userId, data.member_id, historical
      ? `Férias registradas (pagas fora do sistema): ${br(data.start)}, ${data.days} dia(s)`
      : `Férias programadas: ${br(data.start)} a ${br(calc.end)} (${data.days} dias${data.sold_days ? ` + ${data.sold_days} de abono` : ""})`, "profile_change");
    return { id: res.data.id as string };
  });

/** Fecha o recibo de férias: recalcula, lança o líquido em Contas a pagar e atualiza as guias. */
export const closeVacation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const sb: Sb = context.supabase;
    const { data: doc } = await sb.from("dojo_team_payslips").select("*").eq("id", data.id).maybeSingle();
    if (!doc || doc.kind !== "vacation" || doc.status !== "draft") throw new Error("Férias programadas não encontradas.");
    const ctx = await loadMember(sb, context.userId, doc.member_id);
    const input = {
      id: doc.id, member_id: doc.member_id, acq_start: doc.details?.acq_start, start: String(doc.period_start),
      days: Number(doc.details?.days || 0), sold_days: Number(doc.details?.sold_days || 0), notice_date: doc.details?.notice_date ?? null,
    };
    const { calc, period } = vacationCalc(ctx, input);
    const academy = await academySnapshot(sb, context.userId);
    const paymentId = await createDocPayment(sb, context.userId, doc.member_id, "vacation", calc.net,
      `Férias ${br(input.start)} a ${br(calc.end)}`, input.start.slice(0, 7), calc.payDate);
    const { error } = await sb.from("dojo_team_payslips").update({
      status: "closed", closed_at: new Date().toISOString(), pay_date: calc.payDate, period_end: calc.end, team_payment_id: paymentId,
      ...calcColumns(calc),
      details: { ...(doc.details ?? {}), acq_end: period.end, concessive_end: period.concessiveEnd, by_month: calc.byMonth, info: calc.info, warnings: calc.warnings } as Json,
      snapshot: {
        document: "ferias", title: documentTitle("ferias"), withholds: true, irrfRate: calc.irrfRate, irrfMethod: calc.irrfMethod,
        info: calc.info, member: memberSnapshot(ctx.member), config: configSnapshot(ctx.cfg), company: academy,
      } as Json,
    }).eq("id", doc.id);
    if (error) {
      if (paymentId) {
        await sb.from("dojo_team_payments").update({ status: "canceled" }).eq("id", paymentId);
        await sb.from("dojo_expenses").delete().eq("team_payment_id", paymentId);
      }
      throw new Error(error.message);
    }
    await history(sb, context.userId, doc.member_id, `Recibo de férias fechado: líquido ${brl(calc.net)}, pagamento em ${br(calc.payDate)}`);
    const guides = await refreshGuides(sb, context.userId, input.start.slice(0, 7), ctx.settings);
    return { net: calc.net, pay_date: calc.payDate, guides };
  });

// ============ 13º salário ============

function thirteenthFor(ctx: MemberCtx, year: number, part: 1 | 2) {
  const end = ctx.member.termination_date && String(ctx.member.termination_date).slice(0, 4) === String(year)
    ? String(ctx.member.termination_date).slice(0, 10) : `${year}-12-31`;
  const avos = thirteenthAvos(year, ctx.member.admission_date, end);
  const ref = reference(ctx, `${year}-01`, `${year}-11`);
  const first = ctx.slips.find((s) => s.kind === "thirteenth_1" && s.status === "closed" && String(s.competence).startsWith(String(year)));
  const calc = computeThirteenth({
    part, employment: ctx.cfg?.employment_type, remuneration: ref.remuneration, average: ref.average, avos,
    firstPaid: part === 2 ? Number(first?.gross || 0) : 0,
    irDependents: Number(ctx.cfg?.ir_dependents || 0), table: tableFor(ctx, `${year}-12-01`), employerInssRate: employerRate(ctx),
  });
  return { calc, avos, ref };
}

export const getThirteenthYear = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ year: z.number().int().min(2026).max(2100) }).parse(i))
  .handler(async ({ data, context }) => {
    const sb: Sb = context.supabase;
    const comp = `${data.year}-12-01`;
    const [members, configs, settings, slips, monthly] = await Promise.all([
      sb.from("dojo_team_members").select("*").order("full_name"),
      sb.from("dojo_team_payroll_config").select("*"),
      sb.from("dojo_hr_settings").select("*").eq("owner_id", context.userId).maybeSingle(),
      sb.from("dojo_team_payslips").select("id, member_id, kind, status, competence, pay_date, gross, net, items, team_payment_id")
        .in("kind", ["thirteenth_1", "thirteenth_2", "termination"]).neq("status", "canceled")
        .gte("competence", `${data.year}-01-01`).lte("competence", comp),
      sb.from("dojo_team_payslips").select("member_id, kind, status, competence, items, inputs")
        .eq("kind", "monthly").eq("status", "closed").gte("competence", `${data.year}-01-01`).lte("competence", `${data.year}-11-01`),
    ]);
    const cfgs = new Map(((configs.data ?? []) as any[]).map((c) => [c.member_id, c]));
    const docs = (slips.data ?? []) as any[];
    const pays = await paymentStatuses(sb, docs.map((d) => d.team_payment_id).filter(Boolean));
    const rows = ((members.data ?? []) as any[])
      .filter((m) => isCltLike(cfgs.get(m.id)?.employment_type))
      .filter((m) => !m.admission_date || String(m.admission_date).slice(0, 4) <= String(data.year))
      .filter((m) => m.status !== "terminated" || docs.some((d) => d.member_id === m.id && d.kind.startsWith("thirteenth")))
      .map((m) => {
        const mine = docs.filter((d) => d.member_id === m.id);
        const ctx: MemberCtx = {
          member: m, cfg: cfgs.get(m.id), settings: settings.data ?? null,
          slips: [...((monthly.data ?? []) as any[]).filter((s) => s.member_id === m.id), ...mine],
        };
        const p1 = thirteenthFor(ctx, data.year, 1);
        const p2 = thirteenthFor(ctx, data.year, 2);
        const doc = (kind: string) => {
          const d = mine.find((x) => x.kind === kind);
          return d ? { id: d.id as string, status: d.status as string, pay_date: d.pay_date as string | null, net: Number(d.net), gross: Number(d.gross), payment: d.team_payment_id ? pays.get(d.team_payment_id) ?? null : null } : null;
        };
        return {
          member_id: m.id as string, full_name: m.full_name as string, status: m.status as string,
          admission_date: m.admission_date as string | null, avos: p1.avos, remuneration: p1.ref.remuneration, average: p1.ref.average,
          first: { calc: p1.calc as unknown as Json, doc: doc("thirteenth_1") },
          second: { calc: p2.calc as unknown as Json, doc: doc("thirteenth_2") },
          terminated_in_year: mine.some((d) => d.kind === "termination"),
        };
      });
    return {
      year: data.year,
      rows,
      due_first: previousBusinessDay(`${data.year}-11-30`),
      due_second: previousBusinessDay(`${data.year}-12-20`),
    };
  });

export const closeThirteenth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    year: z.number().int().min(2026).max(2100),
    part: z.union([z.literal(1), z.literal(2)]),
    member_ids: z.array(uuid).min(1).max(200),
    pay_date: dateSchema,
  }).parse(i))
  .handler(async ({ data, context }) => {
    const sb: Sb = context.supabase;
    const kind = data.part === 1 ? "thirteenth_1" : "thirteenth_2";
    if (data.part === 2 && data.pay_date.slice(0, 4) !== String(data.year)) throw new Error("A 2ª parcela é paga até 20 de dezembro do mesmo ano.");
    const academy = await academySnapshot(sb, context.userId);
    const done: string[] = [];
    const skipped: Array<{ member_id: string; reason: string }> = [];
    let settings: any = null;
    for (const id of data.member_ids) {
      const ctx = await loadMember(sb, context.userId, id);
      settings = ctx.settings;
      const name = ctx.member.full_name;
      if (!isCltLike(ctx.cfg?.employment_type)) { skipped.push({ member_id: id, reason: `${name}: 13º só para CLT e aprendiz` }); continue; }
      const yearDocs = ctx.slips.filter((s) => String(s.competence).startsWith(String(data.year)));
      if (yearDocs.some((s) => s.kind === kind && s.status === "closed")) { skipped.push({ member_id: id, reason: `${name}: parcela já fechada` }); continue; }
      if (yearDocs.some((s) => s.kind === "termination" && s.status === "closed")) { skipped.push({ member_id: id, reason: `${name}: o 13º proporcional saiu na rescisão` }); continue; }
      if (data.part === 1 && yearDocs.some((s) => s.kind === "thirteenth_2" && s.status === "closed")) { skipped.push({ member_id: id, reason: `${name}: a 2ª parcela já foi fechada` }); continue; }
      const { calc, avos } = thirteenthFor(ctx, data.year, data.part);
      if (!(calc.gross > 0)) { skipped.push({ member_id: id, reason: `${name}: sem avos ou remuneração no ano` }); continue; }
      const label = data.part === 1 ? "13º salário — 1ª parcela" : "13º salário — 2ª parcela";
      let paymentId: string | null = null;
      try {
        paymentId = await createDocPayment(sb, context.userId, id, "thirteenth", calc.net, `${label} ${data.year}`, data.pay_date.slice(0, 7), data.pay_date);
      } catch (e: any) { skipped.push({ member_id: id, reason: `${name}: ${e.message}` }); continue; }
      const snapshot = {
        document: "decimo", title: `${documentTitle("decimo")} — ${data.part}ª parcela`, withholds: true,
        irrfRate: calc.irrfRate, irrfMethod: calc.irrfMethod, info: calc.info,
        member: memberSnapshot(ctx.member), config: configSnapshot(ctx.cfg), company: academy,
      };
      const res = await sb.from("dojo_team_payslips").insert({
        owner_id: context.userId, member_id: id, kind, competence: `${data.year}-12-01`, status: "closed",
        employment_type: ctx.cfg?.employment_type ?? null, pay_date: data.pay_date, inputs: {} as Json,
        ...calcColumns(calc), snapshot: snapshot as unknown as Json,
        details: { avos, part: data.part, info: calc.info, warnings: calc.warnings } as unknown as Json,
        team_payment_id: paymentId, closed_at: new Date().toISOString(),
      }).select("id").single();
      if (res.error) {
        if (paymentId) {
          await sb.from("dojo_team_payments").update({ status: "canceled" }).eq("id", paymentId);
          await sb.from("dojo_expenses").delete().eq("team_payment_id", paymentId);
        }
        skipped.push({ member_id: id, reason: `${name}: ${res.error.message}` });
        continue;
      }
      await history(sb, context.userId, id, `${label} de ${data.year} fechada: líquido ${brl(calc.net)}, pagamento em ${br(data.pay_date)}`);
      done.push(id);
    }
    const guides = done.length
      ? await refreshGuides(sb, context.userId, data.part === 1 ? data.pay_date.slice(0, 7) : `${data.year}-12`, settings)
      : null;
    return { closed: done.length, skipped, guides };
  });

// ============ rescisão ============

const terminationSchema = z.object({
  member_id: uuid,
  type: z.enum(["without_cause", "resignation", "with_cause", "agreement", "contract_end"]),
  notice: z.enum(["worked", "indemnified", "waived", "not_worked", "none"]),
  last_day: dateSchema,
  fgts_balance: z.number().min(0).max(10_000_000).nullable().optional(),
  notes: z.string().max(500).optional(),
});

async function terminationCalc(sb: Sb, ownerId: string, input: z.infer<typeof terminationSchema>) {
  const ctx = await loadMember(sb, ownerId, input.member_id);
  if (!isCltLike(ctx.cfg?.employment_type)) throw new Error("O cálculo de rescisão é para CLT e aprendiz. Para os demais, use Desligar colaborador.");
  const adm = ctx.member.admission_date ? String(ctx.member.admission_date).slice(0, 10) : null;
  if (adm && input.last_day < adm) throw new Error("O último dia é anterior à admissão.");
  const month = input.last_day.slice(0, 7);
  const monthCtx = await loadMonth(sb, ownerId, month);
  const draft = monthCtx.slips.get(input.member_id);
  const live = liveCalc(monthCtx, ctx.member, draft ? cleanInputs(draft.inputs) : undefined, input.last_day);
  const year = Number(input.last_day.slice(0, 4));
  const first = ctx.slips.find((s) => s.kind === "thirteenth_1" && s.status === "closed" && String(s.competence).startsWith(String(year)));
  const second = ctx.slips.find((s) => s.kind === "thirteenth_2" && s.status === "closed" && String(s.competence).startsWith(String(year)));
  const ref = reference(ctx, addMonths(`${month}-01`, -12).slice(0, 7), addMonths(`${month}-01`, -1).slice(0, 7));
  const periods = adm ? acquisitionPeriods(adm, addDays(input.last_day, 90)) : [];
  // Saldo do FGTS para a multa: o informado ou a soma do FGTS dos documentos fechados (estimativa).
  const estimated = round2(ctx.slips.filter((s) => s.status === "closed" && s.kind !== "termination")
    .reduce((a, s) => a + Number((s as any).fgts ?? 0), 0));
  const calc = computeTermination({
    type: input.type as TerminationType, notice: input.notice as NoticeMode, employment: ctx.cfg?.employment_type,
    admission: adm, lastDay: input.last_day, remuneration: ref.remuneration, average: ref.average,
    saldo: live.calc, thirteenthFirstPaid: Number(first?.gross || 0), thirteenthSecondPaid: !!second,
    usedByPeriod: usedByPeriod(ctx.slips, false), absencesByPeriod: absencesByPeriod(ctx.slips, periods),
    fgtsBalance: input.fgts_balance ?? estimated, irDependents: Number(ctx.cfg?.ir_dependents || 0),
    table: tableFor(ctx, input.last_day), employerInssRate: employerRate(ctx),
  });
  return { ctx, calc, live, draft, estimated, month };
}

export const previewTermination = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => terminationSchema.parse(i))
  .handler(async ({ data, context }) => {
    const sb: Sb = context.supabase;
    const { calc, estimated, draft } = await terminationCalc(sb, context.userId, data);
    return {
      calc: calc as unknown as Json, pay_date: calc.payDate, notice_days: calc.noticeDays, projected_end: calc.projectedEnd,
      fgts_estimated: estimated, monthly_closed: draft?.status === "closed",
    };
  });

export const closeTermination = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => terminationSchema.parse(i))
  .handler(async ({ data, context }) => {
    const sb: Sb = context.supabase;
    const { ctx, calc, live, draft, month } = await terminationCalc(sb, context.userId, data);
    if (ctx.slips.some((s) => s.kind === "termination" && s.status === "closed")) throw new Error("Já existe uma rescisão fechada. Reabra-a para refazer.");
    if (draft?.status === "closed") {
      throw new Error(`O holerite de ${compLabel(month)} já foi fechado. Reabra-o na Folha: o saldo de salário do mês entra na rescisão.`);
    }
    const laterVacation = ctx.slips.find((s) => s.kind === "vacation" && s.status === "closed" && !s.details?.historical && String(s.period_start) > data.last_day);
    if (laterVacation) {
      throw new Error(`Há férias fechadas com início em ${br(laterVacation.period_start)}, depois do último dia. Reabra o recibo antes: as férias não gozadas entram na rescisão.`);
    }
    const academy = await academySnapshot(sb, context.userId);
    const name = ctx.member.full_name;
    const laterDrafts = ctx.slips.filter((s) => s.kind === "vacation" && s.status === "draft" && String(s.period_start) > data.last_day).map((s) => s.id as string);
    const paymentId = await createDocPayment(sb, context.userId, data.member_id, "termination", calc.net,
      `Rescisão — ${br(data.last_day)}`, month, calc.payDate);

    // FGTS da rescisão + multa: guia própria (FGTS Digital), no mesmo prazo do pagamento.
    let fgtsExpenseId: string | null = null;
    const fgtsGuide = round2(calc.fgts + Number(calc.employer.fine || 0));
    const create = ctx.settings ? ctx.settings.create_tax_guides !== false : true;
    if (create && fgtsGuide > 0) {
      const { data: exp } = await sb.from("dojo_expenses").insert({
        owner_id: context.userId, category: "Encargos da folha",
        description: `FGTS rescisório${calc.employer.fine ? " e multa" : ""} — ${name}`, amount: fgtsGuide, due_date: calc.payDate, status: "pending",
      }).select("id").single();
      fgtsExpenseId = (exp?.id as string) ?? null;
    }

    const res = await sb.from("dojo_team_payslips").insert({
      owner_id: context.userId, member_id: data.member_id, kind: "termination", competence: `${month}-01`, status: "closed",
      period_start: ctx.member.admission_date ?? null, period_end: data.last_day,
      employment_type: ctx.cfg?.employment_type ?? null, pay_date: calc.payDate,
      inputs: (draft ? cleanInputs(draft.inputs) : {}) as unknown as Json, ...calcColumns(calc),
      details: {
        type: data.type, notice: data.notice, last_day: data.last_day, notice_days: calc.noticeDays, projected_end: calc.projectedEnd,
        thirteenth_avos: calc.thirteenthAvos, fgts_balance: data.fgts_balance ?? null, fgts_expense_id: fgtsExpenseId,
        prev_status: ctx.member.status, prev_termination_date: ctx.member.termination_date ?? null,
        canceled_monthly_id: draft?.id ?? null, canceled_vacation_ids: laterDrafts, notes: data.notes ?? null, info: calc.info, warnings: calc.warnings,
      } as unknown as Json,
      snapshot: {
        document: "rescisao", title: documentTitle("rescisao"), withholds: true, irrfRate: calc.irrfRate, irrfMethod: calc.irrfMethod,
        info: calc.info, merged_payment_ids: calc.mergedPaymentIds, hours: live.hours, classes: live.classes,
        member: memberSnapshot(ctx.member), config: configSnapshot(ctx.cfg), company: academy,
      } as unknown as Json,
      team_payment_id: paymentId, closed_at: new Date().toISOString(),
    }).select("id").single();
    if (res.error) {
      if (paymentId) {
        await sb.from("dojo_team_payments").update({ status: "canceled" }).eq("id", paymentId);
        await sb.from("dojo_expenses").delete().eq("team_payment_id", paymentId);
      }
      if (fgtsExpenseId) await sb.from("dojo_expenses").delete().eq("id", fgtsExpenseId);
      throw new Error(res.error.message);
    }
    // Lançamentos pendentes do mês entram na rescisão; o rascunho do holerite do mês deixa de valer.
    for (const pid of calc.mergedPaymentIds) {
      await sb.from("dojo_team_payments").update({ status: "canceled", notes: `${MERGE_MARK}${res.data.id}` }).eq("id", pid).eq("status", "pending");
      await sb.from("dojo_expenses").delete().eq("team_payment_id", pid);
    }
    if (draft) await sb.from("dojo_team_payslips").update({ status: "canceled" }).eq("id", draft.id);
    // Férias programadas para depois do desligamento deixam de valer.
    if (laterDrafts.length) await sb.from("dojo_team_payslips").update({ status: "canceled" }).in("id", laterDrafts);
    await sb.from("dojo_team_members").update({ status: "terminated", termination_date: data.last_day }).eq("id", data.member_id);
    await sb.from("dojo_staff_accounts").update({ status: "inactive" }).eq("member_id", data.member_id);
    await history(sb, context.userId, data.member_id,
      `Rescisão fechada (${calc.info?.[0]?.[1] ?? data.type}): líquido ${brl(calc.net)}, pagamento até ${br(calc.payDate)}. Acesso ao Portal da Equipe revogado.`,
      "profile_change");
    const guides = await refreshGuides(sb, context.userId, month, ctx.settings);
    return { net: calc.net, pay_date: calc.payDate, fgts_guide: fgtsGuide, guides };
  });

// ============ reabrir / descartar ============

/**
 * Reabre um documento fechado (férias, 13º ou rescisão) enquanto o pagamento não foi feito: tira o lançamento de
 * Contas a pagar, devolve os lançamentos incluídos e recalcula as guias. Férias voltam a programadas; 13º e rescisão
 * são desfeitos (na rescisão, o colaborador volta à situação anterior). Férias programadas são descartadas.
 */
export const reopenLaborDoc = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const sb: Sb = context.supabase;
    const { data: doc } = await sb.from("dojo_team_payslips").select("*").eq("id", data.id).maybeSingle();
    if (!doc || doc.kind === "monthly" || doc.status === "canceled") throw new Error("Documento não encontrado.");
    if (doc.status === "draft") {
      await sb.from("dojo_team_payslips").update({ status: "canceled" }).eq("id", doc.id);
      await history(sb, context.userId, doc.member_id, `Férias programadas descartadas (${br(doc.period_start)})`, "profile_change");
      return { ok: true, discarded: true };
    }
    if (doc.team_payment_id) {
      const { data: pay } = await sb.from("dojo_team_payments").select("status").eq("id", doc.team_payment_id).maybeSingle();
      if (pay?.status === "paid") throw new Error("Este pagamento já foi feito. Para reabrir, desfaça o pagamento em Financeiro › Contas a pagar.");
    }
    const fgtsExpense = doc.details?.fgts_expense_id as string | undefined;
    if (fgtsExpense) {
      const { data: exp } = await sb.from("dojo_expenses").select("status").eq("id", fgtsExpense).maybeSingle();
      if (exp?.status === "paid") throw new Error("A guia do FGTS rescisório já foi paga. Desfaça o pagamento dela em Contas a pagar para reabrir.");
      if (exp) await sb.from("dojo_expenses").delete().eq("id", fgtsExpense);
    }
    if (doc.team_payment_id) {
      await sb.from("dojo_team_payments").update({ status: "canceled" }).eq("id", doc.team_payment_id);
      await sb.from("dojo_expenses").delete().eq("team_payment_id", doc.team_payment_id);
    }
    const { data: merged } = await sb.from("dojo_team_payments").select("id").eq("notes", `${MERGE_MARK}${doc.id}`);
    for (const p of (merged ?? []) as any[]) {
      await sb.from("dojo_team_payments").update({ status: "pending", notes: null }).eq("id", p.id);
      await ensureExpenseForPayment(sb, context.userId, p.id);
    }
    const historical = !!doc.details?.historical;
    if (doc.kind === "vacation" && !historical) {
      await sb.from("dojo_team_payslips").update({ status: "draft", team_payment_id: null, closed_at: null }).eq("id", doc.id);
    } else {
      await sb.from("dojo_team_payslips").update({ status: "canceled", team_payment_id: null }).eq("id", doc.id);
    }
    if (doc.kind === "termination") {
      const prev = doc.details?.prev_status && doc.details.prev_status !== "terminated" ? doc.details.prev_status : "active";
      await sb.from("dojo_team_members").update({ status: prev, termination_date: doc.details?.prev_termination_date ?? null }).eq("id", doc.member_id);
      const { data: m } = await sb.from("dojo_team_members").select("user_id").eq("id", doc.member_id).maybeSingle();
      if (prev === "active" && m?.user_id) await sb.from("dojo_staff_accounts").update({ status: "active" }).eq("member_id", doc.member_id);
      if (doc.details?.canceled_monthly_id) {
        await sb.from("dojo_team_payslips").update({ status: "draft" }).eq("id", doc.details.canceled_monthly_id).eq("status", "canceled");
      }
      const vacIds = Array.isArray(doc.details?.canceled_vacation_ids) ? doc.details.canceled_vacation_ids : [];
      if (vacIds.length) await sb.from("dojo_team_payslips").update({ status: "draft" }).in("id", vacIds).eq("status", "canceled");
    }
    const label = doc.kind === "vacation" ? (historical ? "Registro de férias removido" : "Recibo de férias reaberto")
      : doc.kind === "termination" ? "Rescisão desfeita (colaborador voltou à situação anterior)"
        : `${doc.kind === "thirteenth_1" ? "1ª" : "2ª"} parcela do 13º desfeita`;
    await history(sb, context.userId, doc.member_id, label, doc.kind === "termination" ? "profile_change" : "payment");
    const { data: settings } = await sb.from("dojo_hr_settings").select("*").eq("owner_id", context.userId).maybeSingle();
    if (!historical) for (const m of guideMonthsOf(doc)) await refreshGuides(sb, context.userId, m, settings);
    return { ok: true, discarded: false };
  });

export type LaborCalc = CalcResult;

// ============ visão geral de férias (Folha › Férias) ============

export const getVacationsOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb: Sb = context.supabase;
    const today = todayISO();
    const [members, configs, slips] = await Promise.all([
      sb.from("dojo_team_members").select("*").neq("status", "terminated").order("full_name"),
      sb.from("dojo_team_payroll_config").select("*"),
      sb.from("dojo_team_payslips")
        .select("id, member_id, kind, status, competence, period_start, period_end, pay_date, gross, net, fgts, items, inputs, details, team_payment_id")
        .in("kind", ["monthly", "vacation"]).neq("status", "canceled"),
    ]);
    const cfgs = new Map(((configs.data ?? []) as any[]).map((c) => [c.member_id, c]));
    const all = (slips.data ?? []) as any[];
    const vacIds = all.filter((s) => s.kind === "vacation" && s.team_payment_id).map((s) => s.team_payment_id);
    const pays = await paymentStatuses(sb, vacIds);
    const rows = ((members.data ?? []) as any[])
      .filter((m) => isCltLike(cfgs.get(m.id)?.employment_type))
      .map((m) => {
        const ctx: MemberCtx = { member: m, cfg: cfgs.get(m.id), settings: null, slips: all.filter((s) => s.member_id === m.id) };
        const periods = periodsOverview(ctx, today);
        const open = periods.filter((p) => p.complete && p.balance > 0);
        const next = open[0] ?? periods.find((p) => !p.complete) ?? null;
        const vacations = ctx.slips.filter((s) => s.kind === "vacation" && !s.details?.historical && String(s.period_end ?? "") >= addDays(today, -60))
          .map((s) => ({ ...docSummary(s), payment: s.team_payment_id ? pays.get(s.team_payment_id) ?? null : null }));
        return {
          member_id: m.id as string, full_name: m.full_name as string, status: m.status as string,
          admission_date: m.admission_date as string | null,
          due_days: open.reduce((a, p) => a + p.balance, 0),
          expired: open.some((p) => p.state === "expired"),
          next_deadline: open[0]?.concessiveEnd ?? null,
          current: next ? { start: next.start, end: next.end, concessiveEnd: next.concessiveEnd, complete: next.complete, balance: next.balance, entitled: next.entitled } : null,
          on_vacation: ctx.slips.some((s) => s.kind === "vacation" && s.status === "closed" && String(s.period_start) <= today && String(s.period_end) >= today),
          vacations,
        };
      });
    const noAdmission = ((members.data ?? []) as any[]).filter((m) => isCltLike(cfgs.get(m.id)?.employment_type) && !m.admission_date).length;
    return { rows, today, no_admission: noAdmission };
  });
