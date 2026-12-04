/**
 * Remuneração do colaborador: tipo de pagamento, valores e dados para pagar (banco/PIX). É o que a Folha de
 * Pagamento e o "Calcular pela agenda" usam.
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { upsertPayrollConfig } from "@/lib/dojo/team.functions";
import { Field, SELECT_CLS } from "@/components/dojo/student-profile/ui";
import { cn } from "@/lib/utils";
import { Group } from "./EditMemberDialog";
import { PAYMENT_TYPES, PAYMENT_TYPE_HINT, PIX_KEY_TYPES, payrollFields } from "./labels";

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const str = (v: unknown) => (v == null ? "" : String(v));

function fromConfig(c: any) {
  return {
    payment_type: str(c?.payment_type) || "fixed",
    base_salary: num(c?.base_salary), hourly_rate: num(c?.hourly_rate), per_class_rate: num(c?.per_class_rate),
    commission_percent: c?.commission_percent == null ? "" : String(c.commission_percent).replace(".", ","),
    commission_on_enrollment: num(c?.commission_on_enrollment), commission_on_renewal: num(c?.commission_on_renewal),
    commission_on_sale: num(c?.commission_on_sale),
    bank_name: str(c?.bank_name), bank_agency: str(c?.bank_agency), bank_account: str(c?.bank_account),
    pix_key_type: str(c?.pix_key_type), pix_key: str(c?.pix_key), tax_id: str(c?.tax_id), notes: str(c?.notes),
  };
}

export function PayrollConfigDialog({
  open, onOpenChange, memberId, memberName, config, onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  memberId: string;
  memberName: string;
  config: any;
  onSaved: () => void;
}) {
  const save = useServerFn(upsertPayrollConfig);
  const [f, setF] = useState(() => fromConfig(config));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setF(fromConfig(config));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const show = payrollFields(f.payment_type);

  async function submit() {
    const pct = f.commission_percent.trim() === "" ? null : Number(f.commission_percent.replace(",", "."));
    if (pct !== null && (!Number.isFinite(pct) || pct < 0 || pct > 100)) return void toast.error("Percentual entre 0 e 100.");
    if (show.tax_id_required && !f.tax_id.trim()) return void toast.error("Informe o CPF/CNPJ do prestador.");
    setBusy(true);
    try {
      const clean = (v: string) => (v.trim() === "" ? null : v.trim());
      // Campos que o tipo escolhido não usa vão vazios: a folha calcula só pelo tipo, e valor velho escondido confundia.
      await save({
        data: {
          member_id: memberId,
          payment_type: f.payment_type as any,
          base_salary: show.base_salary ? f.base_salary : null,
          hourly_rate: show.hourly_rate ? f.hourly_rate : null,
          per_class_rate: show.per_class_rate ? f.per_class_rate : null,
          commission_percent: show.commission_percent ? pct : null,
          commission_on_enrollment: show.commissions ? f.commission_on_enrollment : null,
          commission_on_renewal: show.commissions ? f.commission_on_renewal : null,
          commission_on_sale: show.commissions ? f.commission_on_sale : null,
          bank_name: clean(f.bank_name), bank_agency: clean(f.bank_agency), bank_account: clean(f.bank_account),
          pix_key_type: clean(f.pix_key_type), pix_key: clean(f.pix_key), tax_id: clean(f.tax_id), notes: clean(f.notes),
        },
      });
      toast.success("Remuneração salva", { description: "A Folha de Pagamento já usa os novos valores." });
      onSaved();
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível salvar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Remuneração</DialogTitle>
          <DialogDescription>{memberName}</DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Como recebe</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {PAYMENT_TYPES.map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={f.payment_type === k}
                  onClick={() => set("payment_type", k)}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-left text-sm font-medium transition",
                    f.payment_type === k
                      ? "border-red-600 bg-red-50 text-red-700 ring-1 ring-red-600"
                      : "border-neutral-200 bg-white text-neutral-700 hover:border-red-200",
                  )}
                >
                  {l}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-neutral-500">{PAYMENT_TYPE_HINT[f.payment_type]}</p>
          </div>

          <Group title="Valores">
            {show.base_salary && (
              <Field label="Salário mensal"><CurrencyInput value={f.base_salary} onValueChange={(v) => set("base_salary", v)} /></Field>
            )}
            {show.hourly_rate && (
              <Field label="Valor por hora"><CurrencyInput value={f.hourly_rate} onValueChange={(v) => set("hourly_rate", v)} /></Field>
            )}
            {show.per_class_rate && (
              <Field label="Valor por aula"><CurrencyInput value={f.per_class_rate} onValueChange={(v) => set("per_class_rate", v)} /></Field>
            )}
            {show.commission_percent && (
              <Field label="Percentual (%)">
                <Input inputMode="decimal" value={f.commission_percent} onChange={(e) => set("commission_percent", e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0" />
              </Field>
            )}
            {show.commissions && (
              <>
                <Field label="Comissão por matrícula"><CurrencyInput value={f.commission_on_enrollment} onValueChange={(v) => set("commission_on_enrollment", v)} /></Field>
                <Field label="Comissão por renovação"><CurrencyInput value={f.commission_on_renewal} onValueChange={(v) => set("commission_on_renewal", v)} /></Field>
                <Field label="Comissão por venda"><CurrencyInput value={f.commission_on_sale} onValueChange={(v) => set("commission_on_sale", v)} /></Field>
              </>
            )}
          </Group>

          <Group title="Para pagar">
            <Field label="Tipo de chave PIX">
              <select className={SELECT_CLS} value={f.pix_key_type} onChange={(e) => set("pix_key_type", e.target.value)}>
                <option value="">—</option>
                {Object.entries(PIX_KEY_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </Field>
            <Field label="Chave PIX"><Input value={f.pix_key} onChange={(e) => set("pix_key", e.target.value)} /></Field>
            <Field label="Banco"><Input value={f.bank_name} onChange={(e) => set("bank_name", e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Agência"><Input value={f.bank_agency} onChange={(e) => set("bank_agency", e.target.value)} /></Field>
              <Field label="Conta"><Input value={f.bank_account} onChange={(e) => set("bank_account", e.target.value)} /></Field>
            </div>
            <Field label={show.tax_id_required ? "CPF/CNPJ (obrigatório)" : "CPF/CNPJ para recibo"} className="sm:col-span-2">
              <Input value={f.tax_id} onChange={(e) => set("tax_id", e.target.value)} />
            </Field>
            <Field label="Observações" className="sm:col-span-2">
              <Textarea rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
            </Field>
          </Group>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancelar</Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Salvar remuneração
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
