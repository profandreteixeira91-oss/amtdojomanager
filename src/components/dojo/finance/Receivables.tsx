import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  markDojoInvoicePaid,
  deleteDojoInvoice,
  listDojoPlans,
} from "@/lib/dojo/dojo.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { CheckCircle2, Trash2, Eye, CalendarIcon, CalendarClock, List, Users } from "lucide-react";
import { brl, brDate, useInvoices, type InvoiceRow } from "./shared";
import { todayISO, diffDaysISO } from "@/lib/dates";
import { EntryDrawer } from "./EntryDrawer";
import { inFinanceMonth, useFinanceMonth } from "./month";
import { ShareInvoiceMenu } from "./ShareInvoice";
import { EditPaymentButton } from "./EditPaymentButton";
import { invoiceMethodLabel } from "@/lib/dojo/enum-labels";
import { RECEIVABLE_KIND_FILTERS, invoiceChargeKind, invoiceKindLabel, isTuitionInvoice } from "@/lib/dojo/invoice-kind";
import type { InvoiceChargeKind } from "@/lib/dojo/charge-methods";
import { TuitionByStudent, type TuitionInvoice } from "./TuitionList";
import { PrepayDialog } from "./PrepayDialog";
import { ReceivableSearchCard, ReceivableTabsList, countByStatus, matchesStatusFilter, receivableStatusKey } from "./ReceivableFilters";

const STATUS_LABEL: Record<string, string> = {
  paid: "Pago",
  pending: "A vencer",
  due_soon: "Próxima ao vencimento",
  overdue: "Vencida",
  cancelled: "Cancelado",
};

const effectiveKey = (r: InvoiceRow) => receivableStatusKey(r);

function statusClasses(key: string) {
  switch (key) {
    case "paid":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "overdue":
      return "bg-red-50 text-red-700 border-red-200";
    case "due_soon":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "pending":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "cancelled":
    default:
      return "bg-muted text-muted-foreground";
  }
}

/** Tipo e visão iniciais (links antigos `secao=tuition` / `secao=charges` e alertas da página inicial). */
export type ReceivableKindFilter = "all" | InvoiceChargeKind;

/**
 * Contas a receber: todas as cobranças da academia em uma tela só (mensalidades, taxas de matrícula e de
 * graduação, vendas, outras cobranças e filiais), com filtro por tipo e duas visões: lista e por aluno.
 * O mês escolhido no topo filtra pelo vencimento (o que a academia cobra no mês); o fluxo de caixa e o
 * painel continuam contando o recebido no dia do pagamento.
 */
export function FinanceReceivables({
  initialOverdue = false,
  initialKind = "all",
}: {
  /** Abre só as vencidas, de todos os meses (vindo dos alertas de atraso da página inicial). */
  initialOverdue?: boolean;
  initialKind?: ReceivableKindFilter;
}) {
  const [status, setStatus] = useState(initialOverdue ? "overdue" : "all");
  const [kind, setKind] = useState<ReceivableKindFilter>(initialKind);
  const [view, setView] = useState<"list" | "student">("list");
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<InvoiceRow | null>(null);
  const [payTarget, setPayTarget] = useState<InvoiceRow | null>(null);
  const [payDate, setPayDate] = useState<Date>(new Date());
  const [payMethod, setPayMethod] = useState<string>("cash");
  const [paying, setPaying] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const [prepayOpen, setPrepayOpen] = useState(false);
  const invs = useInvoices("all");
  const plansFn = useServerFn(listDojoPlans);
  const plans = useQuery({ queryKey: ["dojo-plans", "prepay-flag"], queryFn: () => plansFn() });
  // "Antecipar mensalidade" só existe se algum plano permitir pagamento antecipado.
  const anyPrepay = (plans.data ?? []).some(
    (p: any) => (p?.rules as { allow_prepay?: boolean } | null)?.allow_prepay === true,
  );
  const payFn = useServerFn(markDojoInvoicePaid);
  const delFn = useServerFn(deleteDojoInvoice);
  const qc = useQueryClient();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["dojo-invoices"] });
    qc.invalidateQueries({ queryKey: ["dojo-finance"] });
    qc.invalidateQueries({ queryKey: ["dojo-student"] });
  };

  const { month, setMonth } = useFinanceMonth();
  useEffect(() => {
    if (initialOverdue) setMonth("all");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOverdue]);
  const all = (invs.data ?? []) as InvoiceRow[];
  const kindsPresent = useMemo(() => new Set(all.map((r) => invoiceChargeKind(r))), [all]);
  const scoped = useMemo(
    () => all.filter((r) => kind === "all" || invoiceChargeKind(r) === kind),
    [all, kind],
  );
  // Vencidas de meses anteriores ao escolhido: não somem de vista.
  const olderOverdue = useMemo(() => {
    if (month === "all") return { count: 0, total: 0 };
    const rows = scoped.filter(
      (r) => effectiveKey(r) === "overdue" && r.due_date.slice(0, 7) < month,
    );
    return { count: rows.length, total: rows.reduce((s, r) => s + Number(r.amount || 0), 0) };
  }, [scoped, month]);

  const items = useMemo(() => {
    // Mês do vencimento (competência), pagas ou não.
    let rows = scoped.filter((r) => inFinanceMonth(String(r.due_date).slice(0, 7), month));
    rows = rows.filter((r) => matchesStatusFilter(r, status));
    const t = q.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter(
      (r) =>
        r.student?.full_name?.toLowerCase().includes(t) ||
        (r.description ?? "").toLowerCase().includes(t) ||
        String(r.amount).includes(t),
    );
  }, [scoped, q, status, month]);

  const counts = countByStatus(items);
  const shown = tab === "all" ? items : items.filter((r) => effectiveKey(r) === tab);
  const totals = useMemo(() => {
    let received = 0;
    let open = 0;
    let late = 0;
    for (const r of items) {
      const k = effectiveKey(r);
      if (k === "paid") received += Number(r.amount || 0);
      else if (k !== "cancelled") {
        open += Number(r.amount || 0);
        if (k === "overdue") late += Number(r.amount || 0);
      }
    }
    return { received, open, late };
  }, [items]);

  const openPay = (row: InvoiceRow) => {
    setPayTarget(row);
    setPayDate(new Date());
    setPayMethod((row as any).method || "cash");
  };
  const openPayById = (id: string) => {
    const row = all.find((r) => r.id === id);
    if (row) openPay(row);
  };
  const confirmPay = async () => {
    if (!payTarget) return;
    setPaying(true);
    try {
      // paid_at ao meio-dia para o dia escolhido não mudar com o fuso
      const d = new Date(payDate);
      d.setHours(12, 0, 0, 0);
      await payFn({ data: { id: payTarget.id, method: payMethod, paid_at: d.toISOString() } });
      toast.success(isTuitionInvoice(payTarget) ? "Mensalidade recebida" : "Cobrança recebida");
      setPayTarget(null);
      refresh();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setPaying(false);
    }
  };
  const handleDelete = async (id: string) => {
    if (!confirm("Excluir esta cobrança?")) return;
    try {
      await delFn({ data: { id } });
      toast.success("Excluída");
      refresh();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const kindOptions = RECEIVABLE_KIND_FILTERS.filter(
    (o) => o.value === "all" || o.value === kind || kindsPresent.has(o.value),
  );
  const showPrepay = anyPrepay && (kind === "all" || kind === "tuition");

  return (
    <div className="space-y-4">
      {olderOverdue.count > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <span>
            <strong>{olderOverdue.count}</strong> cobrança(s) vencida(s) de meses anteriores · {brl(olderOverdue.total)}
          </span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 border-red-300 bg-white text-xs text-red-800 hover:bg-red-100"
            onClick={() => {
              setMonth("all");
              setStatus("overdue");
              setTab("all");
            }}
          >
            Ver todas
          </Button>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Todas as cobranças da academia: mensalidades (geradas sozinhas pelo plano de cada aluno), taxas, vendas e
        demais cobranças. Use o filtro de tipo para ver só uma delas. O mês considera o vencimento.
      </p>

      <ReceivableSearchCard
        q={q}
        onQ={setQ}
        status={status}
        onStatus={setStatus}
        actions={
          <>
            <Select value={kind} onValueChange={(v) => setKind(v as ReceivableKindFilter)}>
              <SelectTrigger className="h-9 w-[180px]" aria-label="Tipo de cobrança">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {kindOptions.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="inline-flex h-9 shrink-0 rounded-md border border-input p-0.5" role="group" aria-label="Visão">
              <button
                type="button"
                onClick={() => setView("list")}
                aria-pressed={view === "list"}
                className={cn(
                  "inline-flex items-center gap-1 rounded px-2.5 text-xs font-medium",
                  view === "list" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <List className="h-3.5 w-3.5" /> Lista
              </button>
              <button
                type="button"
                onClick={() => setView("student")}
                aria-pressed={view === "student"}
                className={cn(
                  "inline-flex items-center gap-1 rounded px-2.5 text-xs font-medium",
                  view === "student" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Users className="h-3.5 w-3.5" /> Por aluno
              </button>
            </div>
            {showPrepay && (
              <Button size="sm" className="h-9 shrink-0" onClick={() => setPrepayOpen(true)}>
                <CalendarClock className="mr-1.5 h-4 w-4" />
                Antecipar mensalidade
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-3 gap-2">
        <Total label="Recebido" value={totals.received} tone="text-emerald-700" />
        <Total label="Em aberto" value={totals.open} />
        <Total label="Vencido" value={totals.late} tone={totals.late > 0 ? "text-red-600" : undefined} />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <ReceivableTabsList counts={counts} />
      </Tabs>

      {view === "list" ? (
        <InvoiceList rows={shown} loading={invs.isLoading} onOpen={setSelected} onPay={openPay} onDelete={handleDelete} />
      ) : invs.isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : (
        <TuitionByStudent
          invoices={shown as unknown as TuitionInvoice[]}
          onMarkPaid={openPayById}
          onDelete={handleDelete}
          showKind={kind !== "tuition"}
        />
      )}

      <PrepayDialog open={prepayOpen} onOpenChange={setPrepayOpen} onDone={refresh} />
      <EntryDrawer open={!!selected} onOpenChange={(v) => !v && setSelected(null)} entry={selected} kind="invoice" />

      <Dialog open={!!payTarget} onOpenChange={(v) => !v && !paying && setPayTarget(null)}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Registrar recebimento</DialogTitle>
            <DialogDescription>
              {payTarget ? (
                <>
                  <span className="font-medium text-foreground">{payTarget.student?.full_name ?? "—"}</span>
                  {" · "}
                  <span className="text-foreground">{brl(payTarget.amount)}</span>
                  {payTarget.description ? <> · {payTarget.description}</> : null}
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Data do recebimento</Label>
              <Popover open={calOpen} onOpenChange={setCalOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn("w-full justify-start text-left font-normal", !payDate && "text-muted-foreground")}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {payDate ? format(payDate, "PPP", { locale: ptBR }) : "Selecione a data"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={payDate}
                    onSelect={(d) => { if (d) { setPayDate(d); setCalOpen(false); } }}
                    initialFocus
                    locale={ptBR}
                    disabled={(d) => d > new Date()}
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-1.5">
              <Label>Forma de pagamento</Label>
              <Select value={payMethod} onValueChange={setPayMethod}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Dinheiro</SelectItem>
                  <SelectItem value="pix">PIX</SelectItem>
                  <SelectItem value="debit_card">Cartão de débito</SelectItem>
                  <SelectItem value="credit_card">Cartão de crédito</SelectItem>
                  <SelectItem value="boleto">Boleto</SelectItem>
                  <SelectItem value="transfer">Transferência bancária</SelectItem>
                  <SelectItem value="payment_link">Link de pagamento</SelectItem>
                  <SelectItem value="other">Outro</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setPayTarget(null)} disabled={paying}>
              Cancelar
            </Button>
            <Button onClick={confirmPay} disabled={paying || !payDate}>
              <CheckCircle2 className="h-4 w-4 mr-1.5" />
              {paying ? "Registrando…" : "Confirmar recebimento"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Total({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-[color:var(--dojo-border)] px-2.5 py-2 sm:px-3">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className={cn("truncate font-display text-sm font-bold tabular-nums sm:text-base", tone)}>{brl(value)}</div>
    </div>
  );
}

function InvoiceList({
  rows,
  loading,
  onOpen,
  onPay,
  onDelete,
}: {
  rows: InvoiceRow[];
  loading: boolean;
  onOpen: (r: InvoiceRow) => void;
  onPay: (r: InvoiceRow) => void;
  onDelete: (id: string) => void;
}) {
  if (loading) {
    return (
      <Card className="border border-[color:var(--dojo-border)] p-4 space-y-2">
        {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
      </Card>
    );
  }
  if (rows.length === 0) {
    return (
      <Card className="border border-[color:var(--dojo-border)] p-8 text-center">
        <p className="text-sm text-muted-foreground">Nenhuma cobrança nesta visão.</p>
      </Card>
    );
  }
  return (
    <Card className="border border-[color:var(--dojo-border)] overflow-hidden">

      <div className="overflow-x-auto">
        <div className="min-w-[720px]">
          <div className="hidden md:grid grid-cols-[minmax(0,1fr)_110px_120px_110px_210px] gap-3 px-4 py-2 bg-[color:var(--dojo-surface-2)] border-b border-[color:var(--dojo-border)] text-[10px] uppercase tracking-widest text-muted-foreground">
            <span>Aluno / descrição</span>
            <span>Valor</span>
            <span>Vencimento</span>
            <span>Status</span>
            <span className="text-right">Ações</span>
          </div>
          <div className="divide-y divide-[color:var(--dojo-border)]">
            {rows.map((r) => {
              const overdueDays = r.status !== "paid" && r.status !== "cancelled" ? Math.max(0, diffDaysISO(todayISO(), r.due_date) * -1) : 0;
              return (
                <div
                  key={r.id}
                  className="grid md:grid-cols-[minmax(0,1fr)_110px_120px_110px_210px] gap-3 px-4 py-3 items-center hover:bg-[color:var(--dojo-surface-2)]/60 transition-colors"
                >
                  <button className="text-left min-w-0" onClick={() => onOpen(r)}>
                    <div className="font-medium text-sm truncate">{r.student?.full_name ?? "—"}</div>
                    <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="shrink-0 rounded border border-[color:var(--dojo-border)] px-1 py-px text-[10px] font-medium uppercase tracking-wide">
                        {invoiceKindLabel(r)}
                      </span>
                      <span className="truncate">{r.description ?? "Cobrança"}</span>
                    </div>
                  </button>
                  <div className="text-sm font-semibold whitespace-nowrap">{brl(r.amount)}</div>
                  <div className="text-xs min-w-0">
                    <div className="truncate">{brDate(r.due_date)}</div>
                    {overdueDays > 0 && <div className="text-red-600 truncate">{overdueDays}d atraso</div>}
                    {r.status === "paid" && r.method && <div className="truncate text-muted-foreground">{invoiceMethodLabel(r.method)}</div>}
                  </div>
                  <div className="min-w-0">
                    {(() => {
                      const key = effectiveKey(r);
                      return (
                        <Badge variant="outline" className={statusClasses(key)}>
                          {STATUS_LABEL[key] ?? r.status}
                        </Badge>
                      );
                    })()}
                  </div>
                  <div className="flex items-center justify-end gap-1 flex-nowrap">
                    <Button size="icon" variant="ghost" title="Detalhes" onClick={() => onOpen(r)} className="shrink-0 h-8 w-8">
                      <Eye className="h-4 w-4" />
                    </Button>
                    {r.status !== "paid" && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs shrink-0"
                          title="Marcar como recebido"
                          onClick={() => onPay(r)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                          Receber
                        </Button>
                        <ShareInvoiceMenu invoice={r} />
                      </>
                    )}
                    {r.status === "paid" && (
                      <>
                        <EditPaymentButton invoice={r} />
                        <ShareInvoiceMenu invoice={r} />
                      </>
                    )}
                    <Button size="icon" variant="ghost" title="Excluir" onClick={() => onDelete(r.id)} className="shrink-0 h-8 w-8">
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
  );
}
