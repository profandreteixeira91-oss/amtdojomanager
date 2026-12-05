/**
 * Folha de Pagamento › 13º salário: as duas parcelas do ano para a equipe CLT, com avos, prévia e fechamento em lote
 * (o líquido vai para Contas a pagar na data escolhida; o FGTS e o INSS/IRRF entram nas guias).
 */
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Calculator, Gift, Info, Loader2, Lock, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { closeThirteenth, getThirteenthYear } from "@/lib/dojo/hr/labor.functions";
import { getPayslipDocument } from "@/lib/dojo/hr/payroll.functions";
import type { CalcResult } from "@/lib/dojo/hr/payroll-calc";
import { printPayslip } from "@/lib/dojo/hr/payslip-print";
import { useDojoBranding } from "@/hooks/useDojoBranding";
import { cn } from "@/lib/utils";
import { EmptyState, Field, Panel } from "@/components/dojo/student-profile/ui";
import { PayslipBreakdown } from "./PayslipBreakdown";

const br = (d?: string | null) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—");
const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

type Part = 1 | 2;

export function PayrollThirteenth({ year }: { year: number }) {
  const qc = useQueryClient();
  const yearFn = useServerFn(getThirteenthYear);
  const closeFn = useServerFn(closeThirteenth);
  const docFn = useServerFn(getPayslipDocument);
  const { data: branding } = useDojoBranding();
  const q = useQuery({ queryKey: ["payroll-thirteenth", year], queryFn: () => yearFn({ data: { year } }) });
  const [part, setPart] = useState<Part>(year === new Date().getFullYear() && new Date().getMonth() === 11 ? 2 : 1);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [confirm, setConfirm] = useState(false);
  const [payDate, setPayDate] = useState("");
  const [detail, setDetail] = useState<{ name: string; calc: CalcResult } | null>(null);
  const [busy, setBusy] = useState(false);

  const rows = (q.data?.rows ?? []) as any[];
  const key = part === 1 ? "first" : "second";
  const closable = useMemo(
    () => rows.filter((r) => !r[key].doc && !r.terminated_in_year && (r[key].calc as CalcResult).gross > 0 && !(part === 1 && r.second.doc)),
    [rows, key, part],
  );
  const chosen = closable.filter((r) => selected[r.member_id]);
  const total = chosen.reduce((s, r) => s + Number((r[key].calc as CalcResult).net || 0), 0);
  const due = part === 1 ? q.data?.due_first : q.data?.due_second;

  const openConfirm = () => {
    setPayDate(due ?? "");
    setConfirm(true);
  };
  const doClose = async () => {
    setBusy(true);
    try {
      const r: any = await closeFn({ data: { year, part, member_ids: chosen.map((x) => x.member_id), pay_date: payDate } });
      if (r.closed) toast.success(`${r.closed} ${r.closed === 1 ? "parcela fechada" : "parcelas fechadas"}`, { description: `Em Contas a pagar para ${br(payDate)}.` });
      for (const s of r.skipped ?? []) toast.warning(s.reason);
      setSelected({});
      setConfirm(false);
      for (const k of ["payroll-thirteenth", "payroll-month", "team-member-labor", "team-member-payslips", "team-payments", "dojo-expenses"]) qc.invalidateQueries({ queryKey: [k] });
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível fechar");
    } finally {
      setBusy(false);
    }
  };
  const print = async (id: string) => {
    try { printPayslip((await docFn({ data: { id } })) as any, branding); }
    catch (e: any) { toast.error(e?.message); }
  };

  return (
    <Panel
      title={`13º salário de ${year}`}
      icon={Gift}
      description={part === 1
        ? `1ª parcela: metade do 13º, sem INSS e sem IRRF, até ${br(q.data?.due_first)}.`
        : `2ª parcela: 13º inteiro menos a 1ª parcela, com INSS e IRRF, até ${br(q.data?.due_second)}.`}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-neutral-100 p-0.5">
            {([1, 2] as Part[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => { setPart(p); setSelected({}); }}
                className={cn("rounded-md px-3 py-1 text-[13px] font-medium", part === p ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500")}
              >
                {p}ª parcela
              </button>
            ))}
          </div>
          <Button onClick={openConfirm} disabled={chosen.length === 0 || busy}>
            <Lock className="mr-1.5 h-4 w-4" /> Fechar {chosen.length ? `(${chosen.length})` : ""}
          </Button>
        </div>
      }
      bodyClassName="px-0 sm:px-0"
    >
      {q.isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-neutral-500"><Loader2 className="h-4 w-4 animate-spin" /> Calculando…</div>
      ) : rows.length === 0 ? (
        <div className="px-5"><EmptyState icon={Gift} title="Nenhum colaborador CLT" hint="O 13º vale para vínculo CLT e aprendiz (Remuneração › Vínculo)." /></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-y border-neutral-100 bg-neutral-50/80 text-[11px] uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="w-10 px-4 py-2 text-left">
                  <Checkbox
                    checked={closable.length > 0 && chosen.length === closable.length}
                    disabled={closable.length === 0}
                    onCheckedChange={(v) => setSelected(v ? Object.fromEntries(closable.map((r) => [r.member_id, true])) : {})}
                    aria-label="Selecionar todos"
                  />
                </th>
                <th className="px-2 py-2 text-left">Colaborador</th>
                <th className="px-2 py-2 text-right">Avos</th>
                <th className="px-2 py-2 text-right">Base</th>
                <th className="px-2 py-2 text-right">Bruto</th>
                <th className="px-2 py-2 text-right">Líquido</th>
                <th className="px-2 py-2 text-left">Situação</th>
                <th className="px-4 py-2 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {rows.map((r) => {
                const calc = r[key].calc as CalcResult;
                const doc = r[key].doc;
                const can = closable.includes(r);
                const status = doc
                  ? doc.payment?.status === "paid" ? { l: `Pago ${br(doc.payment.paid_at)}`, c: "bg-emerald-50 text-emerald-700 ring-emerald-200" } : { l: `A pagar ${br(doc.pay_date)}`, c: "bg-sky-50 text-sky-700 ring-sky-200" }
                  : r.terminated_in_year ? { l: "Na rescisão", c: "bg-neutral-100 text-neutral-600 ring-neutral-200" }
                    : part === 1 && r.second.doc ? { l: "Pago na 2ª", c: "bg-neutral-100 text-neutral-600 ring-neutral-200" }
                      : { l: "A fechar", c: "bg-amber-50 text-amber-800 ring-amber-200" };
                return (
                  <tr key={r.member_id} className="hover:bg-neutral-50/60">
                    <td className="px-4 py-2.5">
                      <Checkbox checked={!!selected[r.member_id]} disabled={!can} onCheckedChange={(v) => setSelected((s) => ({ ...s, [r.member_id]: !!v }))} aria-label={`Selecionar ${r.full_name}`} />
                    </td>
                    <td className="px-2 py-2.5">
                      <Link to="/dojo/app/team/$id" params={{ id: r.member_id }} search={{ aba: "financeiro", sub: "ferias" }} className="font-medium text-neutral-900 hover:text-red-700 hover:underline">{r.full_name}</Link>
                      {!r.admission_date && <div className="text-[11px] text-amber-700">Sem data de admissão: conta o ano inteiro</div>}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{r.avos}/12</td>
                    <td className="px-2 py-2.5 text-right tabular-nums" title={r.average ? `Inclui média de ${brl(r.average)}` : undefined}>{brl(r.remuneration)}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{brl(doc ? doc.gross : calc.gross)}</td>
                    <td className="px-2 py-2.5 text-right font-semibold tabular-nums">{brl(doc ? doc.net : calc.net)}</td>
                    <td className="px-2 py-2.5"><span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1", status.c)}>{status.l}</span></td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" className="h-8 w-8" title="Ver cálculo" aria-label="Ver cálculo" onClick={() => setDetail({ name: r.full_name, calc })}><Calculator className="h-4 w-4" /></Button>
                        {doc && <Button size="icon" variant="ghost" className="h-8 w-8" title="Recibo" aria-label="Imprimir recibo" onClick={() => void print(doc.id)}><Printer className="h-4 w-4" /></Button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="mx-4 mt-4 flex items-start gap-2 rounded-xl bg-neutral-50 px-3 py-2.5 text-[11px] leading-relaxed text-neutral-600 sm:mx-5">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          Avos: cada mês com 15 dias ou mais de contrato no ano. Base: salário + média das variáveis de janeiro a novembro. Para desfazer uma parcela ainda não paga, use a ficha do colaborador (Férias e 13º).
          O INSS e o IRRF da 2ª parcela entram numa guia própria, vencendo em {br(q.data?.due_second)}.
        </span>
      </div>

      <Dialog open={confirm} onOpenChange={(v) => !busy && setConfirm(v)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Fechar a {part}ª parcela de {chosen.length} {chosen.length === 1 ? "colaborador" : "colaboradores"}?</DialogTitle>
            <DialogDescription>Líquido total de {brl(total)} em Contas a pagar.</DialogDescription>
          </DialogHeader>
          <Field label="Data de pagamento" hint={`Prazo legal: ${br(due)}.`}>
            <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
          </Field>
          {payDate && due && payDate > due && <p className="text-xs text-amber-700">Depois do prazo legal: a academia fica sujeita a multa administrativa.</p>}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setConfirm(false)} disabled={busy}>Voltar</Button>
            <Button onClick={() => void doClose()} disabled={busy || !payDate}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Fechar parcela</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!detail} onOpenChange={(v) => !v && setDetail(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{detail?.name}</DialogTitle>
            <DialogDescription>13º salário de {year} · {part}ª parcela</DialogDescription>
          </DialogHeader>
          {detail && <PayslipBreakdown calc={detail.calc} />}
          <DialogFooter><Button onClick={() => setDetail(null)}>Fechar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
