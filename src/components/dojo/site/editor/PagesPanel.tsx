// Páginas do site (aba Páginas do editor): criar, renomear, mudar o endereço, tirar do menu, ordenar, duplicar e
// apagar. O Início é sempre a primeira página e não tem endereço próprio.

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  FilePlus2,
  Home,
  Pencil,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  SITE_LIMITS,
  slugifyPage,
  uniquePageSlug,
  validPageSlug,
  type Section,
  type SiteDoc,
  type SitePage,
} from "@/lib/dojo/site/site-doc";
import { cloneFreeContent, freeContent, newBlock, newId } from "@/lib/dojo/site/site-blocks";
import { Field } from "./SectionForm";

/** Cópia de uma seção com ids novos (a seção livre ganha blocos com ids novos). */
export function cloneSection(s: Section, taken: string[] = []): Section {
  const id = newId(s.type, taken);
  if (s.type === "livre") return { ...s, id, content: cloneFreeContent(s.content) };
  return { ...structuredClone(s), id } as Section;
}

export function PagesPanel({
  doc,
  currentId,
  onNavigate,
  onChange,
}: {
  doc: SiteDoc;
  currentId: string;
  onNavigate: (pageId: string) => void;
  onChange: (pages: SitePage[]) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const pages = doc.pages;

  const add = () => {
    const title = newTitle.trim() || "Nova página";
    if (pages.length >= SITE_LIMITS.pages) {
      toast.error(`O site pode ter até ${SITE_LIMITS.pages} páginas.`);
      return;
    }
    const page: SitePage = {
      id: newId(
        "pg",
        pages.map((p) => p.id),
      ),
      slug: uniquePageSlug(title, pages),
      title: title.slice(0, 40),
      menu: true,
      sections: [
        {
          id: newId("livre"),
          type: "livre",
          variant: "colunas",
          hidden: false,
          content: freeContent("1", [
            [
              newBlock("titulo", { text: title, level: 1 }),
              newBlock("texto", {
                text: "Escreva aqui o conteúdo desta página. Arraste blocos da aba Adicionar para montar.",
              }),
            ],
          ]),
        },
      ],
    };
    onChange([...pages, page]);
    setNewTitle("");
    onNavigate(page.id);
    toast.success(`Página ${page.title} criada`);
  };

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (i === 0 || j < 1 || j >= pages.length) return;
    const n = pages.slice();
    [n[i], n[j]] = [n[j]!, n[i]!];
    onChange(n);
  };

  const duplicate = (p: SitePage) => {
    if (pages.length >= SITE_LIMITS.pages) {
      toast.error(`O site pode ter até ${SITE_LIMITS.pages} páginas.`);
      return;
    }
    const title = `${p.title} (cópia)`.slice(0, 40);
    const copy: SitePage = {
      ...p,
      id: newId(
        "pg",
        pages.map((x) => x.id),
      ),
      slug: uniquePageSlug(title, pages),
      title,
      sections: p.sections.map((s) => cloneSection(s)),
    };
    const i = pages.findIndex((x) => x.id === p.id);
    const n = pages.slice();
    n.splice(i + 1, 0, copy);
    onChange(n);
    onNavigate(copy.id);
  };

  const remove = (p: SitePage) => {
    if (
      !window.confirm(
        `Apagar a página ${p.title}? As seções dela se perdem. Botões que levavam a ela passam a levar ao Início.`,
      )
    )
      return;
    onChange(pages.filter((x) => x.id !== p.id));
    if (currentId === p.id) onNavigate(pages[0]!.id);
  };

  const update = (id: string, patch: Partial<SitePage>) =>
    onChange(pages.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Cada página tem o seu endereço (ex.: suaacademia.amtdojomanager.com.br/horarios) e aparece
        no menu do topo. Clique numa página para editá-la na prévia.
      </p>
      <div className="space-y-1.5">
        {pages.map((p, i) => (
          <div
            key={p.id}
            className={cn(
              "rounded-lg border bg-background",
              p.id === currentId && "border-primary",
            )}
          >
            <div className="flex items-center gap-1 px-2 py-1.5">
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => onNavigate(p.id)}
              >
                <span className="flex items-center gap-1.5 truncate text-sm font-medium">
                  {i === 0 && <Home className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                  {p.title || "Página"}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {p.slug ? `/${p.slug}` : "/ (início)"}
                  {!p.menu && " · fora do menu"}
                </span>
              </button>
              <IconBtn
                label={p.menu ? "Tirar do menu" : "Pôr no menu"}
                onClick={() => update(p.id, { menu: !p.menu })}
              >
                {p.menu ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </IconBtn>
              <IconBtn label="Editar" onClick={() => setEditing(editing === p.id ? null : p.id)}>
                <Pencil className="h-3.5 w-3.5" />
              </IconBtn>
              {i > 0 && (
                <>
                  <IconBtn label="Subir" disabled={i === 1} onClick={() => move(i, -1)}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </IconBtn>
                  <IconBtn
                    label="Descer"
                    disabled={i === pages.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </IconBtn>
                </>
              )}
            </div>
            {editing === p.id && (
              <PageForm
                page={p}
                isHome={i === 0}
                pages={pages}
                onChange={(patch) => update(p.id, patch)}
                onDuplicate={() => duplicate(p)}
                onRemove={() => remove(p)}
              />
            )}
          </div>
        ))}
      </div>
      {pages.length < SITE_LIMITS.pages && (
        <div className="space-y-2 rounded-lg border border-dashed p-3">
          <Field label="Nova página">
            <Input
              value={newTitle}
              maxLength={40}
              placeholder="Ex.: Kids, Competição, Eventos"
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
            />
          </Field>
          <Button type="button" size="sm" className="w-full" onClick={add}>
            <FilePlus2 className="mr-1 h-3.5 w-3.5" /> Criar página
          </Button>
        </div>
      )}
    </div>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function PageForm({
  page,
  isHome,
  pages,
  onChange,
  onDuplicate,
  onRemove,
}: {
  page: SitePage;
  isHome: boolean;
  pages: SitePage[];
  onChange: (patch: Partial<SitePage>) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const [slug, setSlug] = useState(page.slug);
  const taken = pages.some((p) => p.id !== page.id && p.slug === slug);
  const slugOk = isHome || (validPageSlug(slug) && !taken);
  return (
    <div className="space-y-3 border-t p-3">
      <Field label="Nome no menu">
        <Input
          value={page.title}
          maxLength={40}
          onChange={(e) => onChange({ title: e.target.value })}
        />
      </Field>
      {!isHome && (
        <Field label="Endereço" hint="Só letras minúsculas, números e hífen.">
          <div className="flex items-center gap-1">
            <span className="text-sm text-muted-foreground">/</span>
            <Input
              value={slug}
              maxLength={40}
              onChange={(e) => {
                const v =
                  slugifyPage(e.target.value.replace(/\s/g, "-")) || e.target.value.toLowerCase();
                setSlug(v);
                if (validPageSlug(v) && !pages.some((p) => p.id !== page.id && p.slug === v))
                  onChange({ slug: v });
              }}
            />
          </div>
          {!slugOk && (
            <p className="text-[11px] text-destructive">
              {taken
                ? "Outra página já usa esse endereço."
                : "Endereço inválido ou reservado pelo sistema."}
            </p>
          )}
        </Field>
      )}
      <Field label="Título no Google (opcional)">
        <Input
          value={page.seo?.title ?? ""}
          maxLength={70}
          placeholder={isHome ? "O do site (aba Publicar)" : `${page.title} · nome da academia`}
          onChange={(e) =>
            onChange({ seo: { title: e.target.value, description: page.seo?.description ?? "" } })
          }
        />
      </Field>
      <Field label="Descrição no Google (opcional)">
        <Textarea
          value={page.seo?.description ?? ""}
          maxLength={170}
          rows={2}
          onChange={(e) =>
            onChange({ seo: { title: page.seo?.title ?? "", description: e.target.value } })
          }
        />
      </Field>
      {!isHome && (
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" size="sm" variant="outline" onClick={onDuplicate}>
            <Copy className="mr-1 h-3.5 w-3.5" /> Duplicar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-destructive hover:text-destructive"
            onClick={onRemove}
          >
            <Trash2 className="mr-1 h-3.5 w-3.5" /> Apagar
          </Button>
        </div>
      )}
    </div>
  );
}
