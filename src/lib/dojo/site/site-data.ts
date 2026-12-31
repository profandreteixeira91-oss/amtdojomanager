// Dados vivos do site (lidos do sistema na hora de mostrar a página) e as contas que o site faz com eles:
// grade de horários por dia, preço dos planos, links de matrícula, experimental e WhatsApp. Funções puras.

export type SiteSchedule = { weekday: number; start: string; end: string };

export type SiteClass = {
  id: string;
  name: string;
  modality: string;
  modalityLabel: string;
  level: string | null;
  teacher: string | null;
  unitId: string | null;
  schedules: SiteSchedule[];
};

export type SitePlan = {
  id: string;
  name: string;
  description: string | null;
  /** Valor em reais por período. */
  amount: number;
  enrollmentFee: number | null;
  /** Como em dojo_plans: monthly, bimonthly, quarterly, quadrimestral, semiannual, annual ou custom. */
  frequency: string;
  customMonths: number | null;
};

export type SiteUnit = {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
};

export type SiteData = {
  academy: {
    slug: string;
    name: string;
    logoUrl: string | null;
    primary: string | null;
    secondary: string | null;
    address: string | null;
    neighborhood: string | null;
    city: string | null;
    state: string | null;
    phone: string | null;
    email: string | null;
    instagram: string | null;
    facebook: string | null;
  };
  modalities: { id: string; label: string }[];
  classes: SiteClass[];
  plans: SitePlan[];
  units: SiteUnit[];
  /** Fotos já cadastradas nas unidades (banner, fachada, galeria): o modelo pronto já entra com elas. */
  photos: string[];
};

export const WEEKDAY_NAMES = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
] as const;
export const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;
/** A semana do site começa na segunda. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

/** "07:30:00" → "07:30". */
export const hhmm = (t: string) => t.slice(0, 5);

export type GradeItem = {
  classId: string;
  name: string;
  modalityLabel: string;
  teacher: string | null;
  start: string;
  end: string;
};

/** Grade da semana: só os dias com aula, de segunda a domingo, cada dia em ordem de horário. */
export function weeklyGrade(
  classes: SiteClass[],
  unitId: string | null = null,
): { weekday: number; label: string; items: GradeItem[] }[] {
  const byDay = new Map<number, GradeItem[]>();
  for (const c of classes) {
    if (unitId && c.unitId !== unitId) continue;
    for (const s of c.schedules) {
      const list = byDay.get(s.weekday) ?? [];
      list.push({
        classId: c.id,
        name: c.name,
        modalityLabel: c.modalityLabel,
        teacher: c.teacher,
        start: hhmm(s.start),
        end: hhmm(s.end),
      });
      byDay.set(s.weekday, list);
    }
  }
  return WEEK_ORDER.filter((d) => byDay.has(d)).map((d) => ({
    weekday: d,
    label: WEEKDAY_NAMES[d],
    items: byDay
      .get(d)!
      .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name)),
  }));
}

/** Professores tirados das turmas (sem repetir), com as modalidades que dão. */
export function teachersFromClasses(
  classes: SiteClass[],
): { key: string; name: string; modalities: string[] }[] {
  const map = new Map<string, { name: string; modalities: Set<string> }>();
  for (const c of classes) {
    const name = c.teacher?.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const t = map.get(key) ?? { name, modalities: new Set<string>() };
    if (c.modalityLabel) t.modalities.add(c.modalityLabel);
    map.set(key, t);
  }
  return [...map.entries()]
    .map(([key, t]) => ({ key, name: t.name, modalities: [...t.modalities].sort() }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const reais = (v: number) => brl.format(v);

/** "R$ 150,00 por mês", "R$ 400,00 a cada 3 meses". */
export function planPriceLabel(p: SitePlan): { price: string; period: string } {
  const fixed: Record<string, number> = {
    monthly: 1,
    bimonthly: 2,
    quarterly: 3,
    quadrimestral: 4,
    semiannual: 6,
    annual: 12,
  };
  const months =
    p.frequency === "custom" ? Math.max(1, p.customMonths ?? 1) : (fixed[p.frequency] ?? 1);
  return {
    price: reais(p.amount),
    period: months === 1 ? "por mês" : months === 12 ? "por ano" : `a cada ${months} meses`,
  };
}

/** Só os dígitos do celular com DDI 55, para o link do WhatsApp; `null` se não parecer celular. */
export function whatsappNumber(phone: string | null): string | null {
  const d = (phone ?? "").replace(/\D/g, "");
  const local = d.startsWith("55") && d.length >= 12 ? d.slice(2) : d;
  if (local.length !== 11 && local.length !== 10) return null;
  return `55${local}`;
}

export function whatsappLink(phone: string | null, text: string): string | null {
  const n = whatsappNumber(phone);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null;
}

/** Links do site: matrícula (página pública do Dojo), experimental e conversa no WhatsApp. */
export function siteLinks(data: SiteData, origin = "https://amtdojomanager.com.br") {
  const enrollment = `${origin}/matricula/${data.academy.slug}`;
  const whatsapp = whatsappLink(
    data.academy.phone,
    `Olá! Vi o site da ${data.academy.name} e quero mais informações.`,
  );
  const trial =
    whatsappLink(
      data.academy.phone,
      `Olá! Quero marcar uma aula experimental na ${data.academy.name}.`,
    ) ?? enrollment;
  return { enrollment, whatsapp, trial };
}

/** "@academia", "instagram.com/academia" ou o link inteiro → link do Instagram. */
export function instagramUrl(v: string | null): string | null {
  const t = (v ?? "").trim();
  if (!t) return null;
  if (/^https?:\/\//i.test(t)) return t;
  const handle = t
    .replace(/^@/, "")
    .replace(/^(www\.)?instagram\.com\//i, "")
    .replace(/\/+$/, "");
  return /^[\w.]{1,30}$/.test(handle) ? `https://instagram.com/${handle}` : null;
}

export function facebookUrl(v: string | null): string | null {
  const t = (v ?? "").trim();
  if (!t) return null;
  if (/^https?:\/\//i.test(t)) return t;
  const page = t.replace(/^(www\.)?facebook\.com\//i, "").replace(/\/+$/, "");
  return /^[\w.-]{1,80}$/.test(page) ? `https://facebook.com/${page}` : null;
}

/** Endereço numa linha, para a seção de localização e o mapa. */
export function addressLine(a: {
  address: string | null;
  neighborhood?: string | null;
  city: string | null;
  state: string | null;
}): string {
  return [a.address, a.neighborhood, [a.city, a.state].filter(Boolean).join("/")]
    .filter((x) => x && String(x).trim())
    .join(" · ");
}

/** Mapa embutido do Google Maps pela busca do endereço (sem chave de API). */
export function mapEmbedUrl(query: string): string | null {
  const q = query.trim();
  return q ? `https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed` : null;
}
