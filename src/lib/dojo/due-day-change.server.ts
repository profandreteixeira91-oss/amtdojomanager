/**
 * Troca do dia de vencimento de uma matrícula (ficha do aluno › Plano › Editar).
 *
 * Gravar só `due_day` não bastava: a rotina diária gerava a próxima mensalidade
 * pela data já agendada em `next_run_at`, ainda no dia antigo. Aqui:
 *  - `next_run_at` passa para o dia novo, no mesmo ciclo (`scheduledDueDate`);
 *  - as mensalidades desta matrícula já geradas, em aberto e ainda não
 *    vencidas, mudam para o dia novo no mesmo mês (também no AMT Pay). Uma que
 *    cairia no passado fica na data em que está: nada vence de repente.
 * Faturas pagas, vencidas ou lançadas à mão (sem matrícula) não mudam.
 */
import { todayISO } from "@/lib/dates";
import { dueDateInMonth, scheduledDueDate } from "@/lib/dojo/due-schedule";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export type DueDayChangeResult = {
  nextDueDate: string | null;
  movedInvoices: number;
  keptInvoices: number;
  warnings: string[];
};

export async function applyEnrollmentDueDayChange(
  db: Db,
  enrollment: { id: string; owner_id: string; next_run_at: string | null },
  dueDay: number,
): Promise<DueDayChangeResult> {
  const today = todayISO();
  const warnings: string[] = [];

  let nextDueDate: string | null = null;
  if (enrollment.next_run_at) {
    nextDueDate = scheduledDueDate(String(enrollment.next_run_at), dueDay, today);
    if (nextDueDate !== String(enrollment.next_run_at).slice(0, 10)) {
      const { error } = await db
        .from("dojo_enrollments")
        .update({ next_run_at: nextDueDate })
        .eq("id", enrollment.id);
      if (error) throw new Error(error.message);
    }
  }

  const { data: rows, error } = await db
    .from("dojo_invoices")
    .select("id, owner_id, student_id, amount, description, due_date, asaas_charge_id")
    .eq("enrollment_id", enrollment.id)
    .eq("status", "pending")
    .gte("due_date", today);
  if (error) throw new Error(error.message);

  let movedInvoices = 0;
  let keptInvoices = 0;
  let creds: Awaited<ReturnType<typeof loadCreds>> | undefined;
  for (const inv of (rows ?? []) as Array<{
    id: string;
    owner_id: string;
    amount: number;
    description: string | null;
    due_date: string;
    asaas_charge_id: string | null;
  }>) {
    const current = String(inv.due_date).slice(0, 10);
    const target = dueDateInMonth(current, dueDay);
    if (target === current) continue;
    if (target < today) {
      keptInvoices++;
      continue;
    }
    if (inv.asaas_charge_id) {
      creds ??= await loadCreds(inv.owner_id);
      if (creds?.mode === "subaccount") {
        try {
          const { asaasUpdateCharge } = await import("@/lib/asaas/client.server");
          const { loadInvoiceIdentity, buildBrandedChargeDescription } =
            await import("@/lib/dojo/invoice-branding.functions");
          const identity = await loadInvoiceIdentity(db, inv.owner_id);
          await asaasUpdateCharge(
            inv.asaas_charge_id,
            {
              billingType: "UNDEFINED",
              value: Number(inv.amount),
              dueDate: target,
              description: buildBrandedChargeDescription(
                identity,
                inv.description ?? "Mensalidade",
              ),
              split: creds.split,
            },
            creds.apiKey,
          );
        } catch (err) {
          // Cobrança já emitida que o AMT Pay não deixou mudar: fica como está.
          warnings.push(`${inv.id}: ${err instanceof Error ? err.message : String(err)}`);
          keptInvoices++;
          continue;
        }
      }
    }
    const { error: upErr } = await db
      .from("dojo_invoices")
      .update({ due_date: target })
      .eq("id", inv.id);
    if (upErr) {
      warnings.push(`${inv.id}: ${upErr.message}`);
      keptInvoices++;
      continue;
    }
    movedInvoices++;
  }

  if (warnings.length) console.warn("[due-day-change]", enrollment.id, warnings);
  return { nextDueDate, movedInvoices, keptInvoices, warnings };
}

async function loadCreds(ownerId: string) {
  const { getDojoAsaasCredentials } = await import("@/lib/asaas/dojo-credentials.server");
  return getDojoAsaasCredentials(ownerId).catch(() => null);
}
