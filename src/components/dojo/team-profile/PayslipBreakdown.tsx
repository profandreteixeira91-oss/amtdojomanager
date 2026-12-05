/** Proventos, descontos, líquido e encargos de um documento da folha (prévia ou fechado). Só apresentação. */
import { AlertTriangle } from "lucide-react";
import type { CalcResult } from "@/lib/dojo/hr/payroll-calc";
import { cn } from "@/lib/utils";

const brl = (n: number) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function PayslipBreakdown({ calc, compact }: { calc: CalcResult; compact?: boolean }) {
  const earnings = calc.items.filter((i) => i.type === "earning");
  const deductions = calc.items.filter((i) => i.type === "deduction");
  return (
    <div className="space-y-3 text-sm">
      {calc.warnings.length > 0 && (
        <div className="space-y-1">
          {calc.warnings.map((w) => (
            <div key={w} className="flex items-start gap-2 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800 ring-1 ring-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
            </div>
          ))}
        </div>
      )}
      {!compact && calc.info && calc.info.length > 0 && (
        <dl className="grid gap-x-4 gap-y-1 rounded-xl bg-neutral-50 px-3 py-2 text-[12px] sm:grid-cols-2">
          {calc.info.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">{k}</dt>
              <dd className="font-medium text-neutral-800">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <Block title="Proventos" rows={earnings} tone="earning" total={calc.gross} />
      <Block title="Descontos" rows={deductions} tone="deduction" total={calc.totalDeductions} />
      <div className="flex items-center justify-between rounded-xl bg-neutral-900 px-3 py-2.5 text-white">
        <span className="text-xs font-semibold uppercase tracking-wide">Líquido</span>
        <span className="text-lg font-bold tabular-nums">{brl(calc.net)}</span>
      </div>
      {!compact && calc.withholds && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-neutral-600 sm:grid-cols-3">
          <Pair label="Base INSS" value={brl(calc.baseInss)} />
          <Pair label="Base IRRF" value={brl(calc.baseIrrf)} />
          <Pair label="IRRF" value={calc.irrfRate ? `${String(calc.irrfRate).replace(".", ",")}%${calc.irrfMethod === "simplified" ? " (simplificado)" : ""}` : "isento"} />
          <Pair label={calc.document === "holerite" ? "FGTS do mês" : "FGTS"} value={brl(calc.fgts)} />
          {Number(calc.employer.fine || 0) > 0 && <Pair label="Multa do FGTS" value={brl(Number(calc.employer.fine))} />}
          <Pair label="INSS patronal" value={brl(calc.employer.inss)} />
          <Pair label="Custo da academia" value={brl(calc.gross + calc.employer.total)} />
        </dl>
      )}
    </div>
  );
}

function Block({ title, rows, tone, total }: { title: string; rows: CalcResult["items"]; tone: "earning" | "deduction"; total: number }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-500">
        <span>{title}</span>
        <span className={cn("tabular-nums", tone === "deduction" ? "text-rose-600" : "text-neutral-700")}>{brl(total)}</span>
      </div>
      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-200 px-3 py-2 text-xs text-neutral-400">Nenhum</div>
      ) : (
        <ul className="divide-y divide-neutral-100 overflow-hidden rounded-lg border border-neutral-200/80 bg-white">
          {rows.map((r) => (
            <li key={`${r.code}-${r.label}`} className="flex items-center gap-2 px-3 py-1.5">
              <span className="min-w-0 flex-1 truncate text-neutral-800">{r.label}</span>
              {r.ref && <span className="shrink-0 text-[11px] text-neutral-400">{r.ref}</span>}
              <span className={cn("shrink-0 tabular-nums", tone === "deduction" ? "text-rose-600" : "text-neutral-900")}>
                {tone === "deduction" ? "− " : ""}{brl(r.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Pair({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt>{label}</dt>
      <dd className="font-medium tabular-nums text-neutral-800">{value}</dd>
    </div>
  );
}
