import { BeltAuto } from "@/components/dojo/BeltSpecVisual";
import { degreeSuffix, formatBeltName } from "@/lib/dojo/degree-label";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyGraduations } from "@/lib/student/student.functions";
import { Award } from "lucide-react";
import { brDate } from "@/lib/format";
import { Card, EmptyState, ListSkeleton, PageHeader, SectionTitle, brand } from "@/components/student/ui";

export const Route = createFileRoute("/app/_student/graduations")({
  head: () => ({ meta: [{ title: "Graduações — Portal do Aluno" }] }),
  component: GraduationsPage,
});

function GraduationsPage() {
  const fn = useServerFn(getMyGraduations);
  const { data, isLoading } = useQuery({ queryKey: ["student", "graduations"], queryFn: () => fn({}) });
  const current = data?.current as any;
  const history = data?.history ?? [];

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <PageHeader title="Graduações" icon={Award} subtitle="Sua faixa atual e toda a sua trajetória." />

      {isLoading ? (
        <ListSkeleton rows={3} height={110} />
      ) : !current && history.length === 0 ? (
        <EmptyState icon={Award} title="Nenhuma graduação ainda" description="Suas faixas e graus aparecem aqui assim que a academia registrar." />
      ) : (
        <>
          {current && (
            <Card as="section" className="overflow-hidden">
              <div className="p-5 text-center">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-400">Faixa atual</div>
                <div className="mt-1 text-[22px] font-extrabold leading-tight tracking-tight" style={{ color: "var(--sa-title)" }}>
                  {formatBeltName(current.name, current.modality)}
                </div>
                {Number(current.degree ?? 0) > 0 && (
                  <div className="text-[13px] font-semibold text-neutral-500">
                    {degreeSuffix(current.degree, current.modality, "", current.name)}
                  </div>
                )}
                <div className="mx-auto mt-4 max-w-[300px]">
                  <BeltAuto belt={current} degree={Number(current.degree ?? 0)} className="w-full" />
                </div>
              </div>
              {history[0] && (
                <div className="border-t border-neutral-100 bg-neutral-50/70 px-5 py-3 text-center text-[12.5px] text-neutral-500">
                  Última graduação em <span className="font-semibold text-neutral-700">{brDate(history[0].graduation_date)}</span>
                </div>
              )}
            </Card>
          )}

          {history.length > 0 && (
            <section>
              <SectionTitle>Linha do tempo</SectionTitle>
              <Card className="p-4">
                <ol className="relative">
                  {history.map((g, idx) => {
                    const b = (g as { dojo_belts?: any }).dojo_belts;
                    const last = idx === history.length - 1;
                    return (
                      <li key={g.id} className="relative grid grid-cols-[22px_minmax(0,1fr)] gap-3 pb-5 last:pb-0">
                        {!last && <span aria-hidden className="absolute left-[10px] top-6 h-[calc(100%-12px)] w-0.5 bg-neutral-200" />}
                        <span
                          className="relative mt-1 h-[22px] w-[22px] rounded-full ring-4 ring-white"
                          style={{ background: b?.color_hex ?? "#e5e5e5", boxShadow: idx === 0 ? `0 0 0 2px ${brand}` : "0 0 0 1px rgba(0,0,0,0.12)" }}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                            <span className="text-[14.5px] font-bold text-neutral-900">
                              {formatBeltName(b?.name ?? "Faixa", b?.modality)}
                              {degreeSuffix(g.degree, b?.modality, " · ", b?.name)}
                            </span>
                            <span className="text-[12px] font-medium tabular-nums text-neutral-500">{brDate(g.graduation_date)}</span>
                          </div>
                          {g.evaluator && <div className="text-[12px] text-neutral-500">Avaliado por {g.evaluator}</div>}
                          {b && <BeltAuto belt={b} degree={Number(g.degree ?? 0)} className="mt-2 w-full max-w-[220px]" />}
                          {g.notes && <p className="mt-1.5 rounded-xl bg-neutral-50 px-3 py-2 text-[12.5px] text-neutral-600">{g.notes}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </Card>
            </section>
          )}
        </>
      )}
    </div>
  );
}
