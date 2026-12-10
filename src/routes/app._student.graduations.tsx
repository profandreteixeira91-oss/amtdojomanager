import { BeltAuto } from "@/components/dojo/BeltSpecVisual";
import { degreeSuffix, formatBeltName } from "@/lib/dojo/degree-label";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyGraduations } from "@/lib/student/student.functions";
import { Award } from "lucide-react";
import { brDate } from "@/lib/format";
import { modalityLabel, normalizeModality } from "@/lib/dojo/modalities";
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
  // Uma faixa por modalidade (ex.: jiu-jitsu e muay thai). Sem a lista, vale a faixa do cadastro.
  const belts: Array<{ modality: string; belt: any; degree: number; graduation_date: string | null }> =
    (data as any)?.belts?.length
      ? (data as any).belts
      : current
        ? [{ modality: current.modality ?? "", belt: current, degree: Number(current.degree ?? 0), graduation_date: null }]
        : [];
  const several = belts.length > 1;
  const single = !several && belts[0] ? { ...belts[0].belt, degree: belts[0].degree } : null;
  const modalitiesInHistory = new Set(
    history.map((g: any) => normalizeModality(g?.dojo_belts?.modality) || "jiu-jitsu"),
  );
  const showModality = several || modalitiesInHistory.size > 1;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <PageHeader
        title="Graduações"
        icon={Award}
        subtitle={several ? "Suas faixas atuais em cada modalidade e toda a sua trajetória." : "Sua faixa atual e toda a sua trajetória."}
      />

      {isLoading ? (
        <ListSkeleton rows={3} height={110} />
      ) : belts.length === 0 && history.length === 0 ? (
        <EmptyState icon={Award} title="Nenhuma graduação ainda" description="Suas faixas e graus aparecem aqui assim que a academia registrar." />
      ) : (
        <>
          {several && (
            <section>
              <SectionTitle>Faixas atuais</SectionTitle>
              <div className="grid grid-cols-1 gap-3">
                {belts.map((e) => (
                  <Card as="section" key={`${e.modality}-${e.belt?.id ?? ""}`} className="overflow-hidden">
                    <div className="p-4">
                      <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-400">{modalityLabel(e.modality)}</div>
                      <div className="mt-0.5 text-[18px] font-extrabold leading-tight tracking-tight" style={{ color: "var(--sa-title)" }}>
                        {formatBeltName(e.belt?.name, e.belt?.modality ?? e.modality)}
                      </div>
                      {e.degree > 0 && (
                        <div className="text-[13px] font-semibold text-neutral-500">
                          {degreeSuffix(e.degree, e.belt?.modality ?? e.modality, "", e.belt?.name)}
                        </div>
                      )}
                      <div className="mt-3 max-w-[300px]">
                        <BeltAuto belt={e.belt} degree={e.degree} className="w-full" />
                      </div>
                    </div>
                    {e.graduation_date && (
                      <div className="border-t border-neutral-100 bg-neutral-50/70 px-4 py-2.5 text-[12.5px] text-neutral-500">
                        Graduado em <span className="font-semibold text-neutral-700">{brDate(e.graduation_date)}</span>
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            </section>
          )}

          {single && (
            <Card as="section" className="overflow-hidden">
              <div className="p-5 text-center">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-400">Faixa atual</div>
                <div className="mt-1 text-[22px] font-extrabold leading-tight tracking-tight" style={{ color: "var(--sa-title)" }}>
                  {formatBeltName(single.name, single.modality)}
                </div>
                {Number(single.degree ?? 0) > 0 && (
                  <div className="text-[13px] font-semibold text-neutral-500">
                    {degreeSuffix(single.degree, single.modality, "", single.name)}
                  </div>
                )}
                <div className="mx-auto mt-4 max-w-[300px]">
                  <BeltAuto belt={single} degree={Number(single.degree ?? 0)} className="w-full" />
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
                          {showModality && (
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                              {modalityLabel(b?.modality || "jiu-jitsu")}
                            </div>
                          )}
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
