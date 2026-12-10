import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import {
  markDojoInvoicePaid,
  deleteDojoInvoice,
} from "@/lib/dojo/dojo.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { CheckCircle2, Trash2, Eye, CalendarIcon } from "lucide-react";
import { brl, brDate, useInvoices, type InvoiceRow } from "./shared";
import { todayISO, diffDaysISO } from "@/lib/dates";
import { EntryDrawer } from "./EntryDrawer";
import { inFinanceMonth, useFinanceMonth } from "./month";
import { entryMonth } from "@/lib/dojo/finance-dates";
import { ShareInvoiceMenu } from "./ShareInvoice";
import { EditPaymentButton } from "./EditPaymentButton";
import { invoiceMethodLabel } from "@/lib/dojo/enum-labels";
import { invoiceKindLabel, isTuitionInvoice } from "@/lib/dojo/invoice-kind";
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

/**
 * scope "other": Contas a receber — tudo menos mensalidades (essas têm a aba
 * Mensalidades). scope "all": Cobranças — todas, de qualquer tipo.
 */
export function FinanceReceivables({
  scope = "other",
  initialOverdue = false,
}: {
  scope?: "other" | "all";
  /** Abre só as vencidas, de todos os meses (vindo dos alertas de atraso da página inicial). */
  initialOverdue?: boolean;
}) {
  const [status, setStatus] = useState(initialOverdue ? "overdue" : "all");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<InvoiceRow | null>(null);
  const [payTarget, setPayTarget] = useState<InvoiceRow | null>(null);
  const [payDate, setPayDate] = useState<Date>(new Date());
  const [payMethod, setPayMethod] = useState<string>("cash");
  const [paying, setPaying] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const invs = useInvoices("all");
  const payFn = useServerFn(markDojoInvoicePaid);
  const delFn = useServerFn(deleteDojoInvoice);
  const qc = useQueryClient();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["dojo-invoices"] });
    qc.invalidateQueries({ queryKey: ["dojo-finance"] });
  };

  const { month, setMonth } = useFinanceMonth();
  useEffect(() => {
    if (initialOverdue) setMonth("all");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOverdue]);
  const scoped = useMemo(
    () => ((invs.data ?? []) as InvoiceRow[]).filter((r) => scope === "all" || !isTuitionInvoice(r)),
    [invs.data, scope],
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
    // Mês: pago conta no mês do pagamento; em aberto, no do vencimento.
    let rows = scoped.filter((r) => inFinanceMonth(entryMonth(r), month));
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

  const paid = items.filter((i) => effectiveKey(i) === "paid");
  const pending = items.filter((i) => effectiveKey(i) === "pending");
  const dueSoon = items.filter((i) => effectiveKey(i) === "due_soon");
  const overdue = items.filter((i) => effectiveKey(i) === "overdue");
  const cancelled = items.filter((i) => effectiveKey(i) === "cancelled");

  const openPay = (row: InvoiceRow) => {
    setPayTarget(row);
    setPayDate(new Date());
    setPayMethod((row as any).method || "cash");
  };
  const confirmPay = async () => {
    if (!payTarget) return;
    setPaying(true);
    try {
      // paid_at as noon ISO to avoid timezone drift on the selected day
      const d = new Date(payDate);
      d.setHours(12, 0, 0, 0);
      await payFn({ data: { id: payTarget.id, method: payMethod, paid_at: d.toISOString() } });
      toast.success("Cobrança recebida");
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
            }}
          >
            Ver todas
          </Button>
        </div>
      )}
      {scope === "other" && (
        <p className="text-xs text-muted-foreground">
          Taxas de graduação, vendas e demais cobranças. As mensalidades ficam na aba <strong>Mensalidades</strong>.
        </p>
      )}
      <ReceivableSearchCard q={q} onQ={setQ} status={status} onStatus={setStatus} />

      <Tabs defaultValue="all">
        <ReceivableTabsList counts={countByStatus(items)} />

        <TabsContent value="all">
          <InvoiceList rows={items} loading={invs.isLoading} onOpen={setSelected} onPay={openPay} onDelete={handleDelete} />
        </TabsContent>
        <TabsContent value="pending">
          <InvoiceList rows={pending} loading={invs.isLoading} onOpen={setSelected} onPay={openPay} onDelete={handleDelete} />
        </TabsContent>
        <TabsContent value="due_soon">
          <InvoiceList rows={dueSoon} loading={invs.isLoading} onOpen={setSelected} onPay={openPay} onDelete={handleDelete} />
        </TabsContent>
        <TabsContent value="overdue">
          <InvoiceList rows={overdue} loading={invs.isLoading} onOpen={setSelected} onPay={openPay} onDelete={handleDelete} />
        </TabsContent>
        <TabsContent value="paid">
          <InvoiceList rows={paid} loading={invs.isLoading} onOpen={setSelected} onPay={openPay} onDelete={handleDelete} />
        </TabsContent>
        <TabsContent value="cancelled">
          <InvoiceList rows={cancelled} loading={invs.isLoading} onOpen={setSelected} onPay={openPay} onDelete={handleDelete} />
        </TabsContent>
      </Tabs>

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
