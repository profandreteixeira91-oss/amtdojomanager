import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { saveDojoExpense, deleteDojoExpense, payDojoExpense } from "@/lib/dojo/dojo.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Search, Plus, CheckCircle2, Trash2, Eye, Building2 } from "lucide-react";
import { brl, brDate, daysBetween, isoDate, useExpenses, useFinanceSettings, type ExpenseRow } from "./shared";
import { todayISO } from "@/lib/dates";
import { EntryDrawer } from "./EntryDrawer";
import { inFinanceMonth, useFinanceMonth } from "./month";
import { entryMonth, monthLongLabel, shiftMonth } from "@/lib/dojo/finance-dates";
import { CurrencyInput, currencyText } from "@/components/ui/currency-input";
import {
  EXPENSE_PAYMENT_METHODS,
  EXPENSE_PAYMENT_METHOD_LABELS,
  EXPENSE_REFERENCE_HINT,
  expensePaymentMethodLabel,
  type ExpensePaymentMethod,
} from "@/lib/dojo/expense-payment";

export function FinancePayables() {
  const { settings } = useFinanceSettings();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState<ExpenseRow | null>(null);
  const [paying, setPaying] = useState<ExpenseRow | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    description: "",
    amount: "",
    due_date: isoDate(),
    category: "",
    recurrence: "none" as "none" | "monthly" | "quarterly" | "yearly",
    installments: "12",
  });

  const exps = useExpenses();
  const saveFn = useServerFn(saveDojoExpense);
  const delFn = useServerFn(deleteDojoExpense);
  const qc = useQueryClient();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["dojo-expenses"] });
    qc.invalidateQueries({ queryKey: ["dojo-finance"] });
  };

  const { month, setMonth } = useFinanceMonth();
  const olderOverdue = useMemo(() => {
    if (month === "all") return { count: 0, total: 0 };
    const today = todayISO();
    const list = ((exps.data ?? []) as ExpenseRow[]).filter(
      (r) => r.status !== "paid" && r.due_date < today && r.due_date.slice(0, 7) < month,
    );
    return { count: list.length, total: list.reduce((s, r) => s + Number(r.amount || 0), 0) };
  }, [exps.data, month]);

  const rows = useMemo(() => {
    let list = ((exps.data ?? []) as ExpenseRow[]).filter((r) => inFinanceMonth(entryMonth(r), month));
    const today = todayISO();
    if (status === "overdue") list = list.filter((r) => r.status !== "paid" && r.due_date < today);
    else if (status === "pending") list = list.filter((r) => r.status !== "paid" && r.due_date >= today);
    else if (status !== "all") list = list.filter((r) => r.status === status);
    const t = q.trim().toLowerCase();
    if (t)
      list = list.filter(
        (r) =>
          r.description.toLowerCase().includes(t) ||
          (r.category ?? "").toLowerCase().includes(t) ||
          String(r.amount).includes(t),
      );
    return list;
  }, [exps.data, q, status, month]);

  const handleAdd = async () => {
    if (!form.description || !form.amount) return toast.error("Preencha descrição e valor");
    try {
      const res = await saveFn({
        data: {
          description: form.description,
          amount: Number(form.amount),
          due_date: form.due_date,
          category: form.category || null,
          recurrence: form.recurrence,
          installments: form.recurrence === "none" ? 1 : Math.max(1, Number(form.installments) || 12),
        },
      });
      const created = (res as any)?.created ?? 1;
      toast.success(created > 1 ? `${created} contas criadas` : "Conta a pagar cadastrada");
      setForm({ description: "", amount: "", due_date: isoDate(), category: "", recurrence: "none", installments: "12" });
      setOpen(false);
      refresh();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Excluir esta conta a pagar?")) return;
    try {
      await delFn({ data: { id } });
      toast.success("Conta excluída");
      refresh();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div className="space-y-4">
      <PayablesCostPanel expenses={(exps.data ?? []) as ExpenseRow[]} loading={exps.isLoading} />
      {olderOverdue.count > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <span>
            <strong>{olderOverdue.count}</strong> conta(s) atrasada(s) de meses anteriores · {brl(olderOverdue.total)}
          </span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 border-red-300 bg-white text-xs text-red-800 hover:bg-red-100"
            onClick={() => {
              setMonth("all");
              setStatus("overdue");
            }}
          >
            Ver todas
          </Button>
        </div>
      )}
      <Card className="p-3 border border-[color:var(--dojo-border)]">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Buscar por descrição, categoria ou valor…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="pl-8 h-9"
            />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-[160px] h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="pending">Pendentes</SelectItem>
              <SelectItem value="paid">Pagas</SelectItem>
              <SelectItem value="overdue">Atrasadas</SelectItem>
            </SelectContent>
          </Select>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="h-9">
                <Plus className="h-4 w-4 mr-1" /> Nova conta a pagar
              </Button>
            </DialogTrigger>
            <DialogContent className="w-[calc(100vw-1rem)] max-w-lg">
              <DialogHeader>
                <DialogTitle>Nova conta a pagar</DialogTitle>
              </DialogHeader>
              <div className="grid gap-3 py-2">
                <div className="grid gap-1.5">
                  <Label>Descrição</Label>
                  <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label>Valor</Label>
                    <CurrencyInput
                      value={form.amount}
                      onValueChange={(v) => setForm({ ...form, amount: currencyText(v) })}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label>Vencimento</Label>
                    <Input
                      type="date"
                      value={form.due_date}
                      onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <Label>Categoria</Label>
                  <Select
                    value={form.category}
                    onValueChange={(v) => setForm({ ...form, category: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione…" />
                    </SelectTrigger>
                    <SelectContent>
                      {settings.categories.map((c) => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label>Recorrência</Label>
                    <Select
                      value={form.recurrence}
                      onValueChange={(v: "none" | "monthly" | "quarterly" | "yearly") =>
                        setForm({ ...form, recurrence: v })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sem recorrência</SelectItem>
                        <SelectItem value="monthly">Mensal (ex.: aluguel, imposto)</SelectItem>
                        <SelectItem value="quarterly">Trimestral</SelectItem>
                        <SelectItem value="yearly">Anual</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {form.recurrence !== "none" && (
                    <div className="grid gap-1.5">
                      <Label>Quantidade de lançamentos</Label>
                      <Input
                        type="number"
                        min={1}
                        max={60}
                        value={form.installments}
                        onChange={(e) => setForm({ ...form, installments: e.target.value })}
                      />
                    </div>
                  )}
                </div>
                {form.recurrence !== "none" && (
                  <p className="text-[11px] text-muted-foreground -mt-1">
                    Serão gerados {Math.max(1, Number(form.installments) || 1)} lançamentos a partir de {brDate(form.due_date)}, um por{" "}
                    {form.recurrence === "monthly" ? "mês" : form.recurrence === "quarterly" ? "trimestre" : "ano"}.
                  </p>
                )}
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
                <Button onClick={handleAdd}>Cadastrar</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </Card>

      {exps.isLoading ? (
        <Card className="border border-[color:var(--dojo-border)] p-4 space-y-2">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
        </Card>
      ) : rows.length === 0 ? (
        <Card className="border border-[color:var(--dojo-border)] p-8 text-center">
          <p className="text-sm text-muted-foreground">Nenhuma conta a pagar nesta visão.</p>
        </Card>
      ) : (
        <Card className="border border-[color:var(--dojo-border)] overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[820px]">
              <div className="hidden md:grid grid-cols-[minmax(0,1fr)_140px_110px_120px_110px_170px] gap-3 px-4 py-2 bg-[color:var(--dojo-surface-2)] border-b border-[color:var(--dojo-border)] text-[10px] uppercase tracking-widest text-muted-foreground">
                <span>Descrição</span>
                <span>Categoria</span>
                <span>Valor</span>
                <span>Vencimento</span>
                <span>Status</span>
                <span className="text-right">Ações</span>
              </div>
              <div className="divide-y divide-[color:var(--dojo-border)]">
                {rows.map((r) => {
                  const overdueDays = r.status !== "paid" ? Math.max(0, daysBetween(r.due_date, todayISO())) : 0;
                  return (
                    <div
                      key={r.id}
                      className="grid md:grid-cols-[minmax(0,1fr)_140px_110px_120px_110px_170px] gap-3 px-4 py-3 items-center hover:bg-[color:var(--dojo-surface-2)]/60 transition-colors"
                    >
                      <button className="text-left min-w-0" onClick={() => setSelected(r)}>
                        <div className="font-medium text-sm truncate">{r.description}</div>
                      </button>
                      <div className="text-xs text-muted-foreground truncate min-w-0">{r.category ?? "—"}</div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold whitespace-nowrap">{brl(r.amount)}</div>
                        {r.status === "paid" && r.original_amount != null && Number(r.original_amount) !== Number(r.amount) && (
                          <div className="text-[10px] text-muted-foreground whitespace-nowrap">previsto {brl(r.original_amount)}</div>
                        )}
                      </div>
                      <div className="text-xs min-w-0">
                        <div className="truncate">{brDate(r.due_date)}</div>
                        {overdueDays > 0 && <div className="text-red-600 truncate">{overdueDays}d atraso</div>}
                      </div>
                      <div className="min-w-0">
                        <Badge
                          variant="outline"
                          className={
                            r.status === "paid"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : overdueDays > 0
                              ? "bg-red-50 text-red-700 border-red-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                          }
                        >
                          {r.status === "paid" ? "Pago" : overdueDays > 0 ? "Atrasado" : "Pendente"}
                        </Badge>
                        {r.status === "paid" && r.payment_method && (
                          <div className="mt-0.5 truncate text-[10px] text-muted-foreground">
                            {expensePaymentMethodLabel(r.payment_method)}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-end gap-1 flex-nowrap">
                        <Button size="icon" variant="ghost" title="Detalhes" onClick={() => setSelected(r)} className="shrink-0 h-8 w-8">
                          <Eye className="h-4 w-4" />
                        </Button>
                        {r.status !== "paid" && (
                          <Button size="sm" variant="outline" className="h-8 text-xs shrink-0" onClick={() => setPaying(r)}>
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Pagar
                          </Button>
                        )}
                        <Button size="icon" variant="ghost" onClick={() => handleDelete(r.id)} className="shrink-0 h-8 w-8">
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>
      )}

      <EntryDrawer open={!!selected} onOpenChange={(v) => !v && setSelected(null)} entry={selected} kind="expense" />
      <PayExpenseDialog expense={paying} onClose={() => setPaying(null)} onPaid={refresh} />
    </div>
  );
}

/**
 * Baixa de uma conta a pagar: forma de pagamento, data, juros/multa, desconto e os
 * dados para conferir depois (conta de onde saiu, comprovante, observações).
 */
function PayExpenseDialog({
  expense,
  onClose,
  onPaid,
}: {
  expense: ExpenseRow | null;
  onClose: () => void;
  onPaid: () => void;
}) {
  const payFn = useServerFn(payDojoExpense);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    paid_on: todayISO(),
    method: "" as ExpensePaymentMethod | "",
    interest: null as number | null,
    discount: null as number | null,
    account: "",
    reference: "",
    notes: "",
  });
  const [lastId, setLastId] = useState<string | null>(null);
  if (expense && expense.id !== lastId) {
    setLastId(expense.id);
    setForm({ paid_on: todayISO(), method: "", interest: null, discount: null, account: "", reference: "", notes: "" });
  }

  const base = Number(expense?.original_amount ?? expense?.amount ?? 0);
  const interest = form.interest ?? 0;
  const discount = form.discount ?? 0;
  const paid = Math.round((base + interest - discount) * 100) / 100;
  const late = expense ? Math.max(0, daysBetween(expense.due_date, form.paid_on || todayISO())) : 0;

  const submit = async () => {
    if (!expense) return;
    if (!form.method) return toast.error("Escolha a forma de pagamento");
    if (!form.paid_on) return toast.error("Informe a data do pagamento");
    if (form.paid_on > todayISO()) return toast.error("A data do pagamento não pode ser futura");
    if (paid < 0) return toast.error("O desconto não pode ser maior que o valor da conta");
    setSaving(true);
    try {
      await payFn({
        data: {
          id: expense.id,
          paid_on: form.paid_on,
          payment_method: form.method,
          interest_amount: interest,
          discount_amount: discount,
          payment_account: form.account || null,
          payment_reference: form.reference || null,
          payment_notes: form.notes || null,
        },
      });
      toast.success(`Pagamento de ${brl(paid)} registrado`);
      onPaid();
      onClose();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!expense} onOpenChange={(v) => !v && !saving && onClose()}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Registrar pagamento</DialogTitle>
        </DialogHeader>
        {expense && (
          <div className="grid gap-3 py-1">
            <div className="rounded-lg border border-[color:var(--dojo-border)] bg-[color:var(--dojo-surface-2)] px-3 py-2">
              <div className="truncate text-sm font-medium">{expense.description}</div>
              <div className="text-xs text-muted-foreground">
                {expense.category ? `${expense.category} · ` : ""}vence {brDate(expense.due_date)} · {brl(base)}
                {late > 0 && <span className="text-red-600"> · pago com {late}d de atraso</span>}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label>Data do pagamento</Label>
                <Input
                  type="date"
                  max={todayISO()}
                  value={form.paid_on}
                  onChange={(e) => setForm({ ...form, paid_on: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Forma de pagamento</Label>
                <Select value={form.method} onValueChange={(v: ExpensePaymentMethod) => setForm({ ...form, method: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione…" />
                  </SelectTrigger>
                  <SelectContent>
                    {EXPENSE_PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m} value={m}>
                        {EXPENSE_PAYMENT_METHOD_LABELS[m]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <Label>Valor previsto</Label>
                <Input value={brl(base)} readOnly disabled className="tabular-nums" />
              </div>
              <div className="grid gap-1.5">
                <Label>Juros / multa</Label>
                <CurrencyInput value={form.interest} onValueChange={(v) => setForm({ ...form, interest: v })} />
              </div>
              <div className="grid gap-1.5">
                <Label>Desconto</Label>
                <CurrencyInput value={form.discount} onValueChange={(v) => setForm({ ...form, discount: v })} />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">
              <span className="text-xs font-medium uppercase tracking-widest">Valor pago</span>
              <span className={`font-display text-lg font-bold tabular-nums ${paid < 0 ? "text-red-600" : ""}`}>{brl(paid)}</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label>Conta / origem do dinheiro</Label>
                <Input
                  placeholder="Ex.: Conta Itaú, Caixa da academia"
                  maxLength={120}
                  value={form.account}
                  onChange={(e) => setForm({ ...form, account: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Nº do documento / comprovante</Label>
                <Input
                  placeholder={form.method ? EXPENSE_REFERENCE_HINT[form.method] : "Código de barras, ID do PIX, nº da nota"}
                  maxLength={200}
                  value={form.reference}
                  onChange={(e) => setForm({ ...form, reference: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label>Observações</Label>
              <Textarea
                rows={2}
                maxLength={1000}
                placeholder="Opcional: quem pagou, nº da nota fiscal, parcelamento…"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={saving}>
            <CheckCircle2 className="h-4 w-4 mr-1" /> {saving ? "Registrando…" : "Confirmar pagamento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Custo da academia em um relance (como o MRR do lado da receita): o total das
 * contas que vencem no mês escolhido — pagas ou não —, a média dos 3 meses
 * anteriores, o que está atrasado e para onde vai o dinheiro (categorias).
 * Usa o vencimento (competência): o custo do mês não muda conforme se paga.
 */
function PayablesCostPanel({ expenses, loading }: { expenses: ExpenseRow[]; loading: boolean }) {
  const { month, current } = useFinanceMonth();
  const ref = month === "all" ? current : month;
  const data = useMemo(() => {
    const today = todayISO();
    const dueIn = (key: string) => expenses.filter((e) => String(e.due_date).slice(0, 7) === key);
    const sum = (list: ExpenseRow[]) => list.reduce((s, e) => s + Number(e.amount || 0), 0);
    const inMonth = dueIn(ref);
    const total = sum(inMonth);
    const paid = sum(inMonth.filter((e) => e.status === "paid"));
    const prev = [1, 2, 3].map((i) => sum(dueIn(shiftMonth(ref, -i))));
    const monthsWithData = prev.filter((v) => v > 0).length;
    const avg3 = monthsWithData > 0 ? prev.reduce((s, v) => s + v, 0) / monthsWithData : 0;
    const overdueList = expenses.filter((e) => e.status !== "paid" && String(e.due_date).slice(0, 10) < today);
    const byCat = new Map<string, number>();
    for (const e of inMonth) {
      const k = (e.category ?? "").trim() || "Sem categoria";
      byCat.set(k, (byCat.get(k) ?? 0) + Number(e.amount || 0));
    }
    const categories = Array.from(byCat.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
    return {
      total,
      paid,
      open: total - paid,
      count: inMonth.length,
      avg3,
      overdue: sum(overdueList),
      overdueCount: overdueList.length,
      categories,
    };
  }, [expenses, ref]);

  if (loading) return <Skeleton className="h-40 w-full rounded-xl" />;
  const monthTag = monthLongLabel(ref);
  const diff = data.avg3 > 0 ? ((data.total - data.avg3) / data.avg3) * 100 : null;
  const topCats = data.categories.slice(0, 5);

  return (
    <div className="grid gap-3 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div
        className="flex min-w-0 flex-col gap-2 rounded-xl p-5 text-white shadow-sm"
        style={{ background: "linear-gradient(135deg, #171717 0%, #404040 100%)" }}
      >
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-white/75">
          <Building2 className="h-3 w-3" /> Custo da academia · {monthTag}
        </div>
        <div className="font-display text-3xl font-black leading-none tracking-tight tabular-nums md:text-4xl">
          {brl(data.total)}
        </div>
        <div className="text-xs text-white/75">
          {data.count} conta(s) com vencimento no mês
          {diff !== null && (
            <>
              {" · "}
              <span className={diff > 0 ? "text-red-300" : "text-emerald-300"}>
                {diff > 0 ? "+" : ""}
                {diff.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% vs. média
              </span>
            </>
          )}
        </div>
        <div className="mt-auto grid grid-cols-3 gap-3 border-t border-white/15 pt-3">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-widest text-white/65">Pago</div>
            <div className="truncate font-display text-base font-bold tabular-nums">{brl(data.paid)}</div>
          </div>
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-widest text-white/65">A pagar</div>
            <div className="truncate font-display text-base font-bold tabular-nums">{brl(data.open)}</div>
          </div>
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-widest text-white/65">Média 3 meses</div>
            <div className="truncate font-display text-base font-bold tabular-nums">{brl(data.avg3)}</div>
          </div>
        </div>
      </div>

      <Card className="min-w-0 border border-[color:var(--dojo-border)] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">Para onde vai o custo</div>
          {data.overdueCount > 0 && (
            <Badge variant="outline" className="border-red-200 bg-red-50 text-red-700">
              {data.overdueCount} atrasada(s) · {brl(data.overdue)}
            </Badge>
          )}
        </div>
        {topCats.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">Nenhuma conta com vencimento em {monthTag}.</p>
        ) : (
          <ul className="space-y-2.5">
            {topCats.map((c) => {
              const share = data.total > 0 ? (c.value / data.total) * 100 : 0;
              return (
                <li key={c.name} className="min-w-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium">{c.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {brl(c.value)} · {share.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-neutral-800" style={{ width: `${Math.max(2, share)}%` }} />
                  </div>
                </li>
              );
            })}
            {data.categories.length > topCats.length && (
              <li className="text-[11px] text-muted-foreground">
                + {data.categories.length - topCats.length} categoria(s)
              </li>
            )}
          </ul>
        )}
      </Card>
    </div>
  );
}
