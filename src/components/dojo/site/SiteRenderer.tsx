// Desenha o site da academia a partir do documento (o que o dono montou) e dos dados vivos do sistema. O mesmo
// componente serve o site público e a prévia do editor (com `editor`, cada seção fica clicável).

import type { CSSProperties, ReactNode } from "react";
import {
  CalendarCheck,
  Check,
  Facebook,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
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
  type Section,
  type SiteDoc,
  type SiteTheme,
} from "@/lib/dojo/site/site-doc";
import { findTemplate } from "@/lib/dojo/site/site-templates";
import "./site.css";

type Editor = { selectedId: string | null; onSelect: (id: string) => void };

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

export function SiteRenderer({
  doc,
  data,
  origin,
  editor,
}: {
  doc: SiteDoc;
  data: SiteData;
  /** Origem do Dojo para o link de matrícula (padrão: o domínio público). */
  origin?: string;
  editor?: Editor;
}) {
  const links = siteLinks(data, origin);
  const visible = doc.sections.filter((s) => !s.hidden);
  const navTypes: Section["type"][] = ["modalidades", "grade", "planos", "sobre", "contato"];
  const nav = visible.filter((s) => navTypes.includes(s.type)).slice(0, 5);
  const ctx: Ctx = { data, links, doc };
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
          <a className="ds-brand" href="#inicio">
            {data.academy.logoUrl && <img src={data.academy.logoUrl} alt="" />}
            <span>{data.academy.name}</span>
          </a>
          <nav className="ds-nav" aria-label="Seções">
            {nav.map((s) => (
              <a key={s.id} href={`#${s.id}`}>
                {s.type === "grade" ? "Horários" : SECTION_CATALOG[s.type].label}
              </a>
            ))}
          </nav>
          <a className="ds-btn ds-btn-primary" href={links.enrollment}>
            Matricule-se
          </a>
        </div>
      </header>
      <main id="inicio">
        {visible.map((s, i) => (
          <Editable key={s.id} section={s} editor={editor}>
            {renderSection(s, ctx, i)}
          </Editable>
        ))}
      </main>
      <footer className="ds-foot">
        <div className="ds-wrap ds-foot-in">
          <span>
            © {new Date().getFullYear()} {data.academy.name}
          </span>
          <MadeByAmt
            source="dojo-site-academia"
            tone={doc.theme.mode === "escuro" ? "dark" : "light"}
          />
        </div>
      </footer>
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

function Editable({
  section,
  editor,
  children,
}: {
  section: Section;
  editor?: Editor;
  children: ReactNode;
}) {
  if (!editor) return <>{children}</>;
  return (
    <div
      className="ds-editable"
      data-secao={section.id}
      data-selecionada={editor.selectedId === section.id ? "" : undefined}
      data-rotulo={SECTION_CATALOG[section.type].label}
      onClickCapture={(e) => {
        // Na prévia, clicar escolhe a seção; os links não navegam.
        e.preventDefault();
        editor.onSelect(section.id);
      }}
    >
      {children}
    </div>
  );
}

type Ctx = { data: SiteData; links: ReturnType<typeof siteLinks>; doc: SiteDoc };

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

function renderSection(s: Section, { data, links, doc }: Ctx, index: number): ReactNode {
  const alt = index % 2 === 1 ? "ds-section ds-section-alt" : "ds-section";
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
