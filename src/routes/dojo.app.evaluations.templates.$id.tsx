import { createFileRoute, Link, useBlocker } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ChevronDown, ChevronUp, Copy, Library, Loader2, Plus, Save, Trash2 } from "lucide-react";
import {
  getEvalTemplate, saveEvalTemplate, listEvalCategories, listEvalTechniques, saveEvalCategory, saveEvalTechnique,
} from "@/lib/dojo/evaluations.functions";
import { listDojoBelts } from "@/lib/dojo/dojo.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  METHOD_INFO, methodOptions, normalizeStructure, totalPoints, criteriaCount,
  type Category, type Criterion, type EvalMethod, type Structure,
} from "@/lib/dojo/evaluation-scoring";
import { Hint } from "@/components/dojo/evaluations/EvalUi";
import { cn } from "@/lib/utils";

const tplOpts = (id: string) => queryOptions({ queryKey: ["eval-template", id], queryFn: () => getEvalTemplate({ data: { id } }), staleTime: 0 });
const beltsOpts = () => queryOptions({ queryKey: ["dojo-belts"], queryFn: () => listDojoBelts(), staleTime: 5 * 60_000 });
const catsOpts = () => queryOptions({ queryKey: ["eval-categories"], queryFn: () => listEvalCategories(), staleTime: 60_000 });
const techsOpts = () => queryOptions({ queryKey: ["eval-techniques"], queryFn: () => listEvalTechniques(), staleTime: 60_000 });

export const Route = createFileRoute("/dojo/app/evaluations/templates/$id")({
  loader: ({ context, params }) => {
    context.queryClient.prefetchQuery(beltsOpts());
    context.queryClient.prefetchQuery(catsOpts());
    context.queryClient.prefetchQuery(techsOpts());
    return context.queryClient.ensureQueryData(tplOpts(params.id));
  },
  component: TemplateEditor,
  errorComponent: ({ error }) => (
    <div className="mx-auto max-w-md py-20 text-center text-sm text-red-600">
      Não foi possível abrir o modelo: {error instanceof Error ? error.message : String(error)}
      <div className="mt-4"><Link to="/dojo/app/evaluations/templates" className="font-semibold text-neutral-700 underline">Voltar para Modelos</Link></div>
    </div>
  ),
});

const uid = () => Math.random().toString(36).slice(2, 10);
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

type Form = {
  title: string; description: string; modality: string; category: string;
  belt_id: string; end_belt_id: string; degree: number;
  min_training_months: number | ""; min_attendance: number | ""; observations: string;
  method: EvalMethod; passing_score: number | ""; active: boolean; auto_graduate: boolean;
  structure: Structure;
};

function TemplateEditor() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const saveFn = useServerFn(saveEvalTemplate);
  const saveCatFn = useServerFn(saveEvalCategory);
  const saveTechFn = useServerFn(saveEvalTechnique);
  const { data: tpl } = useSuspenseQuery(tplOpts(id));
  const { data: belts } = useSuspenseQuery(beltsOpts());
  const { data: libCats } = useSuspenseQuery(catsOpts());
  const { data: libTechs } = useSuspenseQuery(techsOpts());

  const initial = useMemo<Form>(() => ({
    title: tpl.title ?? "",
    description: tpl.description ?? "",
    modality: tpl.modality ?? "",
    category: tpl.category ?? "",
    belt_id: tpl.belt_id ?? "",
    end_belt_id: tpl.end_belt_id ?? "",
    degree: tpl.degree ?? 0,
    min_training_months: tpl.min_training_months ?? "",
    min_attendance: tpl.min_attendance ?? "",
    observations: tpl.observations ?? "",
    method: (tpl.method as EvalMethod) ?? "numeric",
    passing_score: tpl.passing_score ?? "",
    active: tpl.active ?? true,
    auto_graduate: tpl.auto_graduate ?? false,
    structure: normalizeStructure(tpl.structure),
  }), [tpl]);

  const [form, setForm] = useState<Form>(initial);
  const [saving, setSaving] = useState(false);
  const savedJson = useRef(JSON.stringify(initial));
  const dirty = JSON.stringify(form) !== savedJson.current;

  useBlocker({
    shouldBlockFn: () => dirty && !window.confirm("Há alterações não salvas neste modelo. Sair mesmo assim?"),
    enableBeforeUnload: () => dirty,
  });

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  // Atualizações sempre sobre o estado mais recente (antes, gravações assíncronas na biblioteca sobrescreviam o que
  // tinha acabado de ser digitado).
  const setCats = (fn: (cats: Category[]) => Category[]) =>
    setForm((f) => ({ ...f, structure: { categories: fn(f.structure.categories) } }));
  const updCat = (cid: string, patch: Partial<Category>) => setCats((cs) => cs.map((c) => (c.id === cid ? { ...c, ...patch } : c)));
  const updCr = (cid: string, crid: string, patch: Partial<Criterion>) =>
    setCats((cs) => cs.map((c) => (c.id === cid ? { ...c, criteria: c.criteria.map((r) => (r.id === crid ? { ...r, ...patch } : r)) } : c)));

  const beltList: any[] = belts ?? [];
  const modalities = Array.from(new Set(beltList.map((b) => String(b.modality ?? "").trim()).filter(Boolean))).sort();
  const modBelts = form.modality ? beltList.filter((b) => (b.modality ?? "") === form.modality) : beltList;
  const endBelt = beltList.find((b) => b.id === form.end_belt_id);
  const total = totalPoints(form.structure);
  const nCrit = criteriaCount(form.structure);
  const passingPct = form.passing_score !== "" && total > 0 ? Math.round((Number(form.passing_score) / total) * 100) : null;
  const cats = form.structure.categories;
  const lc: any[] = libCats ?? [];
  const lt: any[] = libTechs ?? [];

  const problems: string[] = [];
  if (!form.title.trim()) problems.push("Dê um nome ao modelo.");
  if (nCrit === 0) problems.push("Adicione pelo menos um critério.");
  if (form.passing_score !== "" && Number(form.passing_score) > total) problems.push(`A nota mínima (${form.passing_score}) passa do total (${total} pts).`);
  if (form.auto_graduate && !form.end_belt_id) problems.push("Para graduar ao aprovar, escolha a faixa de destino.");
  for (const c of cats) for (const r of c.criteria) {
    if (!r.name.trim()) problems.push(`Há um critério sem nome em “${c.name}”.`);
    if (r.max_score <= r.min_score) problems.push(`“${r.name || "critério"}”: os pontos precisam ser maiores que a nota mínima dele.`);
  }

  async function save() {
    if (problems.length) return toast.error(problems[0]);
    setSaving(true);
    try {
      const row: any = await saveFn({
        data: {
          id,
          title: form.title.trim(),
          description: form.description || null,
          modality: form.modality || null,
          category: form.category || null,
          belt_id: form.belt_id || null,
          end_belt_id: form.end_belt_id || null,
          degree: Number(form.degree) || 0,
          min_training_months: form.min_training_months === "" ? null : Number(form.min_training_months),
          min_attendance: form.min_attendance === "" ? null : Number(form.min_attendance),
          observations: form.observations || null,
          method: form.method,
          passing_score: form.passing_score === "" ? null : Number(form.passing_score),
          active: form.active,
          auto_graduate: form.auto_graduate,
          structure: form.structure,
        },
      });
      savedJson.current = JSON.stringify(form);
      qc.setQueryData(["eval-template", id], { ...tpl, ...row });
      qc.invalidateQueries({ queryKey: ["eval-templates"] });
      toast.success("Modelo salvo", { description: (tpl as any).sessions_count ? "As avaliações já criadas continuam com a versão anterior." : undefined });
      setForm((f) => ({ ...f })); // re-render para atualizar o estado "salvo"
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  // Biblioteca: ao terminar de digitar o nome, a categoria/técnica nova é guardada em Técnicas (para reaproveitar).
  async function libCategory(cid: string) {
    const c = form.structure.categories.find((x) => x.id === cid);
    const name = c?.name.trim() ?? "";
    if (!c || !name || c.library_id || fold(name) === "nova categoria") return;
    const ex = lc.find((x) => fold(x.name ?? "") === fold(name));
    if (ex) return updCat(cid, { library_id: ex.id });
    try {
      const r = await saveCatFn({ data: { name } });
      updCat(cid, { library_id: r.id });
      qc.invalidateQueries({ queryKey: ["eval-categories"] });
    } catch { /* não bloqueia o editor */ }
  }
  async function libTechnique(cid: string, crid: string) {
    const c = form.structure.categories.find((x) => x.id === cid);
    const r = c?.criteria.find((x) => x.id === crid);
    const name = r?.name.trim() ?? "";
    if (!c || !r || !name || r.library_id || fold(name) === "novo critério") return;
    const catLib = c.library_id ?? lc.find((x) => fold(x.name ?? "") === fold(c.name))?.id ?? null;
    const ex = lt.find((x) => fold(x.name ?? "") === fold(name) && (!catLib || x.category_id === catLib));
    if (ex) return updCr(cid, crid, { library_id: ex.id, techniques: [ex.id] });
    try {
      const res = await saveTechFn({ data: { name, category_id: catLib, default_score: r.max_score, required: r.required } });
      updCr(cid, crid, { library_id: res.id, techniques: [res.id] });
      qc.invalidateQueries({ queryKey: ["eval-techniques"] });
    } catch { /* idem */ }
  }

  const addCategory = () => setCats((cs) => [...cs, { id: uid(), name: "Nova categoria", weight: 1, criteria: [newCriterion()] }]);
  const addFromLibrary = (libId: string) => {
    const c = lc.find((x) => x.id === libId);
    if (!c) return;
    const techs = lt.filter((t) => t.category_id === libId && !t.archived);
    setCats((cs) => [...cs, {
      id: uid(), name: c.name, weight: 1, library_id: c.id,
      criteria: techs.length ? techs.map((t) => ({ ...newCriterion(), name: t.name, description: t.description ?? null, max_score: Number(t.default_score ?? 10), required: !!t.required, techniques: [t.id], library_id: t.id })) : [newCriterion()],
    }]);
  };
  const move = (cid: string, dir: -1 | 1) => setCats((cs) => {
    const i = cs.findIndex((c) => c.id === cid); const j = i + dir;
    if (i < 0 || j < 0 || j >= cs.length) return cs;
    const n = [...cs]; [n[i], n[j]] = [n[j], n[i]]; return n;
  });

  return (
    <div className="pb-24">
      <div className="sticky top-14 z-20 -mx-3 flex items-center gap-3 border-b bg-white/95 px-3 py-3 backdrop-blur sm:-mx-4 sm:px-4 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8">
        <Button asChild variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Voltar"><Link to="/dojo/app/evaluations/templates"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold text-neutral-900">{form.title || "Modelo sem nome"}</div>
          <div className="truncate text-xs text-neutral-500">{nCrit} critério(s) · {total} pts{passingPct != null ? ` · mínimo ${passingPct}%` : ""}{tpl.version ? ` · versão ${tpl.version}` : ""}</div>
        </div>
        {dirty && <span className="hidden text-xs font-medium text-amber-700 sm:inline">Alterações não salvas</span>}
        <Button className="h-10 bg-red-600 font-semibold hover:bg-red-700" disabled={saving || !dirty} onClick={save}>
          {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />} Salvar
        </Button>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          {(tpl as any).sessions_count > 0 && (
            <Hint>Este modelo já foi usado em {(tpl as any).sessions_count} avaliação(ões). Mudanças valem para as próximas; as já criadas guardam a versão delas.</Hint>
          )}

          <Section title="1. Sobre o modelo">
            <Field label="Nome do modelo">
              <Input value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Ex.: Exame faixa azul — Jiu-Jitsu adulto" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Modalidade">
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.modality}
                  onChange={(e) => {
                    const m = e.target.value;
                    const ok = (bid: string) => !bid || beltList.some((b) => b.id === bid && (!m || (b.modality ?? "") === m));
                    setForm((f) => ({ ...f, modality: m, belt_id: ok(f.belt_id) ? f.belt_id : "", end_belt_id: ok(f.end_belt_id) ? f.end_belt_id : "" }));
                  }}>
                  <option value="">Qualquer modalidade</option>
                  {modalities.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </Field>
              <Field label="Público (opcional)">
                <Input value={form.category} onChange={(e) => set("category", e.target.value)} placeholder="Ex.: adulto, kids" />
              </Field>
              <Field label="Faixa de quem faz a avaliação">
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.belt_id} onChange={(e) => set("belt_id", e.target.value)}>
                  <option value="">Qualquer faixa</option>
                  {modBelts.map((b) => <option key={b.id} value={b.id}>{b.name}{!form.modality && b.modality ? ` (${b.modality})` : ""}</option>)}
                </select>
              </Field>
              <Field label="Faixa de destino (se aprovado)">
                <div className="flex gap-2">
                  <select className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm" value={form.end_belt_id} onChange={(e) => set("end_belt_id", e.target.value)}>
                    <option value="">Nenhuma (só avaliação)</option>
                    {modBelts.map((b) => <option key={b.id} value={b.id}>{b.name}{!form.modality && b.modality ? ` (${b.modality})` : ""}</option>)}
                  </select>
                  <select className="h-10 w-24 rounded-md border border-input bg-background px-2 text-sm" value={form.degree} onChange={(e) => set("degree", Number(e.target.value))} disabled={!form.end_belt_id} title="Grau">
                    {Array.from({ length: Math.max(1, (endBelt?.max_degrees ?? 4) + 1) }, (_, i) => <option key={i} value={i}>{i === 0 ? "Sem grau" : `${i}º grau`}</option>)}
                  </select>
                </div>
              </Field>
            </div>
            <Field label="Como o professor dá a nota">
              <div className="grid gap-2 sm:grid-cols-3">
                {(Object.keys(METHOD_INFO) as EvalMethod[]).map((m) => (
                  <button key={m} type="button" onClick={() => set("method", m)}
                    className={cn("rounded-xl border p-3 text-left transition", form.method === m ? "border-red-500 bg-red-50/60 ring-2 ring-red-500/20" : "border-neutral-200 hover:bg-neutral-50")}>
                    <div className="text-sm font-semibold text-neutral-900">{METHOD_INFO[m].label}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {(methodOptions(m) ?? [{ short: "0–10", label: "" }]).map((o) => (
                        <span key={o.short} className="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-600">{o.short}</span>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-neutral-500">{METHOD_INFO[form.method].help}</p>
            </Field>
            <Field label="Descrição (opcional)">
              <Textarea rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Para que serve esta avaliação" />
            </Field>
          </Section>

          <Section title="2. O que será avaliado"
            action={
              <div className="flex flex-wrap gap-2">
                {lc.filter((c) => !c.archived).length > 0 && (
                  <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value="" onChange={(e) => { if (e.target.value) addFromLibrary(e.target.value); }}>
                    <option value="">+ Categoria de Técnicas…</option>
                    {lc.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                )}
                <Button size="sm" variant="outline" onClick={addCategory}><Plus className="mr-1 h-3.5 w-3.5" /> Categoria</Button>
              </div>
            }>
            <p className="-mt-1 text-xs text-neutral-500">Agrupe em categorias (ex.: Quedas, Passagens, Teoria). Peso maior = conta mais na nota final.</p>
            {cats.length === 0 && (
              <div className="rounded-xl border-2 border-dashed p-6 text-center text-sm text-neutral-500">
                Nenhuma categoria ainda. <button type="button" className="font-semibold text-red-600 hover:underline" onClick={addCategory}>Adicionar a primeira</button>
              </div>
            )}
            {cats.map((cat, ci) => (
              <div key={cat.id} className="rounded-xl border bg-neutral-50/60">
                <div className="flex flex-wrap items-center gap-2 border-b p-3">
                  <Input className="h-9 min-w-0 flex-1 bg-white font-semibold" value={cat.name} onChange={(e) => updCat(cat.id, { name: e.target.value })} onBlur={() => void libCategory(cat.id)} placeholder="Nome da categoria" />
                  <label className="flex items-center gap-1 text-xs text-neutral-500">Peso
                    <Input className="h-9 w-16 bg-white" type="number" min={0} step="0.5" value={cat.weight} onChange={(e) => updCat(cat.id, { weight: Number(e.target.value) })} />
                  </label>
                  <div className="flex">
                    <Button size="icon" variant="ghost" className="h-9 w-9" disabled={ci === 0} onClick={() => move(cat.id, -1)} aria-label="Subir"><ChevronUp className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="h-9 w-9" disabled={ci === cats.length - 1} onClick={() => move(cat.id, 1)} aria-label="Descer"><ChevronDown className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="h-9 w-9 text-red-600" aria-label="Remover categoria"
                      onClick={() => { if (!cat.criteria.length || confirm(`Remover “${cat.name}” e seus ${cat.criteria.length} critério(s)?`)) setCats((cs) => cs.filter((c) => c.id !== cat.id)); }}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <div className="space-y-2 p-3">
                  {cat.criteria.map((cr) => (
                    <CriterionEditor key={cr.id} cr={cr} onChange={(p) => updCr(cat.id, cr.id, p)} onBlurName={() => void libTechnique(cat.id, cr.id)}
                      onRemove={() => setCats((cs) => cs.map((c) => (c.id === cat.id ? { ...c, criteria: c.criteria.filter((r) => r.id !== cr.id) } : c)))}
                      onDuplicate={() => setCats((cs) => cs.map((c) => (c.id === cat.id ? { ...c, criteria: [...c.criteria, { ...cr, id: uid(), name: `${cr.name} (cópia)`, library_id: null }] } : c)))} />
                  ))}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setCats((cs) => cs.map((c) => (c.id === cat.id ? { ...c, criteria: [...c.criteria, newCriterion()] } : c)))}>
                      <Plus className="mr-1 h-3.5 w-3.5" /> Critério
                    </Button>
                    <TechniquePicker cat={cat} libCats={lc} libTechs={lt}
                      onPick={(t) => setCats((cs) => cs.map((c) => (c.id === cat.id ? { ...c, criteria: [...c.criteria, { ...newCriterion(), name: t.name, description: t.description ?? null, max_score: Number(t.default_score ?? 10), required: !!t.required, techniques: [t.id], library_id: t.id }] } : c)))} />
                  </div>
                </div>
              </div>
            ))}
          </Section>

          <Section title="3. Aprovação e graduação">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nota mínima para aprovar (pontos)">
                <div className="flex items-center gap-2">
                  <Input type="number" min={0} max={total} value={form.passing_score} placeholder="Sem nota mínima"
                    onChange={(e) => set("passing_score", e.target.value === "" ? "" : Number(e.target.value))} />
                  <span className="shrink-0 text-sm text-neutral-500">de {total} {passingPct != null && <b className="text-neutral-800">= {passingPct}%</b>}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {[60, 70, 80].map((p) => (
                    <button key={p} type="button" className="rounded-md border px-2 py-0.5 text-xs text-neutral-600 hover:bg-neutral-50" disabled={!total}
                      onClick={() => set("passing_score", Math.round((total * p) / 100 * 2) / 2)}>{p}%</button>
                  ))}
                </div>
              </Field>
              <div className="space-y-3 pt-1">
                <label className="flex items-start gap-3">
                  <Switch checked={form.auto_graduate} onCheckedChange={(v) => set("auto_graduate", v)} />
                  <span className="text-sm"><b>Graduar ao aprovar</b><br /><span className="text-xs text-neutral-500">Na conclusão, a graduação para a faixa de destino já vem marcada (o professor pode desmarcar).</span></span>
                </label>
                <label className="flex items-start gap-3">
                  <Switch checked={form.active} onCheckedChange={(v) => set("active", v)} />
                  <span className="text-sm"><b>Modelo ativo</b><br /><span className="text-xs text-neutral-500">Inativo não aparece em “Nova avaliação”.</span></span>
                </label>
              </div>
            </div>
            <Hint>
              Com nota mínima, o sistema sugere o resultado: <b>aprovado</b> quando a nota final (com os pesos) atinge o mínimo e nenhum critério <b>eliminatório</b> fica abaixo dele.
              Critérios <b>obrigatórios</b> precisam ter nota para concluir. O professor sempre pode trocar o resultado.
            </Hint>
            <details className="rounded-xl border p-3 text-sm">
              <summary className="cursor-pointer font-semibold text-neutral-700">Requisitos e anotações (opcional)</summary>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <Field label="Tempo mínimo de treino (meses)"><Input type="number" min={0} value={form.min_training_months} onChange={(e) => set("min_training_months", e.target.value === "" ? "" : Number(e.target.value))} /></Field>
                <Field label="Frequência mínima (aulas)"><Input type="number" min={0} value={form.min_attendance} onChange={(e) => set("min_attendance", e.target.value === "" ? "" : Number(e.target.value))} /></Field>
              </div>
              <Field label="Anotações internas" className="mt-3"><Textarea rows={2} value={form.observations} onChange={(e) => set("observations", e.target.value)} /></Field>
            </details>
          </Section>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-36 space-y-3 rounded-2xl border bg-white p-4 shadow-sm">
            <div className="text-sm font-bold">Resumo</div>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <Stat label="Categorias" value={cats.length} />
              <Stat label="Critérios" value={nCrit} />
              <Stat label="Total" value={`${total} pts`} />
              <Stat label="Mínimo" value={passingPct != null ? `${passingPct}%` : "—"} />
            </dl>
            <div className="space-y-1.5">
              {cats.map((c) => {
                const pts = c.criteria.reduce((s, r) => s + r.max_score, 0);
                const wSum = cats.reduce((s, x) => s + (x.criteria.length ? x.weight : 0), 0);
                return (
                  <div key={c.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-neutral-700">{c.name}</span>
                    <span className="shrink-0 tabular-nums text-neutral-500">{pts} pts · {wSum ? Math.round(((c.criteria.length ? c.weight : 0) / wSum) * 100) : 0}% da nota</span>
                  </div>
                );
              })}
            </div>
            {problems.length > 0 && <Hint tone="warn">{problems[0]}</Hint>}
            <Button asChild variant="outline" size="sm" className="w-full"><Link to="/dojo/app/evaluations/techniques"><Library className="mr-1.5 h-3.5 w-3.5" /> Banco de técnicas</Link></Button>
          </div>
        </aside>
      </div>
    </div>
  );
}

function newCriterion(): Criterion {
  return { id: uid(), name: "", description: null, weight: 1, max_score: 10, min_score: 0, required: false, eliminatory: false, techniques: [], library_id: null };
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-neutral-900">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label className="text-xs font-semibold text-neutral-600">{label}</label>
      {children}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-neutral-50 p-2">
      <dt className="text-[11px] text-neutral-500">{label}</dt>
      <dd className="font-bold text-neutral-900">{value}</dd>
    </div>
  );
}

function CriterionEditor({ cr, onChange, onBlurName, onRemove, onDuplicate }: {
  cr: Criterion; onChange: (p: Partial<Criterion>) => void; onBlurName: () => void; onRemove: () => void; onDuplicate: () => void;
}) {
  const [open, setOpen] = useState(!!cr.description || cr.min_score > 0);
  return (
    <div className="rounded-lg border bg-white p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <Input className="h-9 min-w-[10rem] flex-1" value={cr.name} placeholder="O que será avaliado (ex.: Ippon seoi nage)"
          onChange={(e) => onChange({ name: e.target.value })} onBlur={onBlurName} />
        <label className="flex items-center gap-1 text-xs text-neutral-500">Pontos
          <Input className="h-9 w-16" type="number" min={1} value={cr.max_score} onChange={(e) => onChange({ max_score: Number(e.target.value) })} />
        </label>
        <label className="flex items-center gap-1 text-xs text-neutral-500">Peso
          <Input className="h-9 w-14" type="number" min={0} step="0.5" value={cr.weight} onChange={(e) => onChange({ weight: Number(e.target.value) })} />
        </label>
        <div className="flex">
          <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => setOpen((v) => !v)} aria-label="Detalhes"><ChevronDown className={cn("h-4 w-4 transition", open && "rotate-180")} /></Button>
          <Button size="icon" variant="ghost" className="h-9 w-9" onClick={onDuplicate} aria-label="Duplicar critério"><Copy className="h-4 w-4" /></Button>
          <Button size="icon" variant="ghost" className="h-9 w-9 text-red-600" onClick={onRemove} aria-label="Remover critério"><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-4 pl-1 text-xs text-neutral-600">
        <label className="flex cursor-pointer items-center gap-1.5"><input type="checkbox" className="accent-neutral-900" checked={cr.required} onChange={(e) => onChange({ required: e.target.checked })} /> Obrigatório</label>
        <label className="flex cursor-pointer items-center gap-1.5"><input type="checkbox" className="accent-red-600" checked={cr.eliminatory} onChange={(e) => onChange({ eliminatory: e.target.checked })} /> Eliminatório</label>
      </div>
      {open && (
        <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_120px]">
          <Textarea rows={2} className="text-sm" placeholder="Descrição / o que observar (aparece para o professor na aplicação)" value={cr.description ?? ""} onChange={(e) => onChange({ description: e.target.value || null })} />
          <label className="space-y-1 text-xs text-neutral-500">Nota mínima do critério
            <Input className="h-9" type="number" min={0} value={cr.min_score} onChange={(e) => onChange({ min_score: Number(e.target.value) })} />
          </label>
        </div>
      )}
    </div>
  );
}

function TechniquePicker({ cat, libCats, libTechs, onPick }: { cat: Category; libCats: any[]; libTechs: any[]; onPick: (t: any) => void }) {
  const match = libCats.find((c) => fold(c.name ?? "") === fold(cat.name)) ?? libCats.find((c) => c.id === cat.library_id);
  const avail = libTechs.filter((t) => !t.archived && (!match || t.category_id === match.id) && !cat.criteria.some((r) => (r.techniques ?? []).includes(t.id)));
  if (!avail.length) return null;
  return (
    <select className="h-8 rounded-md border border-input bg-background px-2 text-xs" value="" onChange={(e) => { const t = avail.find((x) => x.id === e.target.value); if (t) onPick(t); }}>
      <option value="">+ Técnica {match ? `de “${match.name}”` : "do banco"}…</option>
      {avail.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
    </select>
  );
}
