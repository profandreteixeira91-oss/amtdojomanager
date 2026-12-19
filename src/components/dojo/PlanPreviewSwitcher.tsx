import { Presentation } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDojoPermissions } from "./DojoPermissionsProvider";
import {
  SAAS_PLANS,
  SAAS_PLAN_ORDER,
  formatBRL,
  isSaasPlanCode,
  type PlanLimits,
} from "@/lib/dojo/saas-plans";

const REAL = "__real__";

function limitsText(l: PlanLimits): string {
  const alunos = l.students === null ? "Alunos ilimitados" : `Até ${l.students} alunos`;
  const unidades =
    l.units === null ? "unidades ilimitadas" : `${l.units} unidade${l.units > 1 ? "s" : ""}`;
  const usuarios = l.systemUsers === null ? "usuários ilimitados" : `${l.systemUsers} usuários`;
  return `${alunos} · ${unidades} · ${usuarios}`;
}

/**
 * Simulação de plano para apresentar o sistema aos professores: o menu e as telas ficam como numa conta do plano
 * escolhido. Aparece só para as contas liberadas em `app_settings.dojo_plan_preview`; não muda a assinatura.
 */
export function PlanPreviewSwitcher() {
  const { canPreviewPlan, previewPlan, setPreviewPlan } = useDojoPermissions();
  if (!canPreviewPlan) return null;
  const simulating = previewPlan !== null;

  return (
    <Select
      value={previewPlan ?? REAL}
      onValueChange={(v) => setPreviewPlan(isSaasPlanCode(v) ? v : null)}
    >
      <SelectTrigger
        title="Simular plano na apresentação"
        aria-label="Simular plano na apresentação"
        className={`h-9 w-auto shrink-0 gap-1.5 rounded-lg px-2.5 text-sm font-semibold shadow-xs sm:min-w-[170px] ${
          simulating
            ? "border-red-600 bg-red-600 text-white hover:bg-red-700 [&>svg]:text-white [&>svg]:opacity-90"
            : "border-[color:var(--dojo-border)] bg-white text-neutral-800"
        }`}
      >
        <Presentation className="h-4 w-4 shrink-0" />
        {/* Rótulo curto no topo (os itens têm duas linhas). */}
        <span className="hidden sm:inline">
          {simulating ? `Plano ${SAAS_PLANS[previewPlan].name}` : "Simular plano"}
        </span>
        <span className="sr-only">
          <SelectValue />
        </span>
      </SelectTrigger>
      <SelectContent align="end" className="w-72">
        <SelectItem value={REAL}>
          <div className="flex flex-col">
            <span className="font-semibold">Plano da conta</span>
            <span className="text-xs text-muted-foreground">Sem simulação</span>
          </div>
        </SelectItem>
        {SAAS_PLAN_ORDER.map((code) => {
          const p = SAAS_PLANS[code];
          return (
            <SelectItem key={code} value={code}>
              <div className="flex flex-col">
                <span className="font-semibold">
                  {p.name} · R$ {formatBRL(p.price)}/mês
                </span>
                <span className="text-xs text-muted-foreground">{limitsText(p.limits)}</span>
              </div>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
