/**
 * Plano do aluno no perfil: matrícula vigente, editar, trocar de plano e histórico — num só lugar (antes ficava
 * duplicado nas abas "Academia" e "Plano", e a troca de plano não tinha botão para abrir).
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, CalendarDays, ClipboardList, Loader2, Pencil, Plus, RefreshCw, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CurrencyInput, currencyText } from "@/components/ui/currency-input";
import { changeStudentPlan, deleteDojoEnrollment, saveDojoEnrollment } from "@/lib/dojo/dojo.functions";
import { parseAmountBR } from "@/lib/br-masks";
import { todayISO } from "@/lib/dates";
import { brDate } from "@/lib/format";
import { ENROLLMENT_STATUS, enrollmentStatusLabel } from "@/lib/dojo/student-status";
import { cn } from "@/lib/utils";
import { EmptyState, Field, Panel, SELECT_CLS } from "./ui";

const brl = (n: number) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

type EnrollForm = { id: string; plan_id: string; custom_amount: string; due_day: number; start_date: string; status: string };
const EMPTY: EnrollForm = { id: "", plan_id: "", custom_amount: "", due_day: 5, start_date: todayISO(), status: "active" };

const TONE: Record<string, string> = {
  ok: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warn: "bg-amber-50 text-amber-800 ring-amber-200",
  danger: "bg-red-50 text-red-700 ring-red-200",
  muted: "bg-neutral-100 text-neutral-600 ring-neutral-200",
  info: "bg-sky-50 text-sky-700 ring-sky-200",
};
export function EnrollmentBadge({ status }: { status?: string | null }) {
  const tone = ENROLLMENT_STATUS[status ?? ""]?.tone ?? "muted";
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1", TONE[tone])}>{enrollmentStatusLabel(status)}</span>;
}

export const enrollmentAmount = (e: any) => Number(e?.custom_amount ?? e?.plan?.amount ?? 0);

export function EnrollmentPanel({
  studentId, enrollments, plans, current, onChanged, createSignal,
}: {
  studentId: string; enrollments: any[]; plans: any[]; current: any | null; onChanged: () => void; createSignal?: number;
}) {
  const saveFn = useServerFn(saveDojoEnrollment);
  const delFn = useServerFn(deleteDojoEnrollment);
  const changeFn = useServerFn(changeStudentPlan);

  const [edit, setEdit] = useState<EnrollForm | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [change, setChange] = useState<{ plan_id: string; custom_amount: string; due_day: number; start_date: string } | null>(null);
  const [changing, setChanging] = useState(false);

  // "Cadastrar plano" vindo do alerta do topo do perfil.
  useEffect(() => {
    if (createSignal) setEdit({ ...EMPTY, start_date: todayISO() });
  }, [createSignal]);

  const openEdit = (e: any) => setEdit({
    id: e.id,
    plan_id: e.plan_id ?? "",
    // `!= null`: bolsista (0) vinha vazio e, ao salvar, voltava ao valor cheio do plano.
    custom_amount: e.custom_amount != null ? String(e.custom_amount).replace(".", ",") : "",
    due_day: e.due_day || 5,
    start_date: e.start_date ? String(e.start_date).slice(0, 10) : todayISO(),
    status: e.status ?? "active",
  });

  async function saveEdit() {
    if (!edit) return;
    if (!edit.plan_id) return void toast.error("Escolha o plano");
    if (!(edit.due_day >= 1 && edit.due_day <= 31)) return void toast.error("Dia de vencimento entre 1 e 31");
    setSavingEdit(true);
    try {
      const res: any = await saveFn({
        data: {
          id: edit.id || undefined, student_id: studentId, plan_id: edit.plan_id,
          custom_amount: parseAmountBR(edit.custom_amount), due_day: Number(edit.due_day),
          start_date: edit.start_date, status: edit.status as any,
        },
      });
      const due = res?.dueDayChange;
      if (due) {
        const parts = [
          due.nextDueDate ? `Próxima mensalidade: ${brDate(due.nextDueDate)}.` : "",
          due.movedInvoices ? `${due.movedInvoices} mensalidade(s) em aberto mudaram para o dia ${edit.due_day}.` : "",
          due.keptInvoices ? `${due.keptInvoices} em aberto continuam na data atual; se precisar, ajuste em Contas a receber.` : "",
        ].filter(Boolean);
        toast.success(`Vencimento alterado para o dia ${edit.due_day}`, parts.length ? { description: parts.join(" ") } : undefined);
      } else {
        toast.success(edit.id ? "Matrícula atualizada" : "Plano cadastrado");
      }
      setEdit(null);
      onChanged();
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível salvar");
    } finally {
      setSavingEdit(false);
    }
  }

  async function remove(e: any) {
    if (!confirm(`Excluir a matrícula "${e.plan?.name ?? "plano"}"? O histórico dela deixa de aparecer na ficha.`)) return;
    try {
      await delFn({ data: { id: e.id } });
      toast.success("Matrícula excluída");
      onChanged();
    } catch (err: any) {
      toast.error("Não foi possível excluir a matrícula", { description: err?.message });
    }
  }

  async function confirmChange() {
    if (!change?.plan_id) return void toast.error("Escolha o novo plano");
    setChanging(true);
    try {
      const res: any = await changeFn({
        data: {
          student_id: studentId, plan_id: change.plan_id, custom_amount: parseAmountBR(change.custom_amount),
          due_day: Number(change.due_day), start_date: change.start_date,
        },
      });
      const next = res?.next_billing_date ? brDate(res.next_billing_date) : null;
      toast.success(next ? `Plano alterado. O novo valor vale a partir de ${next}.` : "Plano alterado. O novo valor vale a partir da próxima cobrança.");
      setChange(null);
      onChanged();
    } catch (e: any) {
      toast.error(e?.message ?? "Falha ao alterar o plano");
    } finally {
      setChanging(false);
    }
  }

  const planOptions = (exclude?: string) => plans.filter((p: any) => p.id !== exclude);
  const history = enrollments.filter((e: any) => e.id !== current?.id);

  return (
    <div className="space-y-4">
      {current ? (
        <section className="relative overflow-hidden rounded-2xl border border-neutral-200/80 bg-gradient-to-br from-white via-white to-red-50/60 p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-red-500/10 blur-2xl" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-red-600">
                <Wallet className="h-3.5 w-3.5" /> Plano atual
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-bold tracking-tight text-neutral-950">{current.plan?.name ?? "Plano"}</h3>
                <EnrollmentBadge status={current.status} />
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-3xl font-black tracking-tight tabular-nums text-neutral-950">{brl(enrollmentAmount(current))}</span>
                {current.custom_amount != null && Number(current.custom_amount) === 0 ? (
                  <span className="text-xs font-semibold text-emerald-700">bolsista</span>
                ) : current.custom_amount != null && current.plan?.amount != null && Number(current.custom_amount) !== Number(current.plan.amount) ? (
                  <span className="text-xs text-neutral-500">valor personalizado (plano: {brl(current.plan.amount)})</span>
                ) : null}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-neutral-600">
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-neutral-400" /> Vence todo dia <b className="text-neutral-900">{current.due_day ?? "—"}</b></span>
                <span>Desde <b className="text-neutral-900">{brDate(current.start_date)}</b></span>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => openEdit(current)}><Pencil className="mr-1.5 h-4 w-4" /> Editar</Button>
              <Button size="sm" onClick={() => setChange({ plan_id: "", custom_amount: "", due_day: Math.min(28, current.due_day || 5), start_date: todayISO() })}>
                <RefreshCw className="mr-1.5 h-4 w-4" /> Trocar plano
              </Button>
            </div>
          </div>
        </section>
      ) : (
        <Panel title="Plano" icon={Wallet}>
          <EmptyState
            icon={Wallet}
            title="Este aluno ainda não tem plano"
            hint="Cadastre um plano para iniciar as mensalidades. A primeira cobrança é gerada automaticamente."
            action={<Button onClick={() => setEdit({ ...EMPTY, start_date: todayISO() })}><Plus className="mr-1.5 h-4 w-4" /> Cadastrar plano</Button>}
          />
        </Panel>
      )}

      {history.length > 0 && (
        <Panel title="Histórico de matrículas" icon={ClipboardList} description="Planos anteriores ou paralelos deste aluno.">
          <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200/80">
            {history.map((e: any) => (
              <li key={e.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium text-neutral-900">{e.plan?.name ?? "—"}</span>
                    <EnrollmentBadge status={e.status} />
                  </div>
                  <div className="text-xs text-neutral-500">
                    {brl(enrollmentAmount(e))} · início {brDate(e.start_date)} · venc. dia {e.due_day ?? "—"}
                  </div>
                </div>
                <Button size="icon" variant="ghost" className="h-8 w-8" title="Editar" onClick={() => openEdit(e)}><Pencil className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" title="Excluir" onClick={() => void remove(e)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {current && (
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" className="text-neutral-500" onClick={() => setEdit({ ...EMPTY, start_date: todayISO() })}>
            <Plus className="mr-1 h-4 w-4" /> Adicionar outra matrícula
          </Button>
          <Button variant="ghost" size="sm" className="text-destructive" onClick={() => void remove(current)}>
            <Trash2 className="mr-1 h-4 w-4" /> Excluir matrícula atual
          </Button>
        </div>
      )}

      {/* Editar / cadastrar matrícula */}
      <Dialog open={!!edit} onOpenChange={(v) => { if (!v && !savingEdit) setEdit(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{edit?.id ? "Editar matrícula" : "Cadastrar plano"}</DialogTitle>
            <DialogDescription>
              {edit?.id
                ? "Mudanças de valor valem para as próximas mensalidades. Um novo dia de vencimento vale já para a próxima, e as em aberto que ainda não venceram mudam para ele."
                : "A primeira mensalidade é gerada a partir da data de início."}
            </DialogDescription>
          </DialogHeader>
          {edit && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Plano" className="sm:col-span-2">
                <select className={SELECT_CLS} value={edit.plan_id} onChange={(e) => setEdit({ ...edit, plan_id: e.target.value })}>
                  <option value="">Selecione um plano</option>
                  {plans.map((p: any) => <option key={p.id} value={p.id}>{p.name} · {brl(p.amount)}</option>)}
                </select>
              </Field>
              <Field label="Valor mensal" hint="Em branco = valor do plano. 0,00 = bolsista.">
                <CurrencyInput placeholder="Valor do plano" value={edit.custom_amount} onValueChange={(v) => setEdit({ ...edit, custom_amount: currencyText(v) })} />
              </Field>
              <Field label="Dia de vencimento">
                <Input type="number" min={1} max={31} value={edit.due_day} onChange={(e) => setEdit({ ...edit, due_day: Number(e.target.value) })} />
              </Field>
              <Field label="Data de início">
                <Input type="date" value={edit.start_date} onChange={(e) => setEdit({ ...edit, start_date: e.target.value })} />
              </Field>
              <Field label="Situação">
                <select className={SELECT_CLS} value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                  <option value="active">Ativa (gera mensalidades)</option>
                  {edit.status === "overdue" && <option value="overdue">Em atraso</option>}
                  <option value="paused">Trancada (sem cobranças)</option>
                  <option value="cancelled">Cancelada</option>
                </select>
              </Field>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setEdit(null)} disabled={savingEdit}>Cancelar</Button>
            <Button onClick={() => void saveEdit()} disabled={savingEdit || !edit?.plan_id}>
              {savingEdit && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} {edit?.id ? "Salvar alterações" : "Cadastrar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Trocar de plano */}
      <Dialog open={!!change} onOpenChange={(v) => { if (!v && !changing) setChange(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Trocar de plano</DialogTitle>
            <DialogDescription>Plano atual: {current?.plan?.name ?? "—"} · {brl(enrollmentAmount(current))}</DialogDescription>
          </DialogHeader>
          {change && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Novo plano" className="sm:col-span-2">
                  <select className={SELECT_CLS} value={change.plan_id} onChange={(e) => setChange({ ...change, plan_id: e.target.value })}>
                    <option value="">Selecione um plano</option>
                    {planOptions(current?.plan_id).map((p: any) => <option key={p.id} value={p.id}>{p.name} · {brl(p.amount)}</option>)}
                  </select>
                </Field>
                <Field label="Valor personalizado (opcional)" hint="Em branco = valor do plano.">
                  <CurrencyInput placeholder="Valor do plano" value={change.custom_amount} onValueChange={(v) => setChange({ ...change, custom_amount: currencyText(v) })} />
                </Field>
                <Field label="Dia de vencimento">
                  <Input type="number" min={1} max={28} value={change.due_day} onChange={(e) => setChange({ ...change, due_day: Number(e.target.value) })} />
                </Field>
                <Field label="Início da nova vigência" className="sm:col-span-2">
                  <Input type="date" value={change.start_date} onChange={(e) => setChange({ ...change, start_date: e.target.value })} />
                </Field>
              </div>
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900">
                <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
                O novo valor entra na <b>próxima cobrança</b>; faturas já emitidas mantêm o valor anterior. A matrícula atual é
                encerrada (o histórico fica salvo) e assinaturas em vigor no AMT Pay são canceladas automaticamente.
              </div>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setChange(null)} disabled={changing}>Cancelar</Button>
            <Button onClick={() => void confirmChange()} disabled={changing || !change?.plan_id}>
              {changing && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Confirmar troca
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
