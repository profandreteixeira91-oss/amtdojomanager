import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowRight, ClipboardList, Copy, Library, Loader2, MoreHorizontal, Pencil, Play, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { deleteEvalTemplate, duplicateEvalTemplate, listEvalTemplates, listLibraryTemplates, saveEvalTemplate } from "@/lib/dojo/evaluations.functions";
import { METHOD_INFO, criteriaCount, isMethod, normalizeStructure, type EvalMethod } from "@/lib/dojo/evaluation-scoring";
import { Chip } from "@/components/dojo/evaluations/EvalUi";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dojo/app/evaluations/templates/")({
  validateSearch: (s) => z.object({ ver: z.enum(["meus", "amt"]).optional() }).parse(s),
  component: TemplatesPage,
});

const MODALITY_LABELS: Record<string, string> = {
  "jiu-jitsu-infantil": "Jiu-Jitsu Infantil",
  "jiu-jitsu-adulto": "Jiu-Jitsu Adulto",
  judo: "Judô",
  geral: "Genérico",
};
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const methodLabel = (m: unknown) => (isMethod(m) ? METHOD_INFO[m as EvalMethod].label : "Nota numérica");

function TemplatesPage() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const search = Route.useSearch();
  const listFn = useServerFn(listEvalTemplates);
  const libFn = useServerFn(listLibraryTemplates);
  const saveFn = useServerFn(saveEvalTemplate);
  const dupFn = useServerFn(duplicateEvalTemplate);
  const delFn = useServerFn(deleteEvalTemplate);
  const mine = useQuery({ queryKey: ["eval-templates"], queryFn: () => listFn() });
  const lib = useQuery({ queryKey: ["eval-library"], queryFn: () => libFn(), staleTime: 5 * 60_000 });

  const view = search.ver ?? ((mine.data ?? []).length === 0 && !mine.isLoading ? "amt" : "meus");
  const [q, setQ] = useState("");
  const [modality, setModality] = useState("all");
  const [busy, setBusy] = useState<string | null>(null);

  const libMods = useMemo(() => Array.from(new Set(((lib.data ?? []) as any[]).map((r) => r.modality).filter(Boolean))), [lib.data]);
  const mineRows = useMemo(() => ((mine.data ?? []) as any[]).filter((t) => !q || fold(`${t.title} ${t.modality ?? ""}`).includes(fold(q))), [mine.data, q]);
  const libRows = useMemo(() => ((lib.data ?? []) as any[]).filter((t) => (modality === "all" || t.modality === modality) && (!q || fold(t.title).includes(fold(q)))), [lib.data, q, modality]);

  async function createNew() {
    setBusy("new");
    try {
      const res: any = await saveFn({ data: { title: "Novo modelo", method: "numeric", degree: 0, structure: { categories: [] } } });
      qc.invalidateQueries({ queryKey: ["eval-templates"] });
      nav({ to: "/dojo/app/evaluations/templates/$id", params: { id: res.id } });
    } catch (e: any) { toast.error(e.message); } finally { setBusy(null); }
  }
  async function duplicate(id: string, fromLibrary = false) {
    setBusy(id);
    try {
      const res: any = await dupFn({ data: { id } });
      qc.invalidateQueries({ queryKey: ["eval-templates"] });
      toast.success(fromLibrary ? "Modelo copiado para os seus" : "Modelo duplicado", { description: fromLibrary ? "Confira as faixas e a nota mínima antes de usar." : undefined });
      nav({ to: "/dojo/app/evaluations/templates/$id", params: { id: res.id } });
    } catch (e: any) { toast.error(e.message); } finally { setBusy(null); }
  }
  async function remove(t: any) {
    if (!confirm(`Excluir o modelo “${t.title}”?\n\nAs avaliações já feitas com ele não mudam (elas guardam a própria cópia).`)) return;
    try {
      await delFn({ data: { id: t.id } });
      qc.invalidateQueries({ queryKey: ["eval-templates"] });
      toast.success("Modelo excluído");
    } catch (e: any) { toast.error(e.message); }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex rounded-xl bg-neutral-100 p-1 text-sm font-semibold">
          {([["meus", "Meus modelos", (mine.data ?? []).length], ["amt", "Prontos da AMT", (lib.data ?? []).length]] as const).map(([k, label, n]) => (
            <button key={k} type="button" onClick={() => nav({ to: "/dojo/app/evaluations/templates", search: { ver: k }, replace: true })}
              className={cn("flex items-center gap-2 rounded-lg px-3 py-1.5 transition", view === k ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500 hover:text-neutral-800")}>
              {k === "amt" && <Library className="h-3.5 w-3.5" />}{label}
              <span className={cn("rounded-full px-1.5 text-[11px]", view === k ? "bg-red-600 text-white" : "bg-neutral-200 text-neutral-600")}>{n}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-1 flex-col gap-2 sm:max-w-xl sm:flex-row sm:justify-end">
          <div className="relative sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <Input className="h-10 pl-9" placeholder="Buscar modelo…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {view === "amt" && libMods.length > 1 && (
            <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={modality} onChange={(e) => setModality(e.target.value)}>
              <option value="all">Todas as modalidades</option>
              {libMods.map((m: any) => <option key={m} value={m}>{MODALITY_LABELS[m] ?? m}</option>)}
            </select>
          )}
          <Button className="h-10 bg-red-600 font-semibold hover:bg-red-700" disabled={busy === "new"} onClick={createNew}>
            {busy === "new" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Plus className="mr-1.5 h-4 w-4" />} Criar do zero
          </Button>
        </div>
      </div>

      {view === "meus" ? (
        mine.isLoading ? <Loading /> : mineRows.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed bg-white px-4 py-14 text-center">
            <ClipboardList className="mx-auto h-8 w-8 text-neutral-300" />
            <div className="mt-2 font-semibold text-neutral-800">{q ? "Nenhum modelo com esse nome" : "Você ainda não tem modelos"}</div>
            {!q && <p className="mx-auto mt-1 max-w-sm text-sm text-neutral-500">Comece por um modelo pronto da AMT e ajuste à sua academia, ou crie do zero.</p>}
            {!q && (
              <div className="mt-4 flex justify-center gap-2">
                <Button variant="outline" onClick={() => nav({ to: "/dojo/app/evaluations/templates", search: { ver: "amt" } })}><Library className="mr-1.5 h-4 w-4" /> Ver prontos da AMT</Button>
                <Button className="bg-red-600 hover:bg-red-700" onClick={createNew}><Plus className="mr-1.5 h-4 w-4" /> Criar do zero</Button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {mineRows.map((t) => {
              const st = normalizeStructure(t.structure);
              const n = criteriaCount(st);
              const pct = t.passing_score != null && Number(t.total_score) > 0 ? Math.round((Number(t.passing_score) / Number(t.total_score)) * 100) : null;
              return (
                <div key={t.id} className={cn("flex flex-col rounded-2xl border bg-white p-4 shadow-sm transition hover:shadow-md", !t.active && "opacity-70")}>
                  <div className="flex items-start gap-2">
                    <Link to="/dojo/app/evaluations/templates/$id" params={{ id: t.id }} className="min-w-0 flex-1">
                      <div className="truncate font-bold text-neutral-900 hover:text-red-600">{t.title}</div>
                      <div className="mt-0.5 truncate text-xs text-neutral-500">
                        {[t.modality, t.belt?.name && t.end_belt?.name ? `${t.belt.name} → ${t.end_belt.name}` : t.end_belt?.name ? `→ ${t.end_belt.name}` : t.belt?.name].filter(Boolean).join(" · ") || "Qualquer modalidade"}
                      </div>
                    </Link>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Mais ações"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild><Link to="/dojo/app/evaluations/templates/$id" params={{ id: t.id }}><Pencil className="mr-2 h-4 w-4" /> Editar</Link></DropdownMenuItem>
                        <DropdownMenuItem onClick={() => duplicate(t.id)}><Copy className="mr-2 h-4 w-4" /> Duplicar</DropdownMenuItem>
                        <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => remove(t)}><Trash2 className="mr-2 h-4 w-4" /> Excluir</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Chip tone="gray">{methodLabel(t.method)}</Chip>
                    <Chip tone="gray">{n} critério{n === 1 ? "" : "s"} · {t.total_score ?? 0} pts</Chip>
                    {pct != null && <Chip tone="green">mínimo {pct}%</Chip>}
                    {t.auto_graduate && <Chip tone="blue">gradua ao aprovar</Chip>}
                    {!t.active && <Chip tone="amber">inativo</Chip>}
                    {n === 0 && <Chip tone="amber">sem critérios</Chip>}
                  </div>
                  <div className="mt-4 flex gap-2 pt-1">
                    <Button asChild variant="outline" size="sm" className="flex-1"><Link to="/dojo/app/evaluations/templates/$id" params={{ id: t.id }}><Pencil className="mr-1.5 h-3.5 w-3.5" /> Editar</Link></Button>
                    <Button asChild size="sm" className="flex-1 bg-neutral-900 hover:bg-neutral-800" disabled={!t.active || n === 0}>
                      <Link to="/dojo/app/evaluations" search={{ nova: 1 }}><Play className="mr-1.5 h-3.5 w-3.5" /> Aplicar</Link>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : lib.isLoading ? <Loading /> : (
        <div className="space-y-3">
          <p className="text-sm text-neutral-500">Modelos montados pela AMT. Ao usar, uma cópia vai para “Meus modelos” para você ajustar faixas, critérios e nota mínima.</p>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {libRows.map((t) => {
              const st = normalizeStructure(t.structure);
              const n = criteriaCount(st);
              return (
                <div key={t.id} className="flex flex-col rounded-2xl border bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-neutral-900">{t.title}</div>
                    <Chip tone="red" className="shrink-0">{MODALITY_LABELS[t.modality] ?? t.modality ?? "Geral"}</Chip>
                  </div>
                  <p className="mt-1 line-clamp-2 min-h-[32px] text-xs text-neutral-500">{t.description ?? "Modelo pronto da AMT."}</p>
                  <div className="mt-2 text-[11px] text-neutral-400">{st.categories.map((c) => c.name).slice(0, 4).join(" · ")}{st.categories.length > 4 ? "…" : ""}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Chip tone="gray">{methodLabel(t.method)}</Chip>
                    <Chip tone="gray">{n} critérios · {t.total_score ?? 0} pts</Chip>
                  </div>
                  <Button className="mt-4 bg-red-600 hover:bg-red-700" size="sm" disabled={busy === t.id} onClick={() => duplicate(t.id, true)}>
                    {busy === t.id ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <ArrowRight className="mr-1.5 h-4 w-4" />} Usar este modelo
                  </Button>
                </div>
              );
            })}
            {libRows.length === 0 && <div className="col-span-full py-10 text-center text-sm text-neutral-500">Nenhum modelo pronto encontrado.</div>}
          </div>
        </div>
      )}
    </div>
  );
}

function Loading() {
  return <div className="py-16 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-neutral-400" /></div>;
}
