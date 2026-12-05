/**
 * Ficha do colaborador › Remuneração e pagamentos › Férias e 13º: períodos aquisitivos com saldo e prazo, férias
 * programadas e recibos, 13º do ano e a rescisão (se houver). Só para CLT e aprendiz.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarDays, ExternalLink, Gift, Loader2, MoreHorizontal, Pencil, Plane, Printer, RotateCcw, Scale, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { closeVacation, getMemberLabor, reopenLaborDoc } from "@/lib/dojo/hr/labor.functions";
import { getPayslipDocument } from "@/lib/dojo/hr/payroll.functions";
import { terminationLabel } from "@/lib/dojo/hr/labor-calc";
import { printPayslip } from "@/lib/dojo/hr/payslip-print";
import { useDojoBranding } from "@/hooks/useDojoBranding";
import { cn } from "@/lib/utils";
import { EmptyState, Panel } from "@/components/dojo/student-profile/ui";
import { VacationDialog, type VacationPeriod } from "./VacationDialog";

const br = (d?: string | null) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—");
const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const PERIOD_STATE: Record<string, { label: string; cls: string }> = {
  acquiring: { label: "Em aquisição", cls: "bg-neutral-100 text-neutral-600 ring-neutral-200" },
  due: { label: "A conceder", cls: "bg-amber-50 text-amber-800 ring-amber-200" },
  expired: { label: "Vencidas", cls: "bg-rose-50 text-rose-700 ring-rose-200" },
  planned: { label: "Programadas", cls: "bg-sky-50 text-sky-700 ring-sky-200" },
  done: { label: "Gozadas", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};

export function docState(d: { status: string; payment?: { status: string } | null; net: number; details?: any }) {
  if (d.status === "draft") return { label: "Programada", cls: "bg-amber-50 text-amber-800 ring-amber-200" };
  if (d.details?.historical) return { label: "Fora do sistema", cls: "bg-neutral-100 text-neutral-600 ring-neutral-200" };
  if (d.payment?.status === "paid" || Number(d.net) === 0) return { label: "Pago", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" };
  return { label: "A pagar", cls: "bg-sky-50 text-sky-700 ring-sky-200" };
}

export function MemberLabor({ memberId, memberName, onTerminate }: { memberId: string; memberName: string; onTerminate: () => void }) {
  const qc = useQueryClient();
  const laborFn = useServerFn(getMemberLabor);
  const closeFn = useServerFn(closeVacation);
  const reopenFn = useServerFn(reopenLaborDoc);
  const docFn = useServerFn(getPayslipDocument);
  const { data: branding } = useDojoBranding();
  const q = useQuery({ queryKey: ["team-member-labor", memberId], queryFn: () => laborFn({ data: { member_id: memberId } }) });
  const [dialog, setDialog] = useState<{ editing: any | null } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toReopen, setToReopen] = useState<any | null>(null);

  const refresh = () => {
    for (const k of ["team-member-labor", "team-member-payslips", "team-member-payments", "team-member", "team-member-history", "payroll-month", "payroll-vacations", "payroll-thirteenth", "dojo-expenses"]) {
      qc.invalidateQueries({ queryKey: [k] });
    }
  };

  const print = async (id: string) => {
    setBusyId(id);
    try {
      printPayslip((await docFn({ data: { id } })) as any, branding);
    } catch (e: any) { toast.error(e?.message ?? "Não foi possível gerar o documento"); }
    finally { setBusyId(null); }
  };
  const close = async (id: string) => {
    setBusyId(id);
    try {
      const r: any = await closeFn({ data: { id } });
      toast.success("Recibo de férias fechado", { description: `Líquido ${brl(r.net)} em Contas a pagar para ${br(r.pay_date)}.` });
      refresh();
    } catch (e: any) { toast.error(e?.message); }
    finally { setBusyId(null); }
  };
  const reopen = async () => {
    const d = toReopen;
    setToReopen(null);
    if (!d) return;
    setBusyId(d.id);
    try {
      const r: any = await reopenFn({ data: { id: d.id } });
      toast.success(
        r.discarded ? "Férias descartadas"
          : d.kind === "termination" ? "Rescisão desfeita"
            : d.kind === "vacation" ? (d.details?.historical ? "Registro removido" : "Recibo reaberto: as férias voltaram a programadas")
              : "Parcela do 13º desfeita",
      );
      refresh();
    } catch (e: any) { toast.error(e?.message); }
    finally { setBusyId(null); }
  };

  if (q.isLoading) return <div className="py-10 text-center text-sm text-neutral-500">Carregando…</div>;
  if (q.isError) return <div className="py-10 text-center text-sm text-red-700">{(q.error as Error).message}</div>;
  const d: any = q.data;
  if (!d.clt) {
    return (
      <Panel title="Férias, 13º e rescisão" icon={Plane}>
        <EmptyState
          icon={Plane}
          title="Disponível para CLT e aprendiz"
          hint={d.has_config ? "O vínculo deste colaborador não é CLT. Mude em Remuneração se for o caso." : "Configure a remuneração e escolha o vínculo CLT."}
        />
      </Panel>
    );
  }
  const periods = d.periods as Array<VacationPeriod & { index: number }>;
  const terminated = d.member.status === "terminated";

  return (
    <div className="space-y-4">
      <Panel
        title="Períodos de férias"
        icon={CalendarDays}
        description="Cada 12 meses de trabalho dão direito a até 30 dias, que devem ser concedidos nos 12 meses seguintes."
        action={!terminated && periods.length > 0 ? <Button size="sm" onClick={() => setDialog({ editing: null })}><Plane className="mr-1 h-4 w-4" /> Programar férias</Button> : undefined}
      >
        {!d.member.admission_date ? (
          <EmptyState icon={CalendarDays} title="Informe a data de admissão" hint="Em Cadastro › Profissional. Ela define os períodos de férias, os avos do 13º e o aviso prévio." />
        ) : (
          <ul className="divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-200/80">
            {periods.slice().reverse().map((p) => {
              const st = PERIOD_STATE[p.state] ?? PERIOD_STATE.acquiring;
              return (
                <li key={p.start} className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-white px-3 py-2.5">
                  <div className="min-w-[12rem] flex-1">
                    <div className="text-sm font-medium text-neutral-900">{br(p.start)} a {br(p.end)}</div>
                    <div className="text-[11px] text-neutral-500">
                      Direito {p.entitled} dias · gozados {p.taken}{p.reserved ? ` · programados ${p.reserved}` : ""}
                      {p.complete ? ` · conceder até ${br(p.concessiveEnd)}` : ""}
                      {p.absences ? ` · ${p.absences} falta(s)` : ""}
                    </div>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-neutral-900">{p.complete ? `${p.balance} dias` : ""}</span>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1", st.cls)}>{st.label}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title="Férias programadas e recibos" icon={Plane}>
        {d.vacations.length === 0 ? (
          <EmptyState icon={Plane} title="Nenhuma férias registrada" hint="Programe as férias para gerar o aviso e o recibo." />
        ) : (
          <ul className="divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-200/80">
            {d.vacations.map((v: any) => {
              const st = docState(v);
              const busy = busyId === v.id;
              return (
                <li key={v.id} className="flex flex-wrap items-center gap-3 bg-white px-3 py-2.5">
                  <div className="min-w-[12rem] flex-1">
                    <div className="text-sm font-medium text-neutral-900">{br(v.period_start)} a {br(v.period_end)}</div>
                    <div className="text-[11px] text-neutral-500">
                      {v.details?.days} dias{v.details?.sold_days ? ` + ${v.details.sold_days} de abono` : ""} · período {br(v.details?.acq_start)}
                      {!v.details?.historical && ` · pagamento ${v.payment?.status === "paid" && v.payment.paid_at ? `feito em ${br(v.payment.paid_at)}` : `até ${br(v.pay_date)}`}`}
                    </div>
                  </div>
                  {!v.details?.historical && <span className="text-sm font-semibold tabular-nums text-neutral-950">{brl(v.net)}</span>}
                  <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1", st.cls)}>{st.label}</span>
                  <div className="flex items-center gap-1">
                    {v.status === "draft" && (
                      <Button size="sm" className="h-8" disabled={busy} onClick={() => void close(v.id)}>
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Fechar recibo"}
                      </Button>
                    )}
                    {!v.details?.historical && (
                      <Button size="sm" variant="outline" className="h-8" disabled={busy} onClick={() => void print(v.id)}>
                        <Printer className="mr-1 h-4 w-4" /> {v.status === "draft" ? "Prévia" : "Recibo"}
                      </Button>
                    )}
                    <DocMenu
                      doc={v}
                      onEdit={v.status === "draft" ? () => setDialog({ editing: { id: v.id, acq_start: v.details?.acq_start, start: v.period_start, days: Number(v.details?.days || 0), sold_days: Number(v.details?.sold_days || 0), notice_date: v.details?.notice_date ?? null } }) : undefined}
                      onReopen={() => setToReopen(v)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        title={`13º salário de ${d.thirteenth.year}`}
        icon={Gift}
        description={`${d.thirteenth.avos}/12 avos no ano. As parcelas são fechadas para toda a equipe em Folha de Pagamento › 13º salário.`}
        action={<Button size="sm" variant="outline" asChild><Link to="/dojo/app/team/payroll" search={{ aba: "decimo" }}><ExternalLink className="mr-1 h-4 w-4" /> 13º da equipe</Link></Button>}
      >
        {d.thirteenth.docs.length === 0 ? (
          <p className="px-1 text-xs text-neutral-500">Nenhuma parcela fechada ainda.</p>
        ) : (
          <ul className="divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-200/80">
            {d.thirteenth.docs.map((t: any) => {
              const st = docState(t);
              return (
                <li key={t.id} className="flex flex-wrap items-center gap-3 bg-white px-3 py-2.5">
                  <div className="min-w-[12rem] flex-1">
                    <div className="text-sm font-medium text-neutral-900">{t.kind === "thirteenth_1" ? "1ª parcela" : "2ª parcela"} · {t.competence.slice(0, 4)}</div>
                    <div className="text-[11px] text-neutral-500">Pagamento {t.payment?.status === "paid" && t.payment.paid_at ? `feito em ${br(t.payment.paid_at)}` : `em ${br(t.pay_date)}`}</div>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-neutral-950">{brl(t.net)}</span>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1", st.cls)}>{st.label}</span>
                  <Button size="sm" variant="outline" className="h-8" disabled={busyId === t.id} onClick={() => void print(t.id)}><Printer className="mr-1 h-4 w-4" /> Recibo</Button>
                  <DocMenu doc={t} onReopen={() => setToReopen(t)} />
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        title="Rescisão"
        icon={Scale}
        description="Calcula as verbas conforme o tipo de desligamento e gera o termo de rescisão."
        action={!d.termination && !terminated ? <Button size="sm" variant="outline" className="border-red-200 text-red-700 hover:bg-red-50" onClick={onTerminate}><Scale className="mr-1 h-4 w-4" /> Calcular rescisão</Button> : undefined}
      >
        {d.termination ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-neutral-200/80 bg-white px-3 py-2.5">
            <div className="min-w-[12rem] flex-1">
              <div className="text-sm font-medium text-neutral-900">{terminationLabel(d.termination.details?.type)}</div>
              <div className="text-[11px] text-neutral-500">Último dia {br(d.termination.details?.last_day)} · pagamento até {br(d.termination.pay_date)}</div>
            </div>
            <span className="text-sm font-semibold tabular-nums text-neutral-950">{brl(d.termination.net)}</span>
            <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1", docState(d.termination).cls)}>{docState(d.termination).label}</span>
            <Button size="sm" variant="outline" className="h-8" disabled={busyId === d.termination.id} onClick={() => void print(d.termination.id)}><Printer className="mr-1 h-4 w-4" /> Termo</Button>
            <DocMenu doc={d.termination} onReopen={() => setToReopen(d.termination)} />
          </div>
        ) : (
          <p className="px-1 text-xs text-neutral-500">{terminated ? "Desligado sem cálculo de rescisão pelo sistema." : "Nenhuma rescisão."}</p>
        )}
      </Panel>

      {dialog && (
        <VacationDialog
          open={!!dialog}
          onOpenChange={(v) => !v && setDialog(null)}
          memberId={memberId}
          memberName={memberName}
          periods={periods}
          editing={dialog.editing}
          onSaved={refresh}
        />
      )}

      <AlertDialog open={!!toReopen} onOpenChange={(v) => !v && setToReopen(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{toReopen?.status === "draft" ? "Descartar estas férias programadas?" : toReopen?.kind === "termination" ? "Desfazer a rescisão?" : "Reabrir este documento?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {toReopen?.status === "draft"
                ? "Os dias voltam para o saldo do período."
                : toReopen?.details?.historical
                  ? "O registro sai do histórico e os dias voltam para o saldo do período."
                  : toReopen?.kind === "termination"
                    ? "O pagamento e a guia do FGTS rescisório saem de Contas a pagar, o colaborador volta à situação anterior e o holerite do mês volta a rascunho."
                    : "O pagamento sai de Contas a pagar e as guias são recalculadas."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction className="bg-rose-600 hover:bg-rose-700" onClick={() => void reopen()}>Confirmar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function DocMenu({ doc, onEdit, onReopen }: { doc: any; onEdit?: () => void; onReopen: () => void }) {
  const paid = doc.payment?.status === "paid";
  if (paid && !onEdit) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Mais ações"><MoreHorizontal className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {onEdit && <DropdownMenuItem onClick={onEdit}><Pencil className="mr-2 h-4 w-4" /> Alterar</DropdownMenuItem>}
        {onEdit && <DropdownMenuSeparator />}
        {doc.status === "draft" ? (
          <DropdownMenuItem className="text-rose-600" onClick={onReopen}><Trash2 className="mr-2 h-4 w-4" /> Descartar</DropdownMenuItem>
        ) : !paid ? (
          <DropdownMenuItem onClick={onReopen}><RotateCcw className="mr-2 h-4 w-4" /> {doc.kind === "termination" ? "Desfazer rescisão" : doc.details?.historical ? "Remover registro" : "Reabrir"}</DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
