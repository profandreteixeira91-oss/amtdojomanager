import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { ArrowLeft, CalendarClock, ChevronRight, ClipboardCheck, Sparkles, Target } from "lucide-react";
import { getMyEvaluations } from "@/lib/student/student.functions";
import { methodOptions, sessionTemplate, summarize, type Criterion, type TemplateSnapshot } from "@/lib/dojo/evaluation-scoring";
import { CategoryBars, ResultChip, ScoreRing } from "@/components/dojo/evaluations/EvalUi";

export const Route = createFileRoute("/app/_student/evaluations")({
  head: () => ({ meta: [{ title: "Minhas avaliações — Portal do Aluno" }] }),
  component: EvaluationsPage,
});

type Session = Awaited<ReturnType<typeof getMyEvaluations>>[number] & { template_snapshot?: unknown; plan?: any };

function fmt(iso?: string | null, time = false) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo", day: "2-digit", month: "short", year: time ? undefined : "numeric",
    ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}
const planOf = (s: Session) => (Array.isArray(s.plan) ? s.plan[0] : s.plan) ?? null;

function EvaluationsPage() {
  const fn = useServerFn(getMyEvaluations);
  const { data, isLoading } = useQuery({ queryKey: ["student", "my-evaluations"], queryFn: () => fn({}) });
  const [selected, setSelected] = useState<Session | null>(null);
  const list = (data ?? []) as Session[];
  const upcoming = list.filter((s) => s.status === "scheduled").sort((a, b) => String(a.scheduled_at).localeCompare(String(b.scheduled_at)));
  const done = list.filter((s) => s.status === "done").sort((a, b) => String(b.finished_at).localeCompare(String(a.finished_at)));
  const avg = done.length ? Math.round(done.reduce((a, s) => a + Number(s.percentage ?? 0), 0) / done.length) : null;

  if (selected) return <EvaluationDetail session={selected} onBack={() => setSelected(null)} />;

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-lg font-bold" style={{ color: "var(--sa-title)" }}>Minhas avaliações</h1>
        <p className="text-xs text-neutral-500">Suas avaliações técnicas, notas e o retorno do professor.</p>
      </header>

      {done.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Concluídas" value={done.length} />
          <Stat label="Aprovadas" value={done.filter((s) => s.result === "approved" || s.result === "conditional").length} />
          <Stat label="Média" value={avg != null ? `${avg}%` : "—"} />
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-neutral-100" />)}</div>
      ) : list.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center ring-1 ring-neutral-100">
          <ClipboardCheck className="mx-auto h-8 w-8 text-neutral-300" />
          <p className="mt-2 text-sm font-medium text-neutral-600">Nenhuma avaliação ainda</p>
          <p className="mt-1 text-xs text-neutral-400">Quando seu professor agendar ou concluir uma avaliação, ela aparece aqui.</p>
        </div>
      ) : (
        <>
          {upcoming.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Próximas</h2>
              {upcoming.map((s) => {
                const tpl = sessionTemplate(s as any);
                return (
                  <div key={s.id} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-sky-100">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700"><CalendarClock className="h-5 w-5" /></div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold" style={{ color: "var(--sa-title)" }}>{tpl?.title ?? "Avaliação"}</div>
                      <div className="text-xs text-sky-700">{fmt(s.scheduled_at, true)}</div>
                    </div>
                  </div>
                );
              })}
            </section>
          )}
          {done.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Concluídas</h2>
              {done.map((s) => {
                const tpl = sessionTemplate(s as any);
                return (
                  <button key={s.id} type="button" onClick={() => setSelected(s)}
                    className="flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-neutral-100 transition active:scale-[0.99]">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-sm font-black text-white" style={{ background: "var(--sa-primary, #dc2626)" }}>
                      {Math.round(Number(s.percentage ?? 0))}%
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold" style={{ color: "var(--sa-title)" }}>{tpl?.title ?? "Avaliação"}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <ResultChip result={s.result} />
                        <span className="text-[11px] text-neutral-400">{fmt(s.finished_at)}</span>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-neutral-300" />
                  </button>
                );
              })}
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-3 text-center shadow-sm ring-1 ring-neutral-100">
      <div className="text-lg font-black" style={{ color: "var(--sa-title)" }}>{value}</div>
      <div className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">{label}</div>
    </div>
  );
}

function EvaluationDetail({ session, onBack }: { session: Session; onBack: () => void }) {
  const tpl = sessionTemplate(session as any) as TemplateSnapshot | null;
  const scores = (session.scores ?? {}) as Record<string, number>;
  const sum = useMemo(() => (tpl ? summarize(tpl.structure, scores, tpl.passing_score) : null), [tpl, scores]);
  const plan = planOf(session);
  const label = (cr: Criterion, v: number) => {
    const opts = tpl ? methodOptions(tpl.method) : null;
    if (!opts) return null;
    const f = cr.max_score > cr.min_score ? (v - cr.min_score) / (cr.max_score - cr.min_score) : 1;
    return opts.reduce((b, o) => (Math.abs(o.frac - f) < Math.abs(b.frac - f) ? o : b), opts[0]).label;
  };

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="flex items-center gap-1 text-sm text-neutral-500"><ArrowLeft className="h-4 w-4" /> Voltar</button>
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-neutral-100">
        <div className="flex items-center gap-4">
          <ScoreRing value={Number(session.percentage ?? sum?.percentage ?? 0)} passing={sum?.passingPct} label="nota" />
          <div className="min-w-0">
            <div className="text-base font-bold" style={{ color: "var(--sa-title)" }}>{tpl?.title ?? "Avaliação"}</div>
            <div className="mt-1"><ResultChip result={session.result} /></div>
            <div className="mt-1 text-xs text-neutral-500">{fmt(session.finished_at)}{sum?.passingPct != null ? ` · mínimo ${Math.round(sum.passingPct)}%` : ""}</div>
          </div>
        </div>
      </div>

      {(plan?.strong_points || plan?.improvement_points || plan?.next_evaluation_at) && (
        <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-neutral-100">
          <div className="flex items-center gap-1.5 text-sm font-bold" style={{ color: "var(--sa-title)" }}><Sparkles className="h-4 w-4 text-amber-500" /> Retorno do professor</div>
          {plan.strong_points && <div><div className="text-xs font-semibold text-emerald-700">Pontos fortes</div><p className="whitespace-pre-wrap text-sm text-neutral-700">{plan.strong_points}</p></div>}
          {plan.improvement_points && <div><div className="text-xs font-semibold text-amber-700">O que melhorar</div><p className="whitespace-pre-wrap text-sm text-neutral-700">{plan.improvement_points}</p></div>}
          {plan.next_evaluation_at && <div className="flex items-center gap-1.5 text-xs text-neutral-600"><Target className="h-3.5 w-3.5" /> Próxima avaliação: <b>{new Date(`${plan.next_evaluation_at}T12:00:00`).toLocaleDateString("pt-BR")}</b></div>}
        </div>
      )}

      {sum && sum.categories.length > 0 && (
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-neutral-100">
          <div className="mb-3 text-sm font-bold" style={{ color: "var(--sa-title)" }}>Desempenho por categoria</div>
          <CategoryBars categories={sum.categories} passing={sum.passingPct} />
        </div>
      )}

      {tpl?.structure.categories.map((cat) => (
        <div key={cat.id} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-neutral-100">
          <div className="border-b px-4 py-2.5 text-sm font-semibold" style={{ color: "var(--sa-title)" }}>{cat.name}</div>
          <ul className="divide-y">
            {cat.criteria.map((cr) => {
              const v = scores[cr.id];
              const has = typeof v === "number";
              return (
                <li key={cr.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 text-neutral-700">{cr.name}</span>
                  <span className="shrink-0 tabular-nums text-neutral-900">
                    {has ? <>{label(cr, v) ? <b>{label(cr, v)}</b> : <b>{v}</b>}<span className="text-neutral-400">{label(cr, v) ? "" : `/${cr.max_score}`}</span></> : <span className="text-neutral-400">—</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
