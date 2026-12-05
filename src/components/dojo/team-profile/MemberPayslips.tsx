/** Holerites do colaborador (ficha › Remuneração e pagamentos › Holerites): mês corrente em prévia e os fechados. */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, FileText, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPayslipDocument, listMemberPayslips } from "@/lib/dojo/hr/payroll.functions";
import { employmentLabel } from "@/lib/dojo/hr/payroll-calc";
import { printPayslip } from "@/lib/dojo/hr/payslip-print";
import { useDojoBranding } from "@/hooks/useDojoBranding";
import { todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { EmptyState, Panel } from "@/components/dojo/student-profile/ui";
import { brl } from "./labels";

const brDay = (d?: string | null) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—");
const monthName = (m: string) => new Date(`${m.slice(0, 7)}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

export function MemberPayslips({ memberId, hasConfig }: { memberId: string; hasConfig: boolean }) {
  const listFn = useServerFn(listMemberPayslips);
  const docFn = useServerFn(getPayslipDocument);
  const { data: branding } = useDojoBranding();
  const q = useQuery({ queryKey: ["team-member-payslips", memberId], queryFn: () => listFn({ data: { member_id: memberId } }) });
  const [busyId, setBusyId] = useState<string | null>(null);
  const month = todayISO().slice(0, 7);
  const rows = (q.data ?? []) as any[];
  const hasCurrent = rows.some((r) => String(r.competence).startsWith(month));

  const print = async (key: string, payload: any) => {
    setBusyId(key);
    try {
      const d: any = await docFn({ data: payload });
      printPayslip(d, branding);
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível gerar o holerite");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Panel
      title="Holerites"
      icon={FileText}
      description="Os holerites são fechados na Folha de Pagamento. Aqui ficam para consultar e reimprimir."
      action={
        <Button size="sm" variant="outline" asChild>
          <Link to="/dojo/app/team/payroll"><ExternalLink className="mr-1 h-4 w-4" /> Folha</Link>
        </Button>
      }
    >
      {!hasConfig ? (
        <EmptyState icon={FileText} title="Configure a remuneração para gerar holerites" />
      ) : q.isLoading ? (
        <div className="py-8 text-center text-sm text-neutral-500">Carregando holerites…</div>
      ) : (
        <div className="space-y-2">
          {!hasCurrent && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-neutral-200 bg-neutral-50/60 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium capitalize text-neutral-900">{monthName(month)}</div>
                <div className="text-[11px] text-neutral-500">Ainda não fechado: a prévia usa os valores de hoje.</div>
              </div>
              <Button size="sm" variant="outline" disabled={busyId === "preview"} onClick={() => void print("preview", { member_id: memberId, month })}>
                {busyId === "preview" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Printer className="mr-1 h-4 w-4" />} Prévia
              </Button>
            </div>
          )}
          {rows.length === 0 ? (
            <p className="px-1 text-xs text-neutral-500">Nenhum holerite fechado ainda.</p>
          ) : (
            <ul className="divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-200/80">
              {rows.map((r) => {
                const closed = r.status === "closed";
                const paid = r.salary?.status === "paid";
                return (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 bg-white px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium capitalize text-neutral-900">{monthName(r.competence)}</div>
                      <div className="text-[11px] text-neutral-500">
                        {employmentLabel(r.employment_type)} · bruto {brl(r.gross)} · descontos {brl(r.total_deductions)}
                        {closed ? ` · pagamento ${paid && r.salary?.paid_at ? `feito em ${brDay(r.salary.paid_at)}` : `em ${brDay(r.pay_date)}`}` : ""}
                      </div>
                    </div>
                    <span className="text-sm font-semibold tabular-nums text-neutral-950">{brl(r.net)}</span>
                    <span className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1",
                      !closed ? "bg-amber-50 text-amber-800 ring-amber-200" : paid || Number(r.net) === 0 ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-sky-50 text-sky-700 ring-sky-200",
                    )}>
                      {!closed ? "Rascunho" : paid ? "Pago" : Number(r.net) === 0 ? "Fechado" : "A pagar"}
                    </span>
                    <Button size="sm" variant="outline" className="h-8" disabled={busyId === r.id} onClick={() => void print(r.id, { id: r.id })}>
                      {busyId === r.id ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Printer className="mr-1 h-4 w-4" />}
                      {closed ? "Holerite" : "Prévia"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Panel>
  );
}
