// Editor do Site da academia (Comercial › Site da academia): o dono escolhe um dos 10 modelos, arrasta as seções,
// escreve os textos, envia as fotos e ajusta cores e fontes, vendo a prévia ao lado. O rascunho salva sozinho; o site
// no ar só muda ao publicar (com a assinatura do site em dia).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  GripVertical,
  LayoutTemplate,
  Loader2,
  Monitor,
  Palette,
  Plus,
  Rocket,
  Smartphone,
  Sparkles,
  Trash2,
  Rows3,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { SiteRenderer } from "@/components/dojo/site/SiteRenderer";
import {
  FONTS,
  SECTION_CATALOG,
  SECTION_TYPES,
  canAddSection,
  googleFontsHref,
  moveSection,
  newSectionId,
  updateSection,
  type FontId,
  type Section,
  type SectionType,
  type SiteDoc,
  type SiteTheme,
} from "@/lib/dojo/site/site-doc";
import type { SiteData } from "@/lib/dojo/site/site-data";
import {
  SITE_TEMPLATES,
  applyTemplate,
  buildSiteFromTemplate,
  defaultContent,
  findTemplate,
} from "@/lib/dojo/site/site-templates";
import { publishSite, saveSiteDraft, type SiteEditorState } from "@/lib/dojo/site/site.functions";
import { Field, SectionForm, VariantPicker } from "./SectionForm";
import { PublishPanel } from "./PublishPanel";
import { readLogoPalette } from "./site-images";

type Tab = "secoes" | "modelos" | "estilo" | "publicar";
type SaveState = "salvo" | "salvando" | "pendente" | "erro";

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

export function SiteEditor({ state }: { state: SiteEditorState & { data: SiteData } }) {
  const data = state.data;
  const qc = useQueryClient();
  const save = useServerFn(saveSiteDraft);
  const publish = useServerFn(publishSite);
  const [doc, setDoc] = useState<SiteDoc | null>(state.draft);
  const [tab, setTab] = useState<Tab>(state.draft ? "secoes" : "modelos");
  const [selected, setSelected] = useState<string | null>(null);
  const [device, setDevice] = useState<"desktop" | "celular">("desktop");
  const [saveState, setSaveState] = useState<SaveState>("salvo");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [dirtySincePublish, setDirtySincePublish] = useState(
    state.hasChanges || !state.isPublished,
  );
  const [palette, setPalette] = useState<
    { primary: string; secondary: string | null } | null | undefined
  >(undefined);
  const first = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  useGoogleFonts(ALL_FONTS_HREF);

  // Cores do logo: lidas uma vez, para o modelo pronto e o botão "Usar as cores do logo".
  useEffect(() => {
    let alive = true;
    readLogoPalette(data.academy.logoUrl).then((p) => alive && setPalette(p));
    return () => {
      alive = false;
    };
  }, [data.academy.logoUrl]);

  // Rascunho salva sozinho 1,2 s depois da última mudança.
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

  const change = (fn: (d: SiteDoc) => SiteDoc) => setDoc((d) => (d ? fn(d) : d));

  const chooseTemplate = (id: string, fresh: boolean) => {
    if (!doc || fresh) {
      setDoc(buildSiteFromTemplate(id, data, palette ?? null));
      setSelected(null);
      setTab("secoes");
      toast.success(`Modelo ${findTemplate(id).name} aplicado`);
      return;
    }
    setDoc(applyTemplate(doc, id, data));
    toast.success(`Modelo ${findTemplate(id).name} aplicado, com os seus textos e fotos`);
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
      if (/assinatura/i.test(msg)) setTab("publicar");
    } finally {
      setPublishing(false);
    }
  };

  const onSelectFromPreview = (id: string) => {
    setSelected(id);
    setTab("secoes");
  };

  useEffect(() => {
    // Ao escolher uma seção na lista, rola a prévia até ela.
    if (!selected || !previewRef.current) return;
    const el = previewRef.current.querySelector(
      `[data-secao="${globalThis.CSS.escape(selected)}"]`,
    );
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected]);

  if (!doc) {
    return (
      <FirstTemplate data={data} palette={palette} onPick={(id) => chooseTemplate(id, true)} />
    );
  }

  const fonts = googleFontsHref(doc.theme);
  const selectedSection = doc.sections.find((s) => s.id === selected) ?? null;

  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col gap-3 lg:h-[calc(100vh-8rem)] lg:flex-row">
      {fonts && <link rel="stylesheet" href={fonts} />}
      {/* Painel */}
      <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-xl border bg-card lg:w-[360px]">
        <div className="grid grid-cols-4 border-b text-[11px] font-medium">
          {(
            [
              ["secoes", "Seções", Rows3],
              ["modelos", "Modelos", LayoutTemplate],
              ["estilo", "Estilo", Palette],
              ["publicar", "Publicar", Rocket],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                "flex flex-col items-center gap-0.5 border-b-2 px-1 py-2 transition",
                tab === id
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {tab === "secoes" &&
            (selectedSection ? (
              <SectionPanel
                section={selectedSection}
                data={data}
                onBack={() => setSelected(null)}
                onChange={(patch) =>
                  change((d) => ({
                    ...d,
                    sections: updateSection(d.sections, selectedSection.id, patch as never),
                  }))
                }
                onRemove={() => {
                  change((d) => ({
                    ...d,
                    sections: d.sections.filter((s) => s.id !== selectedSection.id),
                  }));
                  setSelected(null);
                }}
              />
            ) : (
              <SectionsList
                doc={doc}
                data={data}
                onSelect={setSelected}
                onChange={(sections) => change((d) => ({ ...d, sections }))}
              />
            ))}
          {tab === "modelos" && (
            <TemplatesPanel doc={doc} data={data} palette={palette} onPick={chooseTemplate} />
          )}
          {tab === "estilo" && (
            <StylePanel
              theme={doc.theme}
              palette={palette}
              onChange={(theme) => change((d) => ({ ...d, theme: { ...d.theme, ...theme } }))}
            />
          )}
          {tab === "publicar" && (
            <PublishPanel
              state={state}
              seo={doc.seo}
              onSeo={(seo) => change((d) => ({ ...d, seo: { ...d.seo, ...seo } }))}
            />
          )}
        </div>
      </aside>

      {/* Prévia */}
      <section className="flex min-h-[70vh] flex-1 flex-col overflow-hidden rounded-xl border bg-muted/40">
        <div className="flex flex-wrap items-center gap-2 border-b bg-card px-3 py-2">
          <div className="flex rounded-lg border p-0.5">
            <button
              type="button"
              onClick={() => setDevice("desktop")}
              className={cn(
                "rounded-md px-2 py-1",
                device === "desktop"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground",
              )}
              aria-label="Prévia no computador"
            >
              <Monitor className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setDevice("celular")}
              className={cn(
                "rounded-md px-2 py-1",
                device === "celular"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground",
              )}
              aria-label="Prévia no celular"
            >
              <Smartphone className="h-4 w-4" />
            </button>
          </div>
          <SaveBadge state={saveState} savedAt={savedAt} />
          <div className="ml-auto flex items-center gap-2">
            {state.isPublished && state.url && (
              <Button asChild size="sm" variant="outline">
                <a href={state.url} target="_blank" rel="noopener">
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
        <div className="flex-1 overflow-y-auto p-3">
          <div
            ref={previewRef}
            className={cn(
              "mx-auto overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-black/5 transition-all",
              device === "celular" ? "w-[390px] max-w-full" : "w-full",
            )}
          >
            <SiteRenderer
              doc={doc}
              data={data}
              editor={{ selectedId: selected, onSelect: onSelectFromPreview }}
            />
          </div>
        </div>
      </section>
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
          <Loader2 className="h-3 w-3 animate-spin" /> Salvando rascunho…
        </>
      ) : state === "erro" ? (
        <span className="text-destructive">Rascunho não salvo</span>
      ) : (
        <>
          <Check className="h-3 w-3" /> Rascunho salvo{time ? ` às ${time}` : ""}
        </>
      )}
    </span>
  );
}

// ------------------------------------------------------------------ seções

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
        aria-label={`Arrastar ${SECTION_CATALOG[section.type].label}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <button type="button" className="min-w-0 flex-1 text-left" onClick={onSelect}>
        <span className="block truncate font-medium">{SECTION_CATALOG[section.type].label}</span>
        <span className="block truncate text-[11px] text-muted-foreground">
          {section.hidden
            ? "Escondida"
            : (SECTION_CATALOG[section.type].variants.find((v) => v.id === section.variant)
                ?.label ?? "")}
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
  doc,
  data,
  onSelect,
  onChange,
}: {
  doc: SiteDoc;
  data: SiteData;
  onSelect: (id: string) => void;
  onChange: (sections: Section[]) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [adding, setAdding] = useState(false);
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = doc.sections.findIndex((s) => s.id === e.active.id);
    const to = doc.sections.findIndex((s) => s.id === e.over!.id);
    onChange(moveSection(doc.sections, from, to));
  };
  const missing = SECTION_TYPES.filter((t) => canAddSection(doc.sections, t));
  const add = (type: SectionType) => {
    const t = findTemplate(doc.template);
    const section = {
      id: newSectionId(
        type,
        doc.sections.map((s) => s.id),
      ),
      type,
      variant: SECTION_CATALOG[type].variants[0]!.id,
      hidden: false,
      content: defaultContent(type, data, t.tone),
    } as Section;
    onChange([...doc.sections, section]);
    setAdding(false);
    onSelect(section.id);
  };
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Arraste para mudar a ordem. Clique para editar, ou clique direto na prévia.
      </p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext
          items={doc.sections.map((s) => s.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-1.5">
            {doc.sections.map((s) => (
              <SortableItem
                key={s.id}
                section={s}
                onSelect={() => onSelect(s.id)}
                onToggle={() => onChange(updateSection(doc.sections, s.id, { hidden: !s.hidden }))}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      {missing.length > 0 &&
        (adding ? (
          <div className="space-y-1.5 rounded-lg border p-2">
            {missing.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => add(t)}
                className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-muted"
              >
                <span className="block text-sm font-medium">{SECTION_CATALOG[t].label}</span>
                <span className="block text-[11px] text-muted-foreground">
                  {SECTION_CATALOG[t].hint}
                </span>
              </button>
            ))}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="w-full"
              onClick={() => setAdding(false)}
            >
              Cancelar
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => setAdding(true)}
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> Adicionar seção
          </Button>
        ))}
    </div>
  );
}

function SectionPanel({
  section,
  data,
  onBack,
  onChange,
  onRemove,
}: {
  section: Section;
  data: SiteData;
  onBack: () => void;
  onChange: (patch: {
    variant?: string;
    hidden?: boolean;
    content?: Record<string, unknown>;
  }) => void;
  onRemove: () => void;
}) {
  const info = SECTION_CATALOG[section.type];
  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Todas as seções
      </button>
      <div>
        <h3 className="text-base font-semibold">{info.label}</h3>
        <p className="text-xs text-muted-foreground">{info.hint}</p>
      </div>
      <VariantPicker section={section} onChange={(variant) => onChange({ variant })} />
      <SectionForm section={section} data={data} onPatch={(content) => onChange({ content })} />
      <div className="flex gap-2 border-t pt-4">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={() => onChange({ hidden: !section.hidden })}
        >
          {section.hidden ? (
            <Eye className="mr-1 h-3.5 w-3.5" />
          ) : (
            <EyeOff className="mr-1 h-3.5 w-3.5" />
          )}
          {section.hidden ? "Mostrar" : "Esconder"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1 text-destructive hover:text-destructive"
          onClick={() => {
            if (window.confirm(`Tirar a seção ${info.label} da página? Os textos dela se perdem.`))
              onRemove();
          }}
        >
          <Trash2 className="mr-1 h-3.5 w-3.5" /> Tirar da página
        </Button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ modelos

/** Miniatura do modelo: o começo do site de verdade, com os dados da academia, em escala. */
function TemplateThumb({
  id,
  data,
  palette,
}: {
  id: string;
  data: SiteData;
  palette: { primary: string; secondary: string | null } | null | undefined;
}) {
  const doc = useMemo(() => {
    const d = buildSiteFromTemplate(id, data, palette ?? null);
    return { ...d, sections: d.sections.filter((s) => !s.hidden).slice(0, 2) };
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
        <SiteRenderer doc={doc} data={data} editor={{ selectedId: null, onSelect: () => {} }} />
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
  palette: { primary: string; secondary: string | null } | null | undefined;
  onPick: (id: string, fresh: boolean) => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Trocar de modelo muda o desenho, as fontes e os cantos; os seus textos, fotos e cores
        continuam.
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
              "Montar a página de novo com o modelo atual e os textos automáticos? O que você escreveu se perde.",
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
  palette: { primary: string; secondary: string | null } | null | undefined;
  onPick: (id: string) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="max-w-2xl space-y-1">
        <h2 className="text-xl font-bold">Escolha um modelo para começar</h2>
        <p className="text-sm text-muted-foreground">
          A página já sai pronta com o nome, o logo e as cores da {data.academy.name}, as
          modalidades, a grade de horários, os planos e os contatos do sistema. Depois é só ajustar
          os textos e colocar as fotos.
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

// ------------------------------------------------------------------ estilo

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-12 cursor-pointer rounded-md border bg-background p-1"
          aria-label={label}
        />
        <Input
          value={text}
          maxLength={7}
          className="font-mono text-sm"
          onChange={(e) => {
            setText(e.target.value);
            if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) onChange(e.target.value.toLowerCase());
          }}
        />
      </div>
    </Field>
  );
}

function Choice<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      className="grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          className={cn(
            "rounded-md border px-2 py-1.5 text-xs",
            value === id
              ? "border-primary bg-primary/10 font-semibold text-primary"
              : "hover:border-primary/50",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function StylePanel({
  theme,
  palette,
  onChange,
}: {
  theme: SiteTheme;
  palette: { primary: string; secondary: string | null } | null | undefined;
  onChange: (t: Partial<SiteTheme>) => void;
}) {
  const fontOptions = Object.entries(FONTS) as [FontId, (typeof FONTS)[FontId]][];
  return (
    <div className="space-y-5">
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
