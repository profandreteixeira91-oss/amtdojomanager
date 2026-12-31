// Desenha o site da academia a partir do documento (o que o dono montou) e dos dados vivos do sistema. O mesmo
// componente serve o site público (uma página por vez) e a prévia do editor (com `editor`, seções e blocos ficam
// clicáveis, o texto dos blocos se edita ali mesmo e o editor pode embrulhar colunas e blocos para arrastar).

import type { CSSProperties, ReactNode } from "react";
import {
  CalendarCheck,
  Check,
  Facebook,
  ImagePlus,
  Instagram,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  PlayCircle,
  Star,
  Swords,
} from "lucide-react";
import { MadeByAmt } from "@/components/common/MadeByAmt";
import { contrast, fromHex, shade, textOn } from "@/lib/dojo/site/logo-palette";
import {
  addressLine,
  facebookUrl,
  instagramUrl,
  mapEmbedUrl,
  planPriceLabel,
  reais,
  siteLinks,
  teachersFromClasses,
  weeklyGrade,
  type SiteData,
} from "@/lib/dojo/site/site-data";
import {
  FONTS,
  SECTION_CATALOG,
  pagePath,
  type Section,
  type SiteDoc,
  type SitePage,
  type SiteTheme,
} from "@/lib/dojo/site/site-doc";
import {
  BLOCK_CATALOG,
  paragraphs,
  parseInline,
  safeUrl,
  videoEmbedUrl,
  type Block,
  type Column,
  type SectionStyle,
  type SiteLink,
} from "@/lib/dojo/site/site-blocks";
import { findTemplate } from "@/lib/dojo/site/site-templates";
import "./site.css";

/** O que o editor escolheu na prévia: uma seção ou um bloco dentro dela. */
export type SiteSelection = { sectionId: string; blockId?: string } | null;

/** Campos de texto de bloco que se editam direto na prévia. */
export type InlineField = "text" | "eyebrow" | "label" | "author" | "value";

export type SiteEditorHooks = {
  selection: SiteSelection;
  onSelect: (sel: SiteSelection) => void;
  /** Clique numa página do menu da prévia. */
  onNavigate?: (pageId: string) => void;
  /** Texto de bloco editado na prévia (ao sair do campo). */
  onBlockText?: (sectionId: string, blockId: string, field: InlineField, value: string) => void;
  /** Embrulha a coluna (para soltar blocos nela). */
  wrapColumn?: (p: { section: Section<"livre">; column: Column; children: ReactNode }) => ReactNode;
  /** Embrulha o bloco (para arrastar). */
  wrapBlock?: (p: {
    section: Section<"livre">;
    column: Column;
    block: Block;
    children: ReactNode;
  }) => ReactNode;
  /** Botões da seção escolhida (subir, descer, duplicar, apagar). */
  sectionTools?: (section: Section) => ReactNode;
};

const CONDENSED = new Set(["oswald", "bebas", "barlow"]);

/** Variáveis CSS do tema: cores, fontes e cantos. */
export function themeVars(theme: SiteTheme, templateId: string): CSSProperties {
  const t = findTemplate(templateId);
  const dark = theme.mode === "escuro";
  const bg = dark
    ? t.mode === "escuro"
      ? t.preview.background
      : "#0b0b0f"
    : t.mode === "claro"
      ? t.preview.background
      : "#ffffff";
  const text = dark ? "#f5f5f4" : "#111827";
  const bgRgb = fromHex(bg) ?? { r: 255, g: 255, b: 255 };
  const primaryRgb = fromHex(theme.primary) ?? { r: 0, g: 0, b: 0 };
  // A cor principal como texto precisa de contraste com o fundo; senão escurece ou clareia.
  const primaryText =
    contrast(primaryRgb, bgRgb) >= 3 ? theme.primary : shade(theme.primary, dark ? 0.45 : -0.45);
  const radius =
    theme.corners === "retos"
      ? ["2px", "4px", "2px"]
      : theme.corners === "suaves"
        ? ["8px", "16px", "10px"]
        : ["14px", "26px", "999px"];
  const condensed = CONDENSED.has(theme.headingFont);
  return {
    "--ds-bg": bg,
    "--ds-text": text,
    "--ds-muted": dark ? "rgb(245 245 244 / 0.68)" : "rgb(17 24 39 / 0.66)",
    "--ds-border": dark ? "rgb(255 255 255 / 0.12)" : "rgb(17 24 39 / 0.1)",
    "--ds-surface": `color-mix(in srgb, ${text} ${dark ? 5 : 3.5}%, ${bg})`,
    "--ds-card": dark ? `color-mix(in srgb, #ffffff 6%, ${bg})` : "#ffffff",
    "--ds-primary": theme.primary,
    "--ds-primary-text": primaryText,
    "--ds-on-primary": textOn(theme.primary),
    "--ds-secondary": theme.secondary,
    "--ds-on-secondary": textOn(theme.secondary),
    "--ds-heading": FONTS[theme.headingFont].family,
    "--ds-body": FONTS[theme.bodyFont].family,
    "--ds-heading-weight": condensed ? "700" : "800",
    "--ds-heading-case": condensed ? "uppercase" : "none",
    "--ds-heading-spacing": condensed ? "0.01em" : "-0.02em",
    "--ds-radius": radius[0],
    "--ds-radius-lg": radius[1],
    "--ds-radius-btn": radius[2],
  } as CSSProperties;
}

const PAD: Record<NonNullable<SectionStyle["padding"]>, [string, string]> = {
  nenhum: ["0", "0"],
  p: ["2rem", "2.5rem"],
  m: ["4rem", "5.5rem"],
  g: ["6rem", "8rem"],
  gg: ["8rem", "10.5rem"],
};

/** A seção pinta o próprio fundo (e o site não alterna a faixa nela). */
function ownBackground(style: SectionStyle | undefined): boolean {
  return Boolean(style?.bg && style.bg !== "padrao" && style.bg !== "faixa");
}

/** Variáveis CSS de uma seção com estilo próprio: fundo, texto, destaques, espaçamento e largura. */
export function sectionVars(style: SectionStyle | undefined, theme: SiteTheme): CSSProperties {
  if (!style) return {};
  const v: Record<string, string> = {};
  let bg: string | null = null;
  if (style.bg === "cor" && style.bgColor) bg = style.bgColor;
  else if (style.bg === "principal") bg = theme.primary;
  else if (style.bg === "apoio") bg = theme.secondary;
  else if (style.bg === "imagem") bg = "#111111";
  if (bg) {
    const text = style.text || textOn(bg);
    const dark = textOn(bg).toLowerCase() === "#ffffff";
    v["--ds-bg"] = bg;
    v["--ds-text"] = text;
    v["--ds-muted"] = `color-mix(in srgb, ${text} 72%, transparent)`;
    v["--ds-border"] = `color-mix(in srgb, ${text} 16%, transparent)`;
    v["--ds-surface"] = `color-mix(in srgb, ${text} 6%, ${bg})`;
    v["--ds-card"] = dark ? `color-mix(in srgb, #ffffff 8%, ${bg})` : "#ffffff";
    const bgRgb = fromHex(bg) ?? { r: 0, g: 0, b: 0 };
    const pRgb = fromHex(theme.primary) ?? { r: 0, g: 0, b: 0 };
    if (contrast(pRgb, bgRgb) < 1.7) {
      // Fundo da mesma cor dos botões: os botões passam a ser da cor do texto.
      v["--ds-primary"] = text;
      v["--ds-on-primary"] = bg;
      v["--ds-primary-text"] = text;
    } else if (contrast(pRgb, bgRgb) < 3) {
      v["--ds-primary-text"] = text;
    }
    v.color = text;
    v.background = bg;
    if (style.bg === "imagem" && style.bgImage?.url) {
      const o = Math.min(90, Math.max(0, style.overlay ?? 45)) / 100;
      v.background = `linear-gradient(rgb(0 0 0 / ${o}), rgb(0 0 0 / ${o})), url("${style.bgImage.url.replace(/"/g, "%22")}") center / cover no-repeat, ${bg}`;
    }
  } else if (style.text) {
    v["--ds-text"] = style.text;
    v["--ds-muted"] = `color-mix(in srgb, ${style.text} 72%, transparent)`;
    v.color = style.text;
  }
  if (style.accent) {
    v["--ds-heading-color"] = style.accent;
    v["--ds-primary-text"] = style.accent;
  }
  if (style.padding) {
    v["--ds-pad-y"] = PAD[style.padding][0];
    v["--ds-pad-y-wide"] = PAD[style.padding][1];
  }
  if (style.width === "largo") v["--ds-wrap-max"] = "90rem";
  if (style.width === "cheio") v["--ds-wrap-max"] = "none";
  return v as CSSProperties;
}

export function SiteRenderer({
  doc,
  data,
  page: pageProp,
  origin,
  editor,
  notFound,
}: {
  doc: SiteDoc;
  data: SiteData;
  /** Página a desenhar; sem ela, o Início. */
  page?: SitePage;
  /** Origem do Dojo para o link de matrícula (padrão: o domínio público). */
  origin?: string;
  editor?: SiteEditorHooks;
  /** Endereço de página que não existe: mostra o aviso com o menu do site. */
  notFound?: boolean;
}) {
  const page = pageProp ?? doc.pages[0]!;
  const links = siteLinks(data, origin);
  const visible = page.sections.filter((s) => !s.hidden);
  const menuPages = doc.pages.filter((p) => p.menu);
  // Com uma página só no menu, o menu leva às seções dela (como um site de página única).
  const navTypes: Section["type"][] = ["modalidades", "grade", "planos", "sobre", "contato"];
  const anchors =
    menuPages.length <= 1 ? visible.filter((s) => navTypes.includes(s.type)).slice(0, 5) : [];
  const ctx: Ctx = { data, links, doc, editor };
  const go = (p: SitePage) => (editor?.onNavigate ? () => editor.onNavigate!(p.id) : undefined);
  const navItems = (
    <>
      {menuPages.length > 1
        ? menuPages.map((p) => (
            <a
              key={p.id}
              href={pagePath(p)}
              onClick={go(p)}
              aria-current={p.id === page.id && !notFound ? "page" : undefined}
            >
              {p.title || "Página"}
            </a>
          ))
        : anchors.map((s) => (
            <a key={s.id} href={`#${s.id}`}>
              {s.type === "grade" ? "Horários" : SECTION_CATALOG[s.type].label}
            </a>
          ))}
    </>
  );
  let alt = false;
  return (
    <div
      className={editor ? "ds ds-preview" : "ds"}
      style={themeVars(doc.theme, doc.template)}
      // Na prévia do editor nenhum link navega (menu, Matricule-se, WhatsApp).
      onClickCapture={
        editor ? (e) => (e.target as HTMLElement).closest("a") && e.preventDefault() : undefined
      }
    >
      <header className="ds-top">
        <div className="ds-wrap ds-top-in">
          <a className="ds-brand" href="/" onClick={go(doc.pages[0]!)}>
            {data.academy.logoUrl && <img src={data.academy.logoUrl} alt="" />}
            <span>{data.academy.name}</span>
          </a>
          <nav className="ds-nav" aria-label="Menu">
            {navItems}
          </nav>
          <a className="ds-btn ds-btn-primary" href={links.enrollment}>
            Matricule-se
          </a>
          {(menuPages.length > 1 || anchors.length > 0) && (
            <details className="ds-menu">
              <summary aria-label="Abrir o menu">
                <Menu size={22} />
              </summary>
              <nav aria-label="Menu">{navItems}</nav>
            </details>
          )}
        </div>
      </header>
      <main id="inicio">
        {notFound ? (
          <section className="ds-section">
            <div className="ds-wrap ds-head ds-head-center">
              <h1 className="ds-title">Página não encontrada</h1>
              <p className="ds-sub">Este endereço não existe no site da {data.academy.name}.</p>
              <p style={{ marginTop: "1.5rem" }}>
                <a className="ds-btn ds-btn-primary" href="/">
                  Ir para o início
                </a>
              </p>
            </div>
          </section>
        ) : (
          visible.map((s) => {
            // A faixa alternada segue a ordem; seção com fundo próprio não conta.
            const own = ownBackground(s.style);
            const isAlt = s.style?.bg === "faixa" ? true : own ? false : alt;
            if (!own) alt = !isAlt;
            return (
              <Frame key={s.id} section={s} theme={doc.theme} editor={editor}>
                {renderSection(s, ctx, isAlt)}
              </Frame>
            );
          })
        )}
        {!notFound && !visible.length && editor && (
          <div className="ds-empty-page">
            Esta página ainda não tem seções. Use a aba <strong>Adicionar</strong> para colocar uma.
          </div>
        )}
      </main>
      <Footer doc={doc} data={data} links={links} menuPages={menuPages} go={go} />
      {links.whatsapp && (
        <a
          className="ds-wa-float"
          href={links.whatsapp}
          target="_blank"
          rel="noopener"
          aria-label="Conversar no WhatsApp"
        >
          <MessageCircle size={26} />
        </a>
      )}
    </div>
  );
}

function Footer({
  doc,
  data,
  links,
  menuPages,
  go,
}: {
  doc: SiteDoc;
  data: SiteData;
  links: ReturnType<typeof siteLinks>;
  menuPages: SitePage[];
  go: (p: SitePage) => (() => void) | undefined;
}) {
  const a = data.academy;
  const ig = instagramUrl(a.instagram);
  const fb = facebookUrl(a.facebook);
  const address = addressLine(a);
  return (
    <footer className="ds-foot">
      <div className="ds-wrap ds-foot-grid">
        <div className="ds-foot-brand">
          <strong>{a.name}</strong>
          {address && <p>{address}</p>}
          <div className="ds-foot-social">
            {links.whatsapp && (
              <a href={links.whatsapp} target="_blank" rel="noopener" aria-label="WhatsApp">
                <MessageCircle size={18} />
              </a>
            )}
            {ig && (
              <a href={ig} target="_blank" rel="noopener" aria-label="Instagram">
                <Instagram size={18} />
              </a>
            )}
            {fb && (
              <a href={fb} target="_blank" rel="noopener" aria-label="Facebook">
                <Facebook size={18} />
              </a>
            )}
            {a.email && (
              <a href={`mailto:${a.email}`} aria-label="E-mail">
                <Mail size={18} />
              </a>
            )}
          </div>
        </div>
        {menuPages.length > 1 && (
          <nav className="ds-foot-nav" aria-label="Páginas">
            {menuPages.map((p) => (
              <a key={p.id} href={pagePath(p)} onClick={go(p)}>
                {p.title || "Página"}
              </a>
            ))}
            <a href={links.enrollment}>Matrícula online</a>
          </nav>
        )}
      </div>
      <div className="ds-wrap ds-foot-in">
        <span>
          © {new Date().getFullYear()} {a.name}
        </span>
        <MadeByAmt
          source="dojo-site-academia"
          tone={doc.theme.mode === "escuro" ? "dark" : "light"}
        />
      </div>
    </footer>
  );
}

/** Embrulho de cada seção: estilo próprio e, no editor, seleção e botões. */
function Frame({
  section,
  theme,
  editor,
  children,
}: {
  section: Section;
  theme: SiteTheme;
  editor?: SiteEditorHooks;
  children: ReactNode;
}) {
  const vars = sectionVars(section.style, theme);
  const own = ownBackground(section.style);
  const cls = [
    "ds-frame",
    own ? "ds-frame-bg" : "",
    section.style?.align === "centro" ? "ds-align-centro" : "",
  ]
    .filter(Boolean)
    .join(" ");
  if (!editor) {
    return (
      <div className={cls} style={vars}>
        {children}
      </div>
    );
  }
  const selected = editor.selection?.sectionId === section.id && !editor.selection.blockId;
  return (
    <div
      className={`${cls} ds-editable`}
      style={vars}
      data-secao={section.id}
      data-selecionada={selected ? "" : undefined}
      data-rotulo={SECTION_CATALOG[section.type].label}
      onClick={() => editor.onSelect({ sectionId: section.id })}
    >
      {selected && editor.sectionTools && (
        <div className="ds-tools" onClick={(e) => e.stopPropagation()}>
          {editor.sectionTools(section)}
        </div>
      )}
      {children}
    </div>
  );
}

type Ctx = {
  data: SiteData;
  links: ReturnType<typeof siteLinks>;
  doc: SiteDoc;
  editor?: SiteEditorHooks;
};

function ctaHref(cta: "matricula" | "experimental" | "whatsapp", links: Ctx["links"]): string {
  if (cta === "matricula") return links.enrollment;
  if (cta === "whatsapp") return links.whatsapp ?? links.enrollment;
  return links.trial;
}

function Head({
  title,
  sub,
  eyebrow,
  center,
}: {
  title: string;
  sub?: string;
  eyebrow?: string;
  center?: boolean;
}) {
  return (
    <div className={center ? "ds-head ds-head-center" : "ds-head"}>
      {eyebrow && <span className="ds-eyebrow">{eyebrow}</span>}
      <h2 className="ds-title">{title}</h2>
      {sub && <p className="ds-sub">{sub}</p>}
    </div>
  );
}

function bgImage(url: string | undefined | null): CSSProperties | undefined {
  return url ? { backgroundImage: `url("${url.replace(/"/g, "%22")}")` } : undefined;
}

function renderSection(s: Section, ctx: Ctx, isAlt: boolean): ReactNode {
  const { data, links } = ctx;
  const alt = isAlt ? "ds-section ds-section-alt" : "ds-section";
  const logo = data.academy.logoUrl;
  switch (s.type) {
    case "capa": {
      const c = s.content;
      const actions = (
        <div className="ds-hero-actions">
          <a className="ds-btn ds-btn-primary" href={ctaHref(c.cta, links)}>
            {c.ctaLabel || "Quero treinar"}
          </a>
          {c.cta !== "matricula" && (
            <a className="ds-btn ds-btn-ghost" href={links.enrollment}>
              Fazer matrícula
            </a>
          )}
        </div>
      );
      if (s.variant === "dividida") {
        return (
          <section id={s.id} className="ds-hero">
            <div className="ds-wrap ds-hero-split">
              <div className="ds-hero-text">
                {c.showLogo && logo && <img className="ds-hero-logo" src={logo} alt="" />}
                <h1>{c.title}</h1>
                {c.subtitle && <p className="ds-hero-sub">{c.subtitle}</p>}
                {actions}
              </div>
              <div className="ds-hero-media" style={bgImage(c.image?.url)}>
                {!c.image && logo && <img className="ds-hero-media-logo" src={logo} alt="" />}
              </div>
            </div>
          </section>
        );
      }
      if (s.variant === "centro") {
        return (
          <section id={s.id} className="ds-hero ds-hero-centro">
            <div className="ds-wrap">
              <div className="ds-hero-text">
                {c.showLogo && logo && <img className="ds-hero-logo" src={logo} alt="" />}
                <h1>{c.title}</h1>
                {c.subtitle && <p className="ds-hero-sub">{c.subtitle}</p>}
                {actions}
              </div>
            </div>
          </section>
        );
      }
      return (
        <section
          id={s.id}
          className="ds-hero ds-hero-foto"
          style={
            c.image
              ? ({
                  "--ds-hero-image": `url("${c.image.url.replace(/"/g, "%22")}")`,
                } as CSSProperties)
              : undefined
          }
        >
          <div className="ds-wrap">
            <div className="ds-hero-text">
              {c.showLogo && logo && <img className="ds-hero-logo" src={logo} alt="" />}
              <h1>{c.title}</h1>
              {c.subtitle && <p className="ds-hero-sub">{c.subtitle}</p>}
              {actions}
            </div>
          </div>
        </section>
      );
    }
    case "sobre": {
      const c = s.content;
      const highlights = c.highlights.filter((h) => h.trim());
      return (
        <section id={s.id} className={alt}>
          <div className="ds-wrap ds-about">
            <div>
              <Head title={c.title} eyebrow="Sobre" />
              <p className="ds-about-text">{c.text}</p>
              {s.variant === "destaques" && highlights.length > 0 && (
                <div className="ds-highlights">
                  {highlights.map((h) => (
                    <div key={h} className="ds-highlight">
                      <Check size={20} /> {h}
                    </div>
                  ))}
                </div>
              )}
            </div>
            {s.variant === "lado" ? (
              <div
                className="ds-hero-media"
                style={bgImage(c.image?.url)}
                role={c.image ? "img" : undefined}
                aria-label={c.image?.alt}
              >
                {!c.image && logo && <img className="ds-hero-media-logo" src={logo} alt="" />}
              </div>
            ) : (
              <div className="ds-grid ds-grid-2">
                <Stat
                  value={String(data.modalities.length || "—")}
                  label={data.modalities.length === 1 ? "modalidade" : "modalidades"}
                />
                <Stat
                  value={String(data.classes.length || "—")}
                  label={data.classes.length === 1 ? "turma" : "turmas"}
                />
                <Stat
                  value={String(teachersFromClasses(data.classes).length || "—")}
                  label="professores"
                />
                <Stat
                  value={String(
                    weeklyGrade(data.classes).reduce((n, d) => n + d.items.length, 0) || "—",
                  )}
                  label="aulas por semana"
                />
              </div>
            )}
          </div>
        </section>
      );
    }
    case "modalidades": {
      const c = s.content;
      const mods = data.modalities;
      return (
        <section id={s.id} className={alt}>
          <div className="ds-wrap">
            <Head title={c.title} sub={c.subtitle} />
            {!mods.length ? (
              <p className="ds-empty">
                As modalidades aparecem aqui quando houver turmas cadastradas.
              </p>
            ) : s.variant === "lista" ? (
              <div className="ds-rows">
                {mods.map((m) => (
                  <div key={m.id} className="ds-row">
                    <h3>{m.label}</h3>
                    <p>{c.descriptions[m.id] || turmasDe(data, m.id)}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className={`ds-grid ${mods.length >= 3 ? "ds-grid-3" : "ds-grid-2"}`}>
                {mods.map((m) => (
                  <div key={m.id} className="ds-card">
                    <div className="ds-icon-badge">
                      <Swords size={22} />
                    </div>
                    <h3>{m.label}</h3>
                    <p>{c.descriptions[m.id] || turmasDe(data, m.id)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      );
    }
    case "grade": {
      const c = s.content;
      const days = weeklyGrade(data.classes, c.unitId);
      return (
        <section id={s.id} className={alt}>
          <div className="ds-wrap">
            <Head title={c.title} sub={c.subtitle} />
            {!days.length ? (
              <p className="ds-empty">
                A grade aparece aqui quando as turmas tiverem horários na Agenda.
              </p>
            ) : s.variant === "dias" ? (
              <div>
                {days.map((d) => (
                  <div key={d.weekday} className="ds-day-line">
                    <h3>{d.label}</h3>
                    <ul>
                      {d.items.map((it, k) => (
                        <li key={k}>
                          <span className="ds-slot-time">{it.start}</span> · {it.name}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ds-week">
                {days.map((d) => (
                  <div key={d.weekday} className="ds-day">
                    <div className="ds-day-name">{d.label}</div>
                    {d.items.map((it, k) => (
                      <div key={k} className="ds-slot">
                        <div className="ds-slot-time">
                          {it.start}
                          {it.end ? `–${it.end}` : ""}
                        </div>
                        <div className="ds-slot-name">{it.name}</div>
                        {it.teacher && <div className="ds-slot-meta">{it.teacher}</div>}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      );
    }
    case "planos": {
      const c = s.content;
      return (
        <section id={s.id} className={alt}>
          <div className="ds-wrap">
            <Head title={c.title} sub={c.subtitle} />
            {!data.plans.length ? (
              <p className="ds-empty">Os planos ativos aparecem aqui.</p>
            ) : s.variant === "tabela" ? (
              <div className="ds-rows">
                {data.plans.map((p) => {
                  const pr = planPriceLabel(p);
                  return (
                    <div key={p.id} className="ds-row">
                      <div>
                        <h3>{p.name}</h3>
                        {p.description && <p>{p.description}</p>}
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div className="ds-slot-time" style={{ fontSize: "1.25rem" }}>
                          {pr.price}
                        </div>
                        <div className="ds-plan-period">{pr.period}</div>
                      </div>
                    </div>
                  );
                })}
                <div style={{ marginTop: "1.5rem" }}>
                  <a className="ds-btn ds-btn-primary" href={links.enrollment}>
                    Fazer matrícula
                  </a>
                </div>
              </div>
            ) : (
              <div className={`ds-grid ${data.plans.length >= 3 ? "ds-grid-3" : "ds-grid-2"}`}>
                {data.plans.map((p) => {
                  const pr = planPriceLabel(p);
                  return (
                    <div key={p.id} className="ds-card ds-plan">
                      <h3>{p.name}</h3>
                      {p.description && <p>{p.description}</p>}
                      <div className="ds-plan-price">{pr.price}</div>
                      <div className="ds-plan-period">{pr.period}</div>
                      {c.showEnrollmentFee && p.enrollmentFee ? (
                        <div className="ds-plan-fee">
                          Taxa de matrícula: {reais(p.enrollmentFee)}
                        </div>
                      ) : null}
                      <a className="ds-btn ds-btn-primary" href={links.enrollment}>
                        Quero este plano
                      </a>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      );
    }
    case "professores": {
      const c = s.content;
      const people = teachersFromClasses(data.classes);
      return (
        <section id={s.id} className={alt}>
          <div className="ds-wrap">
            <Head title={c.title} sub={c.subtitle} />
            {!people.length ? (
              <p className="ds-empty">Os professores das turmas aparecem aqui.</p>
            ) : s.variant === "lista" ? (
              <div className="ds-rows">
                {people.map((t) => (
                  <div key={t.key} className="ds-row">
                    <h3>{t.name}</h3>
                    <p>{c.bios[t.key]?.bio || t.modalities.join(" · ")}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ds-grid ds-people ds-grid-4">
                {people.map((t) => (
                  <div key={t.key} className="ds-person">
                    <div className="ds-avatar" style={bgImage(c.bios[t.key]?.photo?.url)}>
                      {!c.bios[t.key]?.photo && initials(t.name)}
                    </div>
                    <div>
                      <h3>{t.name}</h3>
                      <p className="ds-slot-meta">{t.modalities.join(" · ")}</p>
                      {c.bios[t.key]?.bio && (
                        <p style={{ marginTop: "0.4rem" }}>{c.bios[t.key]!.bio}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      );
    }
    case "galeria": {
      const c = s.content;
      return (
        <section id={s.id} className={alt}>
          <div className="ds-wrap">
            <Head title={c.title} />
            {!c.images.length ? (
              <p className="ds-empty">Adicione fotos da academia no editor.</p>
            ) : (
              <div
                className={s.variant === "mosaico" ? "ds-gallery ds-gallery-mosaico" : "ds-gallery"}
              >
                {c.images.map((im, k) => (
                  <img key={k} src={im.url} alt={im.alt ?? ""} loading="lazy" />
                ))}
              </div>
            )}
          </div>
        </section>
      );
    }
    case "depoimentos": {
      const c = s.content;
      const items = c.items.filter((i) => i.text.trim());
      return (
        <section id={s.id} className={alt}>
          <div className="ds-wrap">
            <Head title={c.title} center={s.variant === "destaque"} />
            {!items.length ? (
              <p className="ds-empty">Escreva no editor o que alunos e pais dizem da academia.</p>
            ) : s.variant === "destaque" ? (
              <blockquote className="ds-quote-big" style={{ margin: "0 auto" }}>
                “{items[0]!.text}”
                <footer
                  className="ds-sub"
                  style={{ fontFamily: "var(--ds-body)", fontSize: "1rem" }}
                >
                  {items[0]!.name}
                </footer>
              </blockquote>
            ) : (
              <div className={`ds-grid ${items.length >= 3 ? "ds-grid-3" : "ds-grid-2"}`}>
                {items.map((it, k) => (
                  <blockquote key={k} className="ds-card ds-quote" style={{ margin: 0 }}>
                    “{it.text}”<footer>{it.name}</footer>
                  </blockquote>
                ))}
              </div>
            )}
          </div>
        </section>
      );
    }
    case "experimental": {
      const c = s.content;
      if (s.variant === "cartao") {
        return (
          <section id={s.id} className={alt}>
            <div className="ds-wrap">
              <div className="ds-cta-card">
                <div>
                  <h2 className="ds-title">{c.title}</h2>
                  <p className="ds-sub">{c.text}</p>
                </div>
                <a className="ds-btn ds-btn-primary" href={links.trial}>
                  <CalendarCheck size={18} /> {c.ctaLabel || "Quero marcar"}
                </a>
              </div>
            </div>
          </section>
        );
      }
      return (
        <section id={s.id} className="ds-cta-band">
          <div className="ds-wrap ds-cta-band-in">
            <div>
              <h2>{c.title}</h2>
              <p>{c.text}</p>
            </div>
            <a className="ds-btn ds-btn-light" href={links.trial}>
              <CalendarCheck size={18} /> {c.ctaLabel || "Quero marcar"}
            </a>
          </div>
        </section>
      );
    }
    case "localizacao": {
      const c = s.content;
      const main = addressLine(data.academy);
      const places = [
        { name: data.academy.name, line: main },
        ...data.units.map((u) => ({
          name: u.name,
          line: addressLine({ address: u.address, city: u.city, state: u.state }),
        })),
      ].filter((p) => p.line);
      const map = c.showMap && s.variant === "mapa" ? mapEmbedUrl(main) : null;
      return (
        <section id={s.id} className={alt}>
          <div className="ds-wrap">
            <Head title={c.title} />
            <div className={map ? "ds-about" : ""}>
              <div className="ds-grid">
                {places.length ? (
                  places.map((p, k) => (
                    <div key={k} className="ds-place">
                      <MapPin size={20} />
                      <div>
                        <strong>{p.name}</strong>
                        <p className="ds-slot-meta">{p.line}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="ds-empty">O endereço vem do cadastro da academia (Minha conta).</p>
                )}
              </div>
              {map && (
                <iframe
                  className="ds-map"
                  src={map}
                  title="Mapa"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              )}
            </div>
          </div>
        </section>
      );
    }
    case "faq": {
      const c = s.content;
      const items = c.items.filter((i) => i.question.trim());
      return (
        <section id={s.id} className={alt}>
          <div className="ds-wrap">
            <Head title={c.title} center />
            <div className="ds-faq">
              {items.map((it, k) => (
                <details key={k}>
                  <summary>{it.question}</summary>
                  <p>{it.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      );
    }
    case "contato": {
      const c = s.content;
      const a = data.academy;
      const ig = instagramUrl(a.instagram);
      const fb = facebookUrl(a.facebook);
      const items = [
        links.whatsapp && {
          icon: <MessageCircle size={20} />,
          label: "WhatsApp",
          value: a.phone ?? "",
          href: links.whatsapp,
        },
        a.phone &&
          !links.whatsapp && {
            icon: <Phone size={20} />,
            label: "Telefone",
            value: a.phone,
            href: `tel:${a.phone.replace(/\D/g, "")}`,
          },
        a.email && {
          icon: <Mail size={20} />,
          label: "E-mail",
          value: a.email,
          href: `mailto:${a.email}`,
        },
        ig && {
          icon: <Instagram size={20} />,
          label: "Instagram",
          value: a.instagram ?? "",
          href: ig,
        },
        fb && { icon: <Facebook size={20} />, label: "Facebook", value: "Página", href: fb },
      ].filter(Boolean) as { icon: ReactNode; label: string; value: string; href: string }[];
      if (s.variant === "cartoes") {
        return (
          <section id={s.id} className={alt}>
            <div className="ds-wrap">
              <Head title={c.title} sub={c.text} />
              <div className={`ds-grid ${items.length >= 3 ? "ds-grid-3" : "ds-grid-2"}`}>
                {items.map((it) => (
                  <a
                    key={it.label}
                    className="ds-card ds-contact-card"
                    href={it.href}
                    target="_blank"
                    rel="noopener"
                  >
                    <span className="ds-icon-badge" style={{ margin: 0 }}>
                      {it.icon}
                    </span>
                    <span>
                      <small>{it.label}</small>
                      <strong>{it.value}</strong>
                    </span>
                  </a>
                ))}
                {!items.length && (
                  <p className="ds-empty">Os contatos vêm do cadastro da academia (Minha conta).</p>
                )}
              </div>
            </div>
          </section>
        );
      }
      return (
        <section id={s.id} className="ds-contact-band">
          <div className="ds-wrap">
            <h2 className="ds-title">{c.title}</h2>
            <p style={{ marginTop: "0.6rem", opacity: 0.9 }}>{c.text}</p>
            <div className="ds-contact-links">
              {items.map((it) => (
                <a
                  key={it.label}
                  className="ds-btn ds-btn-light"
                  href={it.href}
                  target="_blank"
                  rel="noopener"
                >
                  {it.icon} {it.label}
                </a>
              ))}
            </div>
          </div>
        </section>
      );
    }
    case "livre":
      return <FreeSection section={s} ctx={ctx} className={alt} />;
  }
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="ds-card" style={{ textAlign: "center" }}>
      <div className="ds-plan-price" style={{ marginTop: 0, color: "var(--ds-primary-text)" }}>
        {value}
      </div>
      <p>{label}</p>
    </div>
  );
}

function turmasDe(data: SiteData, modality: string): string {
  const n = data.classes.filter((c) => c.modality === modality).length;
  if (!n) return "Aulas para todos os níveis";
  return n === 1 ? "1 turma na grade" : `${n} turmas na grade`;
}

function initials(name: string): string {
  return name
    .replace(/^(prof(\.|essor|essora)?|sensei|mestre|m\.)\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

// ------------------------------------------------------------------ seção livre e blocos

function FreeSection({
  section,
  ctx,
  className,
}: {
  section: Section<"livre">;
  ctx: Ctx;
  className: string;
}) {
  const c = section.content;
  const editor = ctx.editor;
  return (
    <section id={section.id} className={`${className} ds-free`}>
      <div className="ds-wrap">
        <div className={`ds-cols ds-cols-${c.layout}`} data-valign={c.vAlign}>
          {c.columns.map((col) => {
            const blocks = col.blocks.map((b) => {
              const node = <BlockView key={b.id} block={b} section={section} ctx={ctx} />;
              return editor?.wrapBlock ? (
                <WrapKey key={b.id}>
                  {editor.wrapBlock({ section, column: col, block: b, children: node })}
                </WrapKey>
              ) : (
                node
              );
            });
            const inner = (
              <div className="ds-col">
                {blocks}
                {editor && !col.blocks.length && (
                  <div className="ds-col-empty">Solte um bloco aqui</div>
                )}
              </div>
            );
            return (
              <WrapKey key={col.id}>
                {editor?.wrapColumn
                  ? editor.wrapColumn({ section, column: col, children: inner })
                  : inner}
              </WrapKey>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function WrapKey({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

const SPACE: Record<string, string> = {
  nenhum: "0",
  p: "0.5rem",
  m: "1rem",
  g: "2rem",
  gg: "3.5rem",
};
const GAP: Record<string, string> = {
  nenhum: "0",
  p: "1rem",
  m: "2.5rem",
  g: "4.5rem",
  gg: "7rem",
};

/** Endereço de um link de bloco; null = sem link. */
export function linkHref(
  link: SiteLink,
  ctx: Pick<Ctx, "links" | "doc">,
): { href: string; external: boolean } | null {
  switch (link.kind) {
    case "matricula":
      return { href: ctx.links.enrollment, external: false };
    case "experimental":
      return { href: ctx.links.trial, external: true };
    case "whatsapp":
      return {
        href: ctx.links.whatsapp ?? ctx.links.enrollment,
        external: Boolean(ctx.links.whatsapp),
      };
    case "pagina": {
      const p = ctx.doc.pages.find((x) => x.id === link.pageId);
      return { href: p ? pagePath(p) : "/", external: false };
    }
    case "url": {
      const u = safeUrl(link.url);
      return u ? { href: u, external: /^https?:/i.test(u) } : null;
    }
    default:
      return null;
  }
}

function Inline({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, i) => (
        <span key={i}>
          {i > 0 && <br />}
          {parseInline(line).map((r, k) =>
            r.bold ? (
              <strong key={k}>{r.text}</strong>
            ) : r.italic ? (
              <em key={k}>{r.text}</em>
            ) : (
              <span key={k}>{r.text}</span>
            ),
          )}
        </span>
      ))}
    </>
  );
}

/** Texto editável na prévia quando o bloco está escolhido; fora disso, o texto formatado. */
function EditableText({
  as: Tag,
  value,
  field,
  ctx,
  section,
  block,
  className,
  multiline,
  placeholder,
}: {
  as: "h1" | "h2" | "h3" | "p" | "span" | "div";
  value: string;
  field: InlineField;
  ctx: Ctx;
  section: Section;
  block: Block;
  className?: string;
  multiline?: boolean;
  placeholder?: string;
}) {
  const editor = ctx.editor;
  const active =
    editor?.onBlockText &&
    editor.selection?.sectionId === section.id &&
    editor.selection.blockId === block.id;
  if (!active) {
    return <Tag className={className}>{multiline ? <Inline text={value} /> : value}</Tag>;
  }
  return (
    <Tag
      className={`${className ?? ""} ds-inline-edit`}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      data-placeholder={placeholder}
      spellCheck
      onKeyDown={(e) => {
        if (!multiline && e.key === "Enter") {
          e.preventDefault();
          (e.target as HTMLElement).blur();
        }
        if (e.key === "Escape") (e.target as HTMLElement).blur();
        e.stopPropagation();
      }}
      onBlur={(e) => {
        const next = (e.currentTarget.innerText ?? "")
          .replace(/\u00a0/g, " ")
          .replace(/\n{3,}/g, "\n\n");
        const clean = multiline ? next.trimEnd() : next.replace(/\n/g, " ").trim();
        if (clean !== value) editor!.onBlockText!(section.id, block.id, field, clean);
      }}
    >
      {value}
    </Tag>
  );
}

function BlockView({ block, section, ctx }: { block: Block; section: Section; ctx: Ctx }) {
  const st = block.style ?? {};
  const editor = ctx.editor;
  const selected =
    editor?.selection?.sectionId === section.id && editor.selection.blockId === block.id;
  const style: CSSProperties = {
    ...(st.align
      ? { textAlign: st.align === "esquerda" ? "left" : st.align === "centro" ? "center" : "right" }
      : {}),
    ...(st.color ? { color: st.color, ["--ds-heading-color" as string]: st.color } : {}),
    ...(st.bg
      ? { background: st.bg, padding: "1.25rem", borderRadius: "var(--ds-radius-lg)" }
      : {}),
    marginBottom: SPACE[st.spaceBelow ?? "m"],
  };
  const cls = `ds-block ds-b-${block.type}${st.size ? ` ds-size-${st.size}` : ""}`;
  return (
    <div
      className={editor ? `${cls} ds-block-edit` : cls}
      style={style}
      data-align={st.align}
      data-bloco={editor ? block.id : undefined}
      data-selecionada={selected ? "" : undefined}
      data-rotulo={editor ? BLOCK_CATALOG[block.type].label : undefined}
      onClick={
        editor
          ? (e) => {
              e.stopPropagation();
              editor.onSelect({ sectionId: section.id, blockId: block.id });
            }
          : undefined
      }
    >
      {renderBlock(block, section, ctx)}
    </div>
  );
}

function renderBlock(block: Block, section: Section, ctx: Ctx): ReactNode {
  const e = { ctx, section, block };
  switch (block.type) {
    case "titulo": {
      const d = block.data;
      const tag = d.level === 1 ? "h1" : d.level === 3 ? "h3" : "h2";
      return (
        <>
          {(d.eyebrow || (ctx.editor && ctx.editor.selection?.blockId === block.id)) && (
            <EditableText
              {...e}
              as="span"
              className="ds-eyebrow"
              field="eyebrow"
              value={d.eyebrow}
              placeholder="Sobretítulo (opcional)"
            />
          )}
          <EditableText
            {...e}
            as={tag}
            className={`ds-b-h ds-b-h${d.level}`}
            field="text"
            value={d.text}
          />
        </>
      );
    }
    case "texto":
      return paragraphs(block.data.text).length || ctx.editor ? (
        ctx.editor?.selection?.blockId === block.id ? (
          <EditableText
            {...e}
            as="div"
            className="ds-b-text"
            field="text"
            value={block.data.text}
            multiline
          />
        ) : (
          <div className="ds-b-text">
            {paragraphs(block.data.text).map((p, i) => (
              <p key={i}>
                <Inline text={p} />
              </p>
            ))}
          </div>
        )
      ) : null;
    case "imagem": {
      const d = block.data;
      if (!d.image) {
        return ctx.editor ? (
          <div className={`ds-b-img-empty ds-shape-${d.shape}`}>
            <ImagePlus size={28} />
            <span>Escolha uma imagem no painel</span>
          </div>
        ) : null;
      }
      const img = (
        <img
          className={`ds-b-img ds-shape-${d.shape}`}
          src={d.image.url}
          alt={d.image.alt ?? ""}
          loading="lazy"
        />
      );
      const link = linkHref(d.link, ctx);
      return (
        <figure className="ds-b-figure">
          {link ? (
            <a href={link.href} {...(link.external ? { target: "_blank", rel: "noopener" } : {})}>
              {img}
            </a>
          ) : (
            img
          )}
          {d.caption && <figcaption>{d.caption}</figcaption>}
        </figure>
      );
    }
    case "botao": {
      const d = block.data;
      const link = linkHref(d.link, ctx);
      const cls = `ds-btn ${d.variant === "contorno" ? "ds-btn-outline" : d.variant === "claro" ? "ds-btn-light" : "ds-btn-primary"}${d.full ? " ds-btn-full" : ""}`;
      const label = <EditableText {...e} as="span" field="label" value={d.label || "Botão"} />;
      return link ? (
        <a
          className={cls}
          href={link.href}
          {...(link.external ? { target: "_blank", rel: "noopener" } : {})}
        >
          {label}
        </a>
      ) : (
        <span className={cls}>{label}</span>
      );
    }
    case "video": {
      const src = videoEmbedUrl(block.data.url);
      if (!src) {
        return ctx.editor ? (
          <div className="ds-b-video ds-b-video-empty">
            <PlayCircle size={34} />
            <span>Cole o link do YouTube ou do Vimeo no painel</span>
          </div>
        ) : null;
      }
      return (
        <div className="ds-b-video">
          <iframe
            src={src}
            title="Vídeo"
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            style={ctx.editor ? { pointerEvents: "none" } : undefined}
          />
        </div>
      );
    }
    case "lista": {
      const d = block.data;
      const items = d.items.filter((i) => i.trim());
      const Tag = d.icon === "numero" ? "ol" : "ul";
      return (
        <Tag className={`ds-b-list ds-b-list-${d.icon}`}>
          {items.map((it, i) => (
            <li key={i}>
              {d.icon === "check" && <Check size={18} className="ds-b-list-ico" />}
              {d.icon === "estrela" && <Star size={16} className="ds-b-list-ico" />}
              <span>
                <Inline text={it} />
              </span>
            </li>
          ))}
        </Tag>
      );
    }
    case "citacao":
      return (
        <blockquote className="ds-b-quote">
          <EditableText {...e} as="p" field="text" value={block.data.text} multiline />
          {(block.data.author || ctx.editor) && (
            <footer>
              <EditableText
                {...e}
                as="span"
                field="author"
                value={block.data.author}
                placeholder="Quem disse"
              />
            </footer>
          )}
        </blockquote>
      );
    case "numero":
      return (
        <div className="ds-b-number">
          <EditableText
            {...e}
            as="div"
            className="ds-b-number-value"
            field="value"
            value={block.data.value}
          />
          <EditableText
            {...e}
            as="div"
            className="ds-b-number-label"
            field="label"
            value={block.data.label}
          />
        </div>
      );
    case "espaco":
      return <div aria-hidden style={{ height: GAP[block.data.size] }} />;
    case "divisor":
      return (
        <hr
          className="ds-b-hr"
          style={{
            borderTopWidth: block.data.thickness,
            width: block.data.width === "curto" ? "4rem" : "100%",
          }}
        />
      );
  }
}
