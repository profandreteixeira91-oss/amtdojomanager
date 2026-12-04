/**
 * Dados dos relatórios financeiros (Financeiro › Relatórios) para um período escolhido pelo dono.
 *
 * Traz tudo o que pode cair no período: cobranças e contas a pagar com vencimento no período
 * OU pagas no período (com um dia de folga em cada ponta, porque `paid_at` é timestamp). O
 * recorte exato, no dia do Brasil, é feito na tela com as mesmas regras do resto do financeiro
 * (`cashDayISO`). Antes os relatórios usavam a lista da tela (últimas 3.000 cobranças e 500
 * contas a pagar), sem período.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { resolveDojoOwnerId } from "@/lib/dojo/owner-scope";
import { addDaysISO, diffDaysISO } from "@/lib/dates";

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const PAGE = 1000;
const MAX_ROWS = 50_000;
/** Limite do período: 5 anos. */
const MAX_SPAN_DAYS = 1830;

export type ReportInvoice = {
  id: string;
  student_id: string | null;
  description: string | null;
  amount: number;
  due_date: string | null;
  paid_at: string | null;
  status: string;
  method: string | null;
  student: { full_name: string | null; status: string | null } | null;
  enrollment: { plan: { name: string | null } | null } | null;
};

export type ReportExpense = {
  id: string;
  description: string | null;
  category: string | null;
  amount: number;
  due_date: string | null;
  paid_at: string | null;
  status: string;
  unit: { name: string | null } | null;
};

export type ReportClassLink = {
  student_id: string;
  class_name: string;
  modality: string | null;
  teacher: string | null;
};

async function fetchAll<T>(build: (from: number, to: number) => any): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; offset < MAX_ROWS; offset += PAGE) {
    const { data, error } = await build(offset, offset + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

export const getFinanceReportData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        from: z.string().regex(ISO_DAY, "Data inicial inválida"),
        to: z.string().regex(ISO_DAY, "Data final inválida"),
      })
      .refine((v) => v.from <= v.to, "A data inicial precisa ser antes da final")
      .refine((v) => diffDaysISO(v.from, v.to) <= MAX_SPAN_DAYS, "Escolha um período de até 5 anos")
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const ownerId = await resolveDojoOwnerId(context);
    const sb = context.supabase as any;
    const paidFrom = `"${addDaysISO(data.from, -1)}T00:00:00Z"`;
    const paidTo = `"${addDaysISO(data.to, 2)}T00:00:00Z"`;
    const inPeriod = `and(due_date.gte.${data.from},due_date.lte.${data.to}),and(paid_at.gte.${paidFrom},paid_at.lt.${paidTo})`;

    const [invoices, expenses] = await Promise.all([
      fetchAll<ReportInvoice>((a, b) =>
        sb
          .from("dojo_invoices")
          .select(
            "id, student_id, description, amount, due_date, paid_at, status, method, student:dojo_students(full_name, status), enrollment:dojo_enrollments(plan:dojo_plans(name))",
          )
          .eq("owner_id", ownerId)
          .or(inPeriod)
          .order("id")
          .range(a, b),
      ),
      fetchAll<ReportExpense>((a, b) =>
        sb
          .from("dojo_expenses")
          .select("id, description, category, amount, due_date, paid_at, status, unit:dojo_units(name)")
          .eq("owner_id", ownerId)
          .or(inPeriod)
          .order("id")
          .range(a, b),
      ),
    ]);

    // Turmas atuais dos alunos com cobrança paga: base dos relatórios por modalidade,
    // professor e turma (a cobrança não guarda a turma).
    const studentIds = [
      ...new Set(invoices.filter((i) => i.status === "paid" && i.student_id).map((i) => i.student_id as string)),
    ];
    const classes: ReportClassLink[] = [];
    for (let k = 0; k < studentIds.length; k += 200) {
      const { data: rows, error } = await sb
        .from("dojo_class_students")
        .select("student_id, class:dojo_classes(name, modality, teacher_name, teacher:dojo_team_members(full_name))")
        .eq("owner_id", ownerId)
        .eq("status", "active")
        .in("student_id", studentIds.slice(k, k + 200))
        .limit(5000);
      if (error) throw new Error(error.message);
      for (const r of (rows ?? []) as any[]) {
        if (!r.class) continue;
        classes.push({
          student_id: r.student_id,
          class_name: r.class.name ?? "Turma sem nome",
          modality: r.class.modality ?? null,
          teacher: r.class.teacher?.full_name ?? r.class.teacher_name ?? null,
        });
      }
    }

    return { from: data.from, to: data.to, invoices, expenses, classes };
  });
