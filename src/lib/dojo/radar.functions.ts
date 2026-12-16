import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { PRESENT_STATUSES } from "@/lib/dojo/attendance-status";
import { addDaysISO, brDayStart, dayISO, todayISO } from "@/lib/dates";
import { ownerRecess } from "@/lib/dojo/recess.server";
import {
  ATTENDANCE_WINDOW_DAYS,
  buildRadar,
  PAYABLE_DAYS,
  TUITION_DAYS,
  type RadarAlert,
  type RadarStudent,
} from "@/lib/dojo/radar";

/**
 * Radar da Academia (página inicial do painel do dono): busca só o que os alertas usam e monta com `buildRadar`
 * (`radar.ts`, onde ficam as regras). Sempre da conta do dono logado e, com uma unidade escolhida, dessa unidade
 * (mais o que não tem unidade), como o resto da página inicial.
 */

const PAGE = 1000;
const MAX_ATTENDANCE_PAGES = 20;

export const dojoRadar = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z.object({ unitId: z.guid().nullable().optional() }).parse(i ?? {}),
  )
  .handler(async ({ data, context }): Promise<{ today: string; alerts: RadarAlert[] }> => {
    const sb = context.supabase;
    const owner = context.userId;
    const unit = data.unitId ?? null;
    const today = todayISO();
    const windowStart = brDayStart(addDaysISO(today, -ATTENDANCE_WINDOW_DAYS)).toISOString();
    // Com unidade escolhida: a unidade e o que não tem unidade (igual à lista de alunos da página inicial).
    const inUnit = <T extends { or: (f: string) => T }>(q: T): T =>
      unit ? q.or(`unit_id.eq.${unit},unit_id.is.null`) : q;

    const [students, invoices, expenses, proofs, contracts] = await Promise.all([
      inUnit(
        sb
          .from("dojo_students")
          .select("id, full_name, status, birth_date, created_at, frozen_until")
          .eq("owner_id", owner),
      ),
      inUnit(
        sb
          .from("dojo_invoices")
          .select("student_id, amount, due_date")
          .eq("owner_id", owner)
          .not("status", "in", "(paid,cancelled)")
          .lte("due_date", addDaysISO(today, TUITION_DAYS))
          .limit(5000),
      ),
      inUnit(
        sb
          .from("dojo_expenses")
          .select("description, amount, due_date")
          .eq("owner_id", owner)
          .not("status", "in", "(paid,cancelled)")
          .lte("due_date", addDaysISO(today, PAYABLE_DAYS))
          .limit(5000),
      ),
      sb
        .from("dojo_payment_proofs")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", owner)
        .eq("status", "pending_review"),
      sb
        .from("dojo_student_contracts")
        .select("student_id, sent_at")
        .eq("owner_id", owner)
        .eq("status", "sent")
        .is("signed_at", null)
        .is("cancelled_at", null),
    ]);
    for (const r of [students, invoices, expenses, contracts])
      if (r.error) throw new Error(r.error.message);

    // Última presença de cada aluno na janela, em dias do Brasil (o servidor roda em UTC).
    const lastCheckin: Record<string, string> = {};
    let checkinsInWindow = 0;
    for (let page = 0; page < MAX_ATTENDANCE_PAGES; page++) {
      const { data: rows, error } = await inUnit(
        sb
          .from("dojo_attendance")
          .select("student_id, checked_in_at")
          .eq("owner_id", owner)
          .in("status", PRESENT_STATUSES as unknown as string[])
          .gte("checked_in_at", windowStart)
          .not("student_id", "is", null),
      )
        .order("checked_in_at", { ascending: false })
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) throw new Error(error.message);
      for (const r of rows ?? []) {
        checkinsInWindow += 1;
        const id = r.student_id as string;
        if (!lastCheckin[id]) lastCheckin[id] = dayISO(r.checked_in_at);
      }
      if ((rows?.length ?? 0) < PAGE) break;
    }

    const studentRows = (students.data ?? []) as RadarStudent[];
    const ids = new Set(studentRows.map((s) => s.id));
    const alerts = buildRadar({
      today,
      students: studentRows,
      invoices: (
        (invoices.data ?? []) as { student_id: string | null; amount: number; due_date: string }[]
      ).map((i) => ({
        student_id: i.student_id,
        amount: Number(i.amount) || 0,
        due_date: i.due_date,
      })),
      expenses: (
        (expenses.data ?? []) as { description: string; amount: number; due_date: string }[]
      ).map((e) => ({
        description: e.description,
        amount: Number(e.amount) || 0,
        due_date: e.due_date,
      })),
      lastCheckin,
      checkinsInWindow,
      proofsToReview: proofs.count ?? 0,
      // Contrato de aluno de outra unidade não entra quando há unidade escolhida.
      contractsUnsigned: (
        (contracts.data ?? []) as { student_id: string; sent_at: string | null }[]
      ).filter((c) => ids.has(c.student_id)),
      recess: await ownerRecess(sb, owner, addDaysISO(today, -ATTENDANCE_WINDOW_DAYS)),
    });
    return { today, alerts };
  });
