/**
 * Lançamentos do colaborador, agrupados pelo mês de referência, com filtro por situação e as ações de pagar e
 * cancelar (com confirmação).
 */
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Ban, CheckCircle2, Loader2, Plus, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { deletePayment, markPaymentPaid } from "@/lib/dojo/team.functions";
import { brDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { EmptyState, Panel } from "@/components/dojo/student-profile/ui";
import { METHOD_LABEL, brl, monthLabel, paymentKindLabel } from "./labels";

type Filter = "all" | "pending" | "paid" | "canceled";

export function paymentStatus(p: any): { label: string; cls: string } {
  if (p.status === "paid") return { label: "Pago", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" };
  if (p.status === "canceled" && String(p.notes ?? "").startsWith("holerite:")) return { label: "No holerite", cls: "bg-sky-50 text-sky-700 ring-sky-200" };
  if (p.status === "canceled") return { label: "Cancelado", cls: "bg-neutral-100 text-neutral-500 ring-neutral-200" };
  if (p.kind === "discount") return { label: "A descontar", cls: "bg-rose-50 text-rose-700 ring-rose-200" };
  return { label: "A pagar", cls: "bg-amber-50 text-amber-800 ring-amber-200" };
}

export function MemberPayments({
  payments, loading, onNew, onChanged,
}: {
  payments: any[];
  loading: boolean;
  onNew: () => void;
  onChanged: () => void;
}) {
  const markPaidFn = useServerFn(markPaymentPaid);
  const cancelFn = useServerFn(deletePayment);
  const [filter, setFilter] = useState<Filter>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toCancel, setToCancel] = useState<any | null>(null);

  const counts = useMemo(() => ({
    all: payments.length,
    pending: payments.filter((p) => p.status === "pending").length,
    paid: payments.filter((p) => p.status === "paid").length,
    canceled: payments.filter((p) => p.status === "canceled").length,
  }), [payments]);

  const groups = useMemo(() => {
    const list = filter === "all" ? payments : payments.filter((p) => p.status === filter);
    const map = new Map<string, any[]>();
    for (const p of list) {
      const k = String(p.reference_month ?? p.created_at ?? "").slice(0, 7) || "—";
      map.set(k, [...(map.get(k) ?? []), p]);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [payments, filter]);

  const pay = async (p: any) => {
    setBusyId(p.id);
    try {
      await markPaidFn({ data: { id: p.id } });
      toast.success("Marcado como pago", { description: "Baixado também em Contas a pagar." });
      onChanged();
    } catch (e: any) { toast.error(e.message); }
    finally { setBusyId(null); }
  };

  const cancel = async () => {
    const p = toCancel;
    if (!p) return;
    setToCancel(null);
    setBusyId(p.id);
    try {
      await cancelFn({ data: { id: p.id } });
      toast.success("Lançamento cancelado");
      onChanged();
    } catch (e: any) { toast.error(e.message); }
    finally { setBusyId(null); }
  };

  const FILTERS: Array<[Filter, string]> = [["all", "Todos"], ["pending", "Pendentes"], ["paid", "Pagos"], ["canceled", "Cancelados"]];

  return (
    <Panel
      title="Lançamentos"
      icon={Receipt}
      description="Salários, adiantamentos, bônus e descontos. Tudo aparece em Financeiro › Contas a pagar."
      action={<Button size="sm" onClick={onNew}><Plus className="mr-1 h-4 w-4" /> Novo lançamento</Button>}
    >
      {payments.length > 0 && (
        <div role="tablist" className="mb-3 flex gap-1 overflow-x-auto rounded-xl bg-neutral-100/80 p-1 [scrollbar-width:none] sm:inline-flex">
          {FILTERS.map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={filter === k}
              onClick={() => setFilter(k)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition",
                filter === k ? "bg-white text-neutral-900 shadow-sm ring-1 ring-neutral-200/70" : "text-neutral-500 hover:text-neutral-800",
              )}
            >
              {l}
              <span className="rounded-full bg-neutral-200 px-1.5 text-[10px] font-bold leading-4 text-neutral-600">{counts[k]}</span>
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-sm text-neutral-500">Carregando lançamentos…</div>
      ) : payments.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="Nenhum lançamento ainda"
          hint="Registre salários, adiantamentos e bônus aqui, ou feche o mês de toda a equipe na Folha de Pagamento."
          action={<Button size="sm" variant="outline" onClick={onNew}><Plus className="mr-1 h-4 w-4" /> Novo lançamento</Button>}
        />
      ) : groups.length === 0 ? (
        <EmptyState title="Nenhum lançamento nesta situação" />
      ) : (
        <div className="space-y-4">
          {groups.map(([month, rows]) => {
            const total = rows
              .filter((p) => p.status !== "canceled")
              .reduce((s, p) => s + (p.kind === "discount" ? -1 : 1) * Number(p.amount || 0), 0);
            return (
              <div key={month}>
                <div className="mb-1.5 flex items-baseline justify-between gap-2 px-1">
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-500">
                    {month === "—" ? "Sem referência" : monthLabel(`${month}-01`)}
                  </span>
                  <span className="text-xs font-semibold tabular-nums text-neutral-600">{brl(total)}</span>
                </div>
                <ul className="divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-200/80">
                  {rows.map((p) => {
                    const st = paymentStatus(p);
                    const busy = busyId === p.id;
                    return (
                      <li key={p.id} className={cn("flex flex-wrap items-center gap-3 bg-white px-3 py-2.5", p.status === "canceled" && "opacity-60")}>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-neutral-900">
                            {paymentKindLabel(p.kind)}
                            {p.description ? <span className="font-normal text-neutral-500"> · {p.description}</span> : null}
                          </div>
                          <div className="text-[11px] text-neutral-500">
                            {p.status === "paid" && p.paid_at
                              ? `Pago em ${brDate(p.paid_at)}${p.payment_method ? ` · ${METHOD_LABEL[p.payment_method] ?? p.payment_method}` : ""}`
                              : p.status === "pending" && p.due_date ? `Vence em ${brDate(p.due_date)}` : `Lançado em ${brDate(p.created_at)}`}
                            {p.classes_count ? ` · ${p.classes_count} ${p.classes_count === 1 ? "aula" : "aulas"}` : ""}
                          </div>
                        </div>
                        <span className={cn("text-sm font-semibold tabular-nums", p.kind === "discount" ? "text-rose-600" : "text-neutral-950")}>
                          {p.kind === "discount" ? "− " : ""}{brl(p.amount)}
                        </span>
                        <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1", st.cls)}>{st.label}</span>
                        <div className="flex items-center gap-1">
                          {p.status === "pending" && p.kind !== "discount" && (
                            <Button size="sm" variant="outline" className="h-8" disabled={busy} onClick={() => void pay(p)}>
                              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-1 h-4 w-4 text-emerald-600" />}
                              {!busy && "Pagar"}
                            </Button>
                          )}
                          {p.status !== "canceled" && (
                            <Button size="icon" variant="ghost" className="h-8 w-8" title="Cancelar lançamento" aria-label="Cancelar lançamento" disabled={busy} onClick={() => setToCancel(p)}>
                              <Ban className="h-4 w-4 text-rose-600" />
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      <AlertDialog open={!!toCancel} onOpenChange={(v) => !v && setToCancel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar este lançamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {toCancel?.status === "paid"
                ? "Ele já foi pago: ao cancelar, sai de Contas a pagar e do fluxo de caixa."
                : "Ele sai de Contas a pagar e da folha do mês."}{" "}
              {toCancel ? `${paymentKindLabel(toCancel.kind)} de ${brl(toCancel.amount)}.` : ""}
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
