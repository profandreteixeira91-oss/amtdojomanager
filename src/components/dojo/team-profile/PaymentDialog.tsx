/**
 * Novo lançamento de pagamento do colaborador (salário, adiantamento, bônus, desconto…). Todo lançamento entra em
 * Financeiro › Contas a pagar (pendente ou pago); desconto só reduz o salário na folha.
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Calculator, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { computeMemberEarnings, upsertPayment } from "@/lib/dojo/team.functions";
import { brDate, monthEndISO, todayISO } from "@/lib/dates";
import { Field, SELECT_CLS } from "@/components/dojo/student-profile/ui";
import { cn } from "@/lib/utils";
import { METHOD_LABEL, PAYMENT_KINDS, brl, monthLabel, noonBR, paymentTypeLabel } from "./labels";

function emptyForm() {
  const today = todayISO();
  return {
    kind: "salary", amount: null as number | null, description: "",
    from: `${today.slice(0, 7)}-01`, to: monthEndISO(today),
    hours_worked: "", classes_count: "",
    status: "pending" as "pending" | "paid", due_date: "", paid_date: today, payment_method: "pix",
  };
}

export function PaymentDialog({
  open, onOpenChange, memberId, memberName, paymentType, onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  memberId: string;
  memberName: string;
  paymentType?: string | null;
  onSaved: () => void;
}) {
  const saveFn = useServerFn(upsertPayment);
  const computeFn = useServerFn(computeMemberEarnings);
  const [f, setF] = useState(emptyForm);
  const [calc, setCalc] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [calcBusy, setCalcBusy] = useState(false);
  const today = todayISO();

  useEffect(() => {
    if (open) { setF(emptyForm()); setCalc(null); }
  }, [open]);

  const set = <K extends keyof ReturnType<typeof emptyForm>>(k: K, v: ReturnType<typeof emptyForm>[K]) =>
    setF((x) => ({ ...x, [k]: v }));
  const isDiscount = f.kind === "discount";

  async function recalc() {
    if (f.from > f.to) return void toast.error("A data inicial não pode ser depois da final.");
    setCalcBusy(true);
    try {
      const r: any = await computeFn({ data: { member_id: memberId, from: f.from, to: f.to } });
      setCalc(r);
      if (!r.has_config) {
        toast.warning("Configure a remuneração para calcular o valor.");
        return;
      }
      setF((x) => ({
        ...x,
        amount: r.suggested_amount > 0 ? r.suggested_amount : x.amount,
        hours_worked: String(r.hours).replace(".", ","),
        classes_count: String(r.classes),
        description: x.description || `Referente a ${brDate(x.from)} – ${brDate(x.to)}`,
      }));
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível calcular");
    } finally {
      setCalcBusy(false);
    }
  }

  async function submit() {
    const amount = Number(f.amount);
    if (!(amount > 0)) return void toast.error("Informe o valor.");
    if (f.from > f.to) return void toast.error("A data inicial não pode ser depois da final.");
    const status = isDiscount ? "pending" : f.status;
    if (status === "paid" && f.paid_date > today) return void toast.error("A data do pagamento não pode ser no futuro.");
    const hours = f.hours_worked.trim() === "" ? null : Number(f.hours_worked.replace(",", "."));
    const classes = f.classes_count.trim() === "" ? null : Number.parseInt(f.classes_count, 10);
    setBusy(true);
    try {
      await saveFn({
        data: {
          member_id: memberId,
          kind: f.kind as any,
          amount,
          description: f.description.trim() || undefined,
          status,
          // Mês de referência = mês do início do período (01/12 a 31/12 → dezembro).
          reference_month: `${f.from.slice(0, 7)}-01`,
          hours_worked: Number.isFinite(hours as number) ? hours : null,
          classes_count: Number.isFinite(classes as number) ? classes : null,
          due_date: status === "pending" && f.due_date ? f.due_date : null,
          paid_at: status === "paid" ? noonBR(f.paid_date || today) : null,
          payment_method: status === "paid" ? f.payment_method : null,
        },
      });
      toast.success(
        isDiscount
          ? "Desconto registrado: reduz o salário na folha do mês"
          : status === "paid" ? "Pagamento registrado como pago" : "Lançamento registrado como pendente",
        { description: isDiscount ? undefined : "Já aparece em Financeiro › Contas a pagar." },
      );
      onSaved();
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível registrar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>Novo lançamento</DialogTitle>
          <DialogDescription>{memberName} · {paymentType ? paymentTypeLabel(paymentType) : "remuneração não configurada"}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Tipo</div>
            <div className="flex flex-wrap gap-1.5">
              {PAYMENT_KINDS.map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={f.kind === k}
                  onClick={() => set("kind", k)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-sm font-medium transition",
                    f.kind === k
                      ? k === "discount" ? "border-rose-600 bg-rose-600 text-white" : "border-red-600 bg-red-600 text-white"
                      : "border-neutral-200 bg-white text-neutral-700 hover:border-red-200 hover:bg-red-50",
                  )}
                >
                  {l}
                </button>
              ))}
            </div>
            {isDiscount && (
              <p className="mt-2 text-xs text-rose-700">Desconto não é pago: fica “a descontar” e reduz o salário na folha do mês.</p>
            )}
          </div>

          <div className="rounded-2xl border border-neutral-200/80 bg-neutral-50/60 p-3">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
              <Field label="Período de"><Input type="date" value={f.from} onChange={(e) => set("from", e.target.value)} /></Field>
              <Field label="até"><Input type="date" value={f.to} onChange={(e) => set("to", e.target.value)} /></Field>
              <Button type="button" variant="outline" className="bg-white" onClick={() => void recalc()} disabled={calcBusy}>
                {calcBusy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Calculator className="mr-1.5 h-4 w-4" />}
                Calcular pela agenda
              </Button>
            </div>
            <p className="mt-2 text-[11px] text-neutral-500">
              Conta as aulas dadas no período (substituições contam para quem deu a aula). Referência: {monthLabel(`${f.from.slice(0, 7)}-01`)}.
            </p>
            {calc && (
              <div className="mt-2 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs text-neutral-700">
                <b>{calc.classes}</b> {calc.classes === 1 ? "aula" : "aulas"} · <b>{String(calc.hours).replace(".", ",")} h</b>
                {calc.base_salary > 0 && <> · fixo {brl(calc.base_salary)}</>}
                {calc.hourly_rate > 0 && <> · {brl(calc.hourly_rate)}/hora</>}
                {calc.per_class_rate > 0 && <> · {brl(calc.per_class_rate)}/aula</>}
                {" "}→ sugerido <b className="text-neutral-950">{brl(calc.suggested_amount)}</b>
                {["percentage", "commission"].includes(calc.payment_type) && (
                  <div className="mt-1 text-neutral-500">Percentual e comissão não saem da agenda: informe o valor e use o tipo “Comissão”.</div>
                )}
                {!calc.has_config && <div className="mt-1 text-amber-700">Remuneração não configurada: o valor não pôde ser sugerido.</div>}
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valor"><CurrencyInput value={f.amount} onValueChange={(v) => set("amount", v)} /></Field>
            <Field label="Descrição"><Input value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="Opcional" /></Field>
            <Field label="Horas trabalhadas"><Input inputMode="decimal" value={f.hours_worked} onChange={(e) => set("hours_worked", e.target.value.replace(/[^\d.,]/g, ""))} placeholder="Opcional" /></Field>
            <Field label="Aulas dadas"><Input inputMode="numeric" value={f.classes_count} onChange={(e) => set("classes_count", e.target.value.replace(/\D/g, ""))} placeholder="Opcional" /></Field>
          </div>

          {!isDiscount && (
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Situação</div>
              <div className="inline-flex rounded-xl bg-neutral-100 p-1">
                {([["pending", "A pagar"], ["paid", "Já pago"]] as const).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={f.status === k}
                    onClick={() => set("status", k)}
                    className={cn(
                      "rounded-lg px-4 py-1.5 text-sm font-medium transition",
                      f.status === k ? "bg-white text-neutral-900 shadow-sm ring-1 ring-neutral-200/70" : "text-neutral-500 hover:text-neutral-800",
                    )}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {f.status === "pending" ? (
                  <Field label="Vencimento" hint="Vazio: vence no fim do mês de referência.">
                    <Input type="date" value={f.due_date} onChange={(e) => set("due_date", e.target.value)} />
                  </Field>
                ) : (
                  <>
                    <Field label="Pago em"><Input type="date" max={today} value={f.paid_date} onChange={(e) => set("paid_date", e.target.value)} /></Field>
                    <Field label="Forma">
                      <select className={SELECT_CLS} value={f.payment_method} onChange={(e) => set("payment_method", e.target.value)}>
                        {Object.entries(METHOD_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    </Field>
                  </>
                )}
              </div>
            </div>
          )}

          <p className="text-[11px] text-neutral-500">
            O fechamento do mês de toda a equipe fica em{" "}
            <Link to="/dojo/app/team/payroll" className="font-semibold text-red-600 hover:underline">Folha de Pagamento</Link>.
          </p>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancelar</Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Registrar lançamento
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
