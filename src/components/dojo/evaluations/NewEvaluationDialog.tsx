import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, ClipboardList, Loader2, Search, Users, CalendarClock, Play } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createEvalSessions, listEvalTemplates } from "@/lib/dojo/evaluations.functions";
import { listDojoStudents } from "@/lib/dojo/dojo.functions";
import { METHOD_INFO, criteriaCount, isMethod, normalizeStructure, type EvalMethod } from "@/lib/dojo/evaluation-scoring";
import { Avatar, Hint } from "./EvalUi";
import { cn } from "@/lib/utils";

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function NewEvaluationDialog({
  open, onOpenChange, presetStudentId,
}: { open: boolean; onOpenChange: (v: boolean) => void; presetStudentId?: string }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const tplFn = useServerFn(listEvalTemplates);
  const studFn = useServerFn(listDojoStudents);
  const createFn = useServerFn(createEvalSessions);
  const templates = useQuery({ queryKey: ["eval-templates"], queryFn: () => tplFn(), enabled: open });
  const students = useQuery({ queryKey: ["dojo-students"], queryFn: () => studFn(), enabled: open, staleTime: 60_000 });

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [tplId, setTplId] = useState<string>("");
  const [picked, setPicked] = useState<Set<string>>(new Set(presetStudentId ? [presetStudentId] : []));
  const [qT, setQT] = useState("");
  const [qS, setQS] = useState("");
  const [onlyMatch, setOnlyMatch] = useState(true);
  const [when, setWhen] = useState<"now" | "later">("now");
  const [date, setDate] = useState("");
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setStep(1); setTplId(""); setPicked(new Set(presetStudentId ? [presetStudentId] : [])); setQT(""); setQS("");
    setWhen("now"); setDate(""); setOnlyMatch(true);
  };
  const close = (v: boolean) => { onOpenChange(v); if (!v) setTimeout(reset, 200); };

  const usable = useMemo(() => ((templates.data ?? []) as any[]).filter((t) => t.active !== false), [templates.data]);
  const tplList = useMemo(() => usable.filter((t) => !qT || fold(`${t.title} ${t.modality ?? ""}`).includes(fold(qT))), [usable, qT]);
  const tpl = usable.find((t) => t.id === tplId) ?? null;

  const stuList = useMemo(() => {
    const all = ((students.data ?? []) as any[]).filter((s) => s.status !== "frozen");
    const mod = tpl?.modality ? fold(tpl.modality) : null;
    const beltName = tpl?.belt?.name ? fold(tpl.belt.name) : null;
    const scored = all.map((s) => {
      // Faixa principal + a faixa atual em cada modalidade (current_belts: { modality, belt })
      const belts: any[] = [
        s.belt,
        ...((s.current_belts ?? []) as any[]).map((e) => ({ ...(e.belt ?? {}), modality: e.belt?.modality ?? e.modality })),
      ].filter(Boolean);
      const sameMod = !mod || belts.some((b) => b?.modality && fold(String(b.modality)) === mod);
      const sameBelt = !!beltName && belts.some((b) => b?.name && fold(String(b.name)) === beltName);
      return { s, sameMod, sameBelt };
    });
    return scored
      .filter(({ s, sameMod }) => (!onlyMatch || sameMod || picked.has(s.id)) && (!qS || fold(s.full_name ?? "").includes(fold(qS))))
      .sort((a, b) => Number(b.sameBelt) - Number(a.sameBelt) || String(a.s.full_name).localeCompare(String(b.s.full_name)));
  }, [students.data, tpl, qS, onlyMatch, picked]);

  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });

  async function create() {
    if (!tpl || picked.size === 0) return;
    if (when === "later" && !date) return toast.error("Escolha a data e a hora da avaliação.");
    setSaving(true);
    try {
      const res = await createFn({ data: { template_id: tpl.id, student_ids: [...picked], scheduled_at: when === "later" ? new Date(date).toISOString() : null } });
      qc.invalidateQueries({ queryKey: ["eval-sessions"] });
      qc.invalidateQueries({ queryKey: ["eval-stats"] });
      close(false);
      if (res.ids.length === 1 && when === "now") {
        nav({ to: "/dojo/app/evaluations/sessions/$id", params: { id: res.ids[0] } });
      } else {
        toast.success(res.ids.length === 1 ? "Avaliação criada" : `${res.ids.length} avaliações criadas`, {
          description: when === "later" ? "Os alunos foram avisados no app." : "Elas estão em “A aplicar”.",
        });
      }
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="flex max-h-[92dvh] w-[calc(100vw-1rem)] max-w-xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-5 pb-4 pt-5">
          <DialogTitle className="text-lg font-bold">Nova avaliação</DialogTitle>
          <DialogDescription className="sr-only">Escolha o modelo, os alunos e quando aplicar.</DialogDescription>
          <ol className="mt-3 grid grid-cols-3 gap-2 text-[11px] font-semibold">
            {["Modelo", "Alunos", "Quando"].map((label, i) => {
              const n = (i + 1) as 1 | 2 | 3;
              return (
                <li key={label} className={cn("flex items-center gap-1.5 rounded-lg px-2 py-1.5", step === n ? "bg-red-600 text-white" : step > n ? "bg-red-50 text-red-700" : "bg-neutral-100 text-neutral-500")}>
                  <span className="grid h-4 w-4 place-items-center rounded-full bg-white/25 text-[10px]">{step > n ? <Check className="h-3 w-3" /> : n}</span>
                  {label}
                </li>
              );
            })}
          </ol>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {step === 1 && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <Input className="pl-9" placeholder="Buscar modelo…" value={qT} onChange={(e) => setQT(e.target.value)} autoFocus />
              </div>
              {templates.isLoading ? (
                <div className="py-10 text-center text-sm text-neutral-500"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></div>
              ) : usable.length === 0 ? (
                <Hint tone="warn">Você ainda não tem modelos ativos. Crie um em <b>Modelos</b> (ou use um pronto da biblioteca da AMT).</Hint>
              ) : (
                <div className="space-y-2">
                  {tplList.map((t) => {
                    const st = normalizeStructure(t.structure);
                    const n = criteriaCount(st);
                    const sel = t.id === tplId;
                    return (
                      <button key={t.id} type="button" disabled={n === 0} onClick={() => setTplId(t.id)}
                        className={cn("flex w-full items-start gap-3 rounded-xl border p-3 text-left transition",
                          sel ? "border-red-500 bg-red-50/60 ring-2 ring-red-500/20" : "border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50",
                          n === 0 && "cursor-not-allowed opacity-50")}>
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-neutral-900 text-white"><ClipboardList className="h-4 w-4" /></div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold text-neutral-900">{t.title}</div>
                          <div className="mt-0.5 text-xs text-neutral-500">
                            {[t.modality, t.belt?.name && t.end_belt?.name ? `${t.belt.name} → ${t.end_belt.name}` : t.belt?.name, isMethod(t.method) ? METHOD_INFO[t.method as EvalMethod].label : null]
                              .filter(Boolean).join(" · ")}
                          </div>
                          <div className="mt-1 text-[11px] text-neutral-400">{n === 0 ? "Sem critérios — complete o modelo antes de usar" : `${n} critério${n === 1 ? "" : "s"} · ${t.total_score ?? 0} pts${t.passing_score != null ? ` · mínimo ${t.passing_score}` : ""}`}</div>
                        </div>
                        {sel && <Check className="h-5 w-5 shrink-0 text-red-600" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <Input className="pl-9" placeholder="Buscar aluno…" value={qS} onChange={(e) => setQS(e.target.value)} autoFocus />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                {tpl?.modality ? (
                  <label className="flex cursor-pointer items-center gap-2 text-neutral-600">
                    <input type="checkbox" checked={onlyMatch} onChange={(e) => setOnlyMatch(e.target.checked)} className="accent-red-600" />
                    Só alunos de {tpl.modality}
                  </label>
                ) : <span />}
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-neutral-700">{picked.size} selecionado{picked.size === 1 ? "" : "s"}</span>
                  <button type="button" className="font-semibold text-red-600 hover:underline" onClick={() => setPicked(new Set([...picked, ...stuList.map((x) => x.s.id)]))}>Marcar todos</button>
                  {picked.size > 0 && <button type="button" className="text-neutral-500 hover:underline" onClick={() => setPicked(new Set())}>Limpar</button>}
                </div>
              </div>
              {tpl?.belt?.name && <Hint>Alunos na faixa <b>{tpl.belt.name}</b> aparecem primeiro.</Hint>}
              <div className="divide-y rounded-xl border">
                {students.isLoading ? (
                  <div className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-neutral-400" /></div>
                ) : stuList.length === 0 ? (
                  <div className="py-8 text-center text-sm text-neutral-500">Nenhum aluno encontrado.</div>
                ) : (
                  stuList.map(({ s, sameBelt }) => {
                    const on = picked.has(s.id);
                    return (
                      <button key={s.id} type="button" onClick={() => toggle(s.id)} className={cn("flex w-full items-center gap-3 px-3 py-2.5 text-left transition", on ? "bg-red-50/70" : "hover:bg-neutral-50")}>
                        <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-md border", on ? "border-red-600 bg-red-600 text-white" : "border-neutral-300 bg-white")}>
                          {on && <Check className="h-3.5 w-3.5" />}
                        </span>
                        <Avatar name={s.full_name} url={s.photo_url} size={32} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-neutral-900">{s.full_name}</div>
                          <div className="truncate text-xs text-neutral-500">{s.belt?.name ?? "Sem faixa"}{s.belt?.modality ? ` · ${s.belt.modality}` : ""}</div>
                        </div>
                        {sameBelt && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">Faixa do modelo</span>}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {step === 3 && tpl && (
            <div className="space-y-4">
              <div className="rounded-xl bg-neutral-50 p-3 text-sm ring-1 ring-neutral-200">
                <div className="font-semibold text-neutral-900">{tpl.title}</div>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs text-neutral-500"><Users className="h-3.5 w-3.5" /> {picked.size} aluno{picked.size === 1 ? "" : "s"}</div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {([["now", Play, "Aplicar agora", picked.size === 1 ? "Abre a avaliação para dar as notas." : "Fica em “A aplicar” para você abrir uma a uma."],
                   ["later", CalendarClock, "Agendar", "O aluno recebe o aviso com a data no app."]] as const).map(([k, Icon, t, d]) => (
                  <button key={k} type="button" onClick={() => setWhen(k)}
                    className={cn("rounded-xl border p-3 text-left transition", when === k ? "border-red-500 bg-red-50/60 ring-2 ring-red-500/20" : "border-neutral-200 hover:bg-neutral-50")}>
                    <Icon className={cn("h-5 w-5", when === k ? "text-red-600" : "text-neutral-500")} />
                    <div className="mt-2 font-semibold text-neutral-900">{t}</div>
                    <div className="text-xs text-neutral-500">{d}</div>
                  </button>
                ))}
              </div>
              {when === "later" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-neutral-700">Data e hora</label>
                  <Input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t bg-white px-5 py-3">
          {step > 1 ? (
            <Button variant="ghost" onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}><ArrowLeft className="mr-1 h-4 w-4" /> Voltar</Button>
          ) : <Button variant="ghost" onClick={() => close(false)}>Cancelar</Button>}
          {step < 3 ? (
            <Button className="bg-red-600 hover:bg-red-700" disabled={(step === 1 && !tpl) || (step === 2 && picked.size === 0)} onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3)}>
              Continuar <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          ) : (
            <Button className="bg-red-600 hover:bg-red-700" disabled={saving} onClick={create}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {when === "later" ? "Agendar" : picked.size === 1 ? "Criar e aplicar" : `Criar ${picked.size} avaliações`}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
