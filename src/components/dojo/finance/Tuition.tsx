import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { markDojoInvoicePaid, deleteDojoInvoice } from "@/lib/dojo/dojo.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { CalendarIcon, CheckCircle2, CalendarClock } from "lucide-react";
import { Tabs } from "@/components/ui/tabs";
import { ReceivableSearchCard, ReceivableTabsList, countByStatus, matchesStatusFilter, receivableStatusKey } from "./ReceivableFilters";
import { useQuery } from "@tanstack/react-query";
import { listDojoPlans } from "@/lib/dojo/dojo.functions";
import { useInvoices, type InvoiceRow } from "./shared";
import { TuitionByStudent, type TuitionInvoice } from "./TuitionList";
import { PrepayDialog } from "./PrepayDialog";
import { useFinanceMonth } from "./month";
import { isTuitionInvoice } from "@/lib/dojo/invoice-kind";

const brl = (n: number | null | undefined) =>
  Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function FinanceTuition() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [tab, setTab] = useState("all");
  const [payTarget, setPayTarget] = useState<TuitionInvoice | null>(null);
  const [payDate, setPayDate] = useState<Date>(new Date());
  const [payMethod, setPayMethod] = useState<string>("cash");
  const [paying, setPaying] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const [prepayOpen, setPrepayOpen] = useState(false);
  const invs = useInvoices("all");
  const plansFn = useServerFn(listDojoPlans);
  const plans = useQuery({ queryKey: ["dojo-plans", "prepay-flag"], queryFn: () => plansFn() });
  // Botão de antecipação só existe se algum plano permitir pagamento antecipado.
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
  // Só mensalidades (taxa de graduação, venda e filial ficam em Contas a receber).
  const tuition = useMemo(
    () => ((invs.data ?? []) as InvoiceRow[]).filter((r) => isTuitionInvoice(r)) as unknown as TuitionInvoice[],
    [invs.data],
  );
  // Mensalidade é do mês em que vence (competência), paga ou não.
  const rows = tuition.filter((r) => month === "all" || String(r.due_date).startsWith(month));
  // Vencidas de meses anteriores ao escolhido: não somem de vista (igual a Contas a receber).
  const olderOverdue = useMemo(() => {
    if (month === "all") return { count: 0, total: 0 };
    const list = tuition.filter((r) => receivableStatusKey(r) === "overdue" && String(r.due_date).slice(0, 7) < month);
    return { count: list.length, total: list.reduce((s, r) => s + Number(r.amount || 0), 0) };
  }, [tuition, month]);
  const term = q.trim().toLowerCase();
  const searched = rows
    .filter((r) => matchesStatusFilter(r, status))
    .filter(
      (r) =>
        !term ||
        (r.student?.full_name ?? "").toLowerCase().includes(term) ||
        (r.description ?? "").toLowerCase().includes(term) ||
        String(r.amount).includes(term),
    );
  const counts = countByStatus(searched);
  const filtered = tab === "all" ? searched : searched.filter((r) => receivableStatusKey(r) === tab);

  const openPay = (id: string) => {
    const row = rows.find((r) => r.id === id) ?? null;
    if (!row) return;
    setPayTarget(row);
    setPayDate(new Date());
    setPayMethod(row.method || "cash");
  };
  const confirmPay = async () => {
    if (!payTarget) return;
    setPaying(true);
    try {
      const d = new Date(payDate);
      d.setHours(12, 0, 0, 0);
      await payFn({ data: { id: payTarget.id, method: payMethod, paid_at: d.toISOString() } });
      toast.success("Mensalidade recebida");
      setPayTarget(null);
      refresh();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setPaying(false);
    }
  };
  const handleDelete = async (id: string) => {
    if (!confirm("Excluir esta mensalidade?")) return;
    try { await delFn({ data: { id } }); toast.success("Excluída"); refresh(); }
    catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className="space-y-4">
      {olderOverdue.count > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <span>
            <strong>{olderOverdue.count}</strong> mensalidade(s) vencida(s) de meses anteriores · {brl(olderOverdue.total)}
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
        Geradas automaticamente conforme o ciclo do plano de cada aluno; aqui você confirma o recebimento. Taxas, vendas e
        demais cobranças ficam em <strong>Contas a receber</strong>.
      </p>

      <ReceivableSearchCard
        q={q}
        onQ={setQ}
        status={status}
        onStatus={setStatus}
        actions={
          anyPrepay ? (
            <Button size="sm" className="h-9 shrink-0" onClick={() => setPrepayOpen(true)}>
              <CalendarClock className="mr-1.5 h-4 w-4" />
              Antecipar mensalidade
            </Button>
          ) : null
        }
      />

      <Tabs value={tab} onValueChange={setTab}>
        <ReceivableTabsList counts={counts} />
      </Tabs>

      <PrepayDialog open={prepayOpen} onOpenChange={setPrepayOpen} onDone={refresh} />

      {invs.isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : (
        <TuitionByStudent invoices={filtered} onMarkPaid={openPay} onDelete={handleDelete} />
      )}

      <Dialog open={!!payTarget} onOpenChange={(v) => { if (!v && !paying) setPayTarget(null); }}>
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
