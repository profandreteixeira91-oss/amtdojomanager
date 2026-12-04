/** Histórico do colaborador (cadastro, remuneração, pagamentos e acesso), do mais recente para o mais antigo. */
import { useMemo, useState } from "react";
import { History, KeyRound, Receipt, UserCog, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState, Panel } from "@/components/dojo/student-profile/ui";
import { HISTORY_LABEL } from "./labels";

const ICON: Record<string, any> = { profile_change: UserCog, salary_change: Wallet, payment: Receipt, log: KeyRound };
const TONE: Record<string, string> = {
  profile_change: "bg-neutral-100 text-neutral-600",
  salary_change: "bg-amber-50 text-amber-700",
  payment: "bg-emerald-50 text-emerald-700",
  log: "bg-sky-50 text-sky-700",
};
const KIND_PT: Record<string, string> = {
  salary: "salário", advance: "adiantamento", discount: "desconto", bonus: "bônus", commission: "comissão",
  overtime: "hora extra", reimbursement: "reembolso", other: "outro",
};

/** Registros antigos gravaram "Pagamento registrado: salary R$ 1500": mostra em português e em reais. */
export function historyText(h: any) {
  const m = /^Pagamento registrado: (\w+) R\$ ([\d.]+)$/.exec(String(h.description ?? ""));
  if (m) {
    const v = Number(m[2]).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    return `Lançamento registrado: ${KIND_PT[m[1]] ?? m[1]} de ${v}`;
  }
  return String(h.description ?? "");
}

export function historyWhen(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

export function HistoryItem({ h }: { h: any }) {
  const Icon = ICON[h.event_type] ?? History;
  return (
    <li className="flex items-start gap-3">
      <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg", TONE[h.event_type] ?? "bg-neutral-100 text-neutral-600")}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm text-neutral-900">{historyText(h)}</div>
        <div className="text-[11px] text-neutral-500">
          {historyWhen(h.created_at)} · {HISTORY_LABEL[h.event_type] ?? h.event_type}
        </div>
      </div>
    </li>
  );
}

export function MemberHistory({ history, loading }: { history: any[]; loading: boolean }) {
  const [type, setType] = useState("all");
  const types = useMemo(() => [...new Set(history.map((h) => h.event_type))], [history]);
  const list = type === "all" ? history : history.filter((h) => h.event_type === type);

  return (
    <Panel title="Histórico" icon={History} description="Tudo o que mudou na ficha, na remuneração, nos pagamentos e no acesso.">
      {types.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {["all", ...types].map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={type === t}
              onClick={() => setType(t)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition",
                type === t ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50",
              )}
            >
              {t === "all" ? "Tudo" : HISTORY_LABEL[t] ?? t}
            </button>
          ))}
        </div>
      )}
      {loading ? (
        <div className="py-8 text-center text-sm text-neutral-500">Carregando histórico…</div>
      ) : list.length === 0 ? (
        <EmptyState icon={History} title="Sem eventos ainda" />
      ) : (
        <ol className="space-y-3">{list.map((h) => <HistoryItem key={h.id} h={h} />)}</ol>
      )}
    </Panel>
  );
}
