import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertCircle, Search } from "lucide-react";
import { diffDaysISO, todayISO } from "@/lib/dates";

/**
 * Filtros e abas de status iguais em Contas a receber, Mensalidades e Cobranças: o mesmo cartão
 * (busca + status) e as mesmas abas (Todas, A vencer, Próxima ao vencimento, Vencidas, Pagas, Canceladas).
 */

export type ReceivableStatusKey = "paid" | "overdue" | "due_soon" | "pending" | "cancelled";

/** Dias antes do vencimento em que a cobrança passa a "Próxima ao vencimento". */
export const DUE_SOON_DAYS = 5;

/** Situação exibida: paga/cancelada pelo status; em aberto pela data de vencimento (dia do Brasil). */
export function receivableStatusKey(r: { status: string; due_date: string }): ReceivableStatusKey {
  if (r.status === "paid") return "paid";
  if (r.status === "cancelled") return "cancelled";
  const d = diffDaysISO(todayISO(), String(r.due_date).slice(0, 10));
  if (d < 0) return "overdue";
  if (d <= DUE_SOON_DAYS) return "due_soon";
  return "pending";
}

/** Filtro do seletor "Todos os status" (A vencer inclui as próximas ao vencimento). */
export function matchesStatusFilter(r: { status: string; due_date: string }, filter: string) {
  if (filter === "all") return true;
  const k = receivableStatusKey(r);
  if (filter === "overdue") return k === "overdue";
  if (filter === "pending") return k === "pending" || k === "due_soon";
  return r.status === filter;
}

export function ReceivableSearchCard({
  q,
  onQ,
  status,
  onStatus,
  placeholder = "Buscar por aluno, descrição ou valor…",
  actions,
}: {
  q: string;
  onQ: (v: string) => void;
  status: string;
  onStatus: (v: string) => void;
  placeholder?: string;
  /** Botões extras à direita (ex.: "Antecipar mensalidade"). */
  actions?: ReactNode;
}) {
  return (
    <Card className="p-3 border border-[color:var(--dojo-border)]">
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input placeholder={placeholder} value={q} onChange={(e) => onQ(e.target.value)} className="pl-8 h-9" />
        </div>
        <Select value={status} onValueChange={onStatus}>
          <SelectTrigger className="w-[180px] h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            <SelectItem value="pending">A vencer</SelectItem>
            <SelectItem value="paid">Pagas</SelectItem>
            <SelectItem value="overdue">Vencidas</SelectItem>
            <SelectItem value="cancelled">Canceladas</SelectItem>
          </SelectContent>
        </Select>
        {actions}
      </div>
    </Card>
  );
}

/** Abas de status com contagem. Use dentro de <Tabs>. */
export function ReceivableTabsList({ counts }: { counts: Record<"all" | ReceivableStatusKey, number> }) {
  return (
    <div className="-mx-1 overflow-x-auto">
      <TabsList className="w-max min-w-full flex-nowrap">
        <TabsTrigger value="all" className="whitespace-nowrap">Todas · {counts.all}</TabsTrigger>
        <TabsTrigger value="pending" className="whitespace-nowrap">
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-500" />
          A vencer · {counts.pending}
        </TabsTrigger>
        <TabsTrigger value="due_soon" className="whitespace-nowrap">
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-500" />
          Próxima ao vencimento · {counts.due_soon}
        </TabsTrigger>
        <TabsTrigger value="overdue" className="whitespace-nowrap">
          <AlertCircle className="h-3 w-3 mr-1 text-red-600" />
          Vencidas · {counts.overdue}
        </TabsTrigger>
        <TabsTrigger value="paid" className="whitespace-nowrap">
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-500" />
          Pagas · {counts.paid}
        </TabsTrigger>
        <TabsTrigger value="cancelled" className="whitespace-nowrap">Canceladas · {counts.cancelled}</TabsTrigger>
      </TabsList>
    </div>
  );
}

/** Contagem por aba a partir das linhas já filtradas por mês, busca e status. */
export function countByStatus(rows: Array<{ status: string; due_date: string }>) {
  const c = { all: rows.length, paid: 0, overdue: 0, due_soon: 0, pending: 0, cancelled: 0 };
  for (const r of rows) c[receivableStatusKey(r)]++;
  return c;
}
