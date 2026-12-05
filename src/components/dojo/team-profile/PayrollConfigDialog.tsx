/**
 * Remuneração do colaborador: vínculo, como recebe, valores, data de pagamento, dados da folha (jornada, dependentes,
 * salário-família, vale-transporte, ISS) e itens fixos. É o que a Folha de Pagamento e o holerite usam.
 */
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { upsertPayrollConfig } from "@/lib/dojo/team.functions";
import { EMPLOYMENT_TYPES, cleanItems, type ExtraItem } from "@/lib/dojo/hr/payroll-calc";
import { payDateFor } from "@/lib/dojo/hr/business-days";
import { todayISO } from "@/lib/dates";
import { Field, SELECT_CLS } from "@/components/dojo/student-profile/ui";
import { cn } from "@/lib/utils";
import { Group } from "./EditMemberDialog";
import { PAYMENT_TYPES, PAYMENT_TYPE_HINT, PIX_KEY_TYPES, payrollFields } from "./labels";

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const str = (v: unknown) => (v == null ? "" : String(v));
const int = (v: string, max: number) => Math.min(max, Math.max(0, Number.parseInt(v.replace(/\D/g, "") || "0", 10)));

function fromConfig(c: any) {
  return {
    employment_type: str(c?.employment_type),
    payment_type: str(c?.payment_type) || "fixed",
    base_salary: num(c?.base_salary), hourly_rate: num(c?.hourly_rate), per_class_rate: num(c?.per_class_rate),
    commission_percent: c?.commission_percent == null ? "" : String(c.commission_percent).replace(".", ","),
    commission_on_enrollment: num(c?.commission_on_enrollment), commission_on_renewal: num(c?.commission_on_renewal),
    commission_on_sale: num(c?.commission_on_sale),
    pay_day_rule: str(c?.pay_day_rule) || "business_day",
    pay_day: String(c?.pay_day ?? 5),
    weekly_hours: String(c?.weekly_hours ?? 44).replace(".", ","),
    ir_dependents: String(c?.ir_dependents ?? 0),
    family_allowance_children: String(c?.family_allowance_children ?? 0),
    transport_voucher: !!c?.transport_voucher,
    transport_voucher_cost: num(c?.transport_voucher_cost),
    iss_rate: c?.iss_rate == null ? "" : String(c.iss_rate).replace(".", ","),
    recurring_items: cleanItems(c?.recurring_items) as ExtraItem[],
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
  const emp = f.employment_type;
  const isClt = emp === "clt" || emp === "apprentice";
  const isRpa = emp === "autonomous";
  const nextPay = useMemo(() => payDateFor(todayISO().slice(0, 7), f.pay_day_rule, Number(f.pay_day) || 5), [f.pay_day_rule, f.pay_day]);

  const setItem = (i: number, patch: Partial<ExtraItem>) =>
    set("recurring_items", f.recurring_items.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function submit() {
    const pct = f.commission_percent.trim() === "" ? null : Number(f.commission_percent.replace(",", "."));
    if (pct !== null && (!Number.isFinite(pct) || pct < 0 || pct > 100)) return void toast.error("Percentual entre 0 e 100.");
    if (!emp) return void toast.error("Escolha o tipo de vínculo.");
    if ((isRpa || emp === "mei" || emp === "pj") && !f.tax_id.trim()) return void toast.error("Informe o CPF/CNPJ para o recibo.");
    const weekly = Number(f.weekly_hours.replace(",", "."));
    if (!(weekly > 0 && weekly <= 60)) return void toast.error("Jornada semanal entre 1 e 60 horas.");
    const iss = f.iss_rate.trim() === "" ? null : Number(f.iss_rate.replace(",", "."));
    if (iss !== null && (!Number.isFinite(iss) || iss < 0 || iss > 5)) return void toast.error("ISS entre 0% e 5%.");
    const day = int(f.pay_day, 31);
    if (day < 1) return void toast.error("Informe o dia de pagamento.");
    setBusy(true);
    try {
      const clean = (v: string) => (v.trim() === "" ? null : v.trim());
      // Campos que o tipo escolhido não usa vão vazios: a folha calcula só pelo tipo, e valor velho escondido confundia.
      await save({
        data: {
          member_id: memberId,
          employment_type: emp as any,
          payment_type: f.payment_type as any,
          base_salary: show.base_salary ? f.base_salary : null,
          hourly_rate: show.hourly_rate ? f.hourly_rate : null,
          per_class_rate: show.per_class_rate ? f.per_class_rate : null,
          commission_percent: show.commission_percent ? pct : null,
          commission_on_enrollment: show.commissions ? f.commission_on_enrollment : null,
          commission_on_renewal: show.commissions ? f.commission_on_renewal : null,
          commission_on_sale: show.commissions ? f.commission_on_sale : null,
          pay_day_rule: f.pay_day_rule as any,
          pay_day: day,
          weekly_hours: weekly,
          ir_dependents: int(f.ir_dependents, 30),
          family_allowance_children: isClt ? int(f.family_allowance_children, 30) : 0,
          transport_voucher: isClt ? f.transport_voucher : false,
          transport_voucher_cost: isClt && f.transport_voucher ? f.transport_voucher_cost : null,
          iss_rate: isRpa ? iss : null,
          recurring_items: cleanItems(f.recurring_items),
          bank_name: clean(f.bank_name), bank_agency: clean(f.bank_agency), bank_account: clean(f.bank_account),
          pix_key_type: clean(f.pix_key_type), pix_key: clean(f.pix_key), tax_id: clean(f.tax_id), notes: clean(f.notes),
        },
      });
      toast.success("Remuneração salva", { description: "A Folha de Pagamento e o holerite já usam os novos valores." });
      onSaved();
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível salvar");
    } finally {
      setBusy(false);
    }
  }

  const pill = (on: boolean) => cn(
    "rounded-xl border px-3 py-2 text-left text-sm font-medium transition",
    on ? "border-red-600 bg-red-50 text-red-700 ring-1 ring-red-600" : "border-neutral-200 bg-white text-neutral-700 hover:border-red-200",
  );

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>Remuneração</DialogTitle>
          <DialogDescription>{memberName}</DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Tipo de vínculo</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {EMPLOYMENT_TYPES.map((t) => (
                <button key={t.key} type="button" aria-pressed={emp === t.key} onClick={() => set("employment_type", t.key)} className={pill(emp === t.key)}>
                  {t.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-neutral-500">
              {EMPLOYMENT_TYPES.find((t) => t.key === emp)?.hint ?? "Define os descontos (INSS, IRRF), o FGTS e o documento: holerite, recibo de bolsa, RPA ou recibo."}
            </p>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Como recebe</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {PAYMENT_TYPES.map(([k, l]) => (
                <button key={k} type="button" aria-pressed={f.payment_type === k} onClick={() => set("payment_type", k)} className={pill(f.payment_type === k)}>
                  {l}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-neutral-500">{PAYMENT_TYPE_HINT[f.payment_type]}</p>
          </div>

          <Group title="Valores">
            {show.base_salary && (
              <Field label={emp === "intern" ? "Bolsa mensal" : isRpa || emp === "mei" || emp === "pj" ? "Valor mensal do serviço" : "Salário mensal"}>
                <CurrencyInput value={f.base_salary} onValueChange={(v) => set("base_salary", v)} />
              </Field>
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

          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Data de pagamento</div>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <Field label="Regra">
                <select className={SELECT_CLS} value={f.pay_day_rule} onChange={(e) => set("pay_day_rule", e.target.value)}>
                  <option value="business_day">Dia útil do mês seguinte</option>
                  <option value="fixed_day">Dia fixo do mês seguinte</option>
                  <option value="fixed_day_same">Dia fixo do próprio mês</option>
                </select>
              </Field>
              <Field label={f.pay_day_rule === "business_day" ? "Qual dia útil" : "Dia"}>
                <Input inputMode="numeric" value={f.pay_day} onChange={(e) => set("pay_day", e.target.value.replace(/\D/g, "").slice(0, 2))} />
              </Field>
            </div>
            <p className="mt-2 text-xs text-neutral-500">
              Salário deste mês sai em <b className="text-neutral-800">{nextPay.split("-").reverse().join("/")}</b>.
              {isClt && " Pela CLT, o salário mensal vence até o 5º dia útil do mês seguinte (sábado conta como dia útil)."}
              {" "}Dia que cai em domingo ou feriado nacional é antecipado.
            </p>
          </div>

          {(isClt || emp === "intern" || isRpa) && (
            <Group title="Dados da folha">
              <Field label="Jornada semanal (horas)" hint="Base do valor da hora extra e dos atrasos (44 h = 220 h/mês).">
                <Input inputMode="decimal" value={f.weekly_hours} onChange={(e) => set("weekly_hours", e.target.value.replace(/[^\d.,]/g, ""))} />
              </Field>
              <Field label="Dependentes para o IR" hint="Cada um reduz a base do IRRF.">
                <Input inputMode="numeric" value={f.ir_dependents} onChange={(e) => set("ir_dependents", e.target.value.replace(/\D/g, "").slice(0, 2))} />
              </Field>
              {isClt && (
                <Field label="Filhos até 14 anos (salário-família)" hint="Pago só para quem ganha até o limite da tabela do ano.">
                  <Input inputMode="numeric" value={f.family_allowance_children} onChange={(e) => set("family_allowance_children", e.target.value.replace(/\D/g, "").slice(0, 2))} />
                </Field>
              )}
              {isRpa && (
                <Field label="ISS retido (%)" hint="Só se o município exigir a retenção. Deixe vazio se não houver.">
                  <Input inputMode="decimal" value={f.iss_rate} onChange={(e) => set("iss_rate", e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0" />
                </Field>
              )}
              {isClt && (
                <div className="space-y-2 rounded-xl border border-neutral-200/80 p-3 sm:col-span-2">
                  <label className="flex items-center justify-between gap-3 text-sm font-medium text-neutral-800">
                    Usa vale-transporte
                    <Switch checked={f.transport_voucher} onCheckedChange={(v) => set("transport_voucher", v)} />
                  </label>
                  {f.transport_voucher && (
                    <Field label="Custo mensal do vale" hint="O desconto é de até 6% do salário-base, nunca acima do custo do vale.">
                      <CurrencyInput value={f.transport_voucher_cost} onValueChange={(v) => set("transport_voucher_cost", v)} />
                    </Field>
                  )}
                </div>
              )}
            </Group>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Itens fixos todo mês</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={f.recurring_items.length >= 20}
                onClick={() => set("recurring_items", [...f.recurring_items, { label: "", amount: 0, type: "deduction" }])}
              >
                <Plus className="mr-1 h-4 w-4" /> Adicionar
              </Button>
            </div>
            {f.recurring_items.length === 0 ? (
              <p className="text-xs text-neutral-500">Ex.: plano de saúde, pensão alimentícia, gratificação de função. Entram em todo holerite.</p>
            ) : (
              <div className="space-y-2">
                {f.recurring_items.map((it, i) => (
                  <div key={i} className="grid gap-2 rounded-xl border border-neutral-200/80 p-2.5 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center">
                    <Input value={it.label} onChange={(e) => setItem(i, { label: e.target.value })} placeholder="Descrição" aria-label="Descrição do item" />
                    <CurrencyInput value={it.amount} onValueChange={(v) => setItem(i, { amount: v ?? 0 })} aria-label="Valor do item" />
                    <select className={SELECT_CLS} value={it.type} onChange={(e) => setItem(i, { type: e.target.value as any })} aria-label="Tipo do item">
                      <option value="deduction">Desconto</option>
                      <option value="earning">Provento</option>
                    </select>
                    <Button type="button" size="icon" variant="ghost" aria-label="Remover item" onClick={() => set("recurring_items", f.recurring_items.filter((_, j) => j !== i))}>
                      <Trash2 className="h-4 w-4 text-rose-600" />
                    </Button>
                    <label className="flex items-center gap-2 text-xs text-neutral-600 sm:col-span-4">
                      {it.type === "earning" ? (
                        <><Switch checked={it.taxable !== false} onCheckedChange={(v) => setItem(i, { taxable: v })} /> Tributável (entra na base de INSS, IRRF e FGTS)</>
                      ) : (
                        <><Switch checked={!!it.ir_deductible} onCheckedChange={(v) => setItem(i, { ir_deductible: v })} /> Deduz da base do IR (pensão alimentícia judicial)</>
                      )}
                    </label>
                  </div>
                ))}
              </div>
            )}
          </div>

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
            <Field label={isRpa || emp === "mei" || emp === "pj" ? "CPF/CNPJ (obrigatório)" : "CPF/CNPJ para recibo"} className="sm:col-span-2">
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
