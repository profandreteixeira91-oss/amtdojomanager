// Painel de propriedades do editor do site: o que estiver escolhido na prévia (uma seção ou um bloco), com as
// abas Conteúdo e Estilo, como nos editores de site conhecidos.

import { useState } from "react";
import { ArrowLeft, ChevronRight, Copy, Eye, EyeOff, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { SiteData } from "@/lib/dojo/site/site-data";
import {
  SECTION_CATALOG,
  type Section,
  type SitePage,
  type SiteTheme,
} from "@/lib/dojo/site/site-doc";
import {
  BLOCK_CATALOG,
  LAYOUTS,
  setLayout,
  videoEmbedUrl,
  type Block,
  type BlockData,
  type BlockStyle,
  type BlockType,
  type FreeContent,
  type LayoutId,
  type SectionStyle,
} from "@/lib/dojo/site/site-blocks";
import { Field, ImageField, SectionForm, VariantPicker } from "./SectionForm";
import { Choice, ColorField, LinkField, OptionalColorField, StringList, SubTabs } from "./controls";

const SPACES = [
  ["nenhum", "0"],
  ["p", "P"],
  ["m", "M"],
  ["g", "G"],
  ["gg", "GG"],
] as const;

// ------------------------------------------------------------------ seção

export function SectionInspector({
  section,
  page,
  pages,
  data,
  theme,
  onBack,
  onChange,
  onDuplicate,
  onRemove,
  onMoveToPage,
  onSelectBlock,
}: {
  section: Section;
  page: SitePage;
  pages: SitePage[];
  data: SiteData;
  theme: SiteTheme;
  onBack: () => void;
  onChange: (patch: {
    variant?: string;
    hidden?: boolean;
    content?: Record<string, unknown>;
    style?: SectionStyle;
  }) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onMoveToPage: (pageId: string) => void;
  onSelectBlock: (blockId: string) => void;
}) {
  const [tab, setTab] = useState<"conteudo" | "estilo">("conteudo");
  const info = SECTION_CATALOG[section.type];
  return (
    <div className="space-y-4">
      <Crumbs items={[page.title || "Página", info.label]} onBack={onBack} backLabel="Fechar" />
      <div>
        <h3 className="text-base font-semibold">{info.label}</h3>
        <p className="text-xs text-muted-foreground">{info.hint}</p>
      </div>
      <SubTabs
        value={tab}
        onChange={setTab}
        options={[
          ["conteudo", "Conteúdo"],
          ["estilo", "Estilo"],
        ]}
      />
      {tab === "conteudo" ? (
        section.type === "livre" ? (
          <FreeSectionForm
            content={section.content}
            onChange={(content) =>
              onChange({ content: content as unknown as Record<string, unknown> })
            }
            onSelectBlock={onSelectBlock}
          />
        ) : (
          <div className="space-y-4">
            <VariantPicker section={section} onChange={(variant) => onChange({ variant })} />
            <SectionForm
              section={section}
              data={data}
              onPatch={(content) => onChange({ content })}
            />
          </div>
        )
      ) : (
        <SectionStyleForm
          style={section.style ?? {}}
          theme={theme}
          onChange={(style) => onChange({ style })}
        />
      )}
      <div className="space-y-2 border-t pt-4">
        {pages.length > 1 && (
          <Field label="Mover para a página">
            <select
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value=""
              onChange={(e) => e.target.value && onMoveToPage(e.target.value)}
            >
              <option value="">Escolha…</option>
              {pages
                .filter((p) => p.id !== page.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title || "Página"}
                  </option>
                ))}
            </select>
          </Field>
        )}
        <div className="grid grid-cols-3 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange({ hidden: !section.hidden })}
          >
            {section.hidden ? (
              <Eye className="mr-1 h-3.5 w-3.5" />
            ) : (
              <EyeOff className="mr-1 h-3.5 w-3.5" />
            )}
            {section.hidden ? "Mostrar" : "Esconder"}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onDuplicate}>
            <Copy className="mr-1 h-3.5 w-3.5" /> Duplicar
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => {
              if (window.confirm(`Apagar a seção ${info.label}? O que está nela se perde.`))
                onRemove();
            }}
          >
            <Trash2 className="mr-1 h-3.5 w-3.5" /> Apagar
          </Button>
        </div>
      </div>
    </div>
  );
}

function Crumbs({
  items,
  onBack,
  backLabel,
}: {
  items: string[];
  onBack: () => void;
  backLabel: string;
}) {
  return (
    <div className="flex items-center gap-1 text-xs text-muted-foreground">
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1 rounded px-1 py-0.5 hover:bg-muted hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> {backLabel}
      </button>
      <span className="mx-1 h-3 w-px bg-border" />
      {items.map((it, i) => (
        <span key={i} className="flex min-w-0 items-center gap-1">
          {i > 0 && <ChevronRight className="h-3 w-3 shrink-0" />}
          <span className={cn("truncate", i === items.length - 1 && "font-medium text-foreground")}>
            {it}
          </span>
        </span>
      ))}
    </div>
  );
}

function LayoutIcon({ id }: { id: LayoutId }) {
  const parts = id.split("-").map(Number);
  return (
    <span className="flex h-6 w-full gap-0.5">
      {parts.map((p, i) => (
        <span key={i} className="rounded-sm bg-current opacity-30" style={{ flex: p }} />
      ))}
    </span>
  );
}

export function LayoutPicker({
  value,
  onChange,
}: {
  value?: LayoutId;
  onChange: (l: LayoutId) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {LAYOUTS.map((l) => (
        <button
          key={l.id}
          type="button"
          title={l.label}
          onClick={() => onChange(l.id)}
          className={cn(
            "rounded-md border p-2 transition",
            value === l.id
              ? "border-primary bg-primary/10 text-primary"
              : "text-foreground hover:border-primary/50",
          )}
        >
          <LayoutIcon id={l.id} />
        </button>
      ))}
    </div>
  );
}

function FreeSectionForm({
  content,
  onChange,
  onSelectBlock,
}: {
  content: FreeContent;
  onChange: (c: FreeContent) => void;
  onSelectBlock: (id: string) => void;
}) {
  return (
    <div className="space-y-4">
      <Field
        label="Colunas"
        hint="Ao tirar colunas, os blocos delas passam para a última coluna que fica."
      >
        <LayoutPicker
          value={content.layout}
          onChange={(layout) => onChange(setLayout(content, layout))}
        />
      </Field>
      <Field label="Alinhar as colunas">
        <Choice
          value={content.vAlign}
          options={[
            ["topo", "Pelo topo"],
            ["centro", "Pelo meio"],
          ]}
          onChange={(vAlign) => onChange({ ...content, vAlign })}
        />
      </Field>
      <Field
        label="Blocos"
        hint="Clique num bloco para editar. Arraste na prévia para mudar de lugar."
      >
        <div className="space-y-2">
          {content.columns.map((c, i) => (
            <div key={c.id} className="rounded-lg border p-2">
              <p className="mb-1 text-[11px] font-semibold text-muted-foreground">Coluna {i + 1}</p>
              {c.blocks.length ? (
                <div className="space-y-1">
                  {c.blocks.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onSelectBlock(b.id)}
                      className="block w-full truncate rounded-md bg-muted/60 px-2 py-1 text-left text-xs hover:bg-muted"
                    >
                      <span className="font-medium">{BLOCK_CATALOG[b.type].label}</span>
                      <span className="text-muted-foreground"> · {blockSummary(b)}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Vazia: arraste um bloco da aba Adicionar.
                </p>
              )}
            </div>
          ))}
        </div>
      </Field>
    </div>
  );
}

function blockSummary(b: Block): string {
  switch (b.type) {
    case "titulo":
    case "texto":
      return b.data.text.slice(0, 40) || "vazio";
    case "botao":
      return b.data.label;
    case "imagem":
      return b.data.image ? "com foto" : "sem foto";
    case "video":
      return b.data.url ? "com vídeo" : "sem vídeo";
    case "lista":
      return `${b.data.items.length} itens`;
    case "citacao":
      return b.data.author || b.data.text.slice(0, 30);
    case "numero":
      return `${b.data.value} ${b.data.label}`;
    default:
      return "";
  }
}

export function SectionStyleForm({
  style,
  theme,
  onChange,
}: {
  style: SectionStyle;
  theme: SiteTheme;
  onChange: (s: SectionStyle) => void;
}) {
  const set = (patch: Partial<SectionStyle>) => onChange({ ...style, ...patch });
  const bg = style.bg ?? "padrao";
  return (
    <div className="space-y-5">
      <Field label="Fundo">
        <Choice
          value={bg}
          cols={3}
          options={[
            ["padrao", "Do tema"],
            ["faixa", "Faixa"],
            ["cor", "Cor"],
            ["principal", "Cor principal"],
            ["apoio", "Cor de apoio"],
            ["imagem", "Imagem"],
          ]}
          onChange={(v) =>
            set({
              bg: v,
              ...(v === "cor" && !style.bgColor ? { bgColor: theme.primary } : {}),
            })
          }
        />
      </Field>
      {bg === "cor" && (
        <ColorField
          label="Cor do fundo"
          value={style.bgColor ?? theme.primary}
          onChange={(bgColor) => set({ bgColor })}
        />
      )}
      {bg === "imagem" && (
        <>
          <Field label="Imagem de fundo">
            <ImageField value={style.bgImage ?? null} onChange={(bgImage) => set({ bgImage })} />
          </Field>
          <Field label={`Escurecer a imagem: ${style.overlay ?? 45}%`}>
            <input
              type="range"
              min={0}
              max={90}
              step={5}
              value={style.overlay ?? 45}
              onChange={(e) => set({ overlay: Number(e.target.value) })}
              className="w-full accent-primary"
            />
          </Field>
        </>
      )}
      <OptionalColorField
        label="Cor do texto"
        value={style.text}
        fallback={theme.mode === "escuro" ? "#ffffff" : "#111827"}
        onChange={(text) => set({ text })}
      />
      <OptionalColorField
        label="Cor dos títulos e destaques"
        value={style.accent}
        fallback={theme.primary}
        autoLabel="Do tema"
        onChange={(accent) => set({ accent })}
      />
      <Field label="Espaço em cima e embaixo">
        <Choice
          value={style.padding ?? "m"}
          options={SPACES}
          onChange={(padding) => set({ padding })}
        />
      </Field>
      <Field label="Largura do conteúdo">
        <Choice
          value={style.width ?? "normal"}
          options={[
            ["normal", "Normal"],
            ["largo", "Larga"],
            ["cheio", "Tela toda"],
          ]}
          onChange={(width) => set({ width })}
        />
      </Field>
      <Field label="Alinhamento">
        <Choice
          value={style.align ?? "esquerda"}
          options={[
            ["esquerda", "À esquerda"],
            ["centro", "Centralizado"],
          ]}
          onChange={(align) => set({ align })}
        />
      </Field>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-full"
        onClick={() => onChange({})}
      >
        Voltar ao estilo do tema
      </Button>
    </div>
  );
}

// ------------------------------------------------------------------ bloco

export function BlockInspector({
  block,
  section,
  page,
  pages,
  theme,
  onBack,
  onChange,
  onDuplicate,
  onRemove,
}: {
  block: Block;
  section: Section;
  page: SitePage;
  pages: SitePage[];
  theme: SiteTheme;
  onBack: () => void;
  onChange: (b: Block) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const [tab, setTab] = useState<"conteudo" | "estilo">("conteudo");
  const info = BLOCK_CATALOG[block.type];
  const setData = (patch: Partial<BlockData[BlockType]>) =>
    onChange({ ...block, data: { ...block.data, ...patch } } as Block);
  return (
    <div className="space-y-4">
      <Crumbs
        items={[page.title || "Página", SECTION_CATALOG[section.type].label, info.label]}
        onBack={onBack}
        backLabel="Seção"
      />
      <div>
        <h3 className="text-base font-semibold">{info.label}</h3>
        <p className="text-xs text-muted-foreground">{info.hint}</p>
      </div>
      <SubTabs
        value={tab}
        onChange={setTab}
        options={[
          ["conteudo", "Conteúdo"],
          ["estilo", "Estilo"],
        ]}
      />
      {tab === "conteudo" ? (
        <BlockForm block={block} pages={pages} setData={setData} />
      ) : (
        <BlockStyleForm
          block={block}
          theme={theme}
          onChange={(style) => onChange({ ...block, style } as Block)}
        />
      )}
      <div className="grid grid-cols-2 gap-2 border-t pt-4">
        <Button type="button" variant="outline" size="sm" onClick={onDuplicate}>
          <Copy className="mr-1 h-3.5 w-3.5" /> Duplicar
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="text-destructive hover:text-destructive"
          onClick={onRemove}
        >
          <Trash2 className="mr-1 h-3.5 w-3.5" /> Apagar
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Dica: clique no texto do bloco na prévia para escrever ali mesmo. Delete apaga o bloco
        escolhido; Ctrl+Z desfaz.
      </p>
    </div>
  );
}

function BlockForm({
  block,
  pages,
  setData,
}: {
  block: Block;
  pages: SitePage[];
  setData: (patch: Record<string, unknown>) => void;
}) {
  switch (block.type) {
    case "titulo": {
      const d = block.data;
      return (
        <div className="space-y-4">
          <Field label="Título">
            <Textarea
              value={d.text}
              maxLength={200}
              rows={2}
              onChange={(e) => setData({ text: e.target.value })}
            />
          </Field>
          <Field label="Sobretítulo (opcional)" hint="Texto pequeno em cima do título.">
            <Input
              value={d.eyebrow}
              maxLength={60}
              onChange={(e) => setData({ eyebrow: e.target.value })}
            />
          </Field>
          <Field label="Tamanho">
            <Choice
              value={d.level}
              options={[
                [1, "Grande"],
                [2, "Médio"],
                [3, "Pequeno"],
              ]}
              onChange={(level) => setData({ level })}
            />
          </Field>
        </div>
      );
    }
    case "texto":
      return (
        <Field
          label="Texto"
          hint="Linha em branco separa parágrafos. **assim** fica em negrito e *assim* em itálico."
        >
          <Textarea
            value={block.data.text}
            maxLength={5000}
            rows={10}
            onChange={(e) => setData({ text: e.target.value })}
          />
        </Field>
      );
    case "imagem": {
      const d = block.data;
      return (
        <div className="space-y-4">
          <Field label="Imagem">
            <ImageField value={d.image} onChange={(image) => setData({ image })} />
          </Field>
          <Field label="Formato">
            <Choice
              value={d.shape}
              cols={3}
              options={[
                ["livre", "Original"],
                ["paisagem", "Deitada"],
                ["quadrada", "Quadrada"],
                ["retrato", "Em pé"],
                ["circulo", "Redonda"],
              ]}
              onChange={(shape) => setData({ shape })}
            />
          </Field>
          <Field label="Legenda (opcional)">
            <Input
              value={d.caption}
              maxLength={200}
              onChange={(e) => setData({ caption: e.target.value })}
            />
          </Field>
          <LinkField
            label="Ao clicar, leva para"
            value={d.link}
            pages={pages}
            onChange={(link) => setData({ link })}
          />
        </div>
      );
    }
    case "botao": {
      const d = block.data;
      return (
        <div className="space-y-4">
          <Field label="Texto do botão">
            <Input
              value={d.label}
              maxLength={50}
              onChange={(e) => setData({ label: e.target.value })}
            />
          </Field>
          <LinkField
            value={d.link}
            pages={pages}
            allowNone={false}
            onChange={(link) => setData({ link })}
          />
          <Field label="Aparência">
            <Choice
              value={d.variant}
              options={[
                ["cheio", "Cheio"],
                ["contorno", "Contorno"],
                ["claro", "Claro"],
              ]}
              onChange={(variant) => setData({ variant })}
            />
          </Field>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Ocupar a largura toda</span>
            <Switch checked={d.full} onCheckedChange={(full) => setData({ full })} />
          </div>
        </div>
      );
    }
    case "video": {
      const ok = videoEmbedUrl(block.data.url);
      return (
        <Field label="Link do vídeo" hint="Cole o endereço do vídeo no YouTube ou no Vimeo.">
          <Input
            value={block.data.url}
            maxLength={300}
            placeholder="https://www.youtube.com/watch?v=…"
            onChange={(e) => setData({ url: e.target.value })}
          />
          {block.data.url && !ok && (
            <p className="text-[11px] text-destructive">
              Não reconheci esse link do YouTube ou do Vimeo.
            </p>
          )}
        </Field>
      );
    }
    case "lista": {
      const d = block.data;
      return (
        <div className="space-y-4">
          <Field label="Marcador">
            <Choice
              value={d.icon}
              options={[
                ["check", "✓"],
                ["ponto", "•"],
                ["numero", "1."],
                ["estrela", "★"],
              ]}
              onChange={(icon) => setData({ icon })}
            />
          </Field>
          <Field label="Itens">
            <StringList items={d.items} max={20} onChange={(items) => setData({ items })} />
          </Field>
        </div>
      );
    }
    case "citacao":
      return (
        <div className="space-y-4">
          <Field label="Frase">
            <Textarea
              value={block.data.text}
              maxLength={600}
              rows={4}
              onChange={(e) => setData({ text: e.target.value })}
            />
          </Field>
          <Field label="Quem disse">
            <Input
              value={block.data.author}
              maxLength={80}
              onChange={(e) => setData({ author: e.target.value })}
            />
          </Field>
        </div>
      );
    case "numero":
      return (
        <div className="space-y-4">
          <Field label="Número" hint="Ex.: 15, 500+, 24h, 1º lugar.">
            <Input
              value={block.data.value}
              maxLength={16}
              onChange={(e) => setData({ value: e.target.value })}
            />
          </Field>
          <Field label="Legenda">
            <Input
              value={block.data.label}
              maxLength={80}
              onChange={(e) => setData({ label: e.target.value })}
            />
          </Field>
        </div>
      );
    case "espaco":
      return (
        <Field label="Altura">
          <Choice value={block.data.size} options={SPACES} onChange={(size) => setData({ size })} />
        </Field>
      );
    case "divisor":
      return (
        <div className="space-y-4">
          <Field label="Espessura">
            <Choice
              value={block.data.thickness}
              options={[
                [1, "Fina"],
                [2, "Média"],
                [4, "Grossa"],
              ]}
              onChange={(thickness) => setData({ thickness })}
            />
          </Field>
          <Field label="Largura">
            <Choice
              value={block.data.width}
              options={[
                ["curto", "Curta"],
                ["inteiro", "Inteira"],
              ]}
              onChange={(width) => setData({ width })}
            />
          </Field>
        </div>
      );
  }
}

const TEXTUAL = new Set<BlockType>(["titulo", "texto", "lista", "citacao", "numero"]);

function BlockStyleForm({
  block,
  theme,
  onChange,
}: {
  block: Block;
  theme: SiteTheme;
  onChange: (s: BlockStyle) => void;
}) {
  const style = block.style ?? {};
  const set = (patch: Partial<BlockStyle>) => onChange({ ...style, ...patch });
  return (
    <div className="space-y-5">
      {block.type !== "espaco" && (
        <Field label="Alinhamento">
          <Choice
            value={style.align}
            options={[
              ["esquerda", "Esquerda"],
              ["centro", "Centro"],
              ["direita", "Direita"],
            ]}
            onChange={(align) => set({ align })}
          />
        </Field>
      )}
      {TEXTUAL.has(block.type) && (
        <>
          <Field label="Tamanho do texto">
            <Choice
              value={style.size ?? "m"}
              options={[
                ["p", "P"],
                ["m", "M"],
                ["g", "G"],
                ["gg", "GG"],
              ]}
              onChange={(size) => set({ size })}
            />
          </Field>
          <OptionalColorField
            label="Cor do texto"
            value={style.color}
            fallback={theme.mode === "escuro" ? "#ffffff" : "#111827"}
            autoLabel="Da seção"
            onChange={(color) => set({ color })}
          />
        </>
      )}
      {block.type !== "espaco" && block.type !== "divisor" && (
        <OptionalColorField
          label="Fundo do bloco"
          value={style.bg}
          fallback={theme.mode === "escuro" ? "#1f2937" : "#f3f4f6"}
          autoLabel="Sem fundo"
          onChange={(bg) => set({ bg })}
        />
      )}
      <Field label="Espaço abaixo">
        <Choice
          value={style.spaceBelow ?? "m"}
          options={SPACES}
          onChange={(spaceBelow) => set({ spaceBelow })}
        />
      </Field>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-full"
        onClick={() => onChange({})}
      >
        Voltar ao estilo padrão
      </Button>
    </div>
  );
}
