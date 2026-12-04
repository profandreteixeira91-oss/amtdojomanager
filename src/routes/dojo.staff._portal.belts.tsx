import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { Layers } from "lucide-react";

import { listStaffBelts } from "@/lib/dojo/staff-data.functions";
import { useStaffLevel } from "@/components/dojo/staff/staff-context";
import { StaffEmpty, StaffError, StaffLoading, StaffNoAccess, StaffPageHeader } from "@/components/dojo/staff/StaffShell";
import { BeltAuto } from "@/components/dojo/BeltSpecVisual";
import { Card } from "@/components/ui/card";
import { SUBNAV_CLS, SUBNAV_ROW_CLS, subnavButtonClass } from "@/components/dojo/DojoPageHero";
import { formatBeltName, formatDegree } from "@/lib/dojo/degree-label";
import { modalityLabel, normalizeModality } from "@/lib/dojo/modalities";

export const Route = createFileRoute("/dojo/staff/_portal/belts")({
  head: () => ({
    meta: [
      { title: "Faixas — Portal da Equipe" },
      { name: "description", content: "Faixas, graus e requisitos de cada modalidade do dojo." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffBelts,
});

const CRITERIA: Record<string, string> = {
  time: "Por tempo de treino",
  classes: "Por número de aulas",
  evaluation: "Por avaliação",
  merit: "Por mérito",
};

const CATEGORY: Record<string, string> = { adult: "Adulto", kids: "Infantil", child: "Infantil", juvenile: "Juvenil" };

function StaffBelts() {
  const level = useStaffLevel("belts");
  const listFn = useServerFn(listStaffBelts);
  const [modality, setModality] = useState("");
  const [showAll, setShowAll] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["staff-belts"],
    queryFn: () => listFn(),
    enabled: level !== "none",
  });

  const used = useMemo(() => new Set((data?.modalities ?? []).map(normalizeModality)), [data]);
  const modalities = useMemo(() => {
    const all = [...new Set((data?.belts ?? []).map((b) => normalizeModality(b.modality)).filter(Boolean))];
    const list = showAll || used.size === 0 ? all : all.filter((m) => used.has(m));
    return list.sort((a, b) => modalityLabel(a).localeCompare(modalityLabel(b)));
  }, [data, used, showAll]);

  useEffect(() => {
    if (modalities.length && !modalities.includes(modality)) setModality(modalities[0]);
  }, [modalities, modality]);

  const belts = useMemo(
    () => (data?.belts ?? []).filter((b) => normalizeModality(b.modality) === modality).sort((a, b) => a.sort_order - b.sort_order),
    [data, modality],
  );
  const groups = useMemo(() => {
    const map = new Map<string, typeof belts>();
    for (const b of belts) {
      const k = b.category ?? "adult";
      map.set(k, [...(map.get(k) ?? []), b]);
    }
    return [...map.entries()];
  }, [belts]);

  if (level === "none") return <StaffNoAccess label="Faixas" />;

  return (
    <div className="space-y-4">
      <StaffPageHeader moduleKey="belts" title="Faixas" subtitle="Faixas, graus e requisitos de cada modalidade." readOnly />

      {isLoading ? (
        <StaffLoading />
      ) : error ? (
        <StaffError error={error} onRetry={() => refetch()} />
      ) : modalities.length === 0 ? (
        <StaffEmpty icon={Layers} message="Nenhuma faixa cadastrada." />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className={`${SUBNAV_CLS} flex-1`}>
              <div className={SUBNAV_ROW_CLS} role="tablist" aria-label="Modalidades">
                {modalities.map((m) => (
                  <button key={m} type="button" role="tab" aria-selected={modality === m} className={subnavButtonClass(modality === m)} onClick={() => setModality(m)}>
                    {modalityLabel(m)}
                  </button>
                ))}
              </div>
            </div>
            {used.size > 0 && (
              <button type="button" className="text-xs font-semibold text-red-600 hover:underline" onClick={() => setShowAll((v) => !v)}>
                {showAll ? "Só as modalidades do dojo" : "Ver catálogo completo"}
              </button>
            )}
          </div>

          {groups.map(([cat, list]) => (
            <Card key={cat} className="overflow-hidden border-[color:var(--dojo-border)]">
              {groups.length > 1 && (
                <div className="border-b border-[color:var(--dojo-border)] bg-neutral-50 px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-neutral-500">
                  {CATEGORY[cat] ?? cat}
                </div>
              )}
              <ul className="divide-y divide-[color:var(--dojo-border)]">
                {list.map((b) => {
                  const req = [
                    b.min_months ? `${b.min_months} meses` : null,
                    b.min_classes ? `${b.min_classes} aulas` : null,
                  ].filter(Boolean);
                  return (
                    <li key={b.id} className="grid gap-3 px-4 py-3 sm:grid-cols-[230px_1fr_auto] sm:items-center">
                      <div className="overflow-hidden">
                        <BeltAuto belt={b as any} degree={0} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-neutral-950">{formatBeltName(b.name, b.modality)}</div>
                        <div className="text-[11px] text-neutral-500">
                          {b.max_degrees ? `Até ${formatDegree(b.max_degrees, b.modality, b.name)}` : "Sem graus"}
                          {b.criteria_mode ? ` · ${CRITERIA[b.criteria_mode] ?? b.criteria_mode}` : ""}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px] sm:justify-end">
                        {req.length > 0 ? (
                          req.map((r) => (
                            <span key={r} className="rounded-full border border-[color:var(--dojo-border)] bg-white px-2 py-0.5 font-medium text-neutral-600">
                              Mínimo {r}
                            </span>
                          ))
                        ) : (
                          <span className="text-neutral-400">Sem requisito mínimo</span>
                        )}
                        {!b.own && <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-neutral-500">Catálogo AMT</span>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}
