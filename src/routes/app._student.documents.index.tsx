import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronRight, FileSignature, FileText } from "lucide-react";
import { listMyContracts } from "@/lib/student/student.functions";
import { CONTRACT_STATUS_LABELS } from "@/lib/dojo/contracts.functions";
import { Card, EmptyState, ListSkeleton, PageHeader, Pill, brand, brandTint, brl } from "@/components/student/ui";

export const Route = createFileRoute("/app/_student/documents/")({
  head: () => ({ meta: [{ title: "Contratos — Portal do Aluno" }] }),
  component: DocumentsPage,
});

const STATUS_TONE: Record<string, "success" | "warning" | "danger" | "info" | "neutral"> = {
  signed: "success",
  active: "success",
  completed: "neutral",
  issued: "info",
  sent: "info",
  pending_signature: "warning",
  refused: "danger",
  cancelled: "danger",
  expired: "danger",
  terminated: "danger",
};

const fmtDate = (v?: string | null) => (v ? new Date(v).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }) : "");

function DocumentsPage() {
  const listFn = useServerFn(listMyContracts);
  const { data, isLoading, error } = useQuery({ queryKey: ["student", "contracts"], queryFn: () => listFn({}) });

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <PageHeader title="Contratos" icon={FileSignature} subtitle="Seus contratos com a academia." />

      {isLoading ? (
        <ListSkeleton rows={2} height={84} />
      ) : error ? (
        <EmptyState icon={FileText} title="Não foi possível carregar" description="Tente de novo em instantes." />
      ) : !data?.length ? (
        <EmptyState icon={FileText} title="Nenhum contrato" description="Quando sua academia emitir um contrato para você, ele aparece aqui." />
      ) : (
        <div className="space-y-2.5">
          {data.map((c) => (
            <Link key={c.id} to="/app/documents/$id" params={{ id: c.id }} className="block transition active:scale-[0.99]">
              <Card className="flex items-center gap-3.5 p-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: brandTint(12), color: brand }}>
                  <FileText className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14.5px] font-bold text-neutral-900">{c.title}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-neutral-500">
                    <Pill tone={STATUS_TONE[c.status] ?? "neutral"}>{CONTRACT_STATUS_LABELS[c.status] ?? c.status}</Pill>
                    {c.plan_name && <span className="truncate">{c.plan_name}</span>}
                    {c.monthly_value != null && <span>{brl(c.monthly_value)}/mês</span>}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-neutral-400">
                    {c.signed_at ? `Assinado em ${fmtDate(c.signed_at)}` : `Emitido em ${fmtDate(c.created_at)}`}
                    {c.contract_number && ` · Nº ${c.contract_number}`}
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-neutral-300" />
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
