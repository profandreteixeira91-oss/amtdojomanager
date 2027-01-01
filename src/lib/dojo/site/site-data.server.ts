// Leitura dos dados vivos do site da academia (só no servidor, chave admin): perfil, turmas e horários, planos e
// unidades do dono. O site mostra sempre o que está no sistema na hora; o documento do site guarda só textos,
// fotos, ordem das seções e estilo.

import { modalityLabel, normalizeModality } from "@/lib/dojo/modalities";
import type { SiteClass, SiteData, SitePlan, SiteUnit } from "@/lib/dojo/site/site-data";

/* eslint-disable @typescript-eslint/no-explicit-any -- linhas das consultas do Supabase (chave admin, sem tipos gerados aqui) */
type Admin = any;

const PROFILE_COLUMNS =
  "owner_id, slug, trade_name, legal_name, logo_url, brand_primary, brand_secondary, address, address_number, " +
  "neighborhood, city, state, phone, whatsapp, email, instagram, facebook, modalities";

const clean = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s : null;
};

const hex = (v: unknown): string | null => {
  const s = clean(v);
  return s && /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : null;
};

const httpUrl = (v: unknown): string | null => {
  const s = clean(v);
  return s && /^https:\/\//.test(s) ? s : null;
};

/**
 * Dados do site de um dono; null se a academia ainda não tem endereço público (slug). `semEndereco`: devolve mesmo sem
 * slug (o chatbot da academia usa a grade e os planos, e não precisa do endereço público).
 */
export async function loadSiteData(
  admin: Admin,
  ownerId: string,
  opts: { semEndereco?: boolean } = {},
): Promise<SiteData | null> {
  const { data: p, error } = await admin
    .from("dojo_academy_profile")
    .select(PROFILE_COLUMNS)
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!p?.slug && !(opts.semEndereco && p)) return null;

  const [classesRes, plansRes, unitsRes] = await Promise.all([
    admin
      .from("dojo_classes")
      .select(
        "id, name, modality, level, teacher_name, unit_id, schedules:dojo_class_schedules(weekday, start_time, end_time)",
      )
      .eq("owner_id", ownerId)
      .eq("status", "active")
      // Turma reservada (ex.: aula particular com o nome do aluno) fica fora do Site e do Chatbot.
      .eq("show_public", true)
      .order("name", { ascending: true })
      .limit(200),
    admin
      .from("dojo_plans")
      .select("id, name, description, amount, enrollment_fee, frequency, custom_months, sort_order")
      .eq("owner_id", ownerId)
      .eq("active", true)
      // Plano de R$ 0 (bolsa, gratuidade, cortesia) é interno da academia: não vai para o Site nem para o Chatbot.
      .gt("amount", 0)
      .order("sort_order", { ascending: true })
      .order("amount", { ascending: true })
      .limit(40),
    admin
      .from("dojo_units")
      .select(
        "id, name, street, number, address, neighborhood, city, state, banner_url, facade_url, gallery_urls, modalities",
      )
      .eq("owner_id", ownerId)
      .eq("active", true)
      .order("created_at", { ascending: true })
      .limit(30),
  ]);
  for (const r of [classesRes, plansRes, unitsRes]) if (r.error) throw new Error(r.error.message);

  const classes: SiteClass[] = (classesRes.data ?? []).map((c: any) => ({
    id: c.id,
    name: String(c.name ?? "").trim() || modalityLabel(c.modality),
    modality: normalizeModality(c.modality),
    modalityLabel: modalityLabel(c.modality),
    level: clean(c.level),
    teacher: clean(c.teacher_name),
    unitId: c.unit_id ?? null,
    schedules: ((c.schedules ?? []) as any[])
      .filter((s) => Number.isInteger(s.weekday) && s.start_time && s.end_time)
      .map((s) => ({
        weekday: Number(s.weekday),
        start: String(s.start_time),
        end: String(s.end_time),
      })),
  }));

  const plans: SitePlan[] = (plansRes.data ?? []).map((pl: any) => ({
    id: pl.id,
    name: String(pl.name ?? "").trim(),
    description: clean(pl.description),
    amount: Number(pl.amount ?? 0),
    enrollmentFee: Number(pl.enrollment_fee ?? 0) > 0 ? Number(pl.enrollment_fee) : null,
    frequency: String(pl.frequency ?? "monthly"),
    customMonths: pl.custom_months ?? null,
  }));

  const unitRows = (unitsRes.data ?? []) as any[];
  const units: SiteUnit[] = unitRows.map((u) => ({
    id: u.id,
    name: String(u.name ?? "").trim(),
    address:
      [clean(u.street) ?? clean(u.address), clean(u.number), clean(u.neighborhood)]
        .filter(Boolean)
        .join(", ") || null,
    city: clean(u.city),
    state: clean(u.state),
  }));

  // Fotos já cadastradas nas unidades: banner e fachada primeiro, depois a galeria, sem repetir.
  const photos: string[] = [];
  for (const u of unitRows) {
    for (const url of [u.banner_url, u.facade_url, ...((u.gallery_urls ?? []) as unknown[])]) {
      const ok = httpUrl(url);
      if (ok && !photos.includes(ok)) photos.push(ok);
    }
  }

  // Modalidades: as das turmas, depois as do perfil e das unidades, sem repetir.
  const modalities: { id: string; label: string }[] = [];
  const addModality = (raw: unknown) => {
    const id = normalizeModality(typeof raw === "string" ? raw : "");
    if (id && !modalities.some((m) => m.id === id))
      modalities.push({ id, label: modalityLabel(raw as string) });
  };
  for (const c of classesRes.data ?? []) addModality((c as any).modality);
  for (const m of (p.modalities ?? []) as unknown[]) addModality(m);
  for (const u of unitRows) for (const m of (u.modalities ?? []) as unknown[]) addModality(m);

  const street = clean(p.address);
  return {
    academy: {
      slug: p.slug ?? "",
      name: clean(p.trade_name) ?? clean(p.legal_name) ?? "Academia",
      logoUrl: httpUrl(p.logo_url),
      primary: hex(p.brand_primary),
      secondary: hex(p.brand_secondary),
      address: street ? [street, clean(p.address_number)].filter(Boolean).join(", ") : null,
      neighborhood: clean(p.neighborhood),
      city: clean(p.city),
      state: clean(p.state),
      phone: clean(p.whatsapp) ?? clean(p.phone),
      email: clean(p.email),
      instagram: clean(p.instagram),
      facebook: clean(p.facebook),
    },
    modalities: modalities.slice(0, 12),
    classes,
    plans,
    units,
    photos: photos.slice(0, 24),
  };
}

/** Dono pelo endereço público da academia (slug). */
export async function ownerBySlug(admin: Admin, slug: string): Promise<string | null> {
  const { data } = await admin
    .from("dojo_academy_profile")
    .select("owner_id")
    .eq("slug", slug)
    .maybeSingle();
  return (data?.owner_id as string | undefined) ?? null;
}

/** Dono pelo domínio próprio já ativo. */
export async function ownerByDomain(admin: Admin, host: string): Promise<string | null> {
  const { data } = await admin
    .from("dojo_sites")
    .select("owner_id")
    .eq("custom_domain", host)
    .eq("domain_status", "active")
    .maybeSingle();
  return (data?.owner_id as string | undefined) ?? null;
}
