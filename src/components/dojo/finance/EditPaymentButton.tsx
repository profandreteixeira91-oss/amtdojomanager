import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { CalendarIcon, Loader2, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { updateDojoInvoicePayment } from "@/lib/dojo/dojo.functions";
import { invoiceMethodLabel } from "@/lib/dojo/enum-labels";
import { cn } from "@/lib/utils";

const METHODS: Array<[string, string]> = [
  ["cash", "Dinheiro"],
  ["pix", "PIX"],
  ["debit_card", "Cartão de débito"],
  ["credit_card", "Cartão de crédito"],
  ["boleto", "Boleto"],
  ["transfer", "Transferência bancária"],
  ["payment_link", "Link de pagamento"],
  ["other", "Outro"],
];

type Payable = {
  id: string;
  amount: number;
  status: string;
  method?: string | null;
  paid_at?: string | null;
  description?: string | null;
  student?: { full_name?: string | null } | null;
};

const brl = (n: number) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * "Corrigir recebimento" (cobrança já paga): troca a forma de pagamento e, se preciso, a data — ex.: registrou
 * Dinheiro em vez de PIX. Usado em Contas a receber, Mensalidades e na ficha do aluno.
 */
export function EditPaymentButton({ invoice, compact = true }: { invoice: Payable; compact?: boolean }) {
  const qc = useQueryClient();
  const updFn = useServerFn(updateDojoInvoicePayment);
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<string>(invoice.method ?? "cash");
  const [date, setDate] = useState<Date>(invoice.paid_at ? new Date(invoice.paid_at) : new Date());
  const [calOpen, setCalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  if (invoice.status !== "paid") return null;

  const start = () => {
    setMethod(invoice.method && METHODS.some(([k]) => k === invoice.method) ? invoice.method : "cash");
    setDate(invoice.paid_at ? new Date(invoice.paid_at) : new Date());
    setOpen(true);
  };

  const sameDay = (a: Date, b: Date) => format(a, "yyyy-MM-dd") === format(b, "yyyy-MM-dd");
  const original = invoice.paid_at ? new Date(invoice.paid_at) : null;
  const dateChanged = !original || !sameDay(original, date);
  const changed = method !== (invoice.method ?? "") || dateChanged;

  async function save() {
    setSaving(true);
    try {
      // Mantém o horário original quando só a forma muda; com nova data, usa meio-dia (evita virar o dia no fuso).
      const paidAt = dateChanged ? new Date(`${format(date, "yyyy-MM-dd")}T12:00:00-03:00`).toISOString() : undefined;
      await updFn({ data: { id: invoice.id, method: method as never, paid_at: paidAt } });
      qc.invalidateQueries({ queryKey: ["dojo-invoices"] });
      qc.invalidateQueries({ queryKey: ["dojo-finance"] });
      qc.invalidateQueries({ queryKey: ["dojo-student"] });
      toast.success("Recebimento corrigido", {
        description: `${invoiceMethodLabel(invoice.method ?? "") || "—"} → ${invoiceMethodLabel(method)}${dateChanged ? ` · ${format(date, "dd/MM/yyyy")}` : ""}`,
      });
      setOpen(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível corrigir");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {compact ? (
        <Button size="icon" variant="ghost" title="Corrigir recebimento (forma de pagamento ou data)" aria-label="Corrigir recebimento" className="h-8 w-8 shrink-0" onClick={start}>
          <PencilLine className="h-4 w-4" />
        </Button>
      ) : (
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={start}>
          <PencilLine className="mr-1 h-3.5 w-3.5" /> Corrigir
        </Button>
      )}

      <Dialog open={open} onOpenChange={(v) => !saving && setOpen(v)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Corrigir recebimento</DialogTitle>
            <DialogDescription>
              <span className="font-medium text-foreground">{invoice.student?.full_name ?? "—"}</span>
              {" · "}
              <span className="text-foreground">{brl(invoice.amount)}</span>
              {invoice.description ? <> · {invoice.description}</> : null}
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            Registrado como <b className="text-foreground">{invoiceMethodLabel(invoice.method ?? "") || "—"}</b>
            {original ? <> em <b className="text-foreground">{format(original, "dd/MM/yyyy")}</b></> : null}.
          </div>

          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label>Forma de pagamento correta</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {METHODS.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Data do recebimento</Label>
              <Popover open={calOpen} onOpenChange={setCalOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-full justify-start text-left font-normal")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(date, "PPP", { locale: ptBR })}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={date} locale={ptBR} initialFocus className="pointer-events-auto p-3"
                    disabled={(d) => d > new Date()}
                    onSelect={(d) => { if (d) { setDate(d); setCalOpen(false); } }} />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            <Button onClick={() => void save()} disabled={saving || !changed}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Salvar correção
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
