// Site da academia: blocos livres das seções em colunas (título, texto, imagem, botão, vídeo, lista, citação, número,
// espaço, divisor), os links que eles aceitam, o estilo por seção e por bloco e o texto com **negrito**/*itálico*.
// Funções puras, sem banco: o editor e o site público usam as mesmas regras.

import { z } from "zod";

export type SiteImage = { url: string; alt?: string };

// ------------------------------------------------------------------ links

/** Para onde um botão ou uma imagem leva. Nunca guarda HTML nem script: o endereço é montado na hora. */
export type SiteLink =
  | { kind: "matricula" }
  | { kind: "experimental" }
  | { kind: "whatsapp" }
  | { kind: "pagina"; pageId: string }
  | { kind: "url"; url: string }
  | { kind: "nenhum" };

export const LINK_KINDS: { id: SiteLink["kind"]; label: string }[] = [
  { id: "matricula", label: "Matrícula online" },
  { id: "experimental", label: "Aula experimental (WhatsApp)" },
  { id: "whatsapp", label: "Conversar no WhatsApp" },
  { id: "pagina", label: "Outra página do site" },
  { id: "url", label: "Endereço da internet" },
  { id: "nenhum", label: "Sem link" },
];

/** Endereço externo aceito: https, http, e-mail ou telefone. */
export function safeUrl(raw: string): string | null {
  const t = raw.trim();
  if (/^https?:\/\/[^\s"'<>]+$/i.test(t)) return t;
  if (/^mailto:[^\s"'<>]+@[^\s"'<>]+$/i.test(t)) return t;
  if (/^tel:\+?[\d\s()-]{6,20}$/i.test(t)) return t.replace(/\s/g, "");
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s"'<>]*)?$/i.test(t)) return `https://${t}`;
  return null;
}

// ------------------------------------------------------------------ estilo

export type SpaceSize = "nenhum" | "p" | "m" | "g" | "gg";
export type Align = "esquerda" | "centro" | "direita";

/** Estilo de uma seção: fundo, cor do texto, espaçamento, largura e alinhamento. */
export type SectionStyle = {
  /** padrão (do tema), faixa (fundo alternado), cor, principal, apoio ou imagem. */
  bg?: "padrao" | "faixa" | "cor" | "principal" | "apoio" | "imagem";
  bgColor?: string;
  bgImage?: SiteImage | null;
  /** Escurecer a imagem de fundo (0 a 90%) para o texto aparecer. */
  overlay?: number;
  /** Cor do texto; sem ela, o site escolhe branco ou preto pelo fundo. */
  text?: string | null;
  /** Cor dos títulos e destaques nesta seção. */
  accent?: string | null;
  padding?: SpaceSize;
  width?: "normal" | "largo" | "cheio";
  align?: Align;
};

/** Estilo de um bloco. */
export type BlockStyle = {
  align?: Align;
  color?: string | null;
  bg?: string | null;
  size?: "p" | "m" | "g" | "gg";
  spaceBelow?: SpaceSize;
};

// ------------------------------------------------------------------ blocos

export type BlockType =
  | "titulo"
  | "texto"
  | "imagem"
  | "botao"
  | "video"
  | "lista"
  | "citacao"
  | "numero"
  | "espaco"
  | "divisor";

export type BlockData = {
  titulo: { text: string; level: 1 | 2 | 3; eyebrow: string };
  texto: { text: string };
  imagem: {
    image: SiteImage | null;
    shape: "livre" | "quadrada" | "paisagem" | "retrato" | "circulo";
    link: SiteLink;
    caption: string;
  };
  botao: { label: string; link: SiteLink; variant: "cheio" | "contorno" | "claro"; full: boolean };
  video: { url: string };
  lista: { items: string[]; icon: "check" | "ponto" | "numero" | "estrela" };
  citacao: { text: string; author: string };
  numero: { value: string; label: string };
  espaco: { size: SpaceSize };
  divisor: { thickness: 1 | 2 | 4; width: "curto" | "inteiro" };
};

export type Block<T extends BlockType = BlockType> = {
  [K in T]: { id: string; type: K; data: BlockData[K]; style?: BlockStyle };
}[T];

export const BLOCK_CATALOG: Record<BlockType, { label: string; hint: string }> = {
  titulo: { label: "Título", hint: "Chamada grande, com sobretítulo opcional" },
  texto: { label: "Texto", hint: "Parágrafos, com **negrito** e *itálico*" },
  imagem: { label: "Imagem", hint: "Foto com formato, legenda e link" },
  botao: { label: "Botão", hint: "Matrícula, WhatsApp, outra página ou link" },
  video: { label: "Vídeo", hint: "YouTube ou Vimeo" },
  lista: { label: "Lista", hint: "Itens com ✓, ponto, número ou estrela" },
  citacao: { label: "Citação", hint: "Depoimento ou frase em destaque" },
  numero: { label: "Número", hint: "Um número grande com legenda (ex.: 15 anos)" },
  espaco: { label: "Espaço", hint: "Respiro entre blocos" },
  divisor: { label: "Divisor", hint: "Linha separando blocos" },
};

export const BLOCK_TYPES = Object.keys(BLOCK_CATALOG) as BlockType[];

export function defaultBlockData<T extends BlockType>(type: T): BlockData[T] {
  const all: { [K in BlockType]: BlockData[K] } = {
    titulo: { text: "Escreva o título", level: 2, eyebrow: "" },
    texto: {
      text: "Escreva aqui o seu texto. Use **negrito** para destacar e *itálico* para dar ênfase.",
    },
    imagem: { image: null, shape: "paisagem", link: { kind: "nenhum" }, caption: "" },
    botao: { label: "Quero treinar", link: { kind: "matricula" }, variant: "cheio", full: false },
    video: { url: "" },
    lista: { items: ["Primeiro item", "Segundo item", "Terceiro item"], icon: "check" },
    citacao: { text: "O melhor lugar para treinar da cidade.", author: "Aluno" },
    numero: { value: "10+", label: "anos de tatame" },
    espaco: { size: "m" },
    divisor: { thickness: 1, width: "inteiro" },
  };
  return structuredClone(all[type]) as BlockData[T];
}

// ------------------------------------------------------------------ colunas

export type LayoutId = "1" | "1-1" | "2-1" | "1-2" | "1-1-1" | "1-1-1-1";

export const LAYOUTS: { id: LayoutId; label: string; cols: number }[] = [
  { id: "1", label: "1 coluna", cols: 1 },
  { id: "1-1", label: "2 colunas iguais", cols: 2 },
  { id: "2-1", label: "2 colunas, a 1ª maior", cols: 2 },
  { id: "1-2", label: "2 colunas, a 2ª maior", cols: 2 },
  { id: "1-1-1", label: "3 colunas", cols: 3 },
  { id: "1-1-1-1", label: "4 colunas", cols: 4 },
];

export function layoutCols(layout: LayoutId): number {
  return LAYOUTS.find((l) => l.id === layout)?.cols ?? 1;
}

export type Column = { id: string; blocks: Block[] };

/** Conteúdo da seção livre (tipo "livre"). */
export type FreeContent = { layout: LayoutId; columns: Column[]; vAlign: "topo" | "centro" };

// ------------------------------------------------------------------ ids

let seq = 0;
export function newId(prefix: string, taken: Iterable<string> = []): string {
  const used = new Set(taken);
  let id = "";
  do {
    seq += 1;
    id = `${prefix}-${Date.now().toString(36).slice(-4)}${seq.toString(36)}${Math.floor(
      Math.random() * 36,
    ).toString(36)}`;
  } while (used.has(id));
  return id;
}

export function newBlock<T extends BlockType>(type: T, data?: Partial<BlockData[T]>): Block<T> {
  return {
    id: newId("b"),
    type,
    data: { ...defaultBlockData(type), ...(data ?? {}) },
  } as Block<T>;
}

/** Troca o número de colunas sem perder blocos: os das colunas que somem vão para a última que fica. */
export function setLayout(content: FreeContent, layout: LayoutId): FreeContent {
  const n = layoutCols(layout);
  const cols = content.columns.slice(0, n).map((c) => ({ ...c, blocks: c.blocks.slice() }));
  while (cols.length < n) cols.push({ id: newId("c"), blocks: [] });
  const extra = content.columns.slice(n).flatMap((c) => c.blocks);
  if (extra.length) cols[n - 1] = { ...cols[n - 1]!, blocks: [...cols[n - 1]!.blocks, ...extra] };
  return { ...content, layout, columns: cols };
}

export function freeContent(layout: LayoutId, blocks: Block[][] = []): FreeContent {
  const n = layoutCols(layout);
  return {
    layout,
    vAlign: "topo",
    columns: Array.from({ length: n }, (_, i) => ({ id: newId("c"), blocks: blocks[i] ?? [] })),
  };
}

/** Onde está um bloco: coluna e posição. */
export function locateBlock(
  content: FreeContent,
  blockId: string,
): { col: number; index: number } | null {
  for (let col = 0; col < content.columns.length; col++) {
    const index = content.columns[col]!.blocks.findIndex((b) => b.id === blockId);
    if (index >= 0) return { col, index };
  }
  return null;
}

export function updateBlock(
  content: FreeContent,
  blockId: string,
  fn: (b: Block) => Block,
): FreeContent {
  return {
    ...content,
    columns: content.columns.map((c) => ({
      ...c,
      blocks: c.blocks.map((b) => (b.id === blockId ? fn(b) : b)),
    })),
  };
}

export function removeBlock(content: FreeContent, blockId: string): FreeContent {
  return {
    ...content,
    columns: content.columns.map((c) => ({
      ...c,
      blocks: c.blocks.filter((b) => b.id !== blockId),
    })),
  };
}

/** Coloca um bloco na coluna `colId`, na posição `index` (no fim, se faltar). */
export function insertBlock(
  content: FreeContent,
  colId: string,
  block: Block,
  index?: number,
): FreeContent {
  return {
    ...content,
    columns: content.columns.map((c) => {
      if (c.id !== colId) return c;
      const blocks = c.blocks.slice();
      blocks.splice(index ?? blocks.length, 0, block);
      return { ...c, blocks };
    }),
  };
}

/**
 * Move um bloco para outra coluna/posição (arrastar e soltar). `toIndex` é a posição final do bloco na coluna de
 * destino (como o arrayMove do dnd-kit): tira o bloco e coloca ali.
 */
export function moveBlock(
  content: FreeContent,
  blockId: string,
  toColId: string,
  toIndex: number,
): FreeContent {
  const at = locateBlock(content, blockId);
  if (!at) return content;
  const block = content.columns[at.col]!.blocks[at.index]!;
  return insertBlock(removeBlock(content, blockId), toColId, block, Math.max(0, toIndex));
}

export function duplicateBlock(content: FreeContent, blockId: string): FreeContent {
  const at = locateBlock(content, blockId);
  if (!at) return content;
  const col = content.columns[at.col]!;
  const copy = { ...structuredClone(col.blocks[at.index]!), id: newId("b") };
  return insertBlock(content, col.id, copy, at.index + 1);
}

/** Blocos novos com ids novos (para duplicar uma seção inteira). */
export function cloneFreeContent(content: FreeContent): FreeContent {
  return {
    ...content,
    columns: content.columns.map((c) => ({
      id: newId("c"),
      blocks: c.blocks.map((b) => ({ ...structuredClone(b), id: newId("b") })),
    })),
  };
}

// ------------------------------------------------------------------ vídeo

/** Endereço de incorporação do YouTube ou do Vimeo a partir do link que o dono cola; null se não for um deles. */
export function videoEmbedUrl(raw: string): string | null {
  const t = raw.trim();
  const yt =
    t.match(
      /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i,
    ) ?? null;
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vm = t.match(/vimeo\.com\/(?:video\/)?(\d{6,12})/i);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
  return null;
}

// ------------------------------------------------------------------ texto com marcação simples

export type TextRun = { text: string; bold?: boolean; italic?: boolean };

/** "**negrito**" e "*itálico*" em pedaços; o resto é texto puro (nunca HTML). */
export function parseInline(text: string): TextRun[] {
  const out: TextRun[] = [];
  const re = /\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ text: m[1], bold: true });
    else out.push({ text: m[2]!, italic: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** Parágrafos (linha em branco separa) e quebras de linha dentro deles. */
export function paragraphs(text: string): string[] {
  return text
    .replace(/\r/g, "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

// ------------------------------------------------------------------ validação

const HEX = /^#[0-9a-f]{6}$/i;
const hex = z.string().regex(HEX);
const short = (max: number) => z.string().max(max);
const imageSchema = z.object({ url: z.string().url().max(600), alt: short(160).optional() });
const space = z.enum(["nenhum", "p", "m", "g", "gg"]);
const align = z.enum(["esquerda", "centro", "direita"]);

export const linkSchema: z.ZodType<SiteLink> = z.union([
  z.object({ kind: z.literal("matricula") }),
  z.object({ kind: z.literal("experimental") }),
  z.object({ kind: z.literal("whatsapp") }),
  z.object({ kind: z.literal("nenhum") }),
  z.object({ kind: z.literal("pagina"), pageId: z.string().min(1).max(40) }),
  z.object({
    kind: z.literal("url"),
    url: z
      .string()
      .max(600)
      .refine((u) => u === "" || safeUrl(u) !== null, "Link inválido"),
  }),
]);

export const sectionStyleSchema: z.ZodType<SectionStyle> = z.object({
  bg: z.enum(["padrao", "faixa", "cor", "principal", "apoio", "imagem"]).optional(),
  bgColor: hex.optional(),
  bgImage: imageSchema.nullable().optional(),
  overlay: z.number().int().min(0).max(90).optional(),
  text: hex.nullable().optional(),
  accent: hex.nullable().optional(),
  padding: space.optional(),
  width: z.enum(["normal", "largo", "cheio"]).optional(),
  align: align.optional(),
});

const blockStyleSchema: z.ZodType<BlockStyle> = z.object({
  align: align.optional(),
  color: hex.nullable().optional(),
  bg: hex.nullable().optional(),
  size: z.enum(["p", "m", "g", "gg"]).optional(),
  spaceBelow: space.optional(),
});

const blockDataSchemas: { [K in BlockType]: z.ZodType<BlockData[K]> } = {
  titulo: z.object({
    text: short(200),
    level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    eyebrow: short(60),
  }),
  texto: z.object({ text: short(5000) }),
  imagem: z.object({
    image: imageSchema.nullable(),
    shape: z.enum(["livre", "quadrada", "paisagem", "retrato", "circulo"]),
    link: linkSchema,
    caption: short(200),
  }),
  botao: z.object({
    label: short(50),
    link: linkSchema,
    variant: z.enum(["cheio", "contorno", "claro"]),
    full: z.boolean(),
  }),
  video: z.object({ url: short(300) }),
  lista: z.object({
    items: z.array(short(200)).max(20),
    icon: z.enum(["check", "ponto", "numero", "estrela"]),
  }),
  citacao: z.object({ text: short(600), author: short(80) }),
  numero: z.object({ value: short(16), label: short(80) }),
  espaco: z.object({ size: space }),
  divisor: z.object({
    thickness: z.union([z.literal(1), z.literal(2), z.literal(4)]),
    width: z.enum(["curto", "inteiro"]),
  }),
};

const blockSchema = z
  .object({
    id: z.string().min(1).max(40),
    type: z.enum(BLOCK_TYPES as [BlockType, ...BlockType[]]),
    data: z.unknown(),
    style: blockStyleSchema.optional(),
  })
  .superRefine((b, ctx) => {
    const r = blockDataSchemas[b.type].safeParse(b.data);
    if (!r.success)
      ctx.addIssue({ code: "custom", message: `Bloco ${BLOCK_CATALOG[b.type].label} inválido` });
  });

export const freeContentSchema: z.ZodType<FreeContent> = z
  .object({
    layout: z.enum(LAYOUTS.map((l) => l.id) as [LayoutId, ...LayoutId[]]),
    vAlign: z.enum(["topo", "centro"]),
    columns: z
      .array(z.object({ id: z.string().min(1).max(40), blocks: z.array(blockSchema).max(30) }))
      .min(1)
      .max(4),
  })
  .superRefine((c, ctx) => {
    if (c.columns.length !== layoutCols(c.layout))
      ctx.addIssue({ code: "custom", message: "Número de colunas diferente do arranjo" });
  }) as unknown as z.ZodType<FreeContent>;
