import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle, Ban, Calculator, CheckCircle2, Clock, FileText, Gift, Info, Landmark, Loader2, Lock, MoreHorizontal,
  Plane, Plus, Printer, RotateCcw, Settings2, SlidersHorizontal, Wallet,
} from "lucide-react";

import { deletePayment, listPayments, markPaymentPaid, upsertPayment } from "@/lib/dojo/team.functions";
import {
  closePayslips, getPayrollMonth, getPayslipDocument, reopenPayslip,
} from "@/lib/dojo/hr/payroll.functions";
import { employmentLabel, type CalcResult } from "@/lib/dojo/hr/payroll-calc";
import { printPayslip } from "@/lib/dojo/hr/payslip-print";
import { openBrandedPrintDocument } from "@/lib/dojo/print-document";
import { useDojoBranding } from "@/hooks/useDojoBranding";
import { todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

import { DojoPageShell } from "@/components/dojo/DojoPageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Kpi, Panel, SubNav, EmptyState, Field, SELECT_CLS } from "@/components/dojo/student-profile/ui";
import { PayslipInputsDialog } from "@/components/dojo/team-profile/PayslipInputsDialog";
import { PayslipBreakdown } from "@/components/dojo/team-profile/PayslipBreakdown";
import { HrSettingsDialog } from "@/components/dojo/team-profile/HrSettingsDialog";
import { paymentStatus } from "@/components/dojo/team-profile/MemberPayments";
import { paymentKindLabel, roleLabel } from "@/components/dojo/team-profile/labels";
import { PayrollVacations } from "@/components/dojo/team-profile/PayrollVacations";
import { PayrollThirteenth } from "@/components/dojo/team-profile/PayrollThirteenth";
import { PayrollTimesheet } from "@/components/dojo/team-profile/PayrollTimesheet";

const TABS = ["holerites", "ponto", "ferias", "decimo", "lancamentos"] as const;
type Tab = (typeof TABS)[number];
const searchSchema = z.object({ aba: z.enum(TABS).optional().catch(undefined) });

export const Route = createFileRoute("/dojo/app/team/payroll")({
  head: () => ({
    meta: [
      { title: "Folha de Pagamento — AMT Dojo Manager" },
      { name: "description", content: "Holerites, ponto, férias, 13º salário, encargos e pagamentos da equipe da academia." },
    ],
  }),
  validateSearch: (s) => searchSchema.parse(s),
  component: PayrollPage,
});

const brl = (v: number) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brDay = (d?: string | null) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—");
const monthLabel = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

type Row = {
  member_id: string; full_name: string; role: string; status: string; photo_url: string | null; has_config: boolean;
  employment_type: string | null; payment_type: string | null; pay_date: string | null; pay_rule: string;
  hours: number; classes: number; vacation_days: number; inputs: any; calc: CalcResult;
  payslip: { id: string; status: string; closed_at: string | null; salary_status: string | null } | null;
  legacy_salary: { id: string; amount: number; status: string } | null;
};

function rowState(r: Row): { label: string; cls: string; closable: boolean } {
  if (r.payslip?.status === "closed") {
    return r.payslip.salary_status === "paid" || r.calc.net === 0
      ? { label: r.calc.net === 0 ? "Fechado" : "Pago", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", closable: false }
      : { label: "Fechado · a pagar", cls: "bg-sky-50 text-sky-700 ring-sky-200", closable: false };
  }
  if (!r.has_config) return { label: "Configurar", cls: "bg-neutral-100 text-neutral-600 ring-neutral-200", closable: false };
  if (r.legacy_salary) return { label: "Salário já lançado", cls: "bg-amber-50 text-amber-800 ring-amber-200", closable: false };
  return { label: r.payslip ? "Rascunho" : "A fechar", cls: "bg-amber-50 text-amber-800 ring-amber-200", closable: true };
}

function PayrollPage() {
  const qc = useQueryClient();
  const { data: branding } = useDojoBranding();
  const monthFn = useServerFn(getPayrollMonth);
  const closeFn = useServerFn(closePayslips);
  const reopenFn = useServerFn(reopenPayslip);
  const docFn = useServerFn(getPayslipDocument);
  const listFn = useServerFn(listPayments);

  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const search = Route.useSearch();
  const navigate = useNavigate();
  const tab: Tab = search.aba ?? "holerites";
  const setTab = (k: Tab) => navigate({ to: "/dojo/app/team/payroll", search: { aba: k === "holerites" ? undefined : k }, replace: true });
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [inputsFor, setInputsFor] = useState<Row | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [toReopen, setToReopen] = useState<Row | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [extraOpen, setExtraOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const q = useQuery({ queryKey: ["payroll-month", month], queryFn: () => monthFn({ data: { month } }) });
  const payments = useQuery({ queryKey: ["team-payments", month], queryFn: () => listFn({ data: { month } }) });
  const rows = ((q.data?.rows ?? []) as unknown as Row[]);
  const totals = q.data?.totals;

  const closable = useMemo(() => rows.filter((r) => rowState(r).closable), [rows]);
  const chosen = closable.filter((r) => selected[r.member_id]);
  const chosenNet = chosen.reduce((s, r) => s + Number(r.calc.net || 0), 0);
  const chosenFgts = chosen.reduce((s, r) => s + Number(r.calc.fgts || 0), 0);
  const chosenTaxes = chosen.reduce((s, r) => s + Number(r.calc.inss || 0) + Number(r.calc.irrf || 0) + Number(r.calc.employer?.inss || 0), 0);

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ["payroll-month"] });
    qc.invalidateQueries({ queryKey: ["team-payments"] });
    qc.invalidateQueries({ queryKey: ["team-dashboard"] });
    qc.invalidateQueries({ queryKey: ["team-member-payments"] });
    qc.invalidateQueries({ queryKey: ["team-member-payslips"] });
    qc.invalidateQueries({ queryKey: ["dojo-expenses"] });
    qc.invalidateQueries({ queryKey: ["dojo-finance"] });
  };

  const doClose = async () => {
    setConfirmClose(false);
    setBusy(true);
    try {
      const r: any = await closeFn({ data: { month, member_ids: chosen.map((x) => x.member_id) } });
      if (r.closed) {
        toast.success(`${r.closed} ${r.closed === 1 ? "holerite fechado" : "holerites fechados"}`, {
          description: `Salários em Contas a pagar na data de pagamento.${r.guides?.created && (r.guides.fgts || r.guides.taxes) ? ` Guias: FGTS ${brl(r.guides.fgts)} e INSS/IRRF ${brl(r.guides.taxes)}, vencendo em ${brDay(r.guides.due)}.` : ""}`,
          duration: 9000,
        });
      }
      for (const s of r.skipped ?? []) toast.warning(s.reason);
      setSelected({});
      refreshAll();
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível fechar");
    } finally {
      setBusy(false);
    }
  };

  const doReopen = async () => {
    const r = toReopen;
    setToReopen(null);
    if (!r?.payslip) return;
    setBusy(true);
    try {
      await reopenFn({ data: { id: r.payslip.id } });
      toast.success("Holerite reaberto", { description: "O salário saiu de Contas a pagar e o holerite voltou a rascunho." });
      refreshAll();
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível reabrir");
    } finally {
      setBusy(false);
    }
  };

  const print = async (r: Row) => {
    try {
      const d: any = await docFn({ data: r.payslip?.status === "closed" ? { id: r.payslip.id } : { member_id: r.member_id, month } });
      printPayslip(d, branding);
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível gerar o holerite");
    }
  };

  const allChecked = closable.length > 0 && chosen.length === closable.length;
  const year = Number(month.slice(0, 4));

  return (
    <DojoPageShell
      icon={Wallet}
      eyebrow="Equipe"
      title="Folha de Pagamento"
      description="Holerites conforme a CLT, ponto, férias, 13º salário, encargos e pagamentos da equipe."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value || todayISO().slice(0, 7))} className="w-[170px]" aria-label="Competência" />
          <Button variant="outline" onClick={() => setExtraOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> Lançamento avulso</Button>
          <Button variant="outline" onClick={() => setSettingsOpen(true)}><Settings2 className="mr-1.5 h-4 w-4" /> Tabelas e encargos</Button>
          <Button variant="outline" asChild><Link to="/dojo/app/team">Equipe</Link></Button>
        </div>
      }
    >
      <div className="-mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
        <Kpi icon={Calculator} label="Proventos do mês" value={totals ? brl(totals.gross) : "…"} hint={`${rows.length} colaborador(es)`} />
        <Kpi icon={Wallet} label="Líquido a pagar" value={totals ? brl(totals.net) : "…"} hint={totals ? `${totals.closed} de ${rows.length} fechado(s)` : undefined} />
        <Kpi icon={Landmark} label="Retenções (INSS + IRRF)" value={totals ? brl(totals.inss + totals.irrf) : "…"} hint={q.data ? `guia vence ${brDay(q.data.guides_due)}` : undefined} />
        <Kpi icon={FileText} label="Encargos da academia" value={totals ? brl(totals.employer) : "…"} hint={q.data ? `FGTS ${brl(totals?.fgts ?? 0)}${q.data.employer_inss_rate ? ` + INSS ${String(q.data.employer_inss_rate).replace(".", ",")}%` : ""}` : undefined} />
      </div>

      <SubNav<Tab>
        items={[
          { key: "holerites", label: "Holerites do mês", icon: FileText, badge: closable.length || null },
          { key: "ponto", label: "Ponto", icon: Clock },
          { key: "ferias", label: "Férias", icon: Plane },
          { key: "decimo", label: "13º salário", icon: Gift },
          { key: "lancamentos", label: "Lançamentos do mês", icon: Wallet, badge: (payments.data ?? []).filter((p: any) => p.status !== "canceled").length || null },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "holerites" && (
        <Panel
          title="Holerites"
          icon={FileText}
          description={`${monthLabel(month).replace(/^./, (c) => c.toUpperCase())}: ajuste as variáveis, confira e feche. O líquido vai para Contas a pagar na data de pagamento de cada um.`}
          action={
            <Button onClick={() => setConfirmClose(true)} disabled={chosen.length === 0 || busy}>
              {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Lock className="mr-1.5 h-4 w-4" />}
              Fechar {chosen.length ? `(${chosen.length})` : "folha"}
            </Button>
          }
          bodyClassName="px-0 sm:px-0"
        >
          {q.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-neutral-500"><Loader2 className="h-4 w-4 animate-spin" /> Calculando holerites…</div>
          ) : q.isError ? (
            <div className="px-5 py-8 text-center text-sm text-red-700">{(q.error as Error)?.message}</div>
          ) : rows.length === 0 ? (
            <div className="px-5"><EmptyState icon={FileText} title="Nenhum colaborador ativo no mês" /></div>
          ) : (
            <>
            <ul className="divide-y divide-neutral-100 border-y border-neutral-100 md:hidden">
              {rows.map((r) => {
                const st = rowState(r);
                const closed = r.payslip?.status === "closed";
                return (
                  <li key={r.member_id} className="flex gap-3 px-4 py-3">
                    <Checkbox
                      className="mt-1"
                      checked={!!selected[r.member_id]}
                      disabled={!st.closable}
                      onCheckedChange={(v) => setSelected((x) => ({ ...x, [r.member_id]: !!v }))}
                      aria-label={`Selecionar ${r.full_name}`}
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link to="/dojo/app/team/$id" params={{ id: r.member_id }} search={{ aba: "financeiro", sub: "holerites" }} className="block truncate font-medium text-neutral-900">{r.full_name}</Link>
                          <div className="text-[11px] text-neutral-500">{r.has_config ? employmentLabel(r.employment_type) : "sem remuneração"} · pagamento {brDay(r.pay_date)}</div>
                        </div>
                        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1", st.cls)}>{st.label}</span>
                      </div>
                      <div className="flex items-end justify-between gap-2">
                        <div className="text-[11px] text-neutral-500">
                          Proventos {brl(r.calc.gross)}<br />Descontos {brl(r.calc.totalDeductions)}
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] uppercase tracking-wide text-neutral-500">Líquido</div>
                          <div className="text-base font-bold tabular-nums text-neutral-950">{brl(r.calc.net)}</div>
                        </div>
                      </div>
                      <RowActions r={r} closed={closed} onInputs={() => setInputsFor(r)} onDetail={() => setDetail(r)} onPrint={() => void print(r)} onReopen={() => setToReopen(r)} full />
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="border-y border-neutral-100 bg-neutral-50/80 text-[11px] uppercase tracking-wide text-neutral-500">
                  <tr>
                    <th className="w-10 px-4 py-2 text-left">
                      <Checkbox
                        checked={allChecked}
                        disabled={closable.length === 0}
                        onCheckedChange={(v) => setSelected(v ? Object.fromEntries(closable.map((r) => [r.member_id, true])) : {})}
                        aria-label="Selecionar todos"
                      />
                    </th>
                    <th className="px-2 py-2 text-left">Colaborador</th>
                    <th className="px-2 py-2 text-right">Proventos</th>
                    <th className="px-2 py-2 text-right">Descontos</th>
                    <th className="px-2 py-2 text-right">Líquido</th>
                    <th className="px-2 py-2 text-left">Pagamento</th>
                    <th className="px-2 py-2 text-left">Situação</th>
                    <th className="px-4 py-2 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {rows.map((r) => {
                    const st = rowState(r);
                    const closed = r.payslip?.status === "closed";
                    return (
                      <tr key={r.member_id} className="hover:bg-neutral-50/60">
                        <td className="px-4 py-2.5">
                          <Checkbox
                            checked={!!selected[r.member_id]}
                            disabled={!st.closable}
                            onCheckedChange={(v) => setSelected((s) => ({ ...s, [r.member_id]: !!v }))}
                            aria-label={`Selecionar ${r.full_name}`}
                          />
                        </td>
                        <td className="px-2 py-2.5">
                          <Link to="/dojo/app/team/$id" params={{ id: r.member_id }} search={{ aba: "financeiro", sub: "holerites" }} className="font-medium text-neutral-900 hover:text-red-700 hover:underline">
                            {r.full_name}
                          </Link>
                          <div className="text-[11px] text-neutral-500">
                            {roleLabel(r.role)} · {r.has_config ? employmentLabel(r.employment_type) : "sem remuneração"}
                            {r.vacation_days > 0 && ` · férias ${r.vacation_days} dia(s)`}
                            {r.calc.warnings.length > 0 && !closed && <AlertTriangle className="ml-1 inline h-3 w-3 text-amber-600" aria-label="Há avisos no cálculo" />}
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-right tabular-nums">{brl(r.calc.gross)}</td>
                        <td className="px-2 py-2.5 text-right tabular-nums text-rose-600">{r.calc.totalDeductions ? `− ${brl(r.calc.totalDeductions)}` : "—"}</td>
                        <td className="px-2 py-2.5 text-right font-semibold tabular-nums text-neutral-950">{brl(r.calc.net)}</td>
                        <td className="px-2 py-2.5 text-[12px] text-neutral-700" title={r.pay_rule}>{brDay(r.pay_date)}</td>
                        <td className="px-2 py-2.5"><span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1", st.cls)}>{st.label}</span></td>
                        <td className="px-4 py-2.5">
                          <RowActions r={r} closed={closed} onInputs={() => setInputsFor(r)} onDetail={() => setDetail(r)} onPrint={() => void print(r)} onReopen={() => setToReopen(r)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
          <div className="mx-4 mt-4 flex items-start gap-2 rounded-xl bg-neutral-50 px-3 py-2.5 text-[11px] leading-relaxed text-neutral-600 sm:mx-5">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              INSS e IRRF pelas tabelas de {year} (com a redução da Lei 15.270), FGTS, DSR, horas extras, faltas, salário-família e vale-transporte.
              Bônus, comissões e horas extras lançados no mês entram no holerite de quem tem retenção. O envio de eSocial, FGTS Digital e DCTFWeb continua com seu contador:
              imprima os holerites ou passe os totais desta tela.
            </span>
          </div>
        </Panel>
      )}

      {tab === "ponto" && <PayrollTimesheet month={month} members={rows.filter((r) => r.has_config)} />}
      {tab === "ferias" && <PayrollVacations />}
      {tab === "decimo" && <PayrollThirteenth year={year} />}

      {tab === "lancamentos" && (
        <MonthPayments month={month} payments={(payments.data ?? []) as any[]} loading={payments.isLoading} onChanged={refreshAll} branding={branding} />
      )}

      {inputsFor && (
        <PayslipInputsDialog
          open={!!inputsFor}
          onOpenChange={(v) => !v && setInputsFor(null)}
          memberId={inputsFor.member_id}
          memberName={inputsFor.full_name}
          month={month}
          employment={inputsFor.employment_type}
          initial={inputsFor.inputs ?? {}}
          onSaved={refreshAll}
        />
      )}

      <Dialog open={!!detail} onOpenChange={(v) => !v && setDetail(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{detail?.full_name}</DialogTitle>
            <DialogDescription>
              {detail ? `${monthLabel(month)} · ${employmentLabel(detail.employment_type)} · pagamento em ${brDay(detail.pay_date)} (${detail.pay_rule})` : ""}
            </DialogDescription>
          </DialogHeader>
          {detail && <PayslipBreakdown calc={detail.calc} />}
          <DialogFooter className="gap-2 sm:gap-0">
            {detail?.has_config && (
              <Button variant="outline" onClick={() => detail && void print(detail)}><Printer className="mr-1.5 h-4 w-4" /> Holerite</Button>
            )}
            <Button onClick={() => setDetail(null)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Fechar {chosen.length} {chosen.length === 1 ? "holerite" : "holerites"} de {monthLabel(month)}?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>Líquido total de <b>{brl(chosenNet)}</b>: cada salário entra em Contas a pagar vencendo na data de pagamento do colaborador.</p>
                {(chosenFgts > 0 || chosenTaxes > 0) && (
                  <p>Guias do mês: FGTS <b>{brl(chosenFgts)}</b> e INSS/IRRF <b>{brl(chosenTaxes)}</b>, vencendo em {brDay(q.data?.guides_due)}.</p>
                )}
                <p>Bônus e comissões pendentes desses colaboradores passam a ser pagos junto com o salário. Dá para reabrir enquanto o salário não for pago.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void doClose()}>Fechar holerites</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!toReopen} onOpenChange={(v) => !v && setToReopen(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reabrir o holerite de {toReopen?.full_name}?</AlertDialogTitle>
            <AlertDialogDescription>
              O salário sai de Contas a pagar, os bônus incluídos voltam a ser lançamentos pendentes e as guias do mês são recalculadas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void doReopen()}>Reabrir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <HrSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} year={year} />
      <ExtraPaymentDialog open={extraOpen} onOpenChange={setExtraOpen} month={month} rows={rows} onSaved={refreshAll} />
    </DojoPageShell>
  );
}

function RowActions({ r, closed, onInputs, onDetail, onPrint, onReopen, full }: {
  r: Row; closed: boolean; onInputs: () => void; onDetail: () => void; onPrint: () => void; onReopen: () => void; full?: boolean;
}) {
  return (
    <div className={cn("flex gap-1", full ? "justify-start pt-1" : "justify-end")}>
      {!closed && r.has_config && (
        <Button size="sm" variant="outline" className="h-8" onClick={onInputs}>
          <SlidersHorizontal className="mr-1 h-3.5 w-3.5" /> Variáveis
        </Button>
      )}
      {!r.has_config && (
        <Button size="sm" variant="outline" className="h-8" asChild>
          <Link to="/dojo/app/team/$id" params={{ id: r.member_id }} search={{ aba: "financeiro", sub: "remuneracao" }}>Configurar</Link>
        </Button>
      )}
      {full && r.has_config && (
        <Button size="sm" variant="outline" className="h-8" onClick={onPrint}>
          <Printer className="mr-1 h-3.5 w-3.5" /> {closed ? "Holerite" : "Prévia"}
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Mais ações de ${r.full_name}`}><MoreHorizontal className="h-4 w-4" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onClick={onDetail}><Calculator className="mr-2 h-4 w-4" /> Ver cálculo</DropdownMenuItem>
          {r.has_config && (
            <DropdownMenuItem onClick={onPrint}>
              <Printer className="mr-2 h-4 w-4" /> {closed ? "Imprimir holerite" : "Prévia do holerite"}
            </DropdownMenuItem>
          )}
          {closed && r.payslip?.salary_status !== "paid" && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onReopen}><RotateCcw className="mr-2 h-4 w-4" /> Reabrir holerite</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

// ============ lançamentos do mês ============

function MonthPayments({ month, payments, loading, onChanged, branding }: { month: string; payments: any[]; loading: boolean; onChanged: () => void; branding: any }) {
  const markPaidFn = useServerFn(markPaymentPaid);
  const deleteFn = useServerFn(deletePayment);
  const [toCancel, setToCancel] = useState<any | null>(null);
  const live = payments.filter((p) => p.status !== "canceled" && p.kind !== "discount");
  const paid = live.filter((p) => p.status === "paid").reduce((s, p) => s + Number(p.amount || 0), 0);
  const pending = live.filter((p) => p.status === "pending").reduce((s, p) => s + Number(p.amount || 0), 0);

  const pay = async (p: any) => {
    try {
      await markPaidFn({ data: { id: p.id } });
      toast.success("Marcado como pago", { description: "Baixado em Financeiro › Contas a pagar." });
      onChanged();
    } catch (e: any) { toast.error(e.message); }
  };
  const cancel = async () => {
    const p = toCancel;
    setToCancel(null);
    if (!p) return;
    try {
      await deleteFn({ data: { id: p.id } });
      toast.success("Lançamento cancelado");
      onChanged();
    } catch (e: any) { toast.error(e.message); }
  };
  const receipt = (p: any) => {
    const name = p.dojo_team_members?.full_name ?? "—";
    openBrandedPrintDocument({
      branding,
      title: `Recibo — ${name}`,
      subtitle: `${paymentKindLabel(p.kind)} · Referência ${monthLabel(month)}`,
      bodyHtml: `
        <div style="margin-top:24px;line-height:1.6">
          <p>Recebi a importância de <strong>${brl(Number(p.amount))}</strong> referente a <strong>${paymentKindLabel(p.kind)}</strong>
          de ${monthLabel(month)}${p.description ? ` — ${String(p.description).replace(/[<>&]/g, "")}` : ""}.</p>
          <p style="margin-top:32px">Situação: <strong>${p.status === "paid" ? "Pago" : "Pendente"}</strong>${p.paid_at ? ` em ${brDay(String(p.paid_at))}` : ""}.</p>
          <div style="margin-top:80px;border-top:1px solid #333;width:60%;padding-top:8px">${String(name).replace(/[<>&]/g, "")}<br/><small>Assinatura</small></div>
        </div>`,
    });
  };

  return (
    <Panel
      title={`Lançamentos de ${monthLabel(month)}`}
      icon={Wallet}
      description={`Pago ${brl(paid)} · a pagar ${brl(pending)}. Tudo aparece em Financeiro › Contas a pagar.`}
      bodyClassName="px-0 sm:px-0"
    >
      {loading ? (
        <div className="py-10 text-center text-sm text-neutral-500">Carregando…</div>
      ) : payments.length === 0 ? (
        <div className="px-5"><EmptyState icon={Wallet} title="Nenhum lançamento neste mês" /></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-y border-neutral-100 bg-neutral-50/80 text-[11px] uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-4 py-2 text-left">Colaborador</th>
                <th className="px-2 py-2 text-left">Tipo</th>
                <th className="px-2 py-2 text-left">Descrição</th>
                <th className="px-2 py-2 text-right">Valor</th>
                <th className="px-2 py-2 text-left">Situação</th>
                <th className="px-4 py-2 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {payments.map((p) => {
                const st = paymentStatus(p);
                return (
                  <tr key={p.id} className={cn(p.status === "canceled" && "opacity-60")}>
                    <td className="px-4 py-2.5 font-medium text-neutral-900">{p.dojo_team_members?.full_name ?? "—"}</td>
                    <td className="px-2 py-2.5">{paymentKindLabel(p.kind)}</td>
                    <td className="max-w-[240px] truncate px-2 py-2.5 text-neutral-600">{p.description ?? "—"}</td>
                    <td className={cn("px-2 py-2.5 text-right font-medium tabular-nums", p.kind === "discount" && "text-rose-600")}>{p.kind === "discount" ? "− " : ""}{brl(Number(p.amount))}</td>
                    <td className="px-2 py-2.5">
                      <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1", st.cls)}>{st.label}</span>
                      {p.status === "paid" && p.paid_at && <span className="ml-1.5 text-[11px] text-neutral-500">{brDay(String(p.paid_at))}</span>}
                      {p.status === "pending" && p.due_date && <span className="ml-1.5 text-[11px] text-neutral-500">vence {brDay(p.due_date)}</span>}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1">
                        {p.status === "pending" && p.kind !== "discount" && (
                          <Button size="sm" variant="outline" className="h-8" onClick={() => void pay(p)}><CheckCircle2 className="mr-1 h-4 w-4 text-emerald-600" /> Pagar</Button>
                        )}
                        {!["salary", "vacation", "thirteenth", "termination"].includes(p.kind) && (
                          <Button size="icon" variant="ghost" className="h-8 w-8" title="Recibo" aria-label="Recibo" onClick={() => receipt(p)}><Printer className="h-4 w-4" /></Button>
                        )}
                        {p.status !== "canceled" && (
                          <Button size="icon" variant="ghost" className="h-8 w-8" title="Cancelar" aria-label="Cancelar lançamento" onClick={() => setToCancel(p)}><Ban className="h-4 w-4 text-rose-600" /></Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <AlertDialog open={!!toCancel} onOpenChange={(v) => !v && setToCancel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar este lançamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {toCancel?.status === "paid" ? "Ele já foi pago: ao cancelar, sai de Contas a pagar e do fluxo de caixa." : "Ele sai de Contas a pagar."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction className="bg-rose-600 hover:bg-rose-700" onClick={() => void cancel()}>Cancelar lançamento</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Panel>
  );
}

// ============ lançamento avulso ============

const EXTRA_KINDS: Array<[string, string, string]> = [
  ["advance", "Adiantamento", "Pago agora e descontado do salário no fechamento."],
  ["bonus", "Bônus", "Entra no holerite de quem tem retenção (INSS, IRRF, FGTS)."],
  ["commission", "Comissão", "Entra no holerite de quem tem retenção, com DSR."],
  ["overtime", "Hora extra", "Valor já calculado. Para calcular pela hora, use as variáveis do mês."],
  ["reimbursement", "Reembolso", "Pago à parte, sem impostos."],
  ["discount", "Desconto", "Reduz o salário no fechamento."],
  ["other", "Outro", "Pago à parte."],
];

function ExtraPaymentDialog({ open, onOpenChange, month, rows, onSaved }: { open: boolean; onOpenChange: (v: boolean) => void; month: string; rows: Row[]; onSaved: () => void }) {
  const upsertFn = useServerFn(upsertPayment);
  const [f, setF] = useState({ member_id: "", kind: "advance", amount: null as number | null, description: "" });
  const [busy, setBusy] = useState(false);
  const closedFor = rows.find((r) => r.member_id === f.member_id)?.payslip?.status === "closed";

  const submit = async () => {
    if (!f.member_id) return void toast.error("Escolha o colaborador.");
    if (!(Number(f.amount) > 0)) return void toast.error("Informe o valor.");
    setBusy(true);
    try {
      await upsertFn({
        data: {
          member_id: f.member_id, kind: f.kind as any, amount: Number(f.amount), reference_month: `${month}-01`,
          description: f.description.trim() || EXTRA_KINDS.find(([k]) => k === f.kind)?.[1], status: "pending",
        },
      });
      toast.success("Lançamento registrado", { description: EXTRA_KINDS.find(([k]) => k === f.kind)?.[2] });
      setF({ member_id: "", kind: "advance", amount: null, description: "" });
      onSaved();
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Lançamento avulso</DialogTitle>
          <DialogDescription>Competência {monthLabel(month)}.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Colaborador">
            <select className={SELECT_CLS} value={f.member_id} onChange={(e) => setF({ ...f, member_id: e.target.value })}>
              <option value="">Selecionar…</option>
              {rows.map((r) => <option key={r.member_id} value={r.member_id}>{r.full_name}</option>)}
            </select>
          </Field>
          <Field label="Tipo" hint={EXTRA_KINDS.find(([k]) => k === f.kind)?.[2]}>
            <select className={SELECT_CLS} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
              {EXTRA_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Field>
          <Field label="Valor"><CurrencyInput value={f.amount} onValueChange={(v) => setF({ ...f, amount: v })} /></Field>
          <Field label="Descrição"><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Opcional" /></Field>
          {closedFor && (
            <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" /> O holerite deste mês já está fechado: o lançamento fica à parte. Para incluí-lo, reabra o holerite.
            </p>
          )}
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancelar</Button>
          <Button onClick={() => void submit()} disabled={busy}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Registrar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
