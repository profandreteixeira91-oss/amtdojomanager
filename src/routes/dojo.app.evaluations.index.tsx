import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import {
  CalendarClock, CheckCircle2, ClipboardList, FileText, ListChecks, Loader2, MoreHorizontal, Percent, Play, Plus, Search, Trash2, TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { deleteEvalSession, evalDashboardStats, listEvalSessions } from "@/lib/dojo/evaluations.functions";
import { Avatar, ResultChip, StatusChip, fmtDate } from "@/components/dojo/evaluations/EvalUi";
import { NewEvaluationDialog } from "@/components/dojo/evaluations/NewEvaluationDialog";
import { cn } from "@/lib/utils";

const searchSchema = z.object({
  aba: z.enum(["aplicar", "concluidas"]).optional(),
  nova: z.coerce.number().optional(),
  aluno: z.string().uuid().optional(),
});

export const Route = createFileRoute("/dojo/app/evaluations/")({
  validateSearch: (s) => searchSchema.parse(s),
  component: EvaluationsHome,
});

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function EvaluationsHome() {
  const search = Route.useSearch();
  const nav = useNavigate();
  const qc = useQueryClient();
  const listFn = useServerFn(listEvalSessions);
  const statsFn = useServerFn(evalDashboardStats);
  const delFn = useServerFn(deleteEvalSession);

  const tab = search.aba ?? "aplicar";
  const [q, setQ] = useState("");
  const [result, setResult] = useState<string>("all");
  const [dialog, setDialog] = useState(false);

  useEffect(() => {
    if (search.nova) {
      setDialog(true);
      nav({ to: "/dojo/app/evaluations", search: { aba: search.aba, aluno: search.aluno }, replace: true });
    }
  }, [search.nova]); // eslint-disable-line react-hooks/exhaustive-deps

  const sessions = useQuery({ queryKey: ["eval-sessions"], queryFn: () => listFn({ data: {} }) });
  const stats = useQuery({ queryKey: ["eval-stats"], queryFn: () => statsFn() });

  const rows = useMemo(() => {
    const all = (sessions.data ?? []) as any[];
    return all
      .filter((s) => (tab === "concluidas" ? s.status === "done" : s.status !== "done"))
      .filter((s) => tab !== "concluidas" || result === "all" || s.result === result)
      .filter((s) => !q || fold(`${s.student?.full_name ?? ""} ${s.template_title ?? ""}`).includes(fold(q)))
      .sort((a, b) => {
        if (tab === "concluidas") return String(b.finished_at ?? "").localeCompare(String(a.finished_at ?? ""));
        // A aplicar: em andamento primeiro, depois agendadas pela data, depois rascunhos
        const rank = (s: any) => (s.status === "in_progress" ? 0 : s.status === "scheduled" ? 1 : 2);
        return rank(a) - rank(b) || String(a.scheduled_at ?? a.created_at).localeCompare(String(b.scheduled_at ?? b.created_at));
      });
  }, [sessions.data, tab, q, result]);

  const counts = useMemo(() => {
    const all = (sessions.data ?? []) as any[];
    return { open: all.filter((s) => s.status !== "done").length, done: all.filter((s) => s.status === "done").length };
  }, [sessions.data]);

  async function remove(s: any) {
    if (!confirm(`Excluir a avaliação de ${s.student?.full_name ?? "aluno"}? As notas dela serão perdidas.`)) return;
    try {
      await delFn({ data: { id: s.id } });
      qc.invalidateQueries({ queryKey: ["eval-sessions"] });
      qc.invalidateQueries({ queryKey: ["eval-stats"] });
      toast.success("Avaliação excluída");
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  const st = stats.data;
  const kpis = [
    { label: "A aplicar", value: st?.to_apply, icon: ListChecks, hint: st?.scheduled_today ? `${st.scheduled_today} agendada(s) até hoje` : "rascunhos, agendadas e em andamento" },
    { label: "Concluídas (30 dias)", value: st?.done_30d, icon: CheckCircle2, hint: `${st?.total_done ?? 0} no total` },
    { label: "Aprovação", value: st?.approval_rate == null ? "—" : `${st.approval_rate}%`, icon: TrendingUp, hint: "das concluídas" },
    { label: "Média de nota", value: st ? `${st.avg_percentage}%` : undefined, icon: Percent, hint: "das concluídas" },
  ];

  return (
    <div className="space-y-5">
      <NewEvaluationDialog open={dialog} onOpenChange={setDialog} presetStudentId={search.aluno} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="rounded-2xl border bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-neutral-500">{k.label}</span>
                <Icon className="h-4 w-4 text-red-600" />
              </div>
              <div className="mt-2 text-2xl font-black tracking-tight text-neutral-900">{stats.isLoading ? "…" : k.value ?? 0}</div>
              <div className="mt-0.5 truncate text-[11px] text-neutral-400">{k.hint}</div>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="flex rounded-xl bg-neutral-100 p-1 text-sm font-semibold">
            {([["aplicar", "A aplicar", counts.open], ["concluidas", "Concluídas", counts.done]] as const).map(([k, label, n]) => (
              <button key={k} type="button" onClick={() => nav({ to: "/dojo/app/evaluations", search: { aba: k === "aplicar" ? undefined : k }, replace: true })}
                className={cn("flex items-center gap-2 rounded-lg px-3 py-1.5 transition", tab === k ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500 hover:text-neutral-800")}>
                {label}
                <span className={cn("rounded-full px-1.5 text-[11px]", tab === k ? "bg-red-600 text-white" : "bg-neutral-200 text-neutral-600")}>{n}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-1 flex-col gap-2 sm:max-w-xl sm:flex-row sm:justify-end">
            <div className="relative sm:w-64">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <Input className="h-10 pl-9" placeholder="Buscar aluno ou modelo…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {tab === "concluidas" && (
              <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={result} onChange={(e) => setResult(e.target.value)}>
                <option value="all">Todos os resultados</option>
                <option value="approved">Aprovados</option>
                <option value="conditional">Com ressalvas</option>
                <option value="review">Em revisão</option>
                <option value="failed">Reprovados</option>
              </select>
            )}
            <Button className="h-10 bg-red-600 font-semibold hover:bg-red-700" onClick={() => setDialog(true)}>
              <Plus className="mr-1.5 h-4 w-4" /> Nova avaliação
            </Button>
          </div>
        </div>

        {sessions.isLoading ? (
          <div className="py-16 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-neutral-400" /></div>
        ) : sessions.isError ? (
          <div className="py-16 text-center text-sm text-red-600">Não foi possível carregar as avaliações: {(sessions.error as Error).message}</div>
        ) : rows.length === 0 ? (
          <EmptyState tab={tab} hasAny={(sessions.data ?? []).length > 0 || !!q} onNew={() => setDialog(true)} />
        ) : (
          <ul className="divide-y">
            {rows.map((s) => {
              const progress = s.criteria_count ? Math.round((s.answered / s.criteria_count) * 100) : 0;
              const done = s.status === "done";
              return (
                <li key={s.id} className="flex flex-col gap-3 p-3 transition hover:bg-neutral-50/70 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
                  <Link to="/dojo/app/evaluations/sessions/$id" params={{ id: s.id }} className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar name={s.student?.full_name} url={s.student?.photo_url} />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-neutral-900">{s.student?.full_name ?? "Aluno removido"}</div>
                      <div className="truncate text-xs text-neutral-500">
                        {s.template_title}
                        {s.student?.belt?.name ? ` · ${s.student.belt.name}` : ""}
                      </div>
                    </div>
                  </Link>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <div className="text-right text-xs text-neutral-500 sm:w-40">
                      {done ? (
                        <>Concluída em {fmtDate(s.finished_at)}</>
                      ) : s.status === "scheduled" ? (
                        <span className="inline-flex items-center gap-1 font-medium text-sky-700"><CalendarClock className="h-3.5 w-3.5" /> {fmtDate(s.scheduled_at, true)}</span>
                      ) : (
                        <div className="flex items-center justify-end gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-neutral-100"><div className="h-full rounded-full bg-amber-500" style={{ width: `${progress}%` }} /></div>
                          <span className="tabular-nums">{s.answered}/{s.criteria_count}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 sm:w-56 sm:justify-end">
                      {done ? (
                        <>
                          <span className="text-sm font-black tabular-nums text-neutral-900">{Math.round(Number(s.percentage ?? 0))}%</span>
                          <ResultChip result={s.result} />
                        </>
                      ) : (
                        <StatusChip status={s.status} />
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button asChild size="sm" variant={done ? "outline" : "default"} className={cn("h-9", !done && "bg-neutral-900 hover:bg-neutral-800")}>
                        <Link to="/dojo/app/evaluations/sessions/$id" params={{ id: s.id }}>
                          {done ? "Ver" : s.status === "in_progress" ? "Continuar" : <><Play className="mr-1 h-3.5 w-3.5" /> Aplicar</>}
                        </Link>
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Mais ações"><MoreHorizontal className="h-4 w-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {s.student?.id && (
                            <DropdownMenuItem asChild>
                              <Link to="/dojo/app/students/$id" params={{ id: s.student.id }}>Ficha do aluno</Link>
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => remove(s)}>
                            <Trash2 className="mr-2 h-4 w-4" /> Excluir
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {st && st.monthly.some((m) => m.count > 0) && <MonthlyBars monthly={st.monthly} />}
    </div>
  );
}

function EmptyState({ tab, hasAny, onNew }: { tab: string; hasAny: boolean; onNew: () => void }) {
  if (hasAny) {
    return <div className="py-14 text-center text-sm text-neutral-500">{tab === "concluidas" ? "Nenhuma avaliação concluída com esses filtros." : "Nada a aplicar com esses filtros."}</div>;
  }
  return (
    <div className="mx-auto max-w-md px-4 py-14 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-red-50 text-red-600"><ClipboardList className="h-6 w-6" /></div>
      <h3 className="mt-3 font-bold text-neutral-900">Comece sua primeira avaliação</h3>
      <ol className="mx-auto mt-3 max-w-xs space-y-1.5 text-left text-sm text-neutral-600">
        <li>1. Tenha um modelo — crie em <Link to="/dojo/app/evaluations/templates" className="font-semibold text-red-600 hover:underline">Modelos</Link> ou use um pronto da biblioteca AMT.</li>
        <li>2. Clique em <b>Nova avaliação</b>, escolha o modelo e os alunos.</li>
        <li>3. Dê as notas: o resultado é calculado na hora.</li>
      </ol>
      <div className="mt-5 flex justify-center gap-2">
        <Button variant="outline" asChild><Link to="/dojo/app/evaluations/templates"><FileText className="mr-1.5 h-4 w-4" /> Ver modelos</Link></Button>
        <Button className="bg-red-600 hover:bg-red-700" onClick={onNew}><Plus className="mr-1.5 h-4 w-4" /> Nova avaliação</Button>
      </div>
    </div>
  );
}

function MonthlyBars({ monthly }: { monthly: Array<{ month: string; count: number }> }) {
  const max = Math.max(1, ...monthly.map((m) => m.count));
  const label = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
  return (
    <div className="rounded-2xl border bg-white p-4 shadow-sm">
      <div className="mb-3 text-sm font-semibold text-neutral-900">Avaliações concluídas por mês</div>
      <div className="flex h-32 items-end gap-3">
        {monthly.map((m) => (
          <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-[11px] font-semibold tabular-nums text-neutral-600">{m.count || ""}</span>
            <div className="w-full rounded-t-md bg-gradient-to-t from-red-600 to-amber-500" style={{ height: `${(m.count / max) * 88}px`, minHeight: m.count ? 4 : 0 }} />
            <span className="text-[11px] capitalize text-neutral-500">{label(m.month)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
