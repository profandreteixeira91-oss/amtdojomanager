import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Archive, Check, Dumbbell, FolderTree, Loader2, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  deleteEvalCategory, deleteEvalTechnique, listEvalCategories, listEvalTechniques, saveEvalCategory, saveEvalTechnique,
} from "@/lib/dojo/evaluations.functions";
import { Chip, Hint } from "@/components/dojo/evaluations/EvalUi";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dojo/app/evaluations/techniques")({
  component: TechniquesPage,
});

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const ALL = "__all__";
const NONE = "__none__";

type TechForm = { id?: string; name: string; description: string; category_id: string; default_score: number; required: boolean; tags: string; archived: boolean };
const emptyTech = (category_id = ""): TechForm => ({ name: "", description: "", category_id, default_score: 10, required: false, tags: "", archived: false });

/** Banco de técnicas: categorias (à esquerda) e técnicas da categoria escolhida. Usado para montar modelos. */
function TechniquesPage() {
  const qc = useQueryClient();
  const catsFn = useServerFn(listEvalCategories);
  const techFn = useServerFn(listEvalTechniques);
  const saveCatFn = useServerFn(saveEvalCategory);
  const delCatFn = useServerFn(deleteEvalCategory);
  const saveTechFn = useServerFn(saveEvalTechnique);
  const delTechFn = useServerFn(deleteEvalTechnique);
  const cats = useQuery({ queryKey: ["eval-categories"], queryFn: () => catsFn() });
  const techs = useQuery({ queryKey: ["eval-techniques"], queryFn: () => techFn() });

  const [sel, setSel] = useState<string>(ALL);
  const [q, setQ] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [newCat, setNewCat] = useState("");
  const [editCat, setEditCat] = useState<{ id: string; name: string } | null>(null);
  const [form, setForm] = useState<TechForm | null>(null);
  const [saving, setSaving] = useState(false);

  const catList = (cats.data ?? []) as any[];
  const techList = (techs.data ?? []) as any[];
  const countBy = (cid: string | null) => techList.filter((t) => !t.archived && (cid === null ? !t.category_id : t.category_id === cid)).length;

  const rows = useMemo(() => techList
    .filter((t) => showArchived || !t.archived)
    .filter((t) => sel === ALL || (sel === NONE ? !t.category_id : t.category_id === sel))
    .filter((t) => !q || fold(`${t.name} ${(t.tags ?? []).join(" ")}`).includes(fold(q))), [techList, sel, q, showArchived]);

  const refresh = () => { qc.invalidateQueries({ queryKey: ["eval-categories"] }); qc.invalidateQueries({ queryKey: ["eval-techniques"] }); };

  async function addCategory() {
    const name = newCat.trim();
    if (!name) return;
    if (catList.some((c) => fold(c.name) === fold(name))) return toast.error("Já existe uma categoria com esse nome.");
    try {
      const r = await saveCatFn({ data: { name, order_index: catList.length } });
      setNewCat(""); refresh(); setSel(r.id);
    } catch (e: any) { toast.error(e.message); }
  }
  async function renameCategory() {
    if (!editCat?.name.trim()) return setEditCat(null);
    const cur = catList.find((c) => c.id === editCat.id);
    try {
      await saveCatFn({ data: { id: editCat.id, name: editCat.name.trim(), description: cur?.description ?? null, order_index: cur?.order_index ?? 0, archived: cur?.archived ?? false } });
      setEditCat(null); refresh();
    } catch (e: any) { toast.error(e.message); }
  }
  async function removeCategory(c: any) {
    const n = countBy(c.id);
    if (!confirm(`Excluir a categoria “${c.name}”?${n ? `\n\nAs ${n} técnica(s) dela continuam no banco, sem categoria.` : ""}\nModelos já montados não mudam.`)) return;
    try { await delCatFn({ data: { id: c.id } }); if (sel === c.id) setSel(ALL); refresh(); } catch (e: any) { toast.error(e.message); }
  }
  async function saveTech() {
    if (!form) return;
    if (!form.name.trim()) return toast.error("Dê um nome à técnica.");
    setSaving(true);
    try {
      await saveTechFn({ data: {
        id: form.id, name: form.name.trim(), description: form.description || null, category_id: form.category_id || null,
        default_score: Number(form.default_score) || 10, required: form.required,
        tags: form.tags.split(",").map((s) => s.trim()).filter(Boolean), archived: form.archived,
      } });
      setForm(null); refresh(); toast.success("Técnica salva");
    } catch (e: any) { toast.error(e.message); } finally { setSaving(false); }
  }
  async function removeTech(t: any) {
    if (!confirm(`Excluir “${t.name}” do banco de técnicas?\nModelos já montados não mudam.`)) return;
    try { await delTechFn({ data: { id: t.id } }); refresh(); } catch (e: any) { toast.error(e.message); }
  }

  const loading = cats.isLoading || techs.isLoading;

  return (
    <div className="space-y-4">
      <Hint>O banco de técnicas agiliza a montagem de modelos: no editor, escolha uma categoria daqui e as técnicas dela entram como critérios. Técnicas novas digitadas num modelo também são guardadas aqui.</Hint>
      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="rounded-2xl border bg-white p-3 shadow-sm">
          <div className="mb-2 flex items-center gap-2 px-1 text-sm font-bold"><FolderTree className="h-4 w-4 text-red-600" /> Categorias</div>
          <nav className="space-y-0.5">
            {[{ id: ALL, name: "Todas as técnicas", n: techList.filter((t) => !t.archived).length }, ...catList.map((c) => ({ id: c.id, name: c.name, n: countBy(c.id), raw: c })),
              ...(countBy(null) ? [{ id: NONE, name: "Sem categoria", n: countBy(null) }] : [])].map((c: any) => (
              editCat?.id === c.id ? (
                <div key={c.id} className="flex items-center gap-1">
                  <Input className="h-8" autoFocus value={editCat?.name ?? ""} onChange={(e) => setEditCat((cur) => (cur ? { ...cur, name: e.target.value } : cur))} onKeyDown={(e) => { if (e.key === "Enter") void renameCategory(); if (e.key === "Escape") setEditCat(null); }} />
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => void renameCategory()}><Check className="h-4 w-4" /></Button>
                </div>
              ) : (
                <div key={c.id} className={cn("group flex items-center gap-1 rounded-lg", sel === c.id ? "bg-red-50" : "hover:bg-neutral-50")}>
                  <button type="button" onClick={() => setSel(c.id)} className={cn("flex min-w-0 flex-1 items-center justify-between gap-2 px-2.5 py-2 text-left text-sm", sel === c.id ? "font-semibold text-red-700" : "text-neutral-700")}>
                    <span className="truncate">{c.name}</span>
                    <span className="shrink-0 text-xs text-neutral-400">{c.n}</span>
                  </button>
                  {c.raw && (
                    <div className="hidden shrink-0 pr-1 group-hover:flex">
                      <button type="button" className="rounded p-1 text-neutral-400 hover:text-neutral-700" onClick={() => setEditCat({ id: c.id, name: c.name })} aria-label="Renomear"><Pencil className="h-3.5 w-3.5" /></button>
                      <button type="button" className="rounded p-1 text-neutral-400 hover:text-red-600" onClick={() => void removeCategory(c.raw)} aria-label="Excluir"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  )}
                </div>
              )
            ))}
          </nav>
          <div className="mt-3 flex gap-1.5 border-t pt-3">
            <Input className="h-9" placeholder="Nova categoria" value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void addCategory(); }} />
            <Button size="icon" className="h-9 w-9 shrink-0 bg-neutral-900 hover:bg-neutral-800" onClick={() => void addCategory()} aria-label="Adicionar categoria"><Plus className="h-4 w-4" /></Button>
          </div>
        </aside>

        <section className="rounded-2xl border bg-white shadow-sm">
          <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <Input className="h-10 pl-9" placeholder="Buscar técnica ou etiqueta…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-xs text-neutral-600"><input type="checkbox" className="accent-red-600" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Mostrar arquivadas</label>
            <Button className="h-10 bg-red-600 hover:bg-red-700" onClick={() => setForm(emptyTech(sel !== ALL && sel !== NONE ? sel : ""))}><Plus className="mr-1.5 h-4 w-4" /> Nova técnica</Button>
          </div>
          {loading ? (
            <div className="py-16 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-neutral-400" /></div>
          ) : rows.length === 0 ? (
            <div className="px-4 py-14 text-center">
              <Dumbbell className="mx-auto h-8 w-8 text-neutral-300" />
              <div className="mt-2 text-sm text-neutral-500">{q ? "Nenhuma técnica encontrada." : "Nenhuma técnica nesta categoria ainda."}</div>
            </div>
          ) : (
            <ul className="divide-y">
              {rows.map((t) => (
                <li key={t.id} className={cn("flex items-start gap-3 px-4 py-3", t.archived && "opacity-60")}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-neutral-900">{t.name}</span>
                      {t.required && <Chip tone="gray">obrigatória</Chip>}
                      {t.archived && <Chip tone="amber" icon={Archive}>arquivada</Chip>}
                    </div>
                    {t.description && <p className="mt-0.5 line-clamp-2 text-xs text-neutral-500">{t.description}</p>}
                    <div className="mt-1 flex flex-wrap gap-1 text-[11px] text-neutral-400">
                      <span>{t.default_score} pts</span>
                      {sel === ALL && t.category?.name && <span>· {t.category.name}</span>}
                      {(t.tags ?? []).map((tag: string) => <span key={tag} className="rounded bg-neutral-100 px-1.5 text-neutral-600">{tag}</span>)}
                    </div>
                  </div>
                  <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Editar"
                    onClick={() => setForm({ id: t.id, name: t.name, description: t.description ?? "", category_id: t.category_id ?? "", default_score: Number(t.default_score ?? 10), required: !!t.required, tags: (t.tags ?? []).join(", "), archived: !!t.archived })}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600" aria-label="Excluir" onClick={() => void removeTech(t)}><Trash2 className="h-4 w-4" /></Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <Dialog open={!!form} onOpenChange={(v) => !v && setForm(null)}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>{form?.id ? "Editar técnica" : "Nova técnica"}</DialogTitle>
            <DialogDescription>Fica no banco de técnicas para usar nos modelos.</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-3">
              <Input autoFocus placeholder="Nome (ex.: Armlock da guarda)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <Textarea rows={2} placeholder="Descrição / o que observar (opcional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <select className="h-10 rounded-md border border-input bg-background px-2 text-sm" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                  <option value="">Sem categoria</option>
                  {catList.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <label className="flex items-center gap-2 text-sm text-neutral-600">
                  <Input className="h-10 w-20" type="number" min={1} value={form.default_score} onChange={(e) => setForm({ ...form, default_score: Number(e.target.value) })} /> pts
                </label>
              </div>
              <Input placeholder="Etiquetas separadas por vírgula (ex.: guarda, finalização)" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" className="accent-neutral-900" checked={form.required} onChange={(e) => setForm({ ...form, required: e.target.checked })} /> Obrigatória nos modelos</label>
                {form.id && <label className="flex items-center gap-2"><input type="checkbox" className="accent-amber-600" checked={form.archived} onChange={(e) => setForm({ ...form, archived: e.target.checked })} /> Arquivada</label>}
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setForm(null)}><X className="mr-1 h-4 w-4" /> Cancelar</Button>
            <Button className="bg-red-600 hover:bg-red-700" disabled={saving} onClick={() => void saveTech()}>{saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
