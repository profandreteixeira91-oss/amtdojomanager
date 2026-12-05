/**
 * Folha de Pagamento › Férias: quem tem férias a conceder, prazos do período concessivo e férias programadas da
 * equipe CLT. Programar abre o mesmo formulário da ficha do colaborador.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Info, Loader2, Plane, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { closeVacation, getMemberLabor, getVacationsOverview } from "@/lib/dojo/hr/labor.functions";
import { getPayslipDocument } from "@/lib/dojo/hr/payroll.functions";
import { printPayslip } from "@/lib/dojo/hr/payslip-print";
import { addDays } from "@/lib/dojo/hr/labor-dates";
import { useDojoBranding } from "@/hooks/useDojoBranding";
import { cn } from "@/lib/utils";
import { EmptyState, Panel } from "@/components/dojo/student-profile/ui";
import { VacationDialog } from "./VacationDialog";
import { docState } from "./MemberLabor";

const br = (d?: string | null) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—");
const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function PayrollVacations() {
  const qc = useQueryClient();
  const overviewFn = useServerFn(getVacationsOverview);
  const laborFn = useServerFn(getMemberLabor);
  const closeFn = useServerFn(closeVacation);
  const docFn = useServerFn(getPayslipDocument);
  const { data: branding } = useDojoBranding();
  const q = useQuery({ queryKey: ["payroll-vacations"], queryFn: () => overviewFn() });
  const [dialog, setDialog] = useState<{ memberId: string; name: string; periods: any[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = () => {
    for (const k of ["payroll-vacations", "payroll-month", "team-member-labor", "team-member-payslips", "team-payments", "dojo-expenses"]) qc.invalidateQueries({ queryKey: [k] });
  };
  const program = async (r: any) => {
    setBusy(r.member_id);
    try {
      const d: any = await laborFn({ data: { member_id: r.member_id } });
      setDialog({ memberId: r.member_id, name: r.full_name, periods: d.periods });
    } catch (e: any) { toast.error(e?.message); }
    finally { setBusy(null); }
  };
  const close = async (id: string) => {
    setBusy(id);
    try {
      const r: any = await closeFn({ data: { id } });
      toast.success("Recibo de férias fechado", { description: `Líquido ${brl(r.net)} em Contas a pagar para ${br(r.pay_date)}.` });
      refresh();
    } catch (e: any) { toast.error(e?.message); }
    finally { setBusy(null); }
  };
  const print = async (id: string) => {
    setBusy(id);
    try { printPayslip((await docFn({ data: { id } })) as any, branding); }
    catch (e: any) { toast.error(e?.message); }
    finally { setBusy(null); }
  };

  const rows = ((q.data?.rows ?? []) as any[]);
  const today = q.data?.today ?? "";
  const soon = today ? addDays(today, 60) : "";

  return (
    <Panel
      title="Férias da equipe"
      icon={Plane}
      description="Saldo de cada colaborador CLT, prazo para conceder (depois dele as férias são pagas em dobro) e férias programadas."
      bodyClassName="px-0 sm:px-0"
    >
      {q.isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-neutral-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>
      ) : rows.length === 0 ? (
        <div className="px-5"><EmptyState icon={Plane} title="Nenhum colaborador CLT" hint="Férias com recibo valem para vínculo CLT e aprendiz (Remuneração › Vínculo)." /></div>
      ) : (
        <ul className="divide-y divide-neutral-100 border-y border-neutral-100">
          {rows.map((r) => {
            const urgent = r.expired || (r.next_deadline && r.next_deadline <= soon);
            return (
              <li key={r.member_id} className="flex flex-col gap-2 px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:gap-4">
                <div className="min-w-0 flex-1">
                  <Link to="/dojo/app/team/$id" params={{ id: r.member_id }} search={{ aba: "financeiro", sub: "ferias" }} className="font-medium text-neutral-900 hover:text-red-700 hover:underline">
                    {r.full_name}
                  </Link>
                  <div className="text-[11px] text-neutral-500">
                    {!r.admission_date ? "Sem data de admissão" : r.current
                      ? `Período ${br(r.current.start)} a ${br(r.current.end)}${r.current.complete ? "" : " (em aquisição)"}`
                      : "—"}
                    {r.on_vacation && <span className="ml-1.5 rounded-full bg-sky-50 px-1.5 py-px text-[10px] font-semibold text-sky-700 ring-1 ring-sky-200">Em férias</span>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
                  <span className="text-neutral-600">A conceder <b className="tabular-nums text-neutral-900">{r.due_days} dias</b></span>
                  {r.next_deadline && (
                    <span className={cn("inline-flex items-center gap-1", urgent ? "font-semibold text-rose-700" : "text-neutral-600")}>
                      {urgent && <AlertTriangle className="h-3.5 w-3.5" />}
                      {r.expired ? "Prazo vencido em" : "Conceder até"} {br(r.next_deadline)}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {r.vacations.map((v: any) => {
                    const st = docState(v);
                    return (
                      <span key={v.id} className="inline-flex items-center gap-1 rounded-full bg-white py-0.5 pl-2 pr-0.5 text-[11px] ring-1 ring-neutral-200">
                        {br(v.period_start)}
                        <span className={cn("rounded-full px-1.5 py-px text-[10px] font-semibold ring-1", st.cls)}>{st.label}</span>
                        {v.status === "draft" ? (
                          <Button size="sm" variant="ghost" className="h-6 px-1.5 text-[11px]" disabled={busy === v.id} onClick={() => void close(v.id)}>Fechar</Button>
                        ) : (
                          <Button size="icon" variant="ghost" className="h-6 w-6" aria-label="Imprimir recibo" disabled={busy === v.id} onClick={() => void print(v.id)}><Printer className="h-3.5 w-3.5" /></Button>
                        )}
                      </span>
                    );
                  })}
                  <Button size="sm" variant="outline" className="h-8" disabled={!r.admission_date || busy === r.member_id} onClick={() => void program(r)}>
                    {busy === r.member_id ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Plane className="mr-1 h-4 w-4" />} Programar
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mx-4 mt-4 flex items-start gap-2 rounded-xl bg-neutral-50 px-3 py-2.5 text-[11px] leading-relaxed text-neutral-600 sm:mx-5">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          Férias = salário + média das variáveis dos últimos 12 meses, com 1/3. Pagamento até 2 dias antes do início e aviso com 30 dias.
          Podem ser divididas em até 3 períodos (um com 14 dias ou mais, os outros com 5 ou mais). No mês das férias, o holerite paga só os dias trabalhados.
          {q.data?.no_admission ? ` ${q.data.no_admission} colaborador(es) sem data de admissão.` : ""}
        </span>
      </div>
      {dialog && (
        <VacationDialog
          open={!!dialog}
          onOpenChange={(v) => !v && setDialog(null)}
          memberId={dialog.memberId}
          memberName={dialog.name}
          periods={dialog.periods}
          onSaved={refresh}
        />
      )}
    </Panel>
  );
}
