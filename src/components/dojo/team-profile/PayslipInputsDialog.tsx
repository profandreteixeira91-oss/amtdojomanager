/**
 * Variáveis do mês de um colaborador (faltas, atrasos, horas extras, adicional noturno, proventos e descontos avulsos).
 * Recalcula o holerite no servidor a cada mudança e grava como rascunho; o fechamento é feito na Folha.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { previewPayslip, savePayslipInputs } from "@/lib/dojo/hr/payroll.functions";
import type { CalcResult, ExtraItem, PayslipInputs } from "@/lib/dojo/hr/payroll-calc";
import { Field, SELECT_CLS } from "@/components/dojo/student-profile/ui";
import { PayslipBreakdown } from "./PayslipBreakdown";

const NUM_FIELDS: Array<[keyof PayslipInputs, string, string, boolean]> = [
  ["absences_days", "Faltas (dias)", "Desconta 1/30 do salário por dia.", false],
  ["dsr_lost", "DSR perdidos", "Repousos perdidos por falta injustificada na semana.", true],
  ["late_hours", "Atrasos (horas)", "Desconta pelo valor da hora.", false],
  ["overtime50_hours", "Horas extras 50%", "Dias úteis. Gera DSR.", true],
  ["overtime100_hours", "Horas extras 100%", "Domingos e feriados. Gera DSR.", true],
  ["night_hours", "Horas noturnas", "Entre 22h e 5h: adicional de 20%.", true],
];

export function PayslipInputsDialog({
  open, onOpenChange, memberId, memberName, month, employment, initial, onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  memberId: string;
  memberName: string;
  month: string;
  employment: string | null;
  initial: PayslipInputs;
  onSaved: () => void;
}) {
  const previewFn = useServerFn(previewPayslip);
  const saveFn = useServerFn(savePayslipInputs);
  const [nums, setNums] = useState<Record<string, string>>({});
  const [items, setItems] = useState<ExtraItem[]>([]);
  const [notes, setNotes] = useState("");
  const [calc, setCalc] = useState<CalcResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const isClt = employment === "clt" || employment === "apprentice";
  const usesAbsences = isClt || employment === "intern";

  useEffect(() => {
    if (!open) return;
    const n: Record<string, string> = {};
    for (const [k] of NUM_FIELDS) n[k] = initial?.[k] != null ? String(initial[k]).replace(".", ",") : "";
    setNums(n);
    setItems((initial?.extra_items ?? []).map((x) => ({ ...x })));
    setNotes(initial?.notes ?? "");
    setCalc(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const inputs = useMemo<PayslipInputs>(() => {
    const out: PayslipInputs = {};
    for (const [k] of NUM_FIELDS) {
      const v = Number(String(nums[k] ?? "").replace(",", "."));
      if (Number.isFinite(v) && v > 0) (out as any)[k] = v;
    }
    out.extra_items = items.filter((x) => x.label.trim() && Number(x.amount) > 0).map((x) => ({ ...x, label: x.label.trim(), amount: Number(x.amount) }));
    if (notes.trim()) out.notes = notes.trim();
    return out;
  }, [nums, items, notes]);

  // Recalcula 400 ms depois da última mudança; resposta antiga não sobrescreve a nova.
  useEffect(() => {
    if (!open) return;
    const my = ++seq.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r: any = await previewFn({ data: { member_id: memberId, month, inputs } });
        if (my === seq.current) setCalc(r.calc as CalcResult);
      } catch (e: any) {
        if (my === seq.current) toast.error(e?.message ?? "Não foi possível calcular");
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, inputs]);

  const save = async () => {
    setBusy(true);
    try {
      await saveFn({ data: { member_id: memberId, month, inputs } });
      toast.success("Variáveis do mês salvas", { description: "O holerite fica em rascunho até você fechar a folha." });
      onSaved();
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível salvar");
    } finally {
      setBusy(false);
    }
  };

  const setItem = (i: number, patch: Partial<ExtraItem>) => setItems((list) => list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const monthTitle = new Date(`${month}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>Variáveis do mês</DialogTitle>
          <DialogDescription>{memberName} · {monthTitle}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            {usesAbsences ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {NUM_FIELDS.filter(([, , , cltOnly]) => isClt || !cltOnly).map(([k, label, hint]) => (
                  <Field key={k} label={label} hint={hint}>
                    <Input inputMode="decimal" value={nums[k] ?? ""} onChange={(e) => setNums((x) => ({ ...x, [k]: e.target.value.replace(/[^\d.,]/g, "") }))} placeholder="0" />
                  </Field>
                ))}
              </div>
            ) : (
              <p className="rounded-xl bg-neutral-50 p-3 text-xs text-neutral-600">
                Para este vínculo não há faltas, horas extras nem DSR: ajuste o valor com proventos e descontos avulsos.
              </p>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Proventos e descontos avulsos</span>
                <Button type="button" size="sm" variant="outline" disabled={items.length >= 20} onClick={() => setItems((l) => [...l, { label: "", amount: 0, type: "earning", taxable: true }])}>
                  <Plus className="mr-1 h-4 w-4" /> Adicionar
                </Button>
              </div>
              {items.length === 0 ? (
                <p className="text-xs text-neutral-500">Ex.: gratificação, prêmio, desconto de dano, empréstimo consignado. Valem só neste mês.</p>
              ) : (
                <div className="space-y-2">
                  {items.map((it, i) => (
                    <div key={i} className="grid gap-2 rounded-xl border border-neutral-200/80 p-2.5 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center">
                      <Input value={it.label} onChange={(e) => setItem(i, { label: e.target.value })} placeholder="Descrição" aria-label="Descrição" />
                      <CurrencyInput value={it.amount} onValueChange={(v) => setItem(i, { amount: v ?? 0 })} aria-label="Valor" />
                      <select className={SELECT_CLS} value={it.type} onChange={(e) => setItem(i, { type: e.target.value as any })} aria-label="Tipo">
                        <option value="earning">Provento</option>
                        <option value="deduction">Desconto</option>
                      </select>
                      <Button type="button" size="icon" variant="ghost" aria-label="Remover" onClick={() => setItems((l) => l.filter((_, j) => j !== i))}>
                        <Trash2 className="h-4 w-4 text-rose-600" />
                      </Button>
                      <label className="flex items-center gap-2 text-xs text-neutral-600 sm:col-span-4">
                        {it.type === "earning" ? (
                          <><Switch checked={it.taxable !== false} onCheckedChange={(v) => setItem(i, { taxable: v })} /> Tributável (INSS, IRRF e FGTS)</>
                        ) : (
                          <><Switch checked={!!it.ir_deductible} onCheckedChange={(v) => setItem(i, { ir_deductible: v })} /> Deduz da base do IR (pensão alimentícia judicial)</>
                        )}
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Field label="Observações do mês">
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value.slice(0, 500))} />
            </Field>
          </div>

          <div className="rounded-2xl border border-neutral-200/80 bg-neutral-50/60 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Holerite calculado</span>
              {loading && <Loader2 className="h-4 w-4 animate-spin text-neutral-400" />}
            </div>
            {calc ? <PayslipBreakdown calc={calc} /> : <div className="py-10 text-center text-sm text-neutral-500">Calculando…</div>}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancelar</Button>
          <Button onClick={() => void save()} disabled={busy}>
            {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Salvar variáveis
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
