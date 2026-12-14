import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  LayoutDashboard,
  Wallet,
  ArrowDownRight,
  ArrowUpRight,
  Tags,
  FileBarChart,
  RefreshCw,
  Settings2,
  Landmark,
  CreditCard,
  Receipt,
} from "lucide-react";
import { FinanceDashboard } from "@/components/dojo/finance/Dashboard";
import { FinanceReceivables, type ReceivableKindFilter } from "@/components/dojo/finance/Receivables";
import { FinancePayables } from "@/components/dojo/finance/Payables";
import { FinanceCashflow } from "@/components/dojo/finance/Cashflow";
import {
  FinanceCategories,
  FinanceReconciliation,
  FinanceSettings,
} from "@/components/dojo/finance/Config";
import { FinanceReports } from "@/components/dojo/finance/Reports";
import { FinancePaymentMethods } from "@/components/dojo/finance/PaymentMethods";
import { FinanceProofs } from "@/components/dojo/finance/Proofs";
import { PinGate } from "@/components/dojo/PinGate";
import {
  FinanceMonthPicker,
  FinanceMonthProvider,
  useFinanceRealtime,
} from "@/components/dojo/finance/month";
import { DojoPageHero, subnavButtonClass } from "@/components/dojo/DojoPageHero";

export const Route = createFileRoute("/dojo/app/finance")({
  head: () => ({ meta: [{ title: "Financeiro — AMT Dojo Manager" }] }),
  // ?secao=formas-de-pagamento abre direto a seção (links de Planos, Vendas e do Assistente).
  // ?secao=comprovantes abre a fila de comprovantes de PIX a conferir.
  // ?secao=receivables&filtro=vencidas abre Contas a receber só com as vencidas, de todos os meses (cards da página inicial).
  // ?tipo=tuition (ou outro tipo de cobrança) abre Contas a receber já filtrada.
  // Mensalidades e Cobranças viraram Contas a receber: secao=tuition e secao=charges continuam abrindo a tela certa.
  validateSearch: (s: Record<string, unknown>): { secao?: string; filtro?: string; tipo?: string } => ({
    ...(typeof s.secao === "string" ? { secao: s.secao } : {}),
    ...(typeof s.filtro === "string" ? { filtro: s.filtro } : {}),
    ...(typeof s.tipo === "string" ? { tipo: s.tipo } : {}),
  }),
  component: () => (
    <PinGate moduleName="Financeiro">
      <FinanceMonthProvider>
        <FinancePage />
      </FinanceMonthProvider>
    </PinGate>
  ),
});

type SectionId =
  | "dashboard"
  | "cashflow"
  | "receivables"
  | "payables"
  | "proofs"
  | "categories"
  | "reports"
  | "reconciliation"
  | "payment-methods"
  | "settings";

type Section = {
  id: SectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
};

const sections: Section[] = [
  { id: "dashboard", label: "Painel", icon: LayoutDashboard, group: "Visão geral" },

  { id: "receivables", label: "Contas a receber", icon: ArrowDownRight, group: "Movimentações" },
  { id: "payables", label: "Contas a pagar", icon: ArrowUpRight, group: "Movimentações" },
  { id: "proofs", label: "Comprovantes", icon: Receipt, group: "Movimentações" },

  { id: "cashflow", label: "Fluxo de caixa", icon: Wallet, group: "Consolidados" },

  { id: "categories", label: "Categorias e centros", icon: Tags, group: "Cadastros" },
  { id: "reports", label: "Relatórios", icon: FileBarChart, group: "Cadastros" },
  { id: "reconciliation", label: "Conciliação", icon: RefreshCw, group: "Cadastros" },
  { id: "payment-methods", label: "Formas de pagamento", icon: CreditCard, group: "Cadastros" },
  { id: "settings", label: "Configurações", icon: Settings2, group: "Cadastros" },
];

const groupOrder = ["Visão geral", "Movimentações", "Consolidados", "Cadastros"];

function FinancePage() {
  const { secao, filtro, tipo } = Route.useSearch();
  const [active, setActive] = useState<SectionId>(() =>
    secao === "formas-de-pagamento"
      ? "payment-methods"
      : secao === "comprovantes"
      ? "proofs"
      : secao === "tuition" || secao === "charges"
      ? "receivables"
      : sections.some((s) => s.id === secao)
      ? (secao as SectionId)
      : "dashboard",
  );
  const KIND_VALUES = ["tuition", "enrollment_fee", "graduation_fee", "sale", "other", "affiliate"];
  const initialKind: ReceivableKindFilter =
    tipo && KIND_VALUES.includes(tipo) ? (tipo as ReceivableKindFilter) : secao === "tuition" ? "tuition" : "all";

  const renderSection = () => {
    switch (active) {
      case "dashboard":
        return <FinanceDashboard />;
      case "receivables":
        return <FinanceReceivables initialOverdue={filtro === "vencidas"} initialKind={initialKind} />;
      case "payables":
        return <FinancePayables />;
      case "proofs":
        return <FinanceProofs />;
      case "cashflow":
        return <FinanceCashflow />;
      case "categories":
        return <FinanceCategories />;
      case "reports":
        return <FinanceReports />;
      case "reconciliation":
        return <FinanceReconciliation />;
      case "payment-methods":
        return <FinancePaymentMethods />;
      case "settings":
        return <FinanceSettings />;
    }
  };

  const current = sections.find((s) => s.id === active)!;
  // Números do financeiro se atualizam sozinhos quando algo muda.
  useFinanceRealtime();
  // Telas que respeitam o filtro de mês.
  const monthAware = ["dashboard", "receivables", "payables", "cashflow"].includes(active);

  return (
    <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-6 overflow-x-hidden md:gap-7">
      <DojoPageHero
        icon={Landmark}
        eyebrow="Financeiro"
        title="Financeiro"
        description="Motor financeiro completo do dojo: contas a receber (mensalidades, taxas e vendas), contas a pagar, fluxo de caixa, relatórios e conciliação."
        footer={
          <nav aria-label="Seções do financeiro" className="-mx-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] md:overflow-visible [&::-webkit-scrollbar]:hidden">
            <div className="flex w-max flex-nowrap items-end gap-3 md:w-auto md:flex-wrap md:gap-x-4 md:gap-y-3">
              {groupOrder.map((g, gi) => (
                <div key={g} className={"flex items-end gap-3 " + (gi > 0 ? "md:border-l md:border-neutral-200 md:pl-4" : "")}>
                  {gi > 0 && <span className="h-8 w-px shrink-0 bg-neutral-200 md:hidden" aria-hidden />}
                  <div>
                    <div className="mb-1.5 px-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">{g}</div>
                    <div className="flex flex-nowrap gap-1.5">
                      {sections
                        .filter((s) => s.group === g)
                        .map((s) => {
                          const Icon = s.icon;
                          const on = s.id === active;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setActive(s.id)}
                              aria-current={on ? "page" : undefined}
                              className={subnavButtonClass(on)}
                            >
                              <Icon />
                              {s.label}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </nav>
        }
      />

      {/* Conteúdo */}
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-red-600">{current.group}</div>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-neutral-950 md:text-2xl">{current.label}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {current.group === "Visão geral"
                ? "Indicadores executivos em tempo real"
                : current.group === "Movimentações"
                ? "Lançamentos, cobranças e recebimentos"
                : current.group === "Consolidados"
                ? "Análises consolidadas e projeções"
                : "Cadastros, relatórios e configurações"}
            </p>
          </div>
          {monthAware && <FinanceMonthPicker />}
        </div>
        {renderSection()}
      </div>
    </div>
  );
}
