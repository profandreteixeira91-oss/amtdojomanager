/**
 * Folha com holerite (Equipe › Folha de Pagamento e ficha do colaborador). Só o dono da academia: as tabelas têm RLS
 * por owner_id = auth.uid().
 *
 * Fluxo: a prévia calcula o holerite de cada colaborador (computePayslip); o dono ajusta as variáveis do mês
 * (faltas, horas extras…), que ficam num holerite em rascunho; ao fechar, o holerite guarda o cálculo e uma cópia dos
 * dados (reimpressão idêntica), o líquido vira o salário em Contas a pagar com vencimento na data de pagamento e as
 * guias do mês (FGTS e INSS/IRRF) são atualizadas. Reabrir desfaz tudo isso enquanto o salário não foi pago.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { ensureExpenseForPayment } from "@/lib/dojo/team.functions";
import { cleanInputs, cleanItems, computePayslip, documentTitle, type CalcResult, type LaunchedPayment, type PayslipInputs, type PayslipItem } from "./payroll-calc";
import { taxTableFor, round2 } from "./tax-tables";
import { payDateFor, payDayRuleLabel, taxGuideDueDate } from "./business-days";

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, "Identificador inválido");
const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido");

type Sb = any;

function monthStart(month: string) { return `${month}-01`; }
function nextMonthStart(month: string) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m, 1));
  return d.toISOString().slice(0, 10);
}
function hoursBetween(a?: string | null, b?: string | null) {
  if (!a || !b) return 0;
  const [sh, sm] = String(a).split(":").map(Number);
  const [eh, em] = String(b).split(":").map(Number);
  return Math.max(0, ((eh * 60 + (em || 0)) - (sh * 60 + (sm || 0))) / 60);
}
/** Mesma regra da Folha antiga: substituto dá a aula; senão o titular travado na aula ou o atual da turma. */
function isMyOccurrence(o: any, memberId: string) {
  if (o.substitute_teacher_id) return o.substitute_teacher_id === memberId;
  return (o.original_teacher_id ?? o.dojo_classes?.teacher_id ?? null) === memberId;
}
const compLabel = (month: string) => `${month.slice(5, 7)}/${month.slice(0, 4)}`;

// ============ contexto do mês ============

async function loadMonth(sb: Sb, ownerId: string, month: string) {
  const start = monthStart(month);
  const end = nextMonthStart(month);
  try {
    const { materializeOccurrences } = await import("@/lib/dojo/class-occurrences.server");
    const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
    await materializeOccurrences(sb, ownerId, start, last);
  } catch { /* a agenda é complementar: sem ela, horas e aulas ficam zeradas */ }

  const [members, configs, occs, att, pays, slips, settings] = await Promise.all([
    sb.from("dojo_team_members").select("*").order("full_name"),
    sb.from("dojo_team_payroll_config").select("*"),
    sb.from("dojo_class_occurrences")
      .select("id, start_time, end_time, original_teacher_id, substitute_teacher_id, status, dojo_classes(teacher_id)")
      .gte("occurrence_date", start).lt("occurrence_date", end).neq("status", "canceled").limit(10000),
    sb.from("dojo_team_attendance").select("member_id, hours_worked").gte("work_date", start).lt("work_date", end),
    sb.from("dojo_team_payments").select("id, member_id, kind, amount, status, description, notes").eq("reference_month", start),
    sb.from("dojo_team_payslips").select("*").eq("competence", start).neq("status", "canceled"),
    sb.from("dojo_hr_settings").select("*").eq("owner_id", ownerId).maybeSingle(),
  ]);
  for (const r of [members, configs, pays, slips]) if (r.error) throw new Error(r.error.message);
  return {
    month, start,
    members: (members.data ?? []) as any[],
    configs: new Map(((configs.data ?? []) as any[]).map((c) => [c.member_id, c])),
    occs: (occs.data ?? []) as any[],
    att: (att.data ?? []) as any[],
    pays: (pays.data ?? []) as any[],
    slips: new Map(((slips.data ?? []) as any[]).map((s) => [s.member_id, s])),
    settings: (settings.data ?? null) as any,
  };
}
type MonthCtx = Awaited<ReturnType<typeof loadMonth>>;

/** Cálculo ao vivo de um colaborador (rascunho/prévia). */
function liveCalc(ctx: MonthCtx, m: any, inputsOverride?: PayslipInputs) {
  const cfg: any = ctx.configs.get(m.id) ?? null;
  const mine = ctx.occs.filter((o) => isMyOccurrence(o, m.id));
  const classes = mine.length;
  const scheduleHours = mine.reduce((s, o) => s + hoursBetween(o.start_time, o.end_time), 0);
  const attHours = ctx.att.filter((a) => a.member_id === m.id).reduce((s, a) => s + Number(a.hours_worked || 0), 0);
  const hours = round2(attHours > 0 ? attHours : scheduleHours);
  const draft = ctx.slips.get(m.id);
  const inputs = inputsOverride ?? cleanInputs(draft?.inputs);
  const launched: LaunchedPayment[] = ctx.pays
    .filter((p) => p.member_id === m.id && p.kind !== "salary" && p.kind !== "reimbursement" && p.status !== "canceled")
    .map((p) => ({ id: p.id, kind: p.kind, amount: Number(p.amount), status: p.status, description: p.description }));
  const year = Number(ctx.month.slice(0, 4));
  const calc = computePayslip({
    competence: ctx.month,
    employment: cfg?.employment_type ?? null,
    paymentType: cfg?.payment_type ?? null,
    baseSalary: Number(cfg?.base_salary || 0),
    hourlyRate: Number(cfg?.hourly_rate || 0),
    perClassRate: Number(cfg?.per_class_rate || 0),
    hours,
    classes,
    weeklyHours: Number(cfg?.weekly_hours || 44),
    irDependents: Number(cfg?.ir_dependents || 0),
    familyChildren: Number(cfg?.family_allowance_children || 0),
    transportVoucher: !!cfg?.transport_voucher,
    transportVoucherCost: cfg?.transport_voucher_cost == null ? null : Number(cfg.transport_voucher_cost),
    issRate: cfg?.iss_rate == null ? null : Number(cfg.iss_rate),
    recurring: cleanItems(cfg?.recurring_items),
    inputs,
    launched,
    table: taxTableFor(year, ctx.settings?.tax_tables),
    employerInssRate: Number(ctx.settings?.employer_inss_rate || 0),
  });
  const payDate = payDateFor(ctx.month, cfg?.pay_day_rule, cfg?.pay_day);
  return { cfg, calc, inputs, hours, classes, payDate };
}

/** Holerite fechado no mesmo formato do cálculo ao vivo. */
function storedResult(s: any): CalcResult {
  const ec = (s.employer_costs ?? {}) as any;
  return {
    document: (s.snapshot?.document ?? "holerite") as CalcResult["document"],
    withholds: !!s.snapshot?.withholds,
    items: (Array.isArray(s.items) ? s.items : []) as PayslipItem[],
    gross: Number(s.gross), totalDeductions: Number(s.total_deductions), net: Number(s.net),
    baseInss: Number(s.base_inss ?? 0), inss: Number(s.inss ?? 0), baseFgts: Number(s.base_fgts ?? 0), fgts: Number(s.fgts ?? 0),
    baseIrrf: Number(s.base_irrf ?? 0), irrf: Number(s.irrf ?? 0), irrfRate: Number(s.snapshot?.irrfRate ?? 0),
    irrfMethod: s.snapshot?.irrfMethod ?? null,
    employer: { fgts: Number(ec.fgts ?? 0), inss: Number(ec.inss ?? 0), total: Number(ec.total ?? 0) },
    mergedPaymentIds: Array.isArray(s.snapshot?.merged_payment_ids) ? s.snapshot.merged_payment_ids : [],
    warnings: [],
  };
}

function legacySalary(ctx: MonthCtx, memberId: string, slip?: any) {
  return ctx.pays.find((p) => p.member_id === memberId && p.kind === "salary" && p.status !== "canceled" && p.id !== slip?.team_payment_id) ?? null;
}

// ============ prévia do mês ============

export const getPayrollMonth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ month: monthSchema }).parse(i))
  .handler(async ({ data, context }) => {
    const ctx = await loadMonth(context.supabase, context.userId, data.month);
    const salaryStatus = new Map(ctx.pays.filter((p) => p.kind === "salary").map((p) => [p.id, p.status]));
    const rows = ctx.members
      .filter((m) => ["active", "leave", "vacation"].includes(m.status) || ctx.slips.get(m.id)?.status === "closed")
      .map((m) => {
        const slip = ctx.slips.get(m.id) ?? null;
        const closed = slip?.status === "closed";
        const live = liveCalc(ctx, m);
        const calc = closed ? storedResult(slip) : live.calc;
        const legacy = legacySalary(ctx, m.id, slip);
        return {
          member_id: m.id,
          full_name: m.full_name,
          role: m.role,
          status: m.status,
          photo_url: m.photo_url,
          has_config: !!live.cfg,
          employment_type: closed ? slip.employment_type : live.cfg?.employment_type ?? null,
          payment_type: live.cfg?.payment_type ?? null,
          pay_date: closed ? slip.pay_date : live.payDate,
          pay_rule: payDayRuleLabel(live.cfg?.pay_day_rule, live.cfg?.pay_day),
          hours: live.hours,
          classes: live.classes,
          inputs: closed ? cleanInputs(slip.inputs) : live.inputs,
          calc: calc as unknown as Json,
          payslip: slip ? {
            id: slip.id as string,
            status: slip.status as string,
            closed_at: slip.closed_at as string | null,
            salary_status: slip.team_payment_id ? (salaryStatus.get(slip.team_payment_id) ?? null) : null,
          } : null,
          legacy_salary: legacy ? { id: legacy.id as string, amount: Number(legacy.amount), status: legacy.status as string } : null,
        };
      });
    const closedRows = rows.filter((r) => r.payslip?.status === "closed");
    const sum = (k: "gross" | "net" | "inss" | "irrf" | "fgts") => round2(rows.reduce((s, r) => s + Number((r.calc as any)[k] || 0), 0));
    return {
      month: data.month,
      rows,
      totals: {
        gross: sum("gross"), net: sum("net"), inss: sum("inss"), irrf: sum("irrf"), fgts: sum("fgts"),
        employer: round2(rows.reduce((s, r) => s + Number((r.calc as any).employer?.total || 0), 0)),
        closed: closedRows.length,
      },
      guides_due: taxGuideDueDate(data.month),
      employer_inss_rate: Number(ctx.settings?.employer_inss_rate || 0),
    };
  });

// ============ variáveis do mês (rascunho) ============

const extraItem = z.object({
  label: z.string().trim().min(1).max(60),
  amount: z.number().min(0).max(1_000_000),
  type: z.enum(["earning", "deduction"]),
  taxable: z.boolean().optional(),
  ir_deductible: z.boolean().optional(),
});
const inputsSchema = z.object({
  absences_days: z.number().min(0).max(31).optional(),
  dsr_lost: z.number().min(0).max(6).optional(),
  late_hours: z.number().min(0).max(300).optional(),
  overtime50_hours: z.number().min(0).max(300).optional(),
  overtime100_hours: z.number().min(0).max(300).optional(),
  night_hours: z.number().min(0).max(300).optional(),
  extra_items: z.array(extraItem).max(20).optional(),
  notes: z.string().max(500).optional(),
});

export const savePayslipInputs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ member_id: uuid, month: monthSchema, inputs: inputsSchema }).parse(i))
  .handler(async ({ data, context }) => {
    const ctx = await loadMonth(context.supabase, context.userId, data.month);
    const m = ctx.members.find((x) => x.id === data.member_id);
    if (!m) throw new Error("Colaborador não encontrado");
    const slip = ctx.slips.get(m.id);
    if (slip?.status === "closed") throw new Error("O holerite deste mês já está fechado. Reabra para mudar.");
    const inputs = cleanInputs(data.inputs);
    const live = liveCalc(ctx, m, inputs);
    const row = {
      owner_id: context.userId, member_id: m.id, competence: ctx.start, status: "draft",
      employment_type: live.cfg?.employment_type ?? null, pay_date: live.payDate, inputs: inputs as unknown as Json,
      ...calcColumns(live.calc),
    };
    const res = slip
      ? await (context.supabase as Sb).from("dojo_team_payslips").update(row).eq("id", slip.id)
      : await (context.supabase as Sb).from("dojo_team_payslips").insert(row);
    if (res.error) throw new Error(res.error.message);
    return { calc: live.calc as unknown as Json };
  });

/** Cálculo ao vivo para o formulário de variáveis (sem gravar). */
export const previewPayslip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ member_id: uuid, month: monthSchema, inputs: inputsSchema }).parse(i))
  .handler(async ({ data, context }) => {
    const ctx = await loadMonth(context.supabase, context.userId, data.month);
    const m = ctx.members.find((x) => x.id === data.member_id);
    if (!m) throw new Error("Colaborador não encontrado");
    const live = liveCalc(ctx, m, cleanInputs(data.inputs));
    return { calc: live.calc as unknown as Json, pay_date: live.payDate };
  });

function calcColumns(c: CalcResult) {
  return {
    items: c.items as unknown as Json,
    gross: c.gross, total_deductions: c.totalDeductions, net: c.net,
    base_inss: c.baseInss, inss: c.inss, base_fgts: c.baseFgts, fgts: c.fgts, base_irrf: c.baseIrrf, irrf: c.irrf,
    employer_costs: c.employer as unknown as Json,
  };
}

// ============ fechar e reabrir ============

const MERGE_MARK = "holerite:";

export const closePayslips = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ month: monthSchema, member_ids: z.array(uuid).min(1).max(200) }).parse(i))
  .handler(async ({ data, context }) => {
    const sb: Sb = context.supabase;
    const ctx = await loadMonth(sb, context.userId, data.month);
    const { data: academy } = await sb
      .from("dojo_academy_profile")
      .select("legal_name, trade_name, cnpj, address, address_number, address_complement, neighborhood, city, state, zip, logo_url")
      .eq("owner_id", context.userId).maybeSingle();

    const done: string[] = [];
    const skipped: Array<{ member_id: string; reason: string }> = [];
    for (const id of data.member_ids) {
      const m = ctx.members.find((x) => x.id === id);
      if (!m) { skipped.push({ member_id: id, reason: "Colaborador não encontrado" }); continue; }
      const slip = ctx.slips.get(id);
      if (slip?.status === "closed") { skipped.push({ member_id: id, reason: `${m.full_name}: já fechado` }); continue; }
      if (legacySalary(ctx, id, slip)) {
        skipped.push({ member_id: id, reason: `${m.full_name}: já existe salário lançado neste mês (cancele-o para fechar com holerite)` });
        continue;
      }
      const live = liveCalc(ctx, m);
      if (!live.cfg) { skipped.push({ member_id: id, reason: `${m.full_name}: remuneração não configurada` }); continue; }
      const c = live.calc;

      const snapshot = {
        document: c.document,
        title: documentTitle(c.document),
        withholds: c.withholds,
        irrfRate: c.irrfRate,
        irrfMethod: c.irrfMethod,
        merged_payment_ids: c.mergedPaymentIds,
        table_year: Number(data.month.slice(0, 4)),
        hours: live.hours,
        classes: live.classes,
        member: {
          full_name: m.full_name, cpf: m.cpf, role: m.role, cbo: m.cbo, pis_pasep: m.pis_pasep,
          ctps_number: m.ctps_number, ctps_series: m.ctps_series, admission_date: m.admission_date,
        },
        config: {
          employment_type: live.cfg.employment_type ?? null, payment_type: live.cfg.payment_type,
          base_salary: live.cfg.base_salary, hourly_rate: live.cfg.hourly_rate, per_class_rate: live.cfg.per_class_rate,
          weekly_hours: live.cfg.weekly_hours, ir_dependents: live.cfg.ir_dependents,
          pix_key: live.cfg.pix_key, bank_name: live.cfg.bank_name, bank_agency: live.cfg.bank_agency, bank_account: live.cfg.bank_account,
          tax_id: live.cfg.tax_id,
        },
        company: academy ?? null,
      };

      // 1) salário (líquido) em Contas a pagar, vencendo na data de pagamento
      let paymentId: string | null = null;
      if (c.net > 0) {
        const { data: pay, error: payErr } = await sb.from("dojo_team_payments").insert({
          owner_id: context.userId, member_id: id, kind: "salary", reference_month: ctx.start,
          description: `Competência ${compLabel(data.month)} (holerite)`, amount: c.net,
          hours_worked: live.hours || null, classes_count: live.classes || null,
          due_date: live.payDate, status: "pending",
        }).select("id").single();
        if (payErr) { skipped.push({ member_id: id, reason: `${m.full_name}: ${payErr.message}` }); continue; }
        paymentId = pay.id;
        await ensureExpenseForPayment(sb, context.userId, pay.id);
      }

      // 2) holerite fechado
      const row = {
        owner_id: context.userId, member_id: id, competence: ctx.start, status: "closed",
        employment_type: live.cfg.employment_type ?? null, pay_date: live.payDate,
        inputs: live.inputs as unknown as Json, ...calcColumns(c), snapshot: snapshot as unknown as Json,
        team_payment_id: paymentId, closed_at: new Date().toISOString(),
      };
      const res = slip
        ? await sb.from("dojo_team_payslips").update(row).eq("id", slip.id).select("id").single()
        : await sb.from("dojo_team_payslips").insert(row).select("id").single();
      if (res.error) {
        if (paymentId) {
          await sb.from("dojo_team_payments").update({ status: "canceled" }).eq("id", paymentId);
          await sb.from("dojo_expenses").delete().eq("team_payment_id", paymentId);
        }
        skipped.push({ member_id: id, reason: `${m.full_name}: ${res.error.message}` });
        continue;
      }

      // 3) bônus/comissões pendentes passam a ser pagos junto com o salário
      for (const pid of c.mergedPaymentIds) {
        await sb.from("dojo_team_payments").update({ status: "canceled", notes: `${MERGE_MARK}${res.data.id}` }).eq("id", pid).eq("status", "pending");
        await sb.from("dojo_expenses").delete().eq("team_payment_id", pid);
      }

      await sb.from("dojo_team_history").insert({
        owner_id: context.userId, member_id: id, event_type: "payment",
        description: `Holerite de ${compLabel(data.month)} fechado: líquido ${c.net.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}, pagamento em ${live.payDate.split("-").reverse().join("/")}`,
        actor_user_id: context.userId,
      });
      done.push(id);
    }

    const guides = await refreshGuides(sb, context.userId, data.month, ctx.settings);
    return { closed: done.length, skipped, guides };
  });

export const reopenPayslip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const sb: Sb = context.supabase;
    const { data: slip, error } = await sb.from("dojo_team_payslips").select("*").eq("id", data.id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!slip || slip.status !== "closed") throw new Error("Holerite não encontrado ou não está fechado.");
    if (slip.team_payment_id) {
      const { data: pay } = await sb.from("dojo_team_payments").select("status").eq("id", slip.team_payment_id).maybeSingle();
      if (pay?.status === "paid") {
        throw new Error("O salário deste holerite já foi pago. Para reabrir, desfaça o pagamento em Financeiro › Contas a pagar ou cancele o lançamento.");
      }
      await sb.from("dojo_team_payments").update({ status: "canceled" }).eq("id", slip.team_payment_id);
      await sb.from("dojo_expenses").delete().eq("team_payment_id", slip.team_payment_id);
    }
    // Bônus/comissões incluídos voltam a ser lançamentos pendentes.
    const { data: merged } = await sb.from("dojo_team_payments").select("id").eq("notes", `${MERGE_MARK}${slip.id}`);
    for (const p of (merged ?? []) as any[]) {
      await sb.from("dojo_team_payments").update({ status: "pending", notes: null }).eq("id", p.id);
      await ensureExpenseForPayment(sb, context.userId, p.id);
    }
    const { error: upErr } = await sb.from("dojo_team_payslips")
      .update({ status: "draft", team_payment_id: null, closed_at: null, snapshot: {} as Json }).eq("id", slip.id);
    if (upErr) throw new Error(upErr.message);
    const month = String(slip.competence).slice(0, 7);
    await sb.from("dojo_team_history").insert({
      owner_id: context.userId, member_id: slip.member_id, event_type: "payment",
      description: `Holerite de ${compLabel(month)} reaberto (salário retirado de Contas a pagar)`,
      actor_user_id: context.userId,
    });
    const { data: settings } = await sb.from("dojo_hr_settings").select("*").eq("owner_id", context.userId).maybeSingle();
    await refreshGuides(sb, context.userId, month, settings);
    return { ok: true };
  });

/**
 * Guias da competência em Contas a pagar, somando os holerites fechados: FGTS (FGTS Digital) e INSS + IRRF retidos
 * + INSS patronal (DCTFWeb), vencendo no dia 20 do mês seguinte. Guia já paga não é alterada.
 */
async function refreshGuides(sb: Sb, ownerId: string, month: string, settings: any) {
  const start = monthStart(month);
  const { data: slips } = await sb.from("dojo_team_payslips").select("fgts, inss, irrf, employer_costs").eq("competence", start).eq("status", "closed");
  const list = (slips ?? []) as any[];
  const fgts = round2(list.reduce((s, x) => s + Number(x.fgts || 0), 0));
  const taxes = round2(list.reduce((s, x) => s + Number(x.inss || 0) + Number(x.irrf || 0) + Number(x.employer_costs?.inss || 0), 0));
  const create = settings ? settings.create_tax_guides !== false : true;
  const due = taxGuideDueDate(month);

  const { data: run } = await sb.from("dojo_team_payroll_runs").select("*").eq("owner_id", ownerId).eq("competence", start).maybeSingle();
  const upsertExpense = async (currentId: string | null, amount: number, description: string) => {
    if (currentId) {
      const { data: cur } = await sb.from("dojo_expenses").select("id, status").eq("id", currentId).maybeSingle();
      if (cur?.status === "paid") return cur.id as string;
      if (!create || amount <= 0) {
        if (cur) await sb.from("dojo_expenses").delete().eq("id", cur.id);
        return null;
      }
      if (cur) {
        await sb.from("dojo_expenses").update({ amount, description, due_date: due }).eq("id", cur.id);
        return cur.id as string;
      }
    }
    if (!create || amount <= 0) return null;
    const { data: ins } = await sb.from("dojo_expenses").insert({
      owner_id: ownerId, category: "Encargos da folha", description, amount, due_date: due, status: "pending",
    }).select("id").single();
    return (ins?.id as string) ?? null;
  };
  const fgtsId = await upsertExpense(run?.fgts_expense_id ?? null, fgts, `FGTS — competência ${compLabel(month)}`);
  const taxesId = await upsertExpense(run?.taxes_expense_id ?? null, taxes, `INSS e IRRF (DCTFWeb) — competência ${compLabel(month)}`);
  const row = { owner_id: ownerId, competence: start, fgts_expense_id: fgtsId, taxes_expense_id: taxesId, totals: { fgts, taxes, payslips: list.length } as Json };
  if (run) await sb.from("dojo_team_payroll_runs").update(row).eq("id", run.id);
  else if (list.length > 0) await sb.from("dojo_team_payroll_runs").insert(row);
  return { fgts, taxes, due, created: create };
}

// ============ holerites do colaborador e documento ============

export const listMemberPayslips = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ member_id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("dojo_team_payslips")
      .select("id, competence, status, employment_type, pay_date, gross, total_deductions, net, inss, irrf, fgts, team_payment_id, closed_at")
      .eq("member_id", data.member_id).neq("status", "canceled").order("competence", { ascending: false }).limit(60);
    if (error) throw new Error(error.message);
    const ids = (rows ?? []).map((r: any) => r.team_payment_id).filter(Boolean);
    const { data: pays } = ids.length
      ? await context.supabase.from("dojo_team_payments").select("id, status, paid_at").in("id", ids)
      : { data: [] as any[] };
    const byId = new Map(((pays ?? []) as any[]).map((p) => [p.id, p]));
    return (rows ?? []).map((r: any) => ({ ...r, salary: r.team_payment_id ? byId.get(r.team_payment_id) ?? null : null }));
  });

/** Dados para imprimir: holerite fechado (cópia gravada) ou prévia ao vivo do mês. */
export const getPayslipDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.union([
    z.object({ id: uuid }),
    z.object({ member_id: uuid, month: monthSchema }),
  ]).parse(i))
  .handler(async ({ data, context }) => {
    const sb: Sb = context.supabase;
    if ("id" in data) {
      const { data: s, error } = await sb.from("dojo_team_payslips").select("*").eq("id", data.id).maybeSingle();
      if (error) throw new Error(error.message);
      if (!s) throw new Error("Holerite não encontrado");
      if (s.status === "closed") {
        let paidAt: string | null = null;
        if (s.team_payment_id) {
          const { data: p } = await sb.from("dojo_team_payments").select("status, paid_at").eq("id", s.team_payment_id).maybeSingle();
          paidAt = p?.status === "paid" ? p.paid_at : null;
        }
        return {
          preview: false, competence: String(s.competence).slice(0, 7), pay_date: s.pay_date as string | null, paid_at: paidAt,
          calc: storedResult(s) as unknown as Json, snapshot: s.snapshot as Json,
        };
      }
      return buildLiveDoc(sb, context.userId, s.member_id, String(s.competence).slice(0, 7));
    }
    return buildLiveDoc(sb, context.userId, data.member_id, data.month);
  });

async function buildLiveDoc(sb: Sb, ownerId: string, memberId: string, month: string) {
  const ctx = await loadMonth(sb, ownerId, month);
  const m = ctx.members.find((x) => x.id === memberId);
  if (!m) throw new Error("Colaborador não encontrado");
  const live = liveCalc(ctx, m);
  const { data: academy } = await sb
    .from("dojo_academy_profile")
    .select("legal_name, trade_name, cnpj, address, address_number, address_complement, neighborhood, city, state, zip, logo_url")
    .eq("owner_id", ownerId).maybeSingle();
  const snapshot = {
    document: live.calc.document, title: documentTitle(live.calc.document), withholds: live.calc.withholds,
    irrfRate: live.calc.irrfRate, irrfMethod: live.calc.irrfMethod, hours: live.hours, classes: live.classes,
    member: {
      full_name: m.full_name, cpf: m.cpf, role: m.role, cbo: m.cbo, pis_pasep: m.pis_pasep,
      ctps_number: m.ctps_number, ctps_series: m.ctps_series, admission_date: m.admission_date,
    },
    config: live.cfg ? {
      employment_type: live.cfg.employment_type ?? null, payment_type: live.cfg.payment_type,
      pix_key: live.cfg.pix_key, bank_name: live.cfg.bank_name, bank_agency: live.cfg.bank_agency, bank_account: live.cfg.bank_account,
      tax_id: live.cfg.tax_id,
    } : null,
    company: academy ?? null,
  };
  return {
    preview: true, competence: month, pay_date: live.payDate as string | null, paid_at: null as string | null,
    calc: live.calc as unknown as Json, snapshot: snapshot as unknown as Json,
  };
}

// ============ ajustes de RH ============

export const getHrSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.from("dojo_hr_settings").select("*").eq("owner_id", context.userId).maybeSingle();
    return {
      employer_inss_rate: Number(data?.employer_inss_rate ?? 0),
      create_tax_guides: data ? data.create_tax_guides !== false : true,
      tax_tables: (data?.tax_tables ?? {}) as Json,
    };
  });

const inssBracket = z.object({ upTo: z.number().positive(), rate: z.number().min(0).max(100) });
const irrfBracket = z.object({ upTo: z.number().positive().nullable(), rate: z.number().min(0).max(100), deduction: z.number().min(0) });
const yearTable = z.object({
  minWage: z.number().positive().optional(),
  inss: z.array(inssBracket).min(1).max(10).optional(),
  irrf: z.array(irrfBracket).min(1).max(10).optional(),
  irrfDependent: z.number().min(0).optional(),
  irrfSimplified: z.number().min(0).optional(),
  familyAllowance: z.object({ quota: z.number().min(0), incomeLimit: z.number().min(0) }).optional(),
}).partial();

export const saveHrSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    employer_inss_rate: z.number().min(0).max(30),
    create_tax_guides: z.boolean(),
    year: z.number().int().min(2026).max(2100).optional(),
    table: yearTable.nullable().optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: cur } = await context.supabase.from("dojo_hr_settings").select("tax_tables").eq("owner_id", context.userId).maybeSingle();
    const tables = { ...((cur?.tax_tables as Record<string, unknown>) ?? {}) };
    if (data.year) {
      if (data.table && Object.keys(data.table).length) tables[String(data.year)] = data.table;
      else delete tables[String(data.year)];
    }
    const { error } = await (context.supabase as Sb).from("dojo_hr_settings").upsert({
      owner_id: context.userId,
      employer_inss_rate: data.employer_inss_rate,
      create_tax_guides: data.create_tax_guides,
      tax_tables: tables as Json,
    }, { onConflict: "owner_id" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

