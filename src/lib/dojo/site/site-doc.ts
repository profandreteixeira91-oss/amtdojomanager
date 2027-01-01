// Site da academia: formato do site que o dono monta no editor e que o site público desenha.
//
// Versão 2 (31/12/2026): várias páginas (Início, Sobre, Horários…), cada uma com seções. Há as seções prontas
// (capa, grade, planos…) e a seção livre, em colunas com blocos (site-blocks.ts); toda seção aceita estilo próprio
// (fundo, cores, espaçamento). O documento guarda só o que o dono escolhe (modelo, cores, fontes, páginas, textos e
// fotos). O que muda no sistema (grade de horários, planos, modalidades, professores, unidades, contatos) é lido na
// hora de mostrar a página, então o site nunca fica desatualizado. Funções puras, sem banco. O documento da versão 1
// (uma página só) é convertido na leitura (`parseSiteDoc`).

import { z } from "zod";
import {
  freeContentSchema,
  newId,
  sectionStyleSchema,
  type FreeContent,
  type SectionStyle,
  type SiteImage,
} from "./site-blocks";
import { validPageSlug } from "./site-host";

export type { SiteImage } from "./site-blocks";
export { RESERVED_PAGE_SLUGS, validPageSlug } from "./site-host";

export const SITE_DOC_VERSION = 2;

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
  | "contato"
  | "livre";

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
  /** Seção livre: colunas com blocos (título, texto, imagem, botão…). */
  livre: FreeContent;
};

export type Section<T extends SectionType = SectionType> = {
  [K in T]: {
    id: string;
    type: K;
    /** Desenho da seção (cada tipo tem 2 ou 3). */
    variant: string;
    hidden: boolean;
    content: SectionContent[K];
    /** Fundo, cores, espaçamento e largura desta seção (sem ele, o do tema). */
    style?: SectionStyle;
  };
}[T];

export type SiteSeo = { title: string; description: string };

/** Uma página do site. A primeira é o Início (slug vazio, endereço "/"). */
export type SitePage = {
  id: string;
  /** Pedaço do endereço: "horarios" → /horarios. Vazio só no Início. */
  slug: string;
  /** Nome no menu e no título da aba. */
  title: string;
  /** Aparece no menu do topo. */
  menu: boolean;
  sections: Section[];
  /** Título e descrição para o Google desta página; vazio usa os do site. */
  seo?: SiteSeo;
};

export type SiteDoc = {
  version: typeof SITE_DOC_VERSION;
  template: string;
  theme: SiteTheme;
  pages: SitePage[];
  seo: SiteSeo;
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
    hint: "Os planos ativos (menos os de R$ 0), com o botão de matrícula",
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
  livre: {
    label: "Seção livre",
    hint: "Colunas com os blocos que você quiser: textos, imagens, botões, vídeos…",
    variants: [{ id: "colunas", label: "Colunas" }],
    multiple: true,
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
  livre: freeContentSchema,
};

const sectionSchema = z
  .object({
    id: z.string().min(1).max(40),
    type: z.enum(SECTION_TYPES as [SectionType, ...SectionType[]]),
    variant: z.string().max(30),
    hidden: z.boolean(),
    content: z.unknown(),
    style: sectionStyleSchema.optional(),
  })
  .superRefine((s, ctx) => {
    if (!SECTION_CATALOG[s.type].variants.some((v) => v.id === s.variant)) {
      ctx.addIssue({ code: "custom", message: `Desenho inválido para ${s.type}` });
    }
    const r = contentSchemas[s.type].safeParse(s.content);
    if (!r.success) ctx.addIssue({ code: "custom", message: `Conteúdo inválido em ${s.type}` });
  });

const fontIds = Object.keys(FONTS) as [FontId, ...FontId[]];

const themeSchema = z.object({
  primary: z.string().regex(HEX),
  secondary: z.string().regex(HEX),
  mode: z.enum(["claro", "escuro"]),
  headingFont: z.enum(fontIds),
  bodyFont: z.enum(fontIds),
  corners: z.enum(["retos", "suaves", "redondos"]),
});

const seoSchema = z.object({ title: short(70), description: short(170) });

/** Limites do site inteiro (o documento vai inteiro em cada salvamento). */
export const SITE_LIMITS = { pages: 12, sectionsPerPage: 30, blocks: 400 };

const pageSchema = z.object({
  id: z.string().min(1).max(40),
  slug: z.string().max(40),
  title: short(40),
  menu: z.boolean(),
  sections: z.array(sectionSchema).max(SITE_LIMITS.sectionsPerPage),
  seo: seoSchema.optional(),
});

export const siteDocSchema = z
  .object({
    version: z.literal(SITE_DOC_VERSION),
    template: z.string().max(30),
    theme: themeSchema,
    pages: z.array(pageSchema).min(1).max(SITE_LIMITS.pages),
    seo: seoSchema,
  })
  .superRefine((d, ctx) => {
    if (d.pages[0]!.slug !== "")
      ctx.addIssue({ code: "custom", message: "O Início não tem endereço" });
    const slugs = new Set<string>();
    const ids = new Set<string>();
    d.pages.forEach((p, i) => {
      if (i > 0 && !validPageSlug(p.slug))
        ctx.addIssue({
          code: "custom",
          message: `Endereço inválido na página ${p.title || i + 1}`,
        });
      if (slugs.has(p.slug))
        ctx.addIssue({ code: "custom", message: `Duas páginas com o endereço /${p.slug}` });
      slugs.add(p.slug);
      if (ids.has(p.id)) ctx.addIssue({ code: "custom", message: "Página repetida" });
      ids.add(p.id);
    });
    const blocks = d.pages
      .flatMap((p) => p.sections)
      .reduce(
        (n, s) =>
          n +
          (s.type === "livre"
            ? (s.content as FreeContent).columns.reduce((k, c) => k + c.blocks.length, 0)
            : 0),
        0,
      );
    if (blocks > SITE_LIMITS.blocks)
      ctx.addIssue({ code: "custom", message: `O site passou de ${SITE_LIMITS.blocks} blocos` });
  });

/** Documento da versão 1 (uma página só) no formato atual: as seções viram o Início. */
export function migrateSiteDoc(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1 || !Array.isArray(r.sections)) return raw;
  const { sections, ...rest } = r;
  return {
    ...rest,
    version: SITE_DOC_VERSION,
    pages: [{ id: "inicio", slug: "", title: "Início", menu: true, sections }],
  };
}

/** Confere um documento vindo do editor ou do banco; devolve o documento ou a primeira mensagem de erro. */
export function parseSiteDoc(
  raw: unknown,
): { ok: true; doc: SiteDoc } | { ok: false; error: string } {
  const r = siteDocSchema.safeParse(migrateSiteDoc(raw));
  if (!r.success) return { ok: false, error: r.error.issues[0]?.message ?? "Página inválida" };
  return { ok: true, doc: r.data as SiteDoc };
}

// ------------------------------------------------------------------ edição

/** Id curto e estável para uma seção nova. */
export function newSectionId(type: SectionType, taken: Iterable<string> = []): string {
  return newId(type, taken);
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
  patch: Partial<Pick<Section<T>, "variant" | "hidden">> & {
    content?: Partial<SectionContent[T]>;
    style?: SectionStyle;
  },
): Section[] {
  return sections.map((s) => {
    if (s.id !== id) return s;
    return {
      ...s,
      ...(patch.variant !== undefined ? { variant: patch.variant } : {}),
      ...(patch.hidden !== undefined ? { hidden: patch.hidden } : {}),
      ...(patch.style !== undefined ? { style: patch.style } : {}),
      content: { ...s.content, ...(patch.content ?? {}) },
    } as Section;
  });
}

/** Seções prontas aparecem uma vez por página; a seção livre, quantas vezes quiser. */
export function canAddSection(sections: Section[], type: SectionType): boolean {
  return SECTION_CATALOG[type].multiple === true || !sections.some((s) => s.type === type);
}

// ------------------------------------------------------------------ páginas

/** "Nossos Horários!" → "nossos-horarios". */
export function slugifyPage(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

/** Endereço livre para uma página: o slug do título, com número no fim se já existir ou for reservado. */
export function uniquePageSlug(title: string, pages: SitePage[], exceptId?: string): string {
  const base = slugifyPage(title) || "pagina";
  const taken = new Set(pages.filter((p) => p.id !== exceptId).map((p) => p.slug));
  let slug = base;
  for (let n = 2; !validPageSlug(slug) || taken.has(slug); n++) {
    slug = `${base.slice(0, 36)}-${n}`;
  }
  return slug;
}

/** Caminho da página no site: "/" no Início, "/slug" nas outras. */
export function pagePath(page: Pick<SitePage, "slug">): string {
  return page.slug ? `/${page.slug}` : "/";
}

export function findPageBySlug(doc: SiteDoc, slug: string | null | undefined): SitePage | null {
  const s = (slug ?? "").toLowerCase();
  return doc.pages.find((p) => p.slug === s) ?? null;
}

export function updatePage(doc: SiteDoc, pageId: string, fn: (p: SitePage) => SitePage): SiteDoc {
  return { ...doc, pages: doc.pages.map((p) => (p.id === pageId ? fn(p) : p)) };
}

/** Todas as seções do site (de todas as páginas). */
export function allSections(doc: SiteDoc): Section[] {
  return doc.pages.flatMap((p) => p.sections);
}
