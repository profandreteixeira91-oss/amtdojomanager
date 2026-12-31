// Site da academia: formato da página que o dono monta no editor (por seções) e que o site público desenha.
//
// O documento guarda só o que o dono escolhe (modelo, cores, fonte, ordem das seções, textos e fotos). O que muda
// no sistema (grade de horários, planos, modalidades, professores, unidades, contatos) é lido na hora de mostrar a
// página, então o site nunca fica desatualizado. Funções puras, sem banco.

import { z } from "zod";

export const SITE_DOC_VERSION = 1;

/** Seções que o dono pode arrastar para a página. */
export type SectionType =
  | "capa"
  | "sobre"
  | "modalidades"
  | "grade"
  | "planos"
  | "professores"
  | "galeria"
  | "depoimentos"
  | "experimental"
  | "localizacao"
  | "faq"
  | "contato";

export type FontId =
  | "inter"
  | "poppins"
  | "montserrat"
  | "oswald"
  | "bebas"
  | "barlow"
  | "nunito"
  | "playfair"
  | "noto-serif";

export type SiteTheme = {
  /** Cor principal (botões, destaques). */
  primary: string;
  /** Cor de apoio (faixas, detalhes). */
  secondary: string;
  /** Fundo claro ou escuro. */
  mode: "claro" | "escuro";
  /** Fonte dos títulos; o texto corrido usa `bodyFont`. */
  headingFont: FontId;
  bodyFont: FontId;
  /** Cantos: retos, suaves ou redondos. */
  corners: "retos" | "suaves" | "redondos";
};

export type SiteImage = { url: string; alt?: string };

/** Conteúdo de cada seção: só o que o dono escreve ou escolhe. */
export type SectionContent = {
  capa: {
    title: string;
    subtitle: string;
    image: SiteImage | null;
    /** Botão principal: matrícula, aula experimental ou WhatsApp. */
    cta: "matricula" | "experimental" | "whatsapp";
    ctaLabel: string;
    showLogo: boolean;
  };
  sobre: { title: string; text: string; image: SiteImage | null; highlights: string[] };
  modalidades: { title: string; subtitle: string; descriptions: Record<string, string> };
  grade: { title: string; subtitle: string; unitId: string | null };
  planos: { title: string; subtitle: string; showEnrollmentFee: boolean };
  professores: {
    title: string;
    subtitle: string;
    bios: Record<string, { bio: string; photo: SiteImage | null }>;
  };
  galeria: { title: string; images: SiteImage[] };
  depoimentos: { title: string; items: { name: string; text: string }[] };
  experimental: { title: string; text: string; ctaLabel: string };
  localizacao: { title: string; showMap: boolean };
  faq: { title: string; items: { question: string; answer: string }[] };
  contato: { title: string; text: string };
};

export type Section<T extends SectionType = SectionType> = {
  [K in T]: {
    id: string;
    type: K;
    /** Desenho da seção (cada tipo tem 2 ou 3). */
    variant: string;
    hidden: boolean;
    content: SectionContent[K];
  };
}[T];

export type SiteDoc = {
  version: typeof SITE_DOC_VERSION;
  template: string;
  theme: SiteTheme;
  sections: Section[];
  seo: { title: string; description: string };
};

/** Catálogo do editor: nome, para que serve e desenhos de cada seção. */
export const SECTION_CATALOG: Record<
  SectionType,
  { label: string; hint: string; variants: { id: string; label: string }[]; multiple?: boolean }
> = {
  capa: {
    label: "Capa",
    hint: "Abertura com o nome da academia e o botão principal",
    variants: [
      { id: "foto", label: "Foto de fundo" },
      { id: "dividida", label: "Texto e foto lado a lado" },
      { id: "centro", label: "Centralizada" },
    ],
  },
  sobre: {
    label: "Sobre",
    hint: "A história e o jeito da academia",
    variants: [
      { id: "lado", label: "Texto com foto" },
      { id: "destaques", label: "Texto com destaques" },
    ],
  },
  modalidades: {
    label: "Modalidades",
    hint: "As modalidades das turmas, lidas do sistema",
    variants: [
      { id: "cartoes", label: "Cartões" },
      { id: "lista", label: "Lista" },
    ],
  },
  grade: {
    label: "Grade de horários",
    hint: "A agenda das turmas, sempre atualizada",
    variants: [
      { id: "semana", label: "Semana em colunas" },
      { id: "dias", label: "Dia a dia" },
    ],
  },
  planos: {
    label: "Planos",
    hint: "Os planos ativos, com o botão de matrícula",
    variants: [
      { id: "cartoes", label: "Cartões" },
      { id: "tabela", label: "Tabela" },
    ],
  },
  professores: {
    label: "Professores",
    hint: "Quem dá as aulas, lido das turmas",
    variants: [
      { id: "cartoes", label: "Cartões" },
      { id: "lista", label: "Lista" },
    ],
  },
  galeria: {
    label: "Galeria",
    hint: "Fotos da academia, dos treinos e dos eventos",
    variants: [
      { id: "grade", label: "Grade" },
      { id: "mosaico", label: "Mosaico" },
    ],
  },
  depoimentos: {
    label: "Depoimentos",
    hint: "O que alunos e pais dizem",
    variants: [
      { id: "cartoes", label: "Cartões" },
      { id: "destaque", label: "Um por vez, grande" },
    ],
  },
  experimental: {
    label: "Aula experimental",
    hint: "Chamada para marcar a primeira aula",
    variants: [
      { id: "faixa", label: "Faixa colorida" },
      { id: "cartao", label: "Cartão" },
    ],
  },
  localizacao: {
    label: "Localização",
    hint: "Endereço, mapa e unidades",
    variants: [
      { id: "mapa", label: "Com mapa" },
      { id: "enderecos", label: "Só endereços" },
    ],
  },
  faq: {
    label: "Perguntas frequentes",
    hint: "Dúvidas comuns antes da matrícula",
    variants: [{ id: "lista", label: "Lista que abre" }],
  },
  contato: {
    label: "Contato",
    hint: "WhatsApp, telefone, e-mail e redes sociais",
    variants: [
      { id: "faixa", label: "Faixa" },
      { id: "cartoes", label: "Cartões" },
    ],
  },
};

export const SECTION_TYPES = Object.keys(SECTION_CATALOG) as SectionType[];

export const FONTS: Record<FontId, { label: string; family: string; google: string | null }> = {
  inter: {
    label: "Inter",
    family: '"Inter", system-ui, sans-serif',
    google: "Inter:wght@400;600;700;800",
  },
  poppins: {
    label: "Poppins",
    family: '"Poppins", system-ui, sans-serif',
    google: "Poppins:wght@400;600;700;800",
  },
  montserrat: {
    label: "Montserrat",
    family: '"Montserrat", system-ui, sans-serif',
    google: "Montserrat:wght@400;600;700;800",
  },
  oswald: {
    label: "Oswald",
    family: '"Oswald", "Arial Narrow", sans-serif',
    google: "Oswald:wght@500;600;700",
  },
  bebas: {
    label: "Bebas Neue",
    family: '"Bebas Neue", "Arial Narrow", sans-serif',
    google: "Bebas+Neue",
  },
  barlow: {
    label: "Barlow Condensed",
    family: '"Barlow Condensed", "Arial Narrow", sans-serif',
    google: "Barlow+Condensed:wght@500;600;700;800",
  },
  nunito: {
    label: "Nunito",
    family: '"Nunito", system-ui, sans-serif',
    google: "Nunito:wght@400;600;700;800",
  },
  playfair: {
    label: "Playfair Display",
    family: '"Playfair Display", Georgia, serif',
    google: "Playfair+Display:wght@600;700;800",
  },
  "noto-serif": {
    label: "Noto Serif",
    family: '"Noto Serif", Georgia, serif',
    google: "Noto+Serif:wght@400;600;700",
  },
};

/** Endereço do CSS das fontes do Google usadas no tema (uma folha só). */
export function googleFontsHref(theme: Pick<SiteTheme, "headingFont" | "bodyFont">): string | null {
  const families = [...new Set([theme.headingFont, theme.bodyFont])]
    .map((f) => FONTS[f]?.google)
    .filter((g): g is string => Boolean(g));
  if (!families.length) return null;
  return `https://fonts.googleapis.com/css2?${families.map((f) => `family=${f}`).join("&")}&display=swap`;
}

// ------------------------------------------------------------------ validação (o que vem do navegador)

const HEX = /^#[0-9a-f]{6}$/i;
const short = (max: number) => z.string().max(max);
const image = z.object({ url: z.string().url().max(600), alt: short(160).optional() }).nullable();

const contentSchemas: { [K in SectionType]: z.ZodType<SectionContent[K]> } = {
  capa: z.object({
    title: short(90),
    subtitle: short(220),
    image,
    cta: z.enum(["matricula", "experimental", "whatsapp"]),
    ctaLabel: short(40),
    showLogo: z.boolean(),
  }),
  sobre: z.object({
    title: short(90),
    text: short(2000),
    image,
    highlights: z.array(short(80)).max(6),
  }),
  modalidades: z.object({
    title: short(90),
    subtitle: short(220),
    descriptions: z.record(z.string(), short(400)),
  }),
  grade: z.object({
    title: short(90),
    subtitle: short(220),
    unitId: z.string().max(60).nullable(),
  }),
  planos: z.object({ title: short(90), subtitle: short(220), showEnrollmentFee: z.boolean() }),
  professores: z.object({
    title: short(90),
    subtitle: short(220),
    bios: z.record(z.string(), z.object({ bio: short(500), photo: image })),
  }),
  galeria: z.object({
    title: short(90),
    images: z
      .array(z.object({ url: z.string().url().max(600), alt: short(160).optional() }))
      .max(24),
  }),
  depoimentos: z.object({
    title: short(90),
    items: z.array(z.object({ name: short(60), text: short(500) })).max(12),
  }),
  experimental: z.object({ title: short(90), text: short(400), ctaLabel: short(40) }),
  localizacao: z.object({ title: short(90), showMap: z.boolean() }),
  faq: z.object({
    title: short(90),
    items: z.array(z.object({ question: short(160), answer: short(800) })).max(15),
  }),
  contato: z.object({ title: short(90), text: short(400) }),
};

const sectionSchema = z
  .object({
    id: z.string().min(1).max(40),
    type: z.enum(SECTION_TYPES as [SectionType, ...SectionType[]]),
    variant: z.string().max(30),
    hidden: z.boolean(),
    content: z.unknown(),
  })
  .superRefine((s, ctx) => {
    if (!SECTION_CATALOG[s.type].variants.some((v) => v.id === s.variant)) {
      ctx.addIssue({ code: "custom", message: `Desenho inválido para ${s.type}` });
    }
    const r = contentSchemas[s.type].safeParse(s.content);
    if (!r.success) ctx.addIssue({ code: "custom", message: `Conteúdo inválido em ${s.type}` });
  });

const fontIds = Object.keys(FONTS) as [FontId, ...FontId[]];

export const siteDocSchema = z.object({
  version: z.literal(SITE_DOC_VERSION),
  template: z.string().max(30),
  theme: z.object({
    primary: z.string().regex(HEX),
    secondary: z.string().regex(HEX),
    mode: z.enum(["claro", "escuro"]),
    headingFont: z.enum(fontIds),
    bodyFont: z.enum(fontIds),
    corners: z.enum(["retos", "suaves", "redondos"]),
  }),
  sections: z.array(sectionSchema).max(30),
  seo: z.object({ title: short(70), description: short(170) }),
});

/** Confere um documento vindo do editor; devolve o documento ou a primeira mensagem de erro. */
export function parseSiteDoc(
  raw: unknown,
): { ok: true; doc: SiteDoc } | { ok: false; error: string } {
  const r = siteDocSchema.safeParse(raw);
  if (!r.success) return { ok: false, error: r.error.issues[0]?.message ?? "Página inválida" };
  return { ok: true, doc: r.data as SiteDoc };
}

// ------------------------------------------------------------------ edição

let seq = 0;
/** Id curto e estável para uma seção nova. */
export function newSectionId(type: SectionType, taken: Iterable<string> = []): string {
  const used = new Set(taken);
  let id = "";
  do {
    seq += 1;
    id = `${type}-${Date.now().toString(36).slice(-4)}${seq.toString(36)}`;
  } while (used.has(id));
  return id;
}

/** Move a seção `from` para a posição `to` (arrastar e soltar). */
export function moveSection(sections: Section[], from: number, to: number): Section[] {
  if (from === to || from < 0 || to < 0 || from >= sections.length || to >= sections.length)
    return sections;
  const next = sections.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/** Troca o conteúdo de uma seção, mantendo o tipo. */
export function updateSection<T extends SectionType>(
  sections: Section[],
  id: string,
  patch: Partial<Pick<Section<T>, "variant" | "hidden">> & { content?: Partial<SectionContent[T]> },
): Section[] {
  return sections.map((s) => {
    if (s.id !== id) return s;
    return {
      ...s,
      ...(patch.variant !== undefined ? { variant: patch.variant } : {}),
      ...(patch.hidden !== undefined ? { hidden: patch.hidden } : {}),
      content: { ...s.content, ...(patch.content ?? {}) },
    } as Section;
  });
}

/** Seções que podem aparecer só uma vez (todas, por enquanto: a página é de apresentação). */
export function canAddSection(sections: Section[], type: SectionType): boolean {
  return SECTION_CATALOG[type].multiple === true || !sections.some((s) => s.type === type);
}
