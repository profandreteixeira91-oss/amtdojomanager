/**
 * Programar férias de um colaborador CLT: período aquisitivo, início, dias de gozo, abono pecuniário e data do aviso,
 * com o recibo recalculado no servidor a cada mudança. Grava como programada (rascunho) ou já fecha o recibo.
 * Também registra férias pagas fora do sistema, só para o saldo dos períodos ficar certo.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarDays, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { closeVacation, previewVacation, saveVacation } from "@/lib/dojo/hr/labor.functions";
import type { CalcResult } from "@/lib/dojo/hr/payroll-calc";
import { addDays } from "@/lib/dojo/hr/labor-dates";
import { todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Field, SELECT_CLS } from "@/components/dojo/student-profile/ui";
import { PayslipBreakdown } from "./PayslipBreakdown";

const br = (d?: string | null) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—");

export type VacationPeriod = {
  start: string; end: string; concessiveEnd: string; complete: boolean; entitled: number; taken: number;
  reserved: number; balance: number; state: string; absences: number;
};

export function VacationDialog({
  open, onOpenChange, memberId, memberName, periods, editing, onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  memberId: string;
  memberName: string;
  periods: VacationPeriod[];
  editing?: { id: string; acq_start: string; start: string; days: number; sold_days: number; notice_date: string | null } | null;
  onSaved: () => void;
}) {
  const previewFn = useServerFn(previewVacation);
  const saveFn = useServerFn(saveVacation);
  const closeFn = useServerFn(closeVacation);
  // Períodos com saldo (ou o do rascunho em edição); o em aquisição permite férias antecipadas.
  const options = useMemo(
    () => periods.filter((p) => p.balance > 0 || p.start === editing?.acq_start || !p.complete),
    [periods, editing],
  );
  const [acq, setAcq] = useState("");
  const [start, setStart] = useState("");
  const [days, setDays] = useState("30");
  const [sell, setSell] = useState(false);
  const [notice, setNotice] = useState("");
  const [historical, setHistorical] = useState(false);
  const [calc, setCalc] = useState<(CalcResult & { payDate?: string; end?: string }) | null>(null);
  const [meta, setMeta] = useState<{ pay_date: string; end: string; entitled: number; used: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<"save" | "close" | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (!open) return;
    const first = editing?.acq_start ?? options.find((p) => p.complete)?.start ?? options[0]?.start ?? "";
    setAcq(first);
    setStart(editing?.start ?? addDays(todayISO(), 30));
    setDays(String(editing?.days ?? 30));
    setSell(!!editing?.sold_days);
    setNotice(editing?.notice_date ?? todayISO());
    setHistorical(false);
    setCalc(null);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const period = options.find((p) => p.start === acq) ?? null;
  const available = period ? period.balance + (editing && editing.acq_start === period.start ? editing.days + editing.sold_days : 0) : 0;
  const soldDays = sell ? Math.floor(available / 3) : 0;
  const gozo = Math.max(0, Math.floor(Number(days) || 0));

  useEffect(() => {
    if (!open || !acq || !start || gozo <= 0) return;
    const my = ++seq.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r: any = await previewFn({ data: { id: editing?.id, member_id: memberId, acq_start: acq, start, days: gozo, sold_days: soldDays, notice_date: notice || null } });
        if (my !== seq.current) return;
        setCalc(r.calc);
        setMeta({ pay_date: r.pay_date, end: r.end, entitled: r.entitled, used: r.used });
        setError(null);
      } catch (e: any) {
        if (my === seq.current) setError(e?.message ?? "Não foi possível calcular");
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, acq, start, gozo, soldDays, notice]);

  const submit = async (close: boolean) => {
    if (!acq || !start || gozo <= 0) return void toast.error("Preencha o período, o início e os dias.");
    setBusy(close ? "close" : "save");
    try {
      const r: any = await saveFn({ data: { id: editing?.id, member_id: memberId, acq_start: acq, start, days: gozo, sold_days: soldDays, notice_date: notice || null, historical } });
      if (close && !historical) {
        const c: any = await closeFn({ data: { id: r.id } });
        toast.success("Recibo de férias fechado", { description: `Líquido em Contas a pagar para ${br(c.pay_date)}.` });
      } else {
        toast.success(historical ? "Férias registradas" : "Férias programadas", {
          description: historical ? "Contam no saldo do período, sem lançamento em Contas a pagar." : "Feche o recibo até a data de pagamento.",
        });
      }
      onSaved();
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível salvar");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Alterar férias" : "Programar férias"}</DialogTitle>
          <DialogDescription>{memberName}</DialogDescription>
        </DialogHeader>
        {options.length === 0 ? (
          <p className="rounded-lg bg-neutral-50 px-3 py-3 text-sm text-neutral-600">Nenhum período aquisitivo com saldo. Confira a data de admissão no cadastro.</p>
        ) : (
          <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] [&>*]:min-w-0">
            <div className="space-y-3">
              <Field label="Período aquisitivo">
                <select className={SELECT_CLS} value={acq} onChange={(e) => setAcq(e.target.value)}>
                  {options.map((p) => (
                    <option key={p.start} value={p.start}>
                      {br(p.start)} a {br(p.end)} · {p.complete ? `saldo ${p.balance} dias` : "em aquisição"}
                    </option>
                  ))}
                </select>
              </Field>
              {period && (
                <p className="text-[11px] leading-relaxed text-neutral-500">
                  Direito: {period.entitled} dias{period.absences ? ` (${period.absences} falta(s) no período)` : ""}. Conceder até {br(period.concessiveEnd)}
                  {!period.complete && " · férias antecipadas (período ainda não completo)"}.
                </p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Início do gozo"><Input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
                <Field label="Dias de gozo" hint="Mínimo 5; um dos períodos com 14 ou mais.">
                  <Input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, "").slice(0, 2))} />
                </Field>
              </div>
              <label className="flex items-start gap-3 rounded-xl border border-neutral-200 px-3 py-2.5">
                <Switch checked={sell} onCheckedChange={(v) => { setSell(v); if (v) setDays(String(Math.max(5, available - Math.floor(available / 3)))); }} />
                <span className="text-sm">
                  <span className="font-medium text-neutral-900">Vender 1/3 (abono pecuniário)</span>
                  <span className="block text-[11px] text-neutral-500">Pedido do colaborador (art. 143): {Math.floor(available / 3)} dias pagos com 1/3, sem INSS e sem IRRF.</span>
                </span>
              </label>
              <Field label="Data do aviso de férias" hint="Pelo menos 30 dias antes do início (art. 135).">
                <Input type="date" value={notice} onChange={(e) => setNotice(e.target.value)} />
              </Field>
              <label className="flex items-start gap-3 rounded-xl border border-dashed border-neutral-200 px-3 py-2.5">
                <Switch checked={historical} onCheckedChange={setHistorical} />
                <span className="text-sm">
                  <span className="font-medium text-neutral-900">Já foram pagas fora do sistema</span>
                  <span className="block text-[11px] text-neutral-500">Só registra os dias no período, sem recibo e sem lançamento.</span>
                </span>
              </label>
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-neutral-50 px-3 py-2 text-[12px] text-neutral-700">
                <CalendarDays className="h-4 w-4 text-neutral-400" />
                {meta ? (
                  <>
                    <span>Volta em <b>{br(addDays(meta.end, 1))}</b></span>
                    <span>Pagamento até <b>{br(meta.pay_date)}</b></span>
                  </>
                ) : <span>Preencha para ver o recibo.</span>}
                {loading && <Loader2 className="ml-auto h-3.5 w-3.5 animate-spin text-neutral-400" />}
              </div>
              {error ? (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-200">{error}</p>
              ) : calc ? (
                <div className={cn(historical && "opacity-50")}><PayslipBreakdown calc={calc} /></div>
              ) : (
                <div className="flex items-center justify-center py-10 text-sm text-neutral-400"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Calculando…</div>
              )}
            </div>
          </div>
        )}
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={!!busy}>Cancelar</Button>
          {historical ? (
            <Button onClick={() => void submit(false)} disabled={!!busy || !!error || options.length === 0}>
              {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Registrar
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => void submit(false)} disabled={!!busy || !!error || options.length === 0}>
                {busy === "save" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Programar
              </Button>
              <Button onClick={() => void submit(true)} disabled={!!busy || !!error || options.length === 0}>
                {busy === "close" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Programar e fechar recibo
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
