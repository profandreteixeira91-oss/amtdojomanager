import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2, Minus, Plus, Search, ShoppingCart, Tag, Trash2, X } from "lucide-react";

import {
  STAFF_SALE_METHODS,
  listStaffSaleMethods,
  listStaffSaleProducts,
  listStaffSales,
  lookupStaffStudents,
  staffCreateSale,
  type StaffStudent,
} from "@/lib/dojo/staff-data.functions";
import { useStaffLevel } from "@/components/dojo/staff/staff-context";
import {
  StaffEmpty,
  StaffError,
  StaffLoading,
  StaffNoAccess,
  StaffPageHeader,
  StaffStat,
  StudentAvatar,
} from "@/components/dojo/staff/StaffShell";
import { ScrollList, StickyActions } from "@/components/dojo/ScrollPanel";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { brl } from "@/lib/format";
import { dayISO, formatBR, formatBRDateTime, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dojo/staff/_portal/sales")({
  head: () => ({
    meta: [
      { title: "Vendas — Portal da Equipe" },
      { name: "description", content: "Vendas de produtos e serviços registradas pela equipe do dojo." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffSales,
});

const METHOD_LABEL: Record<string, string> = {
  cash: "Dinheiro",
  pix_direct: "PIX na academia",
  debit_direct: "Débito na maquininha",
  credit_direct: "Crédito na maquininha",
  pix: "PIX — AMT Pay",
  boleto: "Boleto — AMT Pay",
  credit_card: "Cartão — AMT Pay",
  debit_card: "Débito — AMT Pay",
  payment_link: "Link — AMT Pay",
  manual: "Outro",
};

const STATUS: Record<string, { label: string; cls: string }> = {
  paid: { label: "Paga", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  pending: { label: "Pendente", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  canceled: { label: "Cancelada", cls: "border-neutral-200 bg-neutral-100 text-neutral-500" },
  draft: { label: "Rascunho", cls: "border-neutral-200 bg-neutral-100 text-neutral-500" },
};

function StaffSales() {
  const level = useStaffLevel("sales");
  const canWrite = level === "write";
  const listFn = useServerFn(listStaffSales);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const today = todayISO();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["staff-sales"],
    queryFn: () => listFn(),
    enabled: level !== "none",
  });

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return data ?? [];
    return (data ?? []).filter((r) => [r.customer, ...r.items.map((i) => i.name)].join(" ").toLowerCase().includes(s));
  }, [data, q]);

  const stats = useMemo(() => {
    const paid = (data ?? []).filter((s) => s.status === "paid");
    const todayRows = paid.filter((s) => dayISO(s.sold_at) === today);
    const monthRows = paid.filter((s) => dayISO(s.sold_at).slice(0, 7) === today.slice(0, 7));
    return {
      today: todayRows.reduce((a, s) => a + s.total, 0),
      todayCount: todayRows.length,
      month: monthRows.reduce((a, s) => a + s.total, 0),
      monthCount: monthRows.length,
    };
  }, [data, today]);

  if (level === "none") return <StaffNoAccess label="Vendas" />;

  return (
    <div className="space-y-4">
      <StaffPageHeader
        moduleKey="sales"
        title="Vendas"
        subtitle={canWrite ? "Registre vendas de produtos e serviços pagas na hora." : "Vendas registradas no dojo."}
        readOnly={!canWrite}
        action={
          canWrite ? (
            <Button onClick={() => setOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" /> Nova venda
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <StaffStat icon={ShoppingCart} label="Vendido hoje" value={brl(stats.today)} hint={`${stats.todayCount} venda(s)`} />
        <StaffStat icon={Tag} label="Vendido no mês" value={brl(stats.month)} hint={`${stats.monthCount} venda(s)`} />
      </div>

      <Card className="overflow-clip border-[color:var(--dojo-border)]">
        <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--dojo-border)] p-3">
          <h2 className="mr-auto text-sm font-bold text-neutral-950">Últimas vendas</h2>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cliente ou produto" className="h-9 pl-8" aria-label="Filtrar vendas" />
          </div>
        </div>
        <div className="p-3">
          {isLoading ? (
            <StaffLoading />
          ) : error ? (
            <StaffError error={error} onRetry={() => refetch()} />
          ) : rows.length === 0 ? (
            <StaffEmpty
              icon={ShoppingCart}
              message={q ? "Nenhuma venda neste filtro." : "Nenhuma venda registrada."}
              action={
                canWrite && !q ? (
                  <Button size="sm" className="mt-2" onClick={() => setOpen(true)}>
                    <Plus className="mr-1 h-4 w-4" /> Registrar a primeira venda
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ScrollList aria-label="Vendas">
              <ul className="divide-y divide-[color:var(--dojo-border)]">
                {rows.map((s) => {
                  const st = STATUS[s.status] ?? { label: s.status, cls: STATUS.draft.cls };
                  return (
                    <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-neutral-950">{s.customer}</div>
                        <div className="truncate text-[11px] text-neutral-500">
                          {s.items.map((i) => `${i.quantity}× ${i.name}`).join(", ") || "—"}
                        </div>
                        <div className="truncate text-[11px] text-neutral-400">
                          {formatBRDateTime(s.sold_at)} · {METHOD_LABEL[s.payment_method] ?? s.payment_method}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-sm font-bold text-neutral-950">{brl(s.total)}</div>
                        <span className={cn("inline-flex rounded-full border px-1.5 py-0.5 text-[10px] font-semibold", st.cls)}>{st.label}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </ScrollList>
          )}
        </div>
      </Card>

      {canWrite && <NewSaleDialog open={open} onOpenChange={setOpen} />}
    </div>
  );
}

function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function NewSaleDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const qc = useQueryClient();
  const productsFn = useServerFn(listStaffSaleProducts);
  const lookupFn = useServerFn(lookupStaffStudents);
  const createFn = useServerFn(staffCreateSale);

  const [cart, setCart] = useState<Record<string, number>>({});
  const [pq, setPq] = useState("");
  const [student, setStudent] = useState<StaffStudent | null>(null);
  const [sq, setSq] = useState("");
  const dsq = useDebounced(sq);
  const [customer, setCustomer] = useState("");
  const [method, setMethod] = useState<(typeof STAFF_SALE_METHODS)[number]>("pix_direct");
  const [discount, setDiscount] = useState(0);

  const products = useQuery({ queryKey: ["staff-sale-products"], queryFn: () => productsFn(), enabled: open });
  const methodsFn = useServerFn(listStaffSaleMethods);
  const allowedMethods = useQuery({ queryKey: ["staff-sale-methods"], queryFn: () => methodsFn(), enabled: open });
  const methodOptions = allowedMethods.data ?? [...STAFF_SALE_METHODS];
  useEffect(() => {
    if (methodOptions.length && !methodOptions.includes(method)) setMethod(methodOptions[0]);
  }, [methodOptions, method]);
  const found = useQuery({
    queryKey: ["staff-lookup", "sales", dsq],
    queryFn: () => lookupFn({ data: { q: dsq, purpose: "sales" } }),
    enabled: open && !student && dsq.trim().length >= 2,
  });

  useEffect(() => {
    if (!open) {
      setCart({});
      setPq("");
      setStudent(null);
      setSq("");
      setCustomer("");
      setMethod("pix_direct");
      setDiscount(0);
    }
  }, [open]);

  const list = useMemo(() => {
    const s = pq.trim().toLowerCase();
    return (products.data ?? []).filter((p) => !s || p.name.toLowerCase().includes(s));
  }, [products.data, pq]);
  const byId = useMemo(() => new Map((products.data ?? []).map((p) => [p.id, p])), [products.data]);
  const lines = Object.entries(cart)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => ({ p: byId.get(id)!, n }))
    .filter((l) => l.p);
  const subtotal = lines.reduce((a, l) => a + Number(l.p.price) * l.n, 0);
  const total = Math.max(0, subtotal - discount);

  const setQty = (id: string, n: number) => {
    const p = byId.get(id);
    const max = p?.track_stock && p.stock != null ? Math.max(0, p.stock) : 999;
    setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(max, n)) }));
  };

  const create = useMutation({
    mutationFn: () =>
      createFn({
        data: {
          student_id: student?.id ?? null,
          customer_name: student ? null : customer.trim() || null,
          payment_method: method,
          discount,
          items: lines.map((l) => ({ product_id: l.p.id, quantity: l.n })),
        },
      }),
    onSuccess: (r) => {
      toast.success(`Venda de ${brl(r.total)} registrada`, { description: "Entrou como paga no Financeiro do dojo." });
      qc.invalidateQueries({ queryKey: ["staff-sales"] });
      qc.invalidateQueries({ queryKey: ["staff-sale-products"] });
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const canSubmit = lines.length > 0 && discount <= subtotal && !create.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="dojo-theme max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Nova venda</DialogTitle>
          <DialogDescription>Venda paga na hora, direto com a academia. Cobranças pelo AMT Pay ficam com o dono.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <section className="space-y-2">
            <Label className="text-xs text-neutral-600">1. Produtos e serviços</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={pq} onChange={(e) => setPq(e.target.value)} placeholder="Buscar no catálogo do dojo" className="pl-8" aria-label="Buscar produto" />
            </div>
            {products.isLoading ? (
              <StaffLoading />
            ) : (products.data ?? []).length === 0 ? (
              <p className="rounded-lg border border-dashed p-4 text-center text-sm text-neutral-500">
                O dono ainda não cadastrou produtos ou serviços para venda.
              </p>
            ) : (
              <ScrollList size="compact" aria-label="Catálogo">
                <ul className="divide-y divide-[color:var(--dojo-border)]">
                  {list.map((p) => {
                    const n = cart[p.id] ?? 0;
                    const out = p.track_stock && p.stock != null && p.stock <= 0;
                    return (
                      <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-neutral-950">{p.name}</div>
                          <div className="text-[11px] text-neutral-500">
                            {brl(Number(p.price))}
                            {p.kind === "service" ? " · serviço" : ""}
                            {p.track_stock && p.stock != null ? ` · ${p.stock} em estoque` : ""}
                          </div>
                        </div>
                        {n > 0 ? (
                          <div className="flex items-center gap-1">
                            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setQty(p.id, n - 1)} aria-label={`Menos ${p.name}`}>
                              <Minus className="h-3.5 w-3.5" />
                            </Button>
                            <span className="w-7 text-center text-sm font-semibold">{n}</span>
                            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setQty(p.id, n + 1)} aria-label={`Mais ${p.name}`}>
                              <Plus className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <Button variant="outline" size="sm" disabled={out} onClick={() => setQty(p.id, 1)}>
                            {out ? "Sem estoque" : "Adicionar"}
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </ScrollList>
            )}
          </section>

          <section className="space-y-2">
            <Label className="text-xs text-neutral-600">2. Cliente</Label>
            {student ? (
              <div className="flex items-center gap-3 rounded-lg border border-[color:var(--dojo-border)] bg-neutral-50 p-2.5">
                <StudentAvatar name={student.full_name} photo={student.photo_url} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{student.full_name}</span>
                <Button variant="ghost" size="sm" onClick={() => setStudent(null)}>
                  <X className="mr-1 h-4 w-4" /> Trocar
                </Button>
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input value={sq} onChange={(e) => setSq(e.target.value)} placeholder="Aluno (opcional)" className="pl-8" aria-label="Buscar aluno" autoComplete="off" />
                  </div>
                  {dsq.trim().length >= 2 && (
                    <div className="max-h-40 overflow-y-auto rounded-lg border border-[color:var(--dojo-border)]">
                      {(found.data ?? []).length === 0 ? (
                        <p className="p-2 text-xs text-neutral-500">{found.isLoading ? "Buscando…" : "Nenhum aluno encontrado."}</p>
                      ) : (
                        (found.data ?? []).map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setStudent(s);
                              setSq("");
                            }}
                            className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-neutral-50"
                          >
                            <StudentAvatar name={s.full_name} photo={s.photo_url} className="h-7 w-7 text-[10px]" />
                            <span className="truncate">{s.full_name}</span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
                <Input value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="ou nome do cliente avulso" maxLength={200} aria-label="Nome do cliente avulso" />
              </div>
            )}
          </section>

          <section className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-600">3. Forma de pagamento</Label>
              <Select value={method} onValueChange={(v) => setMethod(v as typeof method)}>
                <SelectTrigger aria-label="Forma de pagamento">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {methodOptions.map((m) => (
                    <SelectItem key={m} value={m}>
                      {METHOD_LABEL[m]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-600">Desconto</Label>
              <CurrencyInput value={discount} onValueChange={(v) => setDiscount(Number(v) || 0)} aria-label="Desconto" />
            </div>
          </section>

          <StickyActions className="bottom-0">
            <div className="text-sm">
              {lines.length === 0 ? (
                <span className="text-neutral-500">Nenhum item adicionado</span>
              ) : (
                <>
                  <span className="text-neutral-500">
                    {lines.reduce((a, l) => a + l.n, 0)} item(ns){discount > 0 ? ` · desconto ${brl(discount)}` : ""} ·{" "}
                  </span>
                  <b className="text-base text-neutral-950">{brl(total)}</b>
                  {discount > subtotal && <span className="ml-2 text-xs text-red-600">desconto maior que o total</span>}
                </>
              )}
            </div>
            <div className="flex gap-2">
              {lines.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setCart({})}>
                  <Trash2 className="mr-1 h-4 w-4" /> Limpar
                </Button>
              )}
              <Button onClick={() => create.mutate()} disabled={!canSubmit}>
                {create.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Registrar venda paga
              </Button>
            </div>
          </StickyActions>
          <p className="text-[11px] text-neutral-500">Data da venda: {formatBR(todayISO())}. O valor entra como recebido no Financeiro do dojo.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
