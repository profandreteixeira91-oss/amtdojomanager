import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { ClipboardList, Search } from "lucide-react";

import { listStaffEvaluations } from "@/lib/dojo/staff-data.functions";
import { useStaffLevel } from "@/components/dojo/staff/staff-context";
import { BeltDot, StaffEmpty, StaffError, StaffLoading, StaffNoAccess, StaffPageHeader } from "@/components/dojo/staff/StaffShell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { subnavButtonClass } from "@/components/dojo/DojoPageHero";
import { formatBeltName } from "@/lib/dojo/degree-label";
import { modalityLabel } from "@/lib/dojo/modalities";

export const Route = createFileRoute("/dojo/staff/_portal/evaluations")({
  head: () => ({
    meta: [
      { title: "Avaliações — Portal da Equipe" },
      { name: "description", content: "Avaliações e critérios do dojo para a equipe autorizada." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffEvaluations,
});

const METHOD: Record<string, string> = {
  score: "Por nota",
  checklist: "Checklist",
  approval: "Aprovado/reprovado",
  practical: "Prática",
  theoretical: "Teórica",
};

function StaffEvaluations() {
  const level = useStaffLevel("evaluations");
  const listFn = useServerFn(listStaffEvaluations);
  const [q, setQ] = useState("");
  const [onlyActive, setOnlyActive] = useState(true);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["staff-evaluations"],
    queryFn: () => listFn(),
    enabled: level !== "none",
  });

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data ?? []).filter(
      (e: any) => (!onlyActive || e.active) && (!s || [e.title, e.modality, e.category, e.belt?.name].filter(Boolean).join(" ").toLowerCase().includes(s)),
    );
  }, [data, q, onlyActive]);

  if (level === "none") return <StaffNoAccess label="Avaliações" />;

  return (
    <div className="space-y-4">
      <StaffPageHeader moduleKey="evaluations" title="Avaliações" subtitle="Provas e critérios usados nas graduações do dojo." readOnly />

      <Card className="flex flex-wrap items-center gap-2 border-[color:var(--dojo-border)] p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar avaliação, modalidade ou faixa" className="h-9 pl-8" aria-label="Buscar avaliação" />
        </div>
        <button type="button" className={subnavButtonClass(onlyActive)} aria-pressed={onlyActive} onClick={() => setOnlyActive((v) => !v)}>
          Só ativas
        </button>
      </Card>

      {isLoading ? (
        <StaffLoading />
      ) : error ? (
        <StaffError error={error} onRetry={() => refetch()} />
      ) : rows.length === 0 ? (
        <StaffEmpty icon={ClipboardList} message={q || onlyActive ? "Nenhuma avaliação neste filtro." : "Nenhuma avaliação cadastrada."} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map((e: any) => (
            <Card key={e.id} className="space-y-2 border-[color:var(--dojo-border)] p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-neutral-950">{e.title}</h3>
                <span
                  className={
                    e.active
                      ? "shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700"
                      : "shrink-0 rounded-full border border-neutral-200 bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-500"
                  }
                >
                  {e.active ? "Ativa" : "Inativa"}
                </span>
              </div>
              {e.description && <p className="line-clamp-2 text-xs text-neutral-600">{e.description}</p>}
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {e.modality && <Chip>{modalityLabel(e.modality)}</Chip>}
                {e.belt && (
                  <Chip>
                    <BeltDot color={e.belt.color_hex} className="h-2 w-2" /> {formatBeltName(e.belt.name, e.belt.modality)}
                  </Chip>
                )}
                {e.method && <Chip>{METHOD[e.method] ?? e.method}</Chip>}
                {e.items_count > 0 && <Chip>{e.items_count} itens</Chip>}
                {e.total_score ? <Chip>{e.total_score} pontos</Chip> : null}
                {e.passing_score ? <Chip>Mínimo {e.passing_score}</Chip> : null}
                {e.min_attendance ? <Chip>{e.min_attendance} aulas</Chip> : null}
                {e.min_training_months ? <Chip>{e.min_training_months} meses de treino</Chip> : null}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--dojo-border)] bg-white px-2 py-0.5 font-medium text-neutral-600">
      {children}
    </span>
  );
}
