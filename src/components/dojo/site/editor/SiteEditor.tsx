// Editor do Site da academia (Comercial › Site da academia), no jeito dos editores de site conhecidos: o dono escolhe
// um dos 10 modelos, cria páginas, arrasta seções prontas (ligadas ao sistema) e seções livres em colunas, solta
// blocos (título, texto, imagem, botão, vídeo…) direto na prévia, escreve ali mesmo e ajusta cores, fundo e espaço
// de cada seção e de cada bloco. Desfaz e refaz (Ctrl+Z / Ctrl+Y). O rascunho salva sozinho; o site no ar só muda
// ao publicar (com a assinatura do site em dia).

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Files,
  GripVertical,
  LayoutTemplate,
  Loader2,
  Monitor,
  Palette,
  Plus,
  Redo2,
  Rocket,
  Rows3,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  SiteRenderer,
  type SiteEditorHooks,
  type SiteSelection,
} from "@/components/dojo/site/SiteRenderer";
import {
  FONTS,
  SECTION_CATALOG,
  googleFontsHref,
  moveSection,
  newSectionId,
  pagePath,
  updatePage,
  updateSection,
  type FontId,
  type Section,
  type SectionType,
  type SiteDoc,
  type SitePage,
  type SiteTheme,
} from "@/lib/dojo/site/site-doc";
import {
  BLOCK_CATALOG,
  duplicateBlock,
  freeContent,
  insertBlock,
  locateBlock,
  moveBlock,
  newBlock,
  removeBlock,
  updateBlock,
  type Block,
  type BlockType,
  type FreeContent,
  type LayoutId,
} from "@/lib/dojo/site/site-blocks";
import type { SiteData } from "@/lib/dojo/site/site-data";
import {
  SITE_TEMPLATES,
  applyTemplate,
  buildSiteFromTemplate,
  defaultContent,
  findTemplate,
} from "@/lib/dojo/site/site-templates";
import { publishSite, saveSiteDraft, type SiteEditorState } from "@/lib/dojo/site/site.functions";
import { Field } from "./SectionForm";
import { PublishPanel } from "./PublishPanel";
import { AddPanel, BLOCK_ICONS } from "./AddPanel";
import { BlockInspector, SectionInspector } from "./Inspector";
import { PagesPanel, cloneSection } from "./PagesPanel";
import { Choice, ColorField } from "./controls";
import { readLogoPalette } from "./site-images";
import { useHistory } from "./useHistory";

type Tab = "adicionar" | "paginas" | "secoes" | "estilo" | "modelos" | "publicar";
type SaveState = "salvo" | "salvando" | "pendente" | "erro";
type Device = "desktop" | "tablet" | "celular";
type Palette = { primary: string; secondary: string | null } | null | undefined;

/** Carrega no documento as fontes do Google do tema (prévia e miniaturas). */
function useGoogleFonts(href: string | null) {
  useEffect(() => {
    if (!href || typeof document === "undefined") return;
    if (document.querySelector(`link[data-site-font="${globalThis.CSS.escape(href)}"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.siteFont = href;
    document.head.appendChild(link);
  }, [href]);
}

const ALL_FONTS_HREF = `https://fonts.googleapis.com/css2?${Object.values(FONTS)
  .map((f) => f.google)
  .filter(Boolean)
  .map((g) => `family=${g}`)
  .join("&")}&display=swap`;

/** Blocos sobre colunas; sem bloco, a coluna; nunca o próprio bloco arrastado. */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args).filter((h) => h.id !== args.active.id);
  const blocks = hits.filter((h) => String(h.id).startsWith("blk:"));
  if (blocks.length) return blocks;
  return hits.filter((h) => String(h.id).startsWith("col:"));
};

type DragData =
  | { kind: "new"; type: BlockType }
  | { kind: "block"; sectionId: string; colId: string; blockId: string }
  | { kind: "col"; sectionId: string; colId: string };

export function SiteEditor({ state }: { state: SiteEditorState & { data: SiteData } }) {
  const data = state.data;
  const qc = useQueryClient();
  const save = useServerFn(saveSiteDraft);
  const publish = useServerFn(publishSite);
  const history = useHistory<SiteDoc | null>(state.draft);
  const doc = history.present;
  const setDoc = history.set;
  const [pageId, setPageId] = useState<string>(state.draft?.pages[0]?.id ?? "inicio");
  const [selection, setSelectionRaw] = useState<SiteSelection>(null);
  const [tab, setTab] = useState<Tab>("adicionar");
  const [device, setDevice] = useState<Device>("desktop");
  const [saveState, setSaveState] = useState<SaveState>("salvo");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [dirtySincePublish, setDirtySincePublish] = useState(
    state.hasChanges || !state.isPublished,
  );
  const [palette, setPalette] = useState<Palette>(undefined);
  const [dragging, setDragging] = useState<DragData | null>(null);
  const first = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const scrollToSelection = useRef(false);

  useGoogleFonts(ALL_FONTS_HREF);

  // Cores do logo: lidas uma vez, para o modelo pronto e o botão "Usar as cores do logo".
  useEffect(() => {
    let alive = true;
    readLogoPalette(data.academy.logoUrl).then((p) => alive && setPalette(p));
    return () => {
      alive = false;
    };
  }, [data.academy.logoUrl]);

  // Rascunho salva sozinho 1,2 s depois da última mudança (desfazer também salva).
  const flush = useCallback(
    async (d: SiteDoc) => {
      setSaveState("salvando");
      try {
        const r = await save({ data: { doc: d } });
        setSaveState("salvo");
        setSavedAt(r.savedAt);
      } catch (e) {
        setSaveState("erro");
        toast.error((e as Error).message || "Não foi possível salvar o rascunho");
      }
    },
    [save],
  );
  useEffect(() => {
    if (!doc) return;
    if (first.current) {
      first.current = false;
      if (state.draft) return;
    }
    setSaveState("pendente");
    setDirtySincePublish(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(doc), 1200);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [doc, flush, state.draft]);

  const page: SitePage | null = doc
    ? (doc.pages.find((p) => p.id === pageId) ?? doc.pages[0]!)
    : null;

  /** Escolha vinda do painel: a prévia rola até ela. */
  const select = (sel: SiteSelection) => {
    scrollToSelection.current = true;
    setSelectionRaw(sel);
  };
  const setSelection = setSelectionRaw;

  // Outra página: a prévia volta ao topo.
  useEffect(() => {
    previewRef.current?.parentElement?.scrollTo({ top: 0 });
  }, [pageId]);

  useEffect(() => {
    if (!scrollToSelection.current || !selection || !previewRef.current) return;
    scrollToSelection.current = false;
    const sel = selection.blockId
      ? `[data-bloco="${globalThis.CSS.escape(selection.blockId)}"]`
      : `[data-secao="${globalThis.CSS.escape(selection.sectionId)}"]`;
    previewRef.current.querySelector(sel)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [selection]);

  // ------------------------------------------------------------ mudanças no documento

  const change = useCallback(
    (fn: (d: SiteDoc) => SiteDoc, key = "") => setDoc((d) => (d ? fn(d) : d), key),
    [setDoc],
  );
  const changeSections = (fn: (s: Section[]) => Section[], key = "") =>
    page && change((d) => updatePage(d, page.id, (p) => ({ ...p, sections: fn(p.sections) })), key);
  const changeFree = (sectionId: string, fn: (c: FreeContent) => FreeContent, key = "") =>
    changeSections(
      (ss) =>
        ss.map((s) =>
          s.id === sectionId && s.type === "livre" ? { ...s, content: fn(s.content) } : s,
        ),
      key,
    );

  const selSection = page?.sections.find((s) => s.id === selection?.sectionId) ?? null;
  const selBlock: Block | null =
    selSection?.type === "livre" && selection?.blockId
      ? (selSection.content.columns
          .flatMap((c) => c.blocks)
          .find((b) => b.id === selection.blockId) ?? null)
      : null;

  const removeSelectedBlock = () => {
    if (!selSection || !selBlock) return;
    changeFree(selSection.id, (c) => removeBlock(c, selBlock.id));
    setSelection({ sectionId: selSection.id });
  };

  const duplicateSelectedBlock = () => {
    if (!selSection || !selBlock) return;
    changeFree(selSection.id, (c) => duplicateBlock(c, selBlock.id));
  };

  /** Seção nova, logo depois da escolhida ou no fim da página. */
  const insertSection = (section: Section) => {
    changeSections((ss) => {
      const at = selSection ? ss.findIndex((s) => s.id === selSection.id) + 1 : ss.length;
      const n = ss.slice();
      n.splice(at, 0, section);
      return n;
    });
  };

  const addBlock = (type: BlockType) => {
    if (!page) return;
    const block = newBlock(type);
    if (selSection?.type === "livre") {
      const content = selSection.content;
      const at = selBlock ? locateBlock(content, selBlock.id) : null;
      const col = content.columns[at?.col ?? 0]!;
      changeFree(selSection.id, (c) =>
        insertBlock(c, col.id, block, at ? at.index + 1 : undefined),
      );
      select({ sectionId: selSection.id, blockId: block.id });
    } else {
      const section: Section = {
        id: newSectionId(
          "livre",
          page.sections.map((s) => s.id),
        ),
        type: "livre",
        variant: "colunas",
        hidden: false,
        content: freeContent("1", [[block]]),
      };
      insertSection(section);
      select({ sectionId: section.id, blockId: block.id });
    }
  };

  const addLayout = (layout: LayoutId) => {
    if (!page) return;
    const section: Section = {
      id: newSectionId(
        "livre",
        page.sections.map((s) => s.id),
      ),
      type: "livre",
      variant: "colunas",
      hidden: false,
      content: freeContent(layout),
    };
    changeSections((ss) => [...ss, section]);
    select({ sectionId: section.id });
  };

  const addReadySection = (type: SectionType) => {
    if (!page || !doc) return;
    const section = {
      id: newSectionId(
        type,
        page.sections.map((s) => s.id),
      ),
      type,
      variant: SECTION_CATALOG[type].variants[0]!.id,
      hidden: false,
      content: defaultContent(type, data, findTemplate(doc.template).tone),
    } as Section;
    insertSection(section);
    select({ sectionId: section.id });
  };

  const moveSectionBy = (id: string, dir: -1 | 1) =>
    changeSections((ss) => {
      const i = ss.findIndex((s) => s.id === id);
      return moveSection(ss, i, i + dir);
    });

  const duplicateSection = (id: string) =>
    changeSections((ss) => {
      const i = ss.findIndex((s) => s.id === id);
      if (i < 0) return ss;
      const n = ss.slice();
      n.splice(
        i + 1,
        0,
        cloneSection(
          ss[i]!,
          ss.map((s) => s.id),
        ),
      );
      return n;
    });

  const removeSection = (id: string) => {
    changeSections((ss) => ss.filter((s) => s.id !== id));
    setSelection(null);
  };

  // ------------------------------------------------------------ teclado

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing =
        t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
      if (typing) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        history.undo();
      } else if (
        mod &&
        (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))
      ) {
        e.preventDefault();
        history.redo();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selBlock) {
        e.preventDefault();
        removeSelectedBlock();
      } else if (mod && e.key.toLowerCase() === "d" && selBlock) {
        e.preventDefault();
        duplicateSelectedBlock();
      } else if (e.key === "Escape") {
        setSelection(selBlock && selSection ? { sectionId: selSection.id } : null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ------------------------------------------------------------ arrastar e soltar

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragStart = (e: DragStartEvent) =>
    setDragging((e.active.data.current as DragData) ?? null);

  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    const a = e.active.data.current as DragData | undefined;
    const o = e.over?.data.current as DragData | undefined;
    if (!a || !o || !page || o.kind === "new") return;
    const target = page.sections.find((s) => s.id === o.sectionId);
    if (!target || target.type !== "livre") return;
    const col = target.content.columns.find((c) => c.id === o.colId);
    if (!col) return;
    let index = col.blocks.length;
    if (o.kind === "block") {
      index = col.blocks.findIndex((b) => b.id === o.blockId);
      const over = e.over!.rect;
      const act = e.active.rect.current.translated;
      const below = act ? act.top + act.height / 2 > over.top + over.height / 2 : false;
      const sameCol = a.kind === "block" && a.colId === o.colId;
      // Na mesma coluna, a posição final é a do bloco de baixo (como no reordenar); entre colunas, antes ou depois.
      if (!sameCol && below) index += 1;
    }
    if (a.kind === "new") {
      const block = newBlock(a.type);
      changeFree(target.id, (c) => insertBlock(c, col.id, block, index));
      setSelection({ sectionId: target.id, blockId: block.id });
      return;
    }
    if (a.kind !== "block") return;
    if (a.sectionId === target.id) {
      if (a.colId === col.id && o.kind === "col") index = col.blocks.length - 1;
      changeFree(target.id, (c) => moveBlock(c, a.blockId, col.id, index));
    } else {
      // De uma seção para outra.
      changeSections((ss) => {
        const from = ss.find((s) => s.id === a.sectionId);
        if (!from || from.type !== "livre") return ss;
        const block = from.content.columns.flatMap((c) => c.blocks).find((b) => b.id === a.blockId);
        if (!block) return ss;
        return ss.map((s) => {
          if (s.type !== "livre") return s;
          if (s.id === a.sectionId) return { ...s, content: removeBlock(s.content, a.blockId) };
          if (s.id === target.id)
            return { ...s, content: insertBlock(s.content, col.id, block, index) };
          return s;
        });
      });
    }
    setSelection({ sectionId: target.id, blockId: a.blockId });
  };

  // ------------------------------------------------------------ modelos e publicação

  const chooseTemplate = (id: string, fresh: boolean) => {
    if (!doc || fresh) {
      const built = buildSiteFromTemplate(id, data, palette ?? null);
      history.set(() => built);
      setPageId(built.pages[0]!.id);
      setSelection(null);
      setTab("adicionar");
      toast.success(`Modelo ${findTemplate(id).name} aplicado`);
      return;
    }
    change((d) => applyTemplate(d, id));
    toast.success(`Modelo ${findTemplate(id).name} aplicado, com as suas páginas, textos e fotos`);
  };

  const doPublish = async () => {
    if (!doc) return;
    setPublishing(true);
    try {
      if (timer.current) clearTimeout(timer.current);
      await publish({ data: { doc } });
      setSaveState("salvo");
      setDirtySincePublish(false);
      toast.success("Site publicado");
      await qc.invalidateQueries({ queryKey: ["dojo", "site"] });
    } catch (e) {
      const msg = (e as Error).message || "Não foi possível publicar";
      toast.error(msg);
      if (/assinatura/i.test(msg)) {
        setSelection(null);
        setTab("publicar");
      }
    } finally {
      setPublishing(false);
    }
  };

  // ------------------------------------------------------------ ganchos da prévia

  const hooks: SiteEditorHooks = useMemo(
    () => ({
      selection,
      onSelect: (sel) => {
        setSelection(sel);
      },
      onNavigate: (id) => {
        setPageId(id);
        setSelection(null);
      },
      onBlockText: (sectionId, blockId, field, value) =>
        changeFree(
          sectionId,
          (c) =>
            updateBlock(
              c,
              blockId,
              (b) => ({ ...b, data: { ...b.data, [field]: value } }) as Block,
            ),
          `blk:${blockId}:${field}`,
        ),
      wrapColumn: ({ section, column, children }) => (
        <DropColumn
          sectionId={section.id}
          colId={column.id}
          blockIds={column.blocks.map((b) => b.id)}
        >
          {children}
        </DropColumn>
      ),
      wrapBlock: ({ section, column, block, children }) => (
        <SortableBlock
          sectionId={section.id}
          colId={column.id}
          block={block}
          selected={selection?.blockId === block.id}
          first={column.blocks[0]?.id === block.id}
          last={column.blocks[column.blocks.length - 1]?.id === block.id}
          onMove={(dir) =>
            changeFree(section.id, (c) => {
              const at = locateBlock(c, block.id);
              return at ? moveBlock(c, block.id, column.id, at.index + dir) : c;
            })
          }
          onDuplicate={() => changeFree(section.id, (c) => duplicateBlock(c, block.id))}
          onRemove={() => {
            changeFree(section.id, (c) => removeBlock(c, block.id));
            setSelection({ sectionId: section.id });
          }}
        >
          {children}
        </SortableBlock>
      ),
      sectionTools: (section) => {
        const i = page?.sections.findIndex((s) => s.id === section.id) ?? -1;
        const n = page?.sections.length ?? 0;
        return (
          <>
            <ToolBtn label="Subir" disabled={i <= 0} onClick={() => moveSectionBy(section.id, -1)}>
              <ArrowUp size={15} />
            </ToolBtn>
            <ToolBtn
              label="Descer"
              disabled={i >= n - 1}
              onClick={() => moveSectionBy(section.id, 1)}
            >
              <ArrowDown size={15} />
            </ToolBtn>
            <ToolBtn label="Duplicar" onClick={() => duplicateSection(section.id)}>
              <Copy size={15} />
            </ToolBtn>
            <ToolBtn
              label="Apagar"
              onClick={() => {
                if (window.confirm(`Apagar a seção ${SECTION_CATALOG[section.type].label}?`))
                  removeSection(section.id);
              }}
            >
              <Trash2 size={15} />
            </ToolBtn>
          </>
        );
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- os ganchos leem a página e a escolha atuais
    [selection, page, doc],
  );

  if (!doc || !page) {
    return (
      <FirstTemplate data={data} palette={palette} onPick={(id) => chooseTemplate(id, true)} />
    );
  }

  const fonts = googleFontsHref(doc.theme);
  const target =
    selSection?.type === "livre"
      ? "na coluna escolhida"
      : "numa seção nova logo abaixo da escolhida";
  const openTab = (t: Tab) => {
    setSelection(null);
    setTab(t);
  };

  let panel: ReactNode;
  if (selSection && selBlock) {
    panel = (
      <BlockInspector
        key={selBlock.id}
        block={selBlock}
        section={selSection}
        page={page}
        pages={doc.pages}
        theme={doc.theme}
        onBack={() => setSelection({ sectionId: selSection.id })}
        onChange={(b) =>
          changeFree(selSection.id, (c) => updateBlock(c, b.id, () => b), `blk:${b.id}`)
        }
        onDuplicate={duplicateSelectedBlock}
        onRemove={removeSelectedBlock}
      />
    );
  } else if (selSection) {
    panel = (
      <SectionInspector
        key={selSection.id}
        section={selSection}
        page={page}
        pages={doc.pages}
        data={data}
        theme={doc.theme}
        onBack={() => setSelection(null)}
        onChange={(patch) =>
          changeSections(
            (ss) => updateSection(ss, selSection.id, patch as never),
            `sec:${selSection.id}:${Object.keys(patch).join(",")}`,
          )
        }
        onDuplicate={() => duplicateSection(selSection.id)}
        onRemove={() => removeSection(selSection.id)}
        onMoveToPage={(toId) => {
          change((d) => {
            const moving = d.pages.flatMap((p) => p.sections).find((s) => s.id === selSection.id);
            if (!moving) return d;
            return {
              ...d,
              pages: d.pages.map((p) =>
                p.id === page.id
                  ? { ...p, sections: p.sections.filter((s) => s.id !== selSection.id) }
                  : p.id === toId
                    ? { ...p, sections: [...p.sections, moving] }
                    : p,
              ),
            };
          });
          setPageId(toId);
          select({ sectionId: selSection.id });
          toast.success("Seção movida");
        }}
        onSelectBlock={(blockId) => select({ sectionId: selSection.id, blockId })}
      />
    );
  } else if (tab === "adicionar") {
    panel = (
      <AddPanel
        page={page}
        target={target}
        onAddBlock={addBlock}
        onAddLayout={addLayout}
        onAddSection={addReadySection}
      />
    );
  } else if (tab === "paginas") {
    panel = (
      <PagesPanel
        doc={doc}
        currentId={page.id}
        onNavigate={(id) => {
          setPageId(id);
          setSelection(null);
        }}
        onChange={(pages) => change((d) => ({ ...d, pages }), "pages")}
      />
    );
  } else if (tab === "secoes") {
    panel = (
      <SectionsList
        page={page}
        onSelect={(id) => select({ sectionId: id })}
        onChange={(sections) => changeSections(() => sections)}
        onAdd={() => openTab("adicionar")}
      />
    );
  } else if (tab === "estilo") {
    panel = (
      <StylePanel
        theme={doc.theme}
        palette={palette}
        onChange={(theme) => change((d) => ({ ...d, theme: { ...d.theme, ...theme } }), "theme")}
      />
    );
  } else if (tab === "modelos") {
    panel = <TemplatesPanel doc={doc} data={data} palette={palette} onPick={chooseTemplate} />;
  } else {
    panel = (
      <PublishPanel
        state={state}
        seo={doc.seo}
        onSeo={(seo) => change((d) => ({ ...d, seo: { ...d.seo, ...seo } }), "seo")}
      />
    );
  }

  const siteUrl = state.url ? `${state.url}${page.slug ? pagePath(page) : ""}` : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragging(null)}
    >
      <div className="flex min-h-[calc(100vh-8rem)] flex-col gap-3 lg:h-[calc(100vh-8rem)] lg:flex-row">
        {fonts && <link rel="stylesheet" href={fonts} />}
        {/* Painel */}
        <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-xl border bg-card lg:w-[360px]">
          <div className="grid grid-cols-6 border-b text-[10px] font-medium">
            {(
              [
                ["adicionar", "Adicionar", Plus],
                ["paginas", "Páginas", Files],
                ["secoes", "Seções", Rows3],
                ["estilo", "Estilo", Palette],
                ["modelos", "Modelos", LayoutTemplate],
                ["publicar", "Publicar", Rocket],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => openTab(id)}
                className={cn(
                  "flex flex-col items-center gap-0.5 border-b-2 px-0.5 py-2 transition",
                  tab === id && !selSection
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto p-4">{panel}</div>
        </aside>

        {/* Prévia */}
        <section className="flex min-h-[70vh] flex-1 flex-col overflow-hidden rounded-xl border bg-muted/40">
          <div className="flex flex-wrap items-center gap-2 border-b bg-card px-3 py-2">
            <select
              className="h-8 max-w-[11rem] rounded-md border bg-background px-2 text-sm font-medium"
              value={page.id}
              onChange={(e) => {
                setPageId(e.target.value);
                setSelection(null);
              }}
              aria-label="Página que está editando"
            >
              {doc.pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title || "Página"}
                </option>
              ))}
            </select>
            <div className="flex rounded-lg border p-0.5">
              {(
                [
                  ["desktop", Monitor, "Prévia no computador"],
                  ["tablet", Tablet, "Prévia no tablet"],
                  ["celular", Smartphone, "Prévia no celular"],
                ] as const
              ).map(([id, Icon, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDevice(id)}
                  className={cn(
                    "rounded-md px-2 py-1",
                    device === id ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                  )}
                  aria-label={label}
                  title={label}
                >
                  <Icon className="h-4 w-4" />
                </button>
              ))}
            </div>
            <div className="flex rounded-lg border p-0.5">
              <button
                type="button"
                onClick={history.undo}
                disabled={!history.canUndo}
                className="rounded-md px-2 py-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                aria-label="Desfazer"
                title="Desfazer (Ctrl+Z)"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={history.redo}
                disabled={!history.canRedo}
                className="rounded-md px-2 py-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                aria-label="Refazer"
                title="Refazer (Ctrl+Y)"
              >
                <Redo2 className="h-4 w-4" />
              </button>
            </div>
            <SaveBadge state={saveState} savedAt={savedAt} />
            <div className="ml-auto flex items-center gap-2">
              {state.isPublished && siteUrl && (
                <Button asChild size="sm" variant="outline">
                  <a href={siteUrl} target="_blank" rel="noopener">
                    <ExternalLink className="mr-1 h-3.5 w-3.5" /> Ver site
                  </a>
                </Button>
              )}
              <Button size="sm" onClick={doPublish} disabled={publishing}>
                {publishing ? (
                  <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Rocket className="mr-1 h-3.5 w-3.5" />
                )}
                {state.isPublished
                  ? dirtySincePublish
                    ? "Publicar mudanças"
                    : "Publicado"
                  : "Publicar"}
              </Button>
            </div>
          </div>
          <div
            className="flex-1 overflow-y-auto p-3"
            onClick={(e) => {
              // Clique fora do site (na moldura cinza) tira a escolha.
              if (e.target === e.currentTarget) setSelection(null);
            }}
          >
            <div
              ref={previewRef}
              className={cn(
                "mx-auto overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-black/5 transition-all",
                device === "celular"
                  ? "w-[390px] max-w-full"
                  : device === "tablet"
                    ? "w-[820px] max-w-full"
                    : "w-full",
              )}
            >
              <SiteRenderer doc={doc} data={data} page={page} editor={hooks} />
            </div>
          </div>
        </section>
      </div>
      <DragOverlay dropAnimation={null}>
        {dragging && dragging.kind !== "col" ? <DragChip data={dragging} doc={doc} /> : null}
      </DragOverlay>
    </DndContext>
  );
}

function DragChip({ data, doc }: { data: DragData; doc: SiteDoc }) {
  let type: BlockType | null = null;
  if (data.kind === "new") type = data.type;
  if (data.kind === "block") {
    const b = doc.pages
      .flatMap((p) => p.sections)
      .flatMap((s) => (s.type === "livre" ? s.content.columns.flatMap((c) => c.blocks) : []))
      .find((x) => x.id === data.blockId);
    type = b?.type ?? null;
  }
  if (!type) return null;
  const Icon = BLOCK_ICONS[type];
  return (
    <div className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white shadow-xl">
      <Icon className="h-4 w-4" /> {BLOCK_CATALOG[type].label}
    </div>
  );
}

function ToolBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

/** Coluna da prévia que recebe blocos soltos. */
function DropColumn({
  sectionId,
  colId,
  blockIds,
  children,
}: {
  sectionId: string;
  colId: string;
  blockIds: string[];
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `col:${colId}`,
    data: { kind: "col", sectionId, colId } satisfies DragData,
  });
  return (
    <SortableContext
      items={blockIds.map((id) => `blk:${id}`)}
      strategy={verticalListSortingStrategy}
    >
      <div ref={setNodeRef} className={cn("ds-drop", isOver && "ds-drop-over")}>
        {children}
      </div>
    </SortableContext>
  );
}

/** Bloco da prévia que se arrasta (pelo bloco todo; escolhido, pela alça) e mostra os botões dele. */
function SortableBlock({
  sectionId,
  colId,
  block,
  selected,
  first,
  last,
  onMove,
  onDuplicate,
  onRemove,
  children,
}: {
  sectionId: string;
  colId: string;
  block: Block;
  selected: boolean;
  first: boolean;
  last: boolean;
  onMove: (dir: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `blk:${block.id}`,
    data: { kind: "block", sectionId, colId, blockId: block.id } satisfies DragData,
  });
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        opacity: isDragging ? 0.35 : 1,
      }}
      className="ds-sortable"
      {...(selected ? {} : listeners)}
      {...attributes}
      tabIndex={-1}
    >
      {selected && (
        <div className="ds-block-tools" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            ref={setActivatorNodeRef}
            className="ds-grip"
            title="Arrastar"
            aria-label="Arrastar"
            {...listeners}
          >
            <GripVertical size={14} />
          </button>
          <button
            type="button"
            title="Subir"
            aria-label="Subir"
            disabled={first}
            onClick={() => onMove(-1)}
          >
            <ArrowUp size={14} />
          </button>
          <button
            type="button"
            title="Descer"
            aria-label="Descer"
            disabled={last}
            onClick={() => onMove(1)}
          >
            <ArrowDown size={14} />
          </button>
          <button
            type="button"
            title="Duplicar (Ctrl+D)"
            aria-label="Duplicar"
            onClick={onDuplicate}
          >
            <Copy size={14} />
          </button>
          <button type="button" title="Apagar (Delete)" aria-label="Apagar" onClick={onRemove}>
            <Trash2 size={14} />
          </button>
        </div>
      )}
      {children}
    </div>
  );
}

function SaveBadge({ state, savedAt }: { state: SaveState; savedAt: string | null }) {
  const time = savedAt
    ? new Date(savedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : null;
  return (
    <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
      {state === "salvando" || state === "pendente" ? (
        <>
          <Loader2 className="h-3 w-3 animate-spin" /> Salvando…
        </>
      ) : state === "erro" ? (
        <span className="text-destructive">Rascunho não salvo</span>
      ) : (
        <>
          <Check className="h-3 w-3" /> Salvo{time ? ` às ${time}` : ""}
        </>
      )}
    </span>
  );
}

// ------------------------------------------------------------------ seções da página

function SortableItem({
  section,
  onSelect,
  onToggle,
}: {
  section: Section;
  onSelect: () => void;
  onToggle: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: section.id,
  });
  const info = SECTION_CATALOG[section.type];
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-center gap-2 rounded-lg border bg-background px-2 py-2 text-sm",
        isDragging && "z-10 shadow-lg ring-2 ring-primary/40",
        section.hidden && "opacity-60",
      )}
    >
      <button
        type="button"
        className="cursor-grab touch-none p-1 text-muted-foreground hover:text-foreground active:cursor-grabbing"
        aria-label={`Arrastar ${info.label}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <button type="button" className="min-w-0 flex-1 text-left" onClick={onSelect}>
        <span className="block truncate font-medium">{info.label}</span>
        <span className="block truncate text-[11px] text-muted-foreground">
          {section.hidden
            ? "Escondida"
            : section.type === "livre"
              ? `${section.content.columns.length} coluna${section.content.columns.length > 1 ? "s" : ""} · ${section.content.columns.reduce((n, c) => n + c.blocks.length, 0)} blocos`
              : (info.variants.find((v) => v.id === section.variant)?.label ?? "")}
        </span>
      </button>
      <button
        type="button"
        onClick={onToggle}
        className="p-1 text-muted-foreground hover:text-foreground"
        aria-label={section.hidden ? "Mostrar" : "Esconder"}
        title={section.hidden ? "Mostrar no site" : "Esconder do site"}
      >
        {section.hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function SectionsList({
  page,
  onSelect,
  onChange,
  onAdd,
}: {
  page: SitePage;
  onSelect: (id: string) => void;
  onChange: (sections: Section[]) => void;
  onAdd: () => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = page.sections.findIndex((s) => s.id === e.active.id);
    const to = page.sections.findIndex((s) => s.id === e.over!.id);
    onChange(moveSection(page.sections, from, to));
  };
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Seções da página <strong>{page.title || "Página"}</strong>. Arraste para mudar a ordem;
        clique para editar (ou clique direto na prévia).
      </p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext
          items={page.sections.map((s) => s.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-1.5">
            {page.sections.map((s) => (
              <SortableItem
                key={s.id}
                section={s}
                onSelect={() => onSelect(s.id)}
                onToggle={() => onChange(updateSection(page.sections, s.id, { hidden: !s.hidden }))}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <Button type="button" variant="outline" size="sm" className="w-full" onClick={onAdd}>
        <Plus className="mr-1 h-3.5 w-3.5" /> Adicionar seção ou bloco
      </Button>
    </div>
  );
}

// ------------------------------------------------------------------ modelos

/** Miniatura do modelo: o começo do site de verdade, com os dados da academia, em escala. */
function TemplateThumb({ id, data, palette }: { id: string; data: SiteData; palette: Palette }) {
  const doc = useMemo(() => {
    const d = buildSiteFromTemplate(id, data, palette ?? null);
    const home = d.pages[0]!;
    return {
      ...d,
      pages: [{ ...home, sections: home.sections.filter((s) => !s.hidden).slice(0, 2) }],
    };
  }, [id, data, palette]);
  // A miniatura desenha o site em 1280 px e reduz para a largura do cartão.
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.2);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => entry && setScale(entry.contentRect.width / 1280));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div
      ref={box}
      className="pointer-events-none relative aspect-[16/11] overflow-hidden bg-white"
      aria-hidden
    >
      <div
        className="absolute left-0 top-0 w-[1280px] origin-top-left"
        style={{ transform: `scale(${scale})` }}
      >
        <SiteRenderer doc={doc} data={data} editor={{ selection: null, onSelect: () => {} }} />
      </div>
    </div>
  );
}

function TemplatesPanel({
  doc,
  data,
  palette,
  onPick,
}: {
  doc: SiteDoc;
  data: SiteData;
  palette: Palette;
  onPick: (id: string, fresh: boolean) => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Trocar de modelo muda o desenho das seções prontas, as fontes, os cantos e o fundo; as suas
        páginas, textos, fotos, blocos e cores continuam.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {SITE_TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => t.id !== doc.template && onPick(t.id, false)}
            className={cn(
              "overflow-hidden rounded-lg border text-left transition hover:border-primary",
              doc.template === t.id && "border-primary ring-2 ring-primary/30",
            )}
          >
            <TemplateThumb id={t.id} data={data} palette={palette} />
            <span className="block px-2 py-1.5 text-xs font-semibold">
              {t.name}
              {doc.template === t.id && (
                <span className="ml-1 font-normal text-primary">· em uso</span>
              )}
            </span>
          </button>
        ))}
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full"
        onClick={() => {
          if (
            window.confirm(
              "Montar o site de novo com o modelo atual e os textos automáticos? As páginas e o que você escreveu são trocados (dá para desfazer com Ctrl+Z).",
            )
          ) {
            onPick(doc.template, true);
          }
        }}
      >
        <Sparkles className="mr-1 h-3.5 w-3.5" /> Recomeçar com os textos automáticos
      </Button>
    </div>
  );
}

function FirstTemplate({
  data,
  palette,
  onPick,
}: {
  data: SiteData;
  palette: Palette;
  onPick: (id: string) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="max-w-2xl space-y-1">
        <h2 className="text-xl font-bold">Escolha um modelo para começar</h2>
        <p className="text-sm text-muted-foreground">
          O site já sai pronto, com as páginas Início, A academia, Horários, Planos e Contato, o
          nome, o logo e as cores da {data.academy.name}, as modalidades, a grade de horários, os
          planos e os contatos do sistema. Depois é só ajustar: arrastar blocos, trocar textos,
          cores e fotos.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
        {SITE_TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onPick(t.id)}
            className="group overflow-hidden rounded-xl border bg-card text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
          >
            <TemplateThumb id={t.id} data={data} palette={palette} />
            <div className="space-y-0.5 p-3">
              <p className="text-sm font-semibold">{t.name}</p>
              <p className="text-xs text-muted-foreground">{t.description}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ estilo do site

function StylePanel({
  theme,
  palette,
  onChange,
}: {
  theme: SiteTheme;
  palette: Palette;
  onChange: (t: Partial<SiteTheme>) => void;
}) {
  const fontOptions = Object.entries(FONTS) as [FontId, (typeof FONTS)[FontId]][];
  return (
    <div className="space-y-5">
      <p className="text-xs text-muted-foreground">
        Valem para o site todo. Para mudar as cores de uma seção ou de um bloco, clique nele na
        prévia e abra a aba Estilo.
      </p>
      <ColorField
        label="Cor principal (botões e destaques)"
        value={theme.primary}
        onChange={(primary) => onChange({ primary })}
      />
      <ColorField
        label="Cor de apoio"
        value={theme.secondary}
        onChange={(secondary) => onChange({ secondary })}
      />
      {palette !== undefined && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          disabled={!palette}
          onClick={() =>
            palette &&
            onChange({
              primary: palette.primary,
              ...(palette.secondary ? { secondary: palette.secondary } : {}),
            })
          }
        >
          {palette ? (
            <>
              <span className="mr-2 flex gap-0.5">
                <span
                  className="h-3.5 w-3.5 rounded-full border"
                  style={{ background: palette.primary }}
                />
                {palette.secondary && (
                  <span
                    className="h-3.5 w-3.5 rounded-full border"
                    style={{ background: palette.secondary }}
                  />
                )}
              </span>
              Usar as cores do logo
            </>
          ) : (
            "O logo não tem cores para ler"
          )}
        </Button>
      )}
      <Field label="Fundo">
        <Choice
          value={theme.mode}
          options={[
            ["claro", "Claro"],
            ["escuro", "Escuro"],
          ]}
          onChange={(mode) => onChange({ mode })}
        />
      </Field>
      <Field label="Cantos">
        <Choice
          value={theme.corners}
          options={[
            ["retos", "Retos"],
            ["suaves", "Suaves"],
            ["redondos", "Redondos"],
          ]}
          onChange={(corners) => onChange({ corners })}
        />
      </Field>
      <Field label="Fonte dos títulos">
        <select
          className="h-9 w-full rounded-md border bg-background px-2 text-sm"
          value={theme.headingFont}
          onChange={(e) => onChange({ headingFont: e.target.value as FontId })}
          style={{ fontFamily: FONTS[theme.headingFont].family }}
        >
          {fontOptions.map(([id, f]) => (
            <option key={id} value={id} style={{ fontFamily: f.family }}>
              {f.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Fonte do texto">
        <select
          className="h-9 w-full rounded-md border bg-background px-2 text-sm"
          value={theme.bodyFont}
          onChange={(e) => onChange({ bodyFont: e.target.value as FontId })}
          style={{ fontFamily: FONTS[theme.bodyFont].family }}
        >
          {fontOptions.map(([id, f]) => (
            <option key={id} value={id} style={{ fontFamily: f.family }}>
              {f.label}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}
