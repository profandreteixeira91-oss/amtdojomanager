/**
 * Mensalidades e cobranças do aluno dentro do perfil: receber, corrigir recebimento, enviar (WhatsApp da academia,
 * e-mail, SMS), excluir e lançar cobrança avulsa. Reaproveita a linha do Financeiro › Contas a receber › Por aluno (TuitionRow).
 */
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Plus, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CurrencyInput, currencyText } from "@/components/ui/currency-input";
import { deleteDojoInvoice, markDojoInvoicePaid, saveDojoInvoice } from "@/lib/dojo/dojo.functions";
import { parseAmountBR } from "@/lib/br-masks";
import { brDate, todayISO } from "@/lib/dates";
import { TuitionRow, type TuitionInvoice } from "@/components/dojo/finance/TuitionList";
import { EmptyState, Field, MiniStat, Panel, SELECT_CLS, SubNav } from "./ui";

const brl = (n: number) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const METHODS: Array<[string, string]> = [
  ["cash", "Dinheiro"], ["pix", "PIX"], ["debit_card", "Cartão de débito"], ["credit_card", "Cartão de crédito"],
  ["boleto", "Boleto"], ["transfer", "Transferência bancária"], ["payment_link", "Link de pagamento"], ["other", "Outro"],
];

export const isOpenInvoice = (i: any) => i.status !== "paid" && i.status !== "cancelled";
export const isOverdueInvoice = (i: any) => isOpenInvoice(i) && (i.status === "overdue" || String(i.due_date ?? "") < todayISO());

type Filter = "abertas" | "pagas" | "todas";

export function InvoicesPanel({ student, invoices, onChanged }: { student: any; invoices: any[]; onChanged: () => void }) {
  const qc = useQueryClient();
  const payFn = useServerFn(markDojoInvoicePaid);
  const delFn = useServerFn(deleteDojoInvoice);
  const saveFn = useServerFn(saveDojoInvoice);

  const open = invoices.filter(isOpenInvoice);
  const [filter, setFilter] = useState<Filter>(open.length ? "abertas" : "todas");
  const [pay, setPay] = useState<{ inv: TuitionInvoice; method: string; date: string } | null>(null);
  const [paying, setPaying] = useState(false);
  const [newInv, setNewInv] = useState<{ description: string; amount: string; due_date: string } | null>(null);
  const [creating, setCreating] = useState(false);

  // A linha reaproveitada precisa do contato do aluno para o menu "Enviar".
  const rows = useMemo(() => {
    const who = { full_name: student.full_name, phone: student.phone, guardian_phone: student.guardian_phone, email: student.email };
    return invoices.map((i: any) => ({ ...i, student: who })) as TuitionInvoice[];
  }, [invoices, student.full_name, student.phone, student.guardian_phone, student.email]);

  const shown = rows
    .filter((r) => (filter === "abertas" ? isOpenInvoice(r) : filter === "pagas" ? r.status === "paid" : true))
    .sort((a, b) =>
      filter === "abertas"
        ? String(a.due_date).localeCompare(String(b.due_date))
        : String(b.due_date).localeCompare(String(a.due_date)),
    );

  const overdue = rows.filter(isOverdueInvoice);
  const openTotal = open.reduce((s, i: any) => s + Number(i.amount || 0), 0);
  const overdueTotal = overdue.reduce((s, i: any) => s + Number(i.amount || 0), 0);
  const yearAgo = `${Number(todayISO().slice(0, 4)) - 1}${todayISO().slice(4)}`;
  const paid12 = rows
    .filter((r) => r.status === "paid" && String(r.paid_at ?? r.due_date) >= yearAgo)
    .reduce((s, i) => s + Number(i.amount || 0), 0);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["dojo-invoices"] });
    qc.invalidateQueries({ queryKey: ["dojo-finance"] });
    onChanged();
  };

  async function confirmPay() {
    if (!pay) return;
    if (pay.date > todayISO()) return void toast.error("A data do recebimento não pode ser futura");
    setPaying(true);
    try {
      await payFn({ data: { id: pay.inv.id, method: pay.method, paid_at: new Date(`${pay.date}T12:00:00-03:00`).toISOString() } });
      toast.success("Recebimento registrado");
      setPay(null);
      invalidate();
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível registrar");
    } finally {
      setPaying(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("Excluir esta cobrança?")) return;
    try {
      await delFn({ data: { id } });
      toast.success("Cobrança excluída");
      invalidate();
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível excluir");
    }
  }

  async function create() {
    if (!newInv) return;
    const amount = parseAmountBR(newInv.amount);
    if (!amount || amount <= 0) return void toast.error("Informe o valor");
    if (!newInv.due_date) return void toast.error("Informe o vencimento");
    setCreating(true);
    try {
      await saveFn({ data: { student_id: student.id, unit_id: student.unit_id ?? null, description: newInv.description.trim() || "Cobrança avulsa", amount, due_date: newInv.due_date } });
      toast.success("Cobrança criada");
      setNewInv(null);
      setFilter("abertas");
      invalidate();
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível criar a cobrança");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <MiniStat label="Em aberto" value={brl(openTotal)} hint={`${open.length} cobrança(s)`} tone={open.length ? "warn" : undefined} />
        <MiniStat label="Vencidas" value={brl(overdueTotal)} hint={`${overdue.length} cobrança(s)`} tone={overdue.length ? "danger" : "ok"} />
        <MiniStat label="Pago em 12 meses" value={brl(paid12)} tone={paid12 > 0 ? "ok" : undefined} />
        <MiniStat label="Último pagamento" value={(() => {
          const last = rows.filter((r) => r.status === "paid" && r.paid_at).sort((a, b) => String(b.paid_at).localeCompare(String(a.paid_at)))[0];
          return last ? brDate(last.paid_at) : "—";
        })()} />
      </div>

      <Panel
        title="Mensalidades e cobranças"
        icon={Receipt}
        action={
          <Button size="sm" variant="outline" onClick={() => setNewInv({ description: "", amount: "", due_date: todayISO() })}>
            <Plus className="mr-1 h-4 w-4" /> Cobrança avulsa
          </Button>
        }
      >
        <div className="mb-3">
          <SubNav<Filter>
            value={filter}
            onChange={setFilter}
            items={[
              { key: "abertas", label: "Em aberto", badge: open.length || null, badgeTone: overdue.length ? "danger" : "neutral" },
              { key: "pagas", label: "Pagas" },
              { key: "todas", label: "Todas" },
            ]}
          />
        </div>
        {shown.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title={filter === "abertas" ? "Nenhuma cobrança em aberto" : filter === "pagas" ? "Nenhum pagamento registrado" : "Nenhuma cobrança ainda"}
            hint={filter === "abertas" ? "Tudo em dia por aqui." : "As mensalidades são geradas automaticamente pelo plano do aluno."}
          />
        ) : (
          <div className="space-y-2">
            {shown.map((inv) => (
              <TuitionRow
                key={inv.id}
                inv={inv}
                onMarkPaid={(id) => {
                  const row = rows.find((r) => r.id === id);
                  if (row) setPay({ inv: row, method: row.method && METHODS.some(([k]) => k === row.method) ? row.method : "cash", date: todayISO() });
                }}
                onDelete={(id) => void remove(id)}
              />
            ))}
          </div>
        )}
        {invoices.length >= 50 && (
          <p className="mt-3 text-[11px] text-neutral-500">Mostrando as 50 cobranças mais recentes. O histórico completo está em Financeiro › Contas a receber.</p>
        )}
      </Panel>

      {/* Receber */}
      <Dialog open={!!pay} onOpenChange={(v) => { if (!v && !paying) setPay(null); }}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Registrar recebimento</DialogTitle>
            <DialogDescription>
              {pay ? <>{pay.inv.description || "Mensalidade"} · <b className="text-foreground">{brl(pay.inv.amount)}</b> · vence {brDate(pay.inv.due_date)}</> : null}
            </DialogDescription>
          </DialogHeader>
          {pay && (
            <div className="space-y-3">
              <Field label="Forma de pagamento">
                <select className={SELECT_CLS} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                  {METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </Field>
              <Field label="Data do recebimento">
                <Input type="date" max={todayISO()} value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} />
              </Field>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setPay(null)} disabled={paying}>Cancelar</Button>
            <Button onClick={() => void confirmPay()} disabled={paying || !pay?.date}>
              {paying && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Confirmar recebimento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cobrança avulsa */}
      <Dialog open={!!newInv} onOpenChange={(v) => { if (!v && !creating) setNewInv(null); }}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Nova cobrança avulsa</DialogTitle>
            <DialogDescription>Para valores fora da mensalidade: taxa de graduação, kimono, evento… As mensalidades do plano são geradas sozinhas.</DialogDescription>
          </DialogHeader>
          {newInv && (
            <div className="space-y-3">
              <Field label="Descrição">
                <Input placeholder="Ex.: Taxa de graduação" value={newInv.description} onChange={(e) => setNewInv({ ...newInv, description: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Valor">
                  <CurrencyInput placeholder="0,00" value={newInv.amount} onValueChange={(v) => setNewInv({ ...newInv, amount: currencyText(v) })} />
                </Field>
                <Field label="Vencimento">
                  <Input type="date" value={newInv.due_date} onChange={(e) => setNewInv({ ...newInv, due_date: e.target.value })} />
                </Field>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setNewInv(null)} disabled={creating}>Cancelar</Button>
            <Button onClick={() => void create()} disabled={creating}>
              {creating && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Criar cobrança
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
