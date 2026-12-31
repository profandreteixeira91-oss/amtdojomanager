// Os 10 modelos prontos do site e o preenchimento automático: escolhido o modelo, o site já sai com o nome, o
// logo, as cores (da academia ou tiradas do logo), as modalidades, a cidade e os textos de cada seção, repartido
// nas páginas Início, A academia, Horários, Planos e Contato. Funções puras.

import {
  newSectionId,
  SITE_DOC_VERSION,
  type FontId,
  type Section,
  type SectionContent,
  type SectionType,
  type SiteDoc,
  type SitePage,
  type SiteTheme,
} from "./site-doc";
import { freeContent, newBlock } from "./site-blocks";
import type { SiteData } from "./site-data";

type Tone = "classico" | "impacto" | "familia" | "premium";

export type SiteTemplate = {
  id: string;
  name: string;
  description: string;
  /** Para a miniatura do seletor. */
  preview: { background: string; accent: string; text: string };
  mode: SiteTheme["mode"];
  headingFont: FontId;
  bodyFont: FontId;
  corners: SiteTheme["corners"];
  /** Cores do modelo, usadas quando a academia não tem cores nem logo colorido. */
  primary: string;
  secondary: string;
  tone: Tone;
  sections: { type: SectionType; variant: string }[];
};

const S = (type: SectionType, variant: string) => ({ type, variant });

export const SITE_TEMPLATES: SiteTemplate[] = [
  {
    id: "tatame",
    name: "Tatame",
    description: "Claro e direto: foto na capa, grade e planos logo em seguida.",
    preview: { background: "#ffffff", accent: "#1d4ed8", text: "#0f172a" },
    mode: "claro",
    headingFont: "montserrat",
    bodyFont: "inter",
    corners: "suaves",
    primary: "#1d4ed8",
    secondary: "#f59e0b",
    tone: "classico",
    sections: [
      S("capa", "foto"),
      S("modalidades", "cartoes"),
      S("grade", "semana"),
      S("planos", "cartoes"),
      S("sobre", "lado"),
      S("professores", "cartoes"),
      S("depoimentos", "cartoes"),
      S("localizacao", "mapa"),
      S("contato", "faixa"),
    ],
  },
  {
    id: "dojo",
    name: "Dojo Tradicional",
    description: "Tons de papel e vermelho, títulos com serifa: tradição e disciplina.",
    preview: { background: "#f7f1e6", accent: "#b91c1c", text: "#1c1917" },
    mode: "claro",
    headingFont: "noto-serif",
    bodyFont: "inter",
    corners: "retos",
    primary: "#b91c1c",
    secondary: "#1c1917",
    tone: "classico",
    sections: [
      S("capa", "centro"),
      S("sobre", "destaques"),
      S("modalidades", "lista"),
      S("professores", "lista"),
      S("grade", "dias"),
      S("planos", "tabela"),
      S("galeria", "grade"),
      S("localizacao", "mapa"),
      S("contato", "cartoes"),
    ],
  },
  {
    id: "arena",
    name: "Arena",
    description: "Fundo escuro e letras grandes: energia de luta.",
    preview: { background: "#0b0b0f", accent: "#ef4444", text: "#f8fafc" },
    mode: "escuro",
    headingFont: "oswald",
    bodyFont: "inter",
    corners: "retos",
    primary: "#ef4444",
    secondary: "#f97316",
    tone: "impacto",
    sections: [
      S("capa", "foto"),
      S("experimental", "faixa"),
      S("modalidades", "cartoes"),
      S("grade", "semana"),
      S("professores", "cartoes"),
      S("planos", "cartoes"),
      S("galeria", "mosaico"),
      S("localizacao", "mapa"),
      S("contato", "faixa"),
    ],
  },
  {
    id: "kids",
    name: "Kids",
    description: "Colorido e arredondado, falando com os pais: segurança e diversão.",
    preview: { background: "#fffbeb", accent: "#0ea5e9", text: "#1e293b" },
    mode: "claro",
    headingFont: "nunito",
    bodyFont: "nunito",
    corners: "redondos",
    primary: "#0ea5e9",
    secondary: "#f59e0b",
    tone: "familia",
    sections: [
      S("capa", "dividida"),
      S("sobre", "destaques"),
      S("modalidades", "cartoes"),
      S("experimental", "cartao"),
      S("grade", "dias"),
      S("depoimentos", "cartoes"),
      S("faq", "lista"),
      S("planos", "cartoes"),
      S("localizacao", "mapa"),
      S("contato", "cartoes"),
    ],
  },
  {
    id: "muay-thai",
    name: "Muay Thai",
    description: "Preto, vermelho e dourado, títulos condensados.",
    preview: { background: "#111111", accent: "#dc2626", text: "#fafafa" },
    mode: "escuro",
    headingFont: "bebas",
    bodyFont: "inter",
    corners: "retos",
    primary: "#dc2626",
    secondary: "#eab308",
    tone: "impacto",
    sections: [
      S("capa", "foto"),
      S("sobre", "lado"),
      S("grade", "semana"),
      S("experimental", "faixa"),
      S("professores", "cartoes"),
      S("planos", "tabela"),
      S("galeria", "mosaico"),
      S("contato", "faixa"),
    ],
  },
  {
    id: "competicao",
    name: "Competição",
    description: "Para equipes que competem: conquistas, professores e treino forte.",
    preview: { background: "#0f172a", accent: "#22c55e", text: "#f1f5f9" },
    mode: "escuro",
    headingFont: "barlow",
    bodyFont: "inter",
    corners: "suaves",
    primary: "#22c55e",
    secondary: "#38bdf8",
    tone: "impacto",
    sections: [
      S("capa", "dividida"),
      S("sobre", "destaques"),
      S("professores", "cartoes"),
      S("modalidades", "cartoes"),
      S("grade", "semana"),
      S("galeria", "grade"),
      S("planos", "cartoes"),
      S("depoimentos", "destaque"),
      S("contato", "cartoes"),
    ],
  },
  {
    id: "minimal",
    name: "Minimalista",
    description: "Branco, muito espaço e tipografia grande: elegante e leve.",
    preview: { background: "#ffffff", accent: "#111827", text: "#111827" },
    mode: "claro",
    headingFont: "inter",
    bodyFont: "inter",
    corners: "retos",
    primary: "#111827",
    secondary: "#6b7280",
    tone: "premium",
    sections: [
      S("capa", "centro"),
      S("sobre", "lado"),
      S("modalidades", "lista"),
      S("grade", "dias"),
      S("planos", "tabela"),
      S("localizacao", "enderecos"),
      S("contato", "faixa"),
    ],
  },
  {
    id: "familia",
    name: "Família",
    description: "Tons quentes e acolhedores, para academias de bairro.",
    preview: { background: "#fff7ed", accent: "#ea580c", text: "#292524" },
    mode: "claro",
    headingFont: "poppins",
    bodyFont: "poppins",
    corners: "redondos",
    primary: "#ea580c",
    secondary: "#16a34a",
    tone: "familia",
    sections: [
      S("capa", "dividida"),
      S("sobre", "lado"),
      S("modalidades", "cartoes"),
      S("grade", "dias"),
      S("experimental", "cartao"),
      S("planos", "cartoes"),
      S("depoimentos", "cartoes"),
      S("faq", "lista"),
      S("localizacao", "mapa"),
      S("contato", "cartoes"),
    ],
  },
  {
    id: "multimodal",
    name: "Multimodalidades",
    description: "Para quem tem várias lutas: modalidades em destaque e grade completa.",
    preview: { background: "#f8fafc", accent: "#7c3aed", text: "#0f172a" },
    mode: "claro",
    headingFont: "montserrat",
    bodyFont: "inter",
    corners: "suaves",
    primary: "#7c3aed",
    secondary: "#06b6d4",
    tone: "classico",
    sections: [
      S("capa", "foto"),
      S("modalidades", "cartoes"),
      S("grade", "semana"),
      S("professores", "cartoes"),
      S("planos", "cartoes"),
      S("galeria", "grade"),
      S("faq", "lista"),
      S("localizacao", "mapa"),
      S("contato", "faixa"),
    ],
  },
  {
    id: "black",
    name: "Black Premium",
    description: "Preto e dourado com títulos elegantes: academia de alto padrão.",
    preview: { background: "#0a0a0a", accent: "#d4af37", text: "#f5f5f4" },
    mode: "escuro",
    headingFont: "playfair",
    bodyFont: "inter",
    corners: "suaves",
    primary: "#d4af37",
    secondary: "#a8a29e",
    tone: "premium",
    sections: [
      S("capa", "centro"),
      S("sobre", "lado"),
      S("professores", "cartoes"),
      S("modalidades", "lista"),
      S("grade", "semana"),
      S("planos", "tabela"),
      S("depoimentos", "destaque"),
      S("localizacao", "mapa"),
      S("contato", "cartoes"),
    ],
  },
];

export function findTemplate(id: string): SiteTemplate {
  return SITE_TEMPLATES.find((t) => t.id === id) ?? SITE_TEMPLATES[0]!;
}

// ------------------------------------------------------------------ textos automáticos

/** "Jiu-Jitsu", "Jiu-Jitsu e Judô", "Jiu-Jitsu, Judô e Muay-Thai". */
export function joinPt(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
}

function place(data: SiteData): string {
  return [data.academy.city, data.academy.state].filter(Boolean).join("/");
}

export function defaultContent<T extends SectionType>(
  type: T,
  data: SiteData,
  tone: Tone,
): SectionContent[T] {
  const name = data.academy.name;
  const mods = joinPt(data.modalities.map((m) => m.label));
  const where = place(data);
  const impact = tone === "impacto";
  const family = tone === "familia";
  const all: { [K in SectionType]: SectionContent[K] } = {
    capa: {
      title: name,
      subtitle:
        [mods, where ? `em ${where}` : ""].filter(Boolean).join(" ") ||
        (family ? "Arte marcial para toda a família" : "Treine com quem entende de arte marcial"),
      image: null,
      cta: "experimental",
      ctaLabel: impact ? "Agende sua aula grátis" : "Marque uma aula experimental",
      showLogo: true,
    },
    sobre: {
      title: family
        ? "Um lugar para crescer juntos"
        : impact
          ? "Aqui o treino é sério"
          : `Conheça a ${name}`,
      text: family
        ? `Na ${name}, cada aluno é acompanhado de perto. Disciplina, respeito e confiança para crianças, jovens e adultos${mods ? `, com aulas de ${mods}` : ""}.`
        : `A ${name} reúne professores experientes e um ambiente de respeito para você evoluir no seu ritmo${mods ? `, com aulas de ${mods}` : ""}${where ? ` em ${where}` : ""}.`,
      image: null,
      highlights: family
        ? ["Turmas por idade", "Professores graduados", "Ambiente seguro", "Primeira aula grátis"]
        : [
            "Professores graduados",
            "Turmas para todos os níveis",
            "Ambiente de respeito",
            "Aula experimental",
          ],
    },
    modalidades: {
      title: "Modalidades",
      subtitle: "Escolha a sua e venha treinar",
      descriptions: {},
    },
    grade: {
      title: "Grade de horários",
      subtitle: "Horários atualizados das turmas",
      unitId: null,
    },
    planos: {
      title: "Planos",
      subtitle: "Escolha o plano e faça a matrícula online",
      showEnrollmentFee: true,
    },
    professores: { title: "Professores", subtitle: "Quem vai te acompanhar no tatame", bios: {} },
    galeria: { title: "Nossa academia", images: [] },
    depoimentos: {
      title: "Quem treina aqui",
      items: [],
    },
    experimental: {
      title: impact ? "Sua primeira aula é por nossa conta" : "Venha fazer uma aula experimental",
      text: "Conheça a academia, os professores e a turma antes de decidir. É só marcar o melhor horário.",
      ctaLabel: "Quero marcar",
    },
    localizacao: { title: "Onde estamos", showMap: true },
    faq: {
      title: "Perguntas frequentes",
      items: [
        {
          question: "Preciso ter experiência?",
          answer: "Não. As turmas recebem iniciantes e o professor acompanha cada aluno.",
        },
        {
          question: "O que levar na primeira aula?",
          answer:
            "Roupa confortável e uma garrafa de água. Se tiver, traga o kimono ou o equipamento.",
        },
        {
          question: "Como faço a matrícula?",
          answer: "Pelo botão de matrícula deste site ou direto na recepção da academia.",
        },
      ],
    },
    contato: {
      title: "Fale com a gente",
      text: "Tire suas dúvidas pelo WhatsApp ou venha nos visitar.",
    },
    livre: freeContent("1", [
      [
        newBlock("titulo", { text: "Escreva o título desta seção", level: 2 }),
        newBlock("texto", {
          text: "Arraste blocos da aba Adicionar para cá: textos, imagens, botões, vídeos e listas.",
        }),
      ],
    ]),
  };
  return all[type] as SectionContent[T];
}

/** Seção livre de abertura do Início: três motivos para treinar na academia, em colunas. */
export function reasonsSection(data: SiteData, tone: Tone, taken: string[]): Section {
  const family = tone === "familia";
  const reasons: [string, string][] = family
    ? [
        [
          "Turmas por idade",
          "Crianças, jovens e adultos aprendem no ritmo certo, com acompanhamento de perto.",
        ],
        ["Ambiente seguro", "Respeito, disciplina e professores graduados cuidando de cada aluno."],
        ["Primeira aula grátis", "Traga a família para conhecer a academia antes de decidir."],
      ]
    : [
        [
          "Para todos os níveis",
          "Do primeiro dia à competição: turmas para iniciantes e graduados.",
        ],
        [
          "Professores graduados",
          "Quem ensina tem experiência no tatame e acompanha a sua evolução.",
        ],
        ["Aula experimental", `Venha conhecer a ${data.academy.name} antes de fazer a matrícula.`],
      ];
  return {
    id: newSectionId("livre", taken),
    type: "livre",
    variant: "colunas",
    hidden: false,
    style: { align: "centro", padding: "m" },
    content: freeContent(
      "1-1-1",
      reasons.map(([title, text]) => [
        newBlock("titulo", { text: title, level: 3 }),
        newBlock("texto", { text }),
      ]),
    ),
  };
}

/** Tema do modelo com as cores da academia (cadastro) ou do logo; sem nenhuma, as do modelo. */
export function themeFor(
  t: SiteTemplate,
  data: SiteData,
  logoPalette: { primary: string; secondary: string | null } | null = null,
): SiteTheme {
  const primary = data.academy.primary || logoPalette?.primary || t.primary;
  const secondary = data.academy.secondary || logoPalette?.secondary || t.secondary;
  return {
    primary,
    secondary,
    mode: t.mode,
    headingFont: t.headingFont,
    bodyFont: t.bodyFont,
    corners: t.corners,
  };
}

/** Fotos das unidades nos lugares certos: a 1ª na capa, a 2ª no "sobre" e todas na galeria. */
function withPhotos(
  type: SectionType,
  content: SectionContent[SectionType],
  photos: string[],
): SectionContent[SectionType] {
  if (!photos.length) return content;
  if (type === "capa") return { ...(content as SectionContent["capa"]), image: { url: photos[0] } };
  if (type === "sobre")
    return { ...(content as SectionContent["sobre"]), image: { url: photos[1] ?? photos[0] } };
  if (type === "galeria")
    return {
      ...(content as SectionContent["galeria"]),
      images: photos.slice(0, 24).map((url) => ({ url })),
    };
  return content;
}

/** Em que página cada seção pronta entra quando o site nasce de um modelo. */
const PAGE_OF: Record<SectionType, "inicio" | "sobre" | "horarios" | "planos" | "contato"> = {
  capa: "inicio",
  modalidades: "inicio",
  experimental: "inicio",
  depoimentos: "inicio",
  livre: "inicio",
  sobre: "sobre",
  professores: "sobre",
  galeria: "sobre",
  grade: "horarios",
  planos: "planos",
  faq: "planos",
  localizacao: "contato",
  contato: "contato",
};

const PAGES: { key: (typeof PAGE_OF)[SectionType]; slug: string; title: string }[] = [
  { key: "inicio", slug: "", title: "Início" },
  { key: "sobre", slug: "sobre", title: "A academia" },
  { key: "horarios", slug: "horarios", title: "Horários" },
  { key: "planos", slug: "planos", title: "Planos" },
  { key: "contato", slug: "contato", title: "Contato" },
];

/** Site completo a partir de um modelo e dos dados da academia. */
export function buildSiteFromTemplate(
  templateId: string,
  data: SiteData,
  logoPalette: { primary: string; secondary: string | null } | null = null,
): SiteDoc {
  const t = findTemplate(templateId);
  const ids: string[] = [];
  const make = (type: SectionType, variant: string): Section => {
    const id = newSectionId(type, ids);
    ids.push(id);
    // Sem turma, a grade e os professores começam escondidos; sem plano ativo, os planos; sem 3 fotos, a galeria.
    const empty =
      ((type === "grade" || type === "professores") && !data.classes.length) ||
      (type === "planos" && !data.plans.length) ||
      (type === "galeria" && data.photos.length < 3) ||
      type === "depoimentos";
    return {
      id,
      type,
      variant,
      hidden: empty,
      content: withPhotos(type, defaultContent(type, data, t.tone), data.photos),
    } as Section;
  };
  const byPage = new Map<string, Section[]>(PAGES.map((p) => [p.key, []]));
  for (const { type, variant } of t.sections) byPage.get(PAGE_OF[type])!.push(make(type, variant));
  // Início: logo depois da capa, os três motivos em colunas; no fim, o contato.
  const home = byPage.get("inicio")!;
  home.splice(home[0]?.type === "capa" ? 1 : 0, 0, reasonsSection(data, t.tone, ids));
  const contact = t.sections.find((s) => s.type === "contato");
  if (contact) home.push(make("contato", contact.variant));
  const pages: SitePage[] = PAGES.map((p) => {
    const sections = byPage.get(p.key)!;
    return {
      id: p.key,
      slug: p.slug,
      title: p.title,
      // Página sem nenhuma seção à mostra fica fora do menu (o dono liga quando quiser).
      menu: p.key === "inicio" || sections.some((s) => !s.hidden),
      sections,
    };
  }).filter((p) => p.id === "inicio" || p.sections.length > 0);
  const mods = joinPt(data.modalities.map((m) => m.label));
  const where = place(data);
  return {
    version: SITE_DOC_VERSION,
    template: t.id,
    theme: themeFor(t, data, logoPalette),
    pages,
    seo: {
      title: [data.academy.name, mods].filter(Boolean).join(" · ").slice(0, 70),
      description:
        `${data.academy.name}${mods ? `: ${mods}` : ""}${where ? ` em ${where}` : ""}. Veja a grade de horários, os planos e faça a matrícula online.`.slice(
          0,
          170,
        ),
    },
  };
}

/**
 * Troca de modelo sem perder o que o dono montou: as fontes, os cantos e o fundo vêm do modelo novo, e cada seção
 * pronta ganha o desenho que o modelo usa para ela. Páginas, textos, fotos, blocos e cores ficam como estão.
 */
export function applyTemplate(doc: SiteDoc, templateId: string): SiteDoc {
  const t = findTemplate(templateId);
  const variantOf = new Map(t.sections.map((s) => [s.type, s.variant]));
  return {
    ...doc,
    template: t.id,
    theme: {
      ...doc.theme,
      mode: t.mode,
      headingFont: t.headingFont,
      bodyFont: t.bodyFont,
      corners: t.corners,
    },
    pages: doc.pages.map((p) => ({
      ...p,
      sections: p.sections.map((s) => {
        const variant = variantOf.get(s.type);
        return variant ? ({ ...s, variant } as Section) : s;
      }),
    })),
  };
}
