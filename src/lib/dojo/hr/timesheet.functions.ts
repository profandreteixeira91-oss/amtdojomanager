/**
 * Ponto da equipe (Folha de Pagamento › Ponto): espelho do mês por colaborador, jornada contratual e envio do
 * resumo (faltas, atrasos, horas extras, adicional noturno) para as variáveis do holerite. Só o dono da academia.
 *
 * O registro é feito pela academia (lançamento por exceção ou transcrição da folha de ponto assinada). Marcação
 * eletrônica pelo próprio colaborador exige REP homologado (Portaria MTP 671/2021) e não é feita aqui.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { cleanInputs } from "./payroll-calc";
import { computeTimesheet, scheduleFrom, timesheetToInputs } from "./timesheet-calc";
import { addDays } from "./labor-dates";
import { saveDraftInputs, type Sb } from "./payroll.functions";

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, "Identificador inválido");
const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido");
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido").nullable().optional();

function bounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  return { start: `${month}-01`, end: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) };
}

async function loadTimesheet(sb: Sb, memberId: string, month: string) {
  const { start, end } = bounds(month);
  const [m, cfg, att, vac, slip] = await Promise.all([
    sb.from("dojo_team_members").select("id, full_name, role, status, admission_date, termination_date").eq("id", memberId).maybeSingle(),
    sb.from("dojo_team_payroll_config").select("employment_type, weekly_hours, work_schedule").eq("member_id", memberId).maybeSingle(),
    sb.from("dojo_team_attendance").select("id, work_date, status, entry_1, exit_1, entry_2, exit_2, justification")
      .eq("member_id", memberId).gte("work_date", start).lte("work_date", end).order("work_date"),
    sb.from("dojo_team_payslips").select("period_start, period_end").eq("member_id", memberId).eq("kind", "vacation")
      .eq("status", "closed").lte("period_start", end).gte("period_end", start),
    sb.from("dojo_team_payslips").select("id, status, inputs").eq("member_id", memberId).eq("kind", "monthly")
      .eq("competence", start).neq("status", "canceled").maybeSingle(),
  ]);
  if (m.error) throw new Error(m.error.message);
  if (!m.data) throw new Error("Colaborador não encontrado");
  const vacationDays: string[] = [];
  for (const v of (vac.data ?? []) as any[]) {
    for (let d = String(v.period_start); d <= String(v.period_end); d = addDays(d, 1)) if (d >= start && d <= end) vacationDays.push(d);
  }
  const weekly = Number(cfg.data?.weekly_hours || 44);
  const entries = ((att.data ?? []) as any[]).map((e) => ({
    ...e,
    entry_1: e.entry_1 ? String(e.entry_1).slice(0, 5) : null, exit_1: e.exit_1 ? String(e.exit_1).slice(0, 5) : null,
    entry_2: e.entry_2 ? String(e.entry_2).slice(0, 5) : null, exit_2: e.exit_2 ? String(e.exit_2).slice(0, 5) : null,
  }));
  return {
    member: m.data as any,
    config: (cfg.data ?? null) as any,
    weekly_hours: weekly,
    custom_schedule: !!cfg.data && Object.keys((cfg.data.work_schedule ?? {}) as object).length > 0,
    schedule: scheduleFrom(cfg.data?.work_schedule, weekly),
    entries,
    vacation_days: vacationDays,
    payslip: slip.data ? { id: slip.data.id as string, status: slip.data.status as string, inputs: cleanInputs(slip.data.inputs) } : null,
  };
}

export const getTimesheet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ member_id: uuid, month: monthSchema }).parse(i))
  .handler(async ({ data, context }) => {
    const t = await loadTimesheet(context.supabase, data.member_id, data.month);
    return t as unknown as {
      member: { id: string; full_name: string; role: string; status: string; admission_date: string | null; termination_date: string | null };
      config: { employment_type: string | null; weekly_hours: number } | null;
      weekly_hours: number; custom_schedule: boolean; schedule: Record<string, { start?: string | null; minutes: number }>;
      entries: Array<{ id: string; work_date: string; status: string; entry_1: string | null; exit_1: string | null; entry_2: string | null; exit_2: string | null; justification: string | null }>;
      vacation_days: string[];
      payslip: { id: string; status: string; inputs: Json } | null;
    };
  });

const minutesBetween = (a?: string | null, b?: string | null) => {
  if (!a || !b) return 0;
  const [ah, am] = a.split(":").map(Number);
  const [bh, bm] = b.split(":").map(Number);
  let d = bh * 60 + bm - (ah * 60 + am);
  if (d <= 0) d += 1440;
  return d;
};

/** Grava (ou limpa) o dia: "Trabalhou" sem horários e sem observação volta ao padrão da jornada. */
export const saveAttendanceDay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    member_id: uuid,
    work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    status: z.enum(["present", "absent", "late", "justified", "leave", "holiday", "day_off"]),
    entry_1: timeSchema, exit_1: timeSchema, entry_2: timeSchema, exit_2: timeSchema,
    justification: z.string().max(300).nullable().optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const sb: Sb = context.supabase;
    const { data: slip } = await sb.from("dojo_team_payslips").select("status").eq("member_id", data.member_id).eq("kind", "monthly")
      .eq("competence", `${data.work_date.slice(0, 7)}-01`).eq("status", "closed").maybeSingle();
    if (slip) throw new Error("O holerite deste mês já foi fechado. Reabra-o para mudar o ponto.");
    if ((data.entry_1 && !data.exit_1) || (!data.entry_1 && data.exit_1) || (data.entry_2 && !data.exit_2) || (!data.entry_2 && data.exit_2)) {
      throw new Error("Informe entrada e saída de cada período.");
    }
    const hasTimes = !!(data.entry_1 || data.entry_2);
    const note = data.justification?.trim() || null;
    if ((data.status === "present" || data.status === "late") && !hasTimes && !note) {
      await sb.from("dojo_team_attendance").delete().eq("member_id", data.member_id).eq("work_date", data.work_date);
      return { cleared: true };
    }
    const worked = minutesBetween(data.entry_1, data.exit_1) + minutesBetween(data.entry_2, data.exit_2);
    const keepTimes = data.status === "present" || data.status === "late" || data.status === "holiday" || data.status === "day_off";
    const row = {
      owner_id: context.userId, member_id: data.member_id, work_date: data.work_date, status: data.status,
      entry_1: keepTimes ? data.entry_1 ?? null : null, exit_1: keepTimes ? data.exit_1 ?? null : null,
      entry_2: keepTimes ? data.entry_2 ?? null : null, exit_2: keepTimes ? data.exit_2 ?? null : null,
      hours_worked: keepTimes && worked > 0 ? Math.round((worked / 60) * 100) / 100 : null,
      break_minutes: data.entry_2 && data.exit_1 ? Math.max(0, minutesBetween(data.exit_1, data.entry_2)) : 0,
      justification: note,
    };
    const { error } = await sb.from("dojo_team_attendance").upsert(row, { onConflict: "member_id,work_date" });
    if (error) throw new Error(error.message);
    return { cleared: false };
  });

const daySchema = z.object({ start: timeSchema, minutes: z.number().int().min(0).max(720) });

export const saveWorkSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    member_id: uuid,
    schedule: z.record(z.string().regex(/^[0-6]$/), daySchema).nullable(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const sb: Sb = context.supabase;
    const { data: cfg } = await sb.from("dojo_team_payroll_config").select("id").eq("member_id", data.member_id).maybeSingle();
    if (!cfg) throw new Error("Configure a remuneração do colaborador antes da jornada.");
    const clean: Record<string, { start: string | null; minutes: number }> = {};
    for (const [k, v] of Object.entries(data.schedule ?? {})) if (v.minutes > 0) clean[k] = { start: v.start ?? null, minutes: v.minutes };
    const weekly = Object.values(clean).reduce((s, d) => s + d.minutes, 0);
    if (data.schedule && weekly > 44 * 60) throw new Error("A jornada passa de 44 horas semanais (CF, art. 7º, XIII).");
    const patch: Record<string, unknown> = { work_schedule: (data.schedule ? clean : {}) as Json };
    if (data.schedule && weekly > 0) patch.weekly_hours = Math.round((weekly / 60) * 100) / 100;
    const { error } = await sb.from("dojo_team_payroll_config").update(patch).eq("id", cfg.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Leva o resumo do ponto para as variáveis do holerite do mês (mantém os itens avulsos e a observação). */
export const applyTimesheetToPayslip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ member_id: uuid, month: monthSchema }).parse(i))
  .handler(async ({ data, context }) => {
    const sb: Sb = context.supabase;
    const t = await loadTimesheet(sb, data.member_id, data.month);
    if (t.payslip?.status === "closed") throw new Error("O holerite deste mês já foi fechado. Reabra-o para levar o ponto.");
    const { summary } = computeTimesheet({
      month: data.month, schedule: t.schedule, entries: t.entries, vacationDays: new Set(t.vacation_days),
      admission: t.member.admission_date, termination: t.member.termination_date,
    });
    const fromPonto = timesheetToInputs(summary);
    const inputs = { ...(t.payslip?.inputs ?? {}), ...fromPonto };
    // O rascunho é gravado pelo mesmo caminho das variáveis (recalcula o holerite).
    await saveDraftInputs(sb, context.userId, data.member_id, data.month, inputs);
    return { inputs: fromPonto, summary };
  });
