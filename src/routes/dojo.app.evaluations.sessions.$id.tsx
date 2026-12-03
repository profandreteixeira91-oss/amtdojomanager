import { createFileRoute, Link, useBlocker } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle, ArrowLeft, Award, CalendarClock, CheckCircle2, ChevronDown, Cloud, CloudOff, Loader2, Lock, Printer, RotateCcw, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { finishEvalSession, getEvalSession, reopenEvalSession, updateEvalSession } from "@/lib/dojo/evaluations.functions";
import {
  METHOD_INFO, RESULT_INFO, clampScore, fracToScore, methodOptions, summarize,
  type Criterion, type EvalMethod, type EvalResult, type TemplateSnapshot,
} from "@/lib/dojo/evaluation-scoring";
import { Avatar, CategoryBars, Hint, ResultChip, ScoreRing, StatusChip, fmtDate } from "@/components/dojo/evaluations/EvalUi";
import { BeltAuto } from "@/components/dojo/BeltSpecVisual";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dojo/app/evaluations/sessions/$id")({
  component: SessionPage,
});

type SaveState = "idle" | "dirty" | "saving" | "saved" | "error";

function SessionPage() {
  const { id } = Route.useParams();
  const getFn = useServerFn(getEvalSession);
  const { data: sess, isLoading, error } = useQuery({ queryKey: ["eval-session", id], queryFn: () => getFn({ data: { id } }) });

  if (isLoading) return <div className="grid place-items-center py-24"><Loader2 className="h-6 w-6 animate-spin text-neutral-400" /></div>;
  if (error || !sess) {
    return (
      <div className="mx-auto max-w-md py-20 text-center">
        <p className="text-sm text-red-600">Não foi possível abrir esta avaliação{error ? `: ${(error as Error).message}` : "."}</p>
        <Button asChild variant="outline" className="mt-4"><Link to="/dojo/app/evaluations">Voltar para Avaliações</Link></Button>
      </div>
    );
  }
  const tpl = (sess as any).tpl as TemplateSnapshot | null;
  if (!tpl) {
    return <div className="mx-auto max-w-md py-20 text-center text-sm text-neutral-600">O modelo desta avaliação foi excluído e ela não guardou uma cópia. Exclua esta avaliação e crie outra.</div>;
  }
  return sess.status === "done" ? <SessionReport sess={sess as any} tpl={tpl} /> : <SessionRunner key={sess.updated_at} sess={sess as any} tpl={tpl} />;
}

// ======================================================================= Aplicação
function SessionRunner({ sess, tpl }: { sess: any; tpl: TemplateSnapshot }) {
  const qc = useQueryClient();
  const updFn = useServerFn(updateEvalSession);
  const [scores, setScores] = useState<Record<string, number>>(() => ({ ...(sess.scores ?? {}) }));
  const [obs, setObs] = useState<string>(sess.observations ?? "");
  const [save, setSave] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const [openCats, setOpenCats] = useState<Set<string>>(() => new Set(tpl.structure.categories.map((c) => c.id)));
  const pending = useRef<{ scores: Record<string, number>; obs: string } | null>(null);
  const timer = useRef<number | null>(null);

  const sum = useMemo(() => summarize(tpl.structure, scores, tpl.passing_score), [tpl, scores]);

  const flush = useCallback(async () => {
    if (timer.current) { window.clearTimeout(timer.current); timer.current = null; }
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    setSave("saving");
    try {
      const r = await updFn({ data: { id: sess.id, scores: p.scores, observations: p.obs } });
      setSave(pending.current ? "dirty" : "saved");
      setSavedAt(r.savedAt);
      qc.invalidateQueries({ queryKey: ["eval-sessions"] });
    } catch (e: any) {
      pending.current = pending.current ?? p;
      setSave("error");
      toast.error("Não foi possível salvar", { description: e.message });
    }
  }, [updFn, sess.id, qc]);

  const queue = (nextScores: Record<string, number>, nextObs: string) => {
    pending.current = { scores: nextScores, obs: nextObs };
    setSave("dirty");
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 1200);
  };

  const setScore = (cr: Criterion, v: number | null) => {
    const next = { ...scores };
    if (v === null) delete next[cr.id];
    else next[cr.id] = v;
    if (next[cr.id] === scores[cr.id] && (v === null) === !(cr.id in scores)) return;
    setScores(next);
    queue(next, obs);
  };

  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (pending.current) { e.preventDefault(); e.returnValue = ""; }
    };
    window.addEventListener("beforeunload", onUnload);
    return () => { window.removeEventListener("beforeunload", onUnload); void flush(); };
  }, [flush]);

  useBlocker({
    shouldBlockFn: async () => {
      if (!pending.current) return false;
      await flush();
      return false;
    },
  });

  const student = sess.student;
  const toggleCat = (cid: string) => setOpenCats((s) => { const n = new Set(s); n.has(cid) ? n.delete(cid) : n.add(cid); return n; });

  return (
    <div className="pb-28 lg:pb-6">
      <RunnerHeader sess={sess} tpl={tpl} save={save} savedAt={savedAt} onFinish={async () => { await flush(); setFinishOpen(true); }} canFinish={sum.answered > 0} />

      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          {sess.status === "scheduled" && sess.scheduled_at && (
            <Hint><CalendarClock className="mr-1 inline h-3.5 w-3.5" />Agendada para <b>{fmtDate(sess.scheduled_at, true)}</b>. Pode aplicar agora mesmo: ao dar a primeira nota ela passa para “Em andamento”.</Hint>
          )}
          <Hint>
            <b>{METHOD_INFO[tpl.method].label}:</b> {METHOD_INFO[tpl.method].help} As notas são salvas automaticamente.
          </Hint>

          {tpl.structure.categories.map((cat) => {
            const cr = sum.categories.find((c) => c.id === cat.id);
            const open = openCats.has(cat.id);
            return (
              <section key={cat.id} className="overflow-hidden rounded-2xl border bg-white shadow-sm">
                <button type="button" onClick={() => toggleCat(cat.id)} className="flex w-full items-center gap-3 border-b bg-neutral-50/60 px-4 py-3 text-left">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold text-neutral-900">{cat.name}</div>
                    <div className="text-xs text-neutral-500">{cr?.answered ?? 0} de {cat.criteria.length} avaliados{cat.weight !== 1 ? ` · peso ${cat.weight}` : ""}</div>
                  </div>
                  <span className={cn("text-sm font-black tabular-nums", (cr?.answered ?? 0) === 0 ? "text-neutral-300" : "text-neutral-900")}>{Math.round(cr?.percentage ?? 0)}%</span>
                  <ChevronDown className={cn("h-4 w-4 text-neutral-400 transition", open && "rotate-180")} />
                </button>
                {open && (
                  <ul className="divide-y">
                    {cat.criteria.map((c) => (
                      <CriterionRow key={c.id} cr={c} method={tpl.method} value={scores[c.id]} onChange={(v) => setScore(c, v)}
                        failing={sum.eliminatoryFailed.some((x) => x.id === c.id)} />
                    ))}
                    {cat.criteria.length === 0 && <li className="px-4 py-4 text-sm text-neutral-400">Sem critérios nesta categoria.</li>}
                  </ul>
                )}
              </section>
            );
          })}

          <section className="rounded-2xl border bg-white p-4 shadow-sm">
            <label className="text-sm font-bold text-neutral-900">Observações do professor</label>
            <p className="text-xs text-neutral-500">Anotações gerais sobre a avaliação (ficam no histórico).</p>
            <Textarea className="mt-2 min-h-[96px]" placeholder="Ex.: boa postura, precisa melhorar a pegada…" value={obs}
              onChange={(e) => { setObs(e.target.value); queue(scores, e.target.value); }} />
          </section>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-20 space-y-4">
            <ScorePanel sum={sum} tpl={tpl} />
          </div>
        </aside>
      </div>

      {/* Resumo fixo no celular */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-black tabular-nums">{Math.round(sum.percentage)}%</span>
              {sum.passingPct != null && <span className="text-xs text-neutral-500">mín. {Math.round(sum.passingPct)}%</span>}
            </div>
            <div className="text-[11px] text-neutral-500">{sum.answered}/{sum.count} critérios · <SaveLabel save={save} savedAt={savedAt} /></div>
          </div>
          <Button className="h-11 bg-red-600 px-5 font-semibold hover:bg-red-700" disabled={sum.answered === 0} onClick={async () => { await flush(); setFinishOpen(true); }}>Concluir</Button>
        </div>
      </div>

      <FinishDialog open={finishOpen} onOpenChange={setFinishOpen} sess={sess} tpl={tpl} scores={scores} obs={obs} studentName={student?.full_name} />
    </div>
  );
}

function SaveLabel({ save, savedAt }: { save: SaveState; savedAt: string | null }) {
  if (save === "saving") return <span className="inline-flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Salvando…</span>;
  if (save === "dirty") return <span>Alterações não salvas…</span>;
  if (save === "error") return <span className="inline-flex items-center gap-1 text-red-600"><CloudOff className="h-3 w-3" /> Erro ao salvar</span>;
  if (save === "saved" && savedAt) return <span className="inline-flex items-center gap-1 text-emerald-700"><Cloud className="h-3 w-3" /> Salvo às {new Date(savedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>;
  return <span className="inline-flex items-center gap-1"><Cloud className="h-3 w-3" /> Salvamento automático</span>;
}

function RunnerHeader({ sess, tpl, save, savedAt, onFinish, canFinish }: { sess: any; tpl: TemplateSnapshot; save: SaveState; savedAt: string | null; onFinish: () => void; canFinish: boolean }) {
  const student = sess.student;
  return (
    <div className="sticky top-14 z-20 -mx-3 border-b bg-white/95 px-3 py-3 backdrop-blur sm:-mx-4 sm:px-4 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Voltar">
          <Link to="/dojo/app/evaluations"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <Avatar name={student?.full_name} url={student?.photo_url} size={40} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold text-neutral-900">{student?.full_name ?? "Aluno"}</div>
          <div className="truncate text-xs text-neutral-500">{tpl.title}{student?.belt?.name ? ` · ${student.belt.name}` : ""}</div>
        </div>
        <div className="hidden text-xs text-neutral-500 sm:block"><SaveLabel save={save} savedAt={savedAt} /></div>
        <StatusChip status={sess.status} />
        <Button className="hidden h-10 bg-red-600 font-semibold hover:bg-red-700 lg:inline-flex" disabled={!canFinish} onClick={onFinish}>
          <CheckCircle2 className="mr-1.5 h-4 w-4" /> Concluir avaliação
        </Button>
      </div>
    </div>
  );
}

function ScorePanel({ sum, tpl }: { sum: ReturnType<typeof summarize>; tpl: TemplateSnapshot }) {
  return (
    <div className="space-y-4 rounded-2xl border bg-white p-4 shadow-sm">
      <div className="flex items-center gap-4">
        <ScoreRing value={sum.percentage} passing={sum.passingPct} label="nota" />
        <div className="min-w-0 text-sm">
          <div className="font-semibold text-neutral-900">{sum.points} / {sum.maxPoints} pts</div>
          <div className="text-xs text-neutral-500">{sum.answered} de {sum.count} critérios avaliados</div>
          {sum.passingPct != null ? (
            <div className="mt-1 text-xs text-neutral-500">Mínimo para aprovar: <b className="text-neutral-800">{Math.round(sum.passingPct)}%</b> ({tpl.passing_score} pts)</div>
          ) : (
            <div className="mt-1 text-xs text-neutral-500">Modelo sem nota mínima: você define o resultado.</div>
          )}
        </div>
      </div>
      {sum.answered > 0 && sum.suggested && (
        <div className={cn("rounded-xl px-3 py-2 text-sm font-semibold", sum.suggested === "approved" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>
          {sum.answered < sum.count ? "Até agora: " : "Resultado: "}{RESULT_INFO[sum.suggested].label}
        </div>
      )}
      {sum.eliminatoryFailed.length > 0 && (
        <Hint tone="warn">Eliminatório abaixo do mínimo: <b>{sum.eliminatoryFailed.map((c) => c.name).join(", ")}</b>.</Hint>
      )}
      {sum.requiredMissing.length > 0 && (
        <Hint tone="warn">Obrigatórios sem nota: {sum.requiredMissing.map((c) => c.name).join(", ")}.</Hint>
      )}
      <CategoryBars categories={sum.categories} passing={sum.passingPct} />
    </div>
  );
}

function CriterionRow({ cr, method, value, onChange, failing }: { cr: Criterion; method: EvalMethod; value: number | undefined; onChange: (v: number | null) => void; failing: boolean }) {
  const opts = methodOptions(method);
  const has = typeof value === "number";
  const [text, setText] = useState(has ? String(value) : "");
  useEffect(() => { setText(typeof value === "number" ? String(value) : ""); }, [value]);
  const range = cr.max_score - cr.min_score;
  const curFrac = has && range > 0 ? (value! - cr.min_score) / range : null;
  const selected = opts && curFrac != null ? opts.reduce((best, o) => (Math.abs(o.frac - curFrac) < Math.abs(best.frac - curFrac) ? o : best), opts[0]) : null;

  return (
    <li className={cn("flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center", failing && "bg-red-50/50")}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-neutral-900">{cr.name}</span>
          {cr.required && <span className="rounded bg-neutral-900 px-1.5 py-px text-[10px] font-bold uppercase text-white">Obrigatório</span>}
          {cr.eliminatory && <span className="rounded bg-red-600 px-1.5 py-px text-[10px] font-bold uppercase text-white">Eliminatório</span>}
        </div>
        {cr.description && <p className="mt-0.5 text-xs leading-relaxed text-neutral-500">{cr.description}</p>}
        <p className="mt-0.5 text-[11px] text-neutral-400">{cr.min_score}–{cr.max_score} pts{cr.weight !== 1 ? ` · peso ${cr.weight}` : ""}</p>
      </div>
      <div className="flex items-center gap-1.5 self-start sm:self-center">
        {opts ? (
          <div className="flex flex-wrap gap-1">
            {opts.map((o) => {
              const on = selected?.label === o.label;
              const good = o.frac >= 0.75;
              return (
                <button key={o.label} type="button" onClick={() => onChange(fracToScore(cr, o.frac))} title={`${o.label} = ${fracToScore(cr, o.frac)} pts`}
                  className={cn("h-10 min-w-10 rounded-lg border px-3 text-sm font-semibold transition",
                    on ? (good ? "border-emerald-600 bg-emerald-600 text-white" : o.frac === 0 ? "border-red-600 bg-red-600 text-white" : "border-neutral-900 bg-neutral-900 text-white")
                       : "border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400")}>
                  {method === "checklist" || method === "pass_fail" ? o.label : o.short}
                </button>
              );
            })}
          </div>
        ) : (
          <>
            <div className="flex gap-1">
              {[["0", 0], ["½", 0.5], ["Máx", 1]].map(([l, f]) => (
                <button key={String(l)} type="button" onClick={() => onChange(fracToScore(cr, Number(f)))}
                  className="h-10 rounded-lg border border-neutral-200 px-2.5 text-xs font-semibold text-neutral-600 hover:border-neutral-400">{l}</button>
              ))}
            </div>
            <div className="relative">
              <Input type="number" inputMode="decimal" step="0.5" min={cr.min_score} max={cr.max_score} value={text}
                onChange={(e) => setText(e.target.value)}
                onBlur={() => onChange(clampScore(cr, text))}
                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                className={cn("h-10 w-24 pr-9 text-center text-base font-bold", has && "border-neutral-900")} />
              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-neutral-400">/{cr.max_score}</span>
            </div>
          </>
        )}
        {has && (
          <button type="button" onClick={() => onChange(null)} className="grid h-10 w-8 place-items-center rounded-lg text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700" title="Limpar nota" aria-label="Limpar nota">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </li>
  );
}

function FinishDialog({ open, onOpenChange, sess, tpl, scores, obs, studentName }: {
  open: boolean; onOpenChange: (v: boolean) => void; sess: any; tpl: TemplateSnapshot; scores: Record<string, number>; obs: string; studentName?: string;
}) {
  const qc = useQueryClient();
  const finFn = useServerFn(finishEvalSession);
  const sum = useMemo(() => summarize(tpl.structure, scores, tpl.passing_score), [tpl, scores]);
  const [result, setResult] = useState<EvalResult | null>(null);
  const [fb, setFb] = useState({ strong_points: "", improvement_points: "", comments: "", next_evaluation_at: "" });
  const [grad, setGrad] = useState<boolean>(tpl.auto_graduate);
  const [busy, setBusy] = useState(false);
  const endBelt = sess.end_belt;

  useEffect(() => {
    if (open) {
      setResult(sum.suggested);
      const p = sess.plan;
      setFb({ strong_points: p?.strong_points ?? "", improvement_points: p?.improvement_points ?? "", comments: p?.comments ?? "", next_evaluation_at: p?.next_evaluation_at ?? "" });
      setGrad(!!tpl.end_belt_id && (tpl.auto_graduate || sum.suggested === "approved"));
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const approvedLike = result === "approved" || result === "conditional";
  const blocked = sum.requiredMissing.length > 0;

  async function confirm() {
    if (!result) return toast.error("Escolha o resultado.");
    setBusy(true);
    try {
      const r = await finFn({ data: { id: sess.id, result, scores, observations: obs, feedback: fb, register_graduation: approvedLike && grad && !!tpl.end_belt_id } });
      qc.invalidateQueries({ queryKey: ["eval-session", sess.id] });
      qc.invalidateQueries({ queryKey: ["eval-sessions"] });
      qc.invalidateQueries({ queryKey: ["eval-stats"] });
      onOpenChange(false);
      toast.success("Avaliação concluída", { description: r.graduation_id ? "Graduação registrada e aluno avisado no app." : "O aluno foi avisado no app." });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] w-[calc(100vw-1rem)] max-w-lg flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-5 pb-3 pt-5">
          <DialogTitle>Concluir avaliação</DialogTitle>
          <DialogDescription>{studentName} · {tpl.title}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="flex items-center gap-4 rounded-xl bg-neutral-50 p-3 ring-1 ring-neutral-200">
            <ScoreRing value={sum.percentage} passing={sum.passingPct} size={72} />
            <div className="text-sm">
              <div className="font-semibold">{sum.points} / {sum.maxPoints} pts</div>
              <div className="text-xs text-neutral-500">{sum.answered} de {sum.count} critérios avaliados</div>
              {sum.suggested && <div className="mt-1 text-xs">Sugerido pelas regras: <b>{RESULT_INFO[sum.suggested].label}</b></div>}
            </div>
          </div>
          {blocked && <Hint tone="warn">Faltam critérios obrigatórios: <b>{sum.requiredMissing.map((c) => c.name).join(", ")}</b>. Dê a nota antes de concluir.</Hint>}
          {sum.answered < sum.count && !blocked && <Hint tone="warn">{sum.count - sum.answered} critério(s) sem nota contam como zero.</Hint>}
          {sum.eliminatoryFailed.length > 0 && <Hint tone="warn">Eliminatório abaixo do mínimo: {sum.eliminatoryFailed.map((c) => c.name).join(", ")}.</Hint>}

          <div>
            <div className="mb-1.5 text-sm font-semibold">Resultado</div>
            <div className="grid grid-cols-2 gap-2">
              {(["approved", "conditional", "review", "failed"] as EvalResult[]).map((r) => (
                <button key={r} type="button" onClick={() => setResult(r)}
                  className={cn("rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition",
                    result === r ? (r === "failed" ? "border-red-600 bg-red-50 text-red-700" : r === "review" ? "border-amber-500 bg-amber-50 text-amber-800" : "border-emerald-600 bg-emerald-50 text-emerald-800") : "border-neutral-200 hover:bg-neutral-50")}>
                  {RESULT_INFO[r].label}
                  {sum.suggested === r && <span className="ml-1 text-[10px] font-medium opacity-70">(sugerido)</span>}
                </button>
              ))}
            </div>
          </div>

          {tpl.end_belt_id && (
            <label className={cn("flex cursor-pointer items-start gap-3 rounded-xl border p-3", !approvedLike && "opacity-50")}>
              <input type="checkbox" className="mt-1 accent-red-600" checked={approvedLike && grad} disabled={!approvedLike} onChange={(e) => setGrad(e.target.checked)} />
              <div className="min-w-0 flex-1 text-sm">
                <div className="flex items-center gap-1.5 font-semibold"><Award className="h-4 w-4 text-red-600" /> Registrar a graduação</div>
                <div className="text-xs text-neutral-500">{endBelt?.name ?? "Faixa de destino"}{tpl.degree ? ` · ${tpl.degree}º grau` : ""}, com data de hoje. Uma vez só por avaliação.</div>
                {endBelt && <BeltAuto belt={endBelt} degree={tpl.degree} className="mt-2 w-full max-w-[220px]" />}
              </div>
            </label>
          )}

          <div className="space-y-2">
            <div className="text-sm font-semibold">Retorno para o aluno <span className="font-normal text-neutral-500">(aparece no app)</span></div>
            <Textarea placeholder="Pontos fortes" className="min-h-[60px]" value={fb.strong_points} onChange={(e) => setFb({ ...fb, strong_points: e.target.value })} />
            <Textarea placeholder="O que melhorar" className="min-h-[60px]" value={fb.improvement_points} onChange={(e) => setFb({ ...fb, improvement_points: e.target.value })} />
            <div className="flex items-center gap-2">
              <label className="shrink-0 text-xs text-neutral-600">Próxima avaliação</label>
              <Input type="date" className="h-9" value={fb.next_evaluation_at ?? ""} onChange={(e) => setFb({ ...fb, next_evaluation_at: e.target.value })} />
            </div>
          </div>
        </div>
        <DialogFooter className="gap-2 border-t px-5 py-3">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Voltar</Button>
          <Button className="bg-red-600 hover:bg-red-700" disabled={busy || blocked || !result} onClick={confirm}>
            {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Concluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ======================================================================= Relatório (concluída)
function SessionReport({ sess, tpl }: { sess: any; tpl: TemplateSnapshot }) {
  const qc = useQueryClient();
  const reopenFn = useServerFn(reopenEvalSession);
  const scores = (sess.scores ?? {}) as Record<string, number>;
  const sum = useMemo(() => summarize(tpl.structure, scores, tpl.passing_score), [tpl, scores]);
  const student = sess.student;
  const plan = sess.plan;
  const [busy, setBusy] = useState(false);

  async function reopen() {
    if (!confirm("Reabrir esta avaliação para corrigir notas ou resultado?" + (sess.graduation_id ? "\n\nA graduação já registrada continua valendo; se precisar, ajuste em Graduações." : ""))) return;
    setBusy(true);
    try {
      await reopenFn({ data: { id: sess.id } });
      qc.invalidateQueries({ queryKey: ["eval-session", sess.id] });
      qc.invalidateQueries({ queryKey: ["eval-sessions"] });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  const optLabel = (cr: Criterion, v: number) => {
    const opts = methodOptions(tpl.method);
    if (!opts) return null;
    const range = cr.max_score - cr.min_score;
    const f = range > 0 ? (v - cr.min_score) / range : 1;
    return opts.reduce((b, o) => (Math.abs(o.frac - f) < Math.abs(b.frac - f) ? o : b), opts[0]).label;
  };

  return (
    <div className="space-y-5 print:space-y-3">
      <div className="flex items-center gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm"><Link to="/dojo/app/evaluations" search={{ aba: "concluidas" }}><ArrowLeft className="mr-1 h-4 w-4" /> Avaliações</Link></Button>
        <div className="flex-1" />
        <Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="mr-1.5 h-4 w-4" /> Imprimir</Button>
        <Button variant="outline" size="sm" disabled={busy} onClick={reopen}><RotateCcw className="mr-1.5 h-4 w-4" /> Reabrir para corrigir</Button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <div className="flex flex-col gap-4 rounded-2xl border bg-white p-5 shadow-sm sm:flex-row sm:items-center">
            <Avatar name={student?.full_name} url={student?.photo_url} size={56} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-xl font-black tracking-tight text-neutral-900">{student?.full_name}</h2>
                <ResultChip result={sess.result} />
              </div>
              <div className="text-sm text-neutral-500">{tpl.title} · concluída em {fmtDate(sess.finished_at)}</div>
              {sess.graduation_id && (
                <Link to="/dojo/app/graduations" search={{} as never} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"><Award className="h-3.5 w-3.5" /> Graduação registrada</Link>
              )}
            </div>
            <ScoreRing value={Number(sess.percentage ?? sum.percentage)} passing={sum.passingPct} label="nota" />
          </div>

          {tpl.structure.categories.map((cat) => (
            <section key={cat.id} className="overflow-hidden rounded-2xl border bg-white shadow-sm">
              <div className="flex items-center justify-between border-b bg-neutral-50/60 px-4 py-2.5">
                <span className="font-bold text-neutral-900">{cat.name}</span>
                <span className="text-sm font-black tabular-nums">{Math.round(sum.categories.find((c) => c.id === cat.id)?.percentage ?? 0)}%</span>
              </div>
              <ul className="divide-y">
                {cat.criteria.map((cr) => {
                  const v = scores[cr.id];
                  const has = typeof v === "number";
                  const frac = has && cr.max_score > cr.min_score ? (v - cr.min_score) / (cr.max_score - cr.min_score) : 0;
                  return (
                    <li key={cr.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                      <span className="min-w-0 flex-1 truncate">{cr.name}{cr.eliminatory && <Lock className="ml-1 inline h-3 w-3 text-red-500" />}</span>
                      <div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-neutral-100 sm:block"><div className={cn("h-full", frac >= 0.75 ? "bg-emerald-500" : frac >= 0.5 ? "bg-amber-500" : "bg-red-500")} style={{ width: `${frac * 100}%` }} /></div>
                      <span className="w-28 shrink-0 text-right tabular-nums text-neutral-700">
                        {has ? (optLabel(cr, v) ? <><b>{optLabel(cr, v)}</b> · {v}</> : <b>{v}</b>) : <span className="text-neutral-400">sem nota</span>}
                        <span className="text-neutral-400">/{cr.max_score}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl border bg-white p-4 shadow-sm">
            <div className="mb-3 text-sm font-bold">Por categoria</div>
            <CategoryBars categories={sum.categories} passing={sum.passingPct} />
            {sum.passingPct != null && <p className="mt-3 text-xs text-neutral-500">Linha escura = nota mínima ({Math.round(sum.passingPct)}%).</p>}
          </div>
          {(plan?.strong_points || plan?.improvement_points || plan?.next_evaluation_at || sess.observations) && (
            <div className="space-y-3 rounded-2xl border bg-white p-4 text-sm shadow-sm">
              <div className="font-bold">Retorno ao aluno</div>
              {plan?.strong_points && <div><div className="text-xs font-semibold text-emerald-700">Pontos fortes</div><p className="whitespace-pre-wrap text-neutral-700">{plan.strong_points}</p></div>}
              {plan?.improvement_points && <div><div className="text-xs font-semibold text-amber-700">O que melhorar</div><p className="whitespace-pre-wrap text-neutral-700">{plan.improvement_points}</p></div>}
              {plan?.next_evaluation_at && <div className="text-xs text-neutral-600">Próxima avaliação: <b>{new Date(`${plan.next_evaluation_at}T12:00:00`).toLocaleDateString("pt-BR")}</b></div>}
              {sess.observations && <div><div className="text-xs font-semibold text-neutral-500">Observações do professor (só no painel)</div><p className="whitespace-pre-wrap text-neutral-700">{sess.observations}</p></div>}
            </div>
          )}
          {sess.result && (sess.result === "failed" || sess.result === "review") && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle className="mb-1 h-4 w-4" />
              Para uma nova tentativa, crie outra avaliação para o aluno.
              <Button asChild size="sm" variant="outline" className="mt-2 w-full bg-white">
                <Link to="/dojo/app/evaluations" search={{ nova: 1, aluno: student?.id }}>Nova avaliação para {student?.full_name?.split(" ")[0]}</Link>
              </Button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
