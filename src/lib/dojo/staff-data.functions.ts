/**
 * Leituras e escritas do Portal da Equipe.
 *
 * Contrato de segurança (validado SEMPRE no servidor):
 * - identidade e `owner_id` vêm de `dojo_staff_session()` — o cliente nunca
 *   envia `owner_id`;
 * - cada função declara o módulo e o nível mínimo exigido (o mesmo texto que
 *   o dono vê no editor de permissões, em `staff-modules.ts`); sem permissão a
 *   chamada é rejeitada, mesmo que a UI esteja escondida;
 * - toda consulta filtra por `owner_id` do dojo pai, e todo recurso recebido
 *   por ID é reconferido contra esse `owner_id` (impede manipulação de IDs).
 *
 * O banco (RLS) só libera o dono; por isso o portal lê e grava com o cliente
 * de serviço, sempre depois destas checagens. As telas do portal nunca usam
 * as funções do painel do dono (gravariam no nome do colaborador).
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import {
  StaffPermissionError,
  assertStaffCan,
  requireStaff,
  type StaffContext,
} from "@/lib/dojo/staff-guard.server";
import { canAccess, type AccessLevel } from "@/lib/dojo/permissions";
import { addDaysISO, todayISO, weekdayISO } from "@/lib/dates";

// Mesmo formato aceito no painel do dono: o `uuid()` do zod é estrito (versão/variante RFC) e recusa IDs
// válidos no banco, como os de alunos importados ou de demonstração (22222222-0000-0000-0000-000000000004).
const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, "ID inválido");
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

type AdminClient = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

async function adminClient(): Promise<AdminClient> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function scope(
  supabase: Parameters<typeof requireStaff>[0],
  moduleKey: string,
  need: "read" | "write" = "read",
): Promise<{ staff: StaffContext; admin: AdminClient }> {
  const staff = await requireStaff(supabase);
  assertStaffCan(staff, moduleKey, need);
  return { staff, admin: await adminClient() };
}

/** Libera se QUALQUER um dos pares (módulo, nível) for atendido. */
async function scopeAny(
  supabase: Parameters<typeof requireStaff>[0],
  options: Array<[string, AccessLevel]>,
): Promise<{ staff: StaffContext; admin: AdminClient }> {
  const staff = await requireStaff(supabase);
  if (!options.some(([k, lvl]) => canAccess(staff.permissions, k, lvl))) {
    throw new StaffPermissionError("Você não possui permissão para acessar este recurso.");
  }
  return { staff, admin: await adminClient() };
}

/** Garante que um recurso pertence ao dojo da equipe. */
async function assertOwned(
  admin: AdminClient,
  table: "dojo_students" | "dojo_classes",
  id: string,
  ownerId: string,
): Promise<void> {
  const { data, error } = await admin.from(table).select("id").eq("id", id).eq("owner_id", ownerId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Registro não encontrado no seu dojo.");
}

/** Intervalo de um dia no fuso do Brasil. */
function dayRange(day: string): [string, string] {
  return [`${day}T00:00:00-03:00`, `${day}T23:59:59.999-03:00`];
}

/** Escapa curingas do `ilike`. */
function likeTerm(q: string): string {
  return `%${q.trim().replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
}

type BeltLite = {
  id: string;
  name: string;
  modality: string | null;
  color_hex: string | null;
  stripe_hex: string | null;
  max_degrees: number | null;
  visual: Json | null;
  variants: Json | null;
};

const BELT_COLS = "id, name, modality, color_hex, stripe_hex, max_degrees, visual, variants";

/* ------------------------------------------------------------------ Início */

export type StaffTodayClass = {
  id: string;
  class_id: string;
  name: string;
  start_time: string;
  end_time: string | null;
  modality: string | null;
  teacher_name: string | null;
  mine: boolean;
  present: number | null;
};

export type StaffDashboard = {
  students: number | null;
  classes: number | null;
  checkinsToday: number | null;
  graduationsMonth: number | null;
  todayClasses: StaffTodayClass[];
  recentCheckins: { id: string; student_name: string; class_name: string | null; checked_in_at: string }[];
  announcements: { id: string; title: string; summary: string | null; publish_at: string | null; priority: string | null }[];
  competitions: { id: string; name: string; starts_at: string | null; city: string | null; state: string | null }[];
};

export const getStaffDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<StaffDashboard> => {
    const staff = await requireStaff(context.supabase);
    const admin = await adminClient();
    const owner = staff.owner_id;
    const can = (k: string) => canAccess(staff.permissions, k, "read");
    const today = todayISO();
    const [from, to] = dayRange(today);

    const out: StaffDashboard = {
      students: null,
      classes: null,
      checkinsToday: null,
      graduationsMonth: null,
      todayClasses: [],
      recentCheckins: [],
      announcements: [],
      competitions: [],
    };

    const jobs: Promise<void>[] = [];

    if (can("students")) {
      jobs.push(
        (async () => {
          const { count } = await admin
            .from("dojo_students")
            .select("id", { count: "exact", head: true })
            .eq("owner_id", owner)
            .eq("status", "active");
          out.students = count ?? 0;
        })(),
      );
    }

    if (can("schedule")) {
      jobs.push(
        (async () => {
          const { count } = await admin
            .from("dojo_classes")
            .select("id", { count: "exact", head: true })
            .eq("owner_id", owner)
            .eq("status", "active");
          out.classes = count ?? 0;
          out.todayClasses = await todaySchedule(admin, owner, staff.member_id, can("checkin"));
        })(),
      );
    }

    if (can("checkin")) {
      jobs.push(
        (async () => {
          const { count } = await admin
            .from("dojo_attendance")
            .select("id", { count: "exact", head: true })
            .eq("owner_id", owner)
            .gte("checked_in_at", from)
            .lte("checked_in_at", to);
          out.checkinsToday = count ?? 0;
          const { data } = await admin
            .from("dojo_attendance")
            .select("id, checked_in_at, dojo_students(full_name), dojo_classes(name)")
            .eq("owner_id", owner)
            .gte("checked_in_at", from)
            .lte("checked_in_at", to)
            .order("checked_in_at", { ascending: false })
            .limit(6);
          out.recentCheckins = (data ?? []).map((r) => ({
            id: r.id,
            student_name: (r.dojo_students as { full_name: string } | null)?.full_name ?? "Aluno",
            class_name: (r.dojo_classes as { name: string } | null)?.name ?? null,
            checked_in_at: r.checked_in_at,
          }));
        })(),
      );
    }

    if (can("graduations")) {
      jobs.push(
        (async () => {
          const { count } = await admin
            .from("dojo_graduations")
            .select("id", { count: "exact", head: true })
            .eq("owner_id", owner)
            .gte("graduation_date", `${today.slice(0, 7)}-01`)
            .lte("graduation_date", today);
          out.graduationsMonth = count ?? 0;
        })(),
      );
    }

    if (can("announcements")) {
      jobs.push(
        (async () => {
          const { data } = await admin
            .from("dojo_announcements")
            .select("id, title, summary, publish_at, priority")
            .eq("owner_id", owner)
            .eq("status", "published")
            .lte("publish_at", new Date().toISOString())
            .order("publish_at", { ascending: false })
            .limit(3);
          out.announcements = data ?? [];
        })(),
      );
    }

    if (can("competitions")) {
      jobs.push(
        (async () => {
          const { data } = await admin
            .from("dojo_competitions")
            .select("id, name, starts_at, city, state")
            .eq("owner_id", owner)
            .is("archived_at", null)
            .is("cancelled_at", null)
            .gte("starts_at", today)
            .order("starts_at", { ascending: true })
            .limit(3);
          out.competitions = data ?? [];
        })(),
      );
    }

    await Promise.all(jobs);
    return out;
  });

async function todaySchedule(
  admin: AdminClient,
  owner: string,
  memberId: string | null,
  withPresence: boolean,
): Promise<StaffTodayClass[]> {
  const today = todayISO();
  const weekday = weekdayISO(today);

  const [{ data: occ }, { data: sched }] = await Promise.all([
    admin
      .from("dojo_class_occurrences")
      .select("id, class_id, start_time, end_time, status, dojo_classes(name, modality, teacher_id, teacher_name)")
      .eq("owner_id", owner)
      .eq("occurrence_date", today),
    admin
      .from("dojo_class_schedules")
      .select("id, class_id, start_time, end_time, dojo_classes(name, modality, status, teacher_id, teacher_name)")
      .eq("owner_id", owner)
      .eq("weekday", weekday),
  ]);

  type Cls = { name: string; modality: string | null; status?: string | null; teacher_id: string | null; teacher_name: string | null };
  const map = new Map<string, StaffTodayClass>();
  const key = (classId: string, start: string) => `${classId}|${start.slice(0, 5)}`;
  const row = (id: string, classId: string, start: string | null, end: string | null, cls: Cls | null): StaffTodayClass => ({
    id,
    class_id: classId,
    name: cls?.name ?? "Turma",
    start_time: (start ?? "").slice(0, 5),
    end_time: end ? end.slice(0, 5) : null,
    modality: cls?.modality ?? null,
    teacher_name: cls?.teacher_name ?? null,
    mine: !!memberId && cls?.teacher_id === memberId,
    present: null,
  });

  for (const r of sched ?? []) {
    const cls = r.dojo_classes as Cls | null;
    if (!cls || (cls.status && cls.status !== "active")) continue;
    map.set(key(r.class_id, r.start_time ?? ""), row(r.id, r.class_id, r.start_time, r.end_time, cls));
  }
  // Ocorrências materializadas têm prioridade (cancelamentos e ajustes manuais).
  for (const r of occ ?? []) {
    const k = key(r.class_id, r.start_time ?? "");
    if (r.status === "cancelled") {
      map.delete(k);
      continue;
    }
    map.set(k, row(r.id, r.class_id, r.start_time, r.end_time, r.dojo_classes as Cls | null));
  }

  const list = [...map.values()].sort((a, b) => a.start_time.localeCompare(b.start_time));
  if (withPresence && list.length > 0) {
    const [from, to] = dayRange(today);
    const { data: att } = await admin
      .from("dojo_attendance")
      .select("class_id")
      .eq("owner_id", owner)
      .gte("checked_in_at", from)
      .lte("checked_in_at", to)
      .in("class_id", [...new Set(list.map((c) => c.class_id))])
      .limit(5000);
    const counts = new Map<string, number>();
    for (const a of att ?? []) if (a.class_id) counts.set(a.class_id, (counts.get(a.class_id) ?? 0) + 1);
    for (const c of list) c.present = counts.get(c.class_id) ?? 0;
  }
  return list;
}

/* ------------------------------------------------------------------ Alunos */

export type StaffStudent = {
  id: string;
  full_name: string;
  status: string | null;
  phone: string | null;
  email: string | null;
  photo_url: string | null;
  current_degree: number | null;
  belt: BeltLite | null;
};

const STUDENT_COLS = `id, full_name, status, phone, email, photo_url, current_degree, belt:dojo_belts!dojo_students_current_belt_id_fkey(${BELT_COLS})`;

export const listStaffStudents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        q: z.string().max(120).optional(),
        status: z.enum(["all", "active", "frozen", "inactive"]).optional(),
      })
      .parse(i ?? {}),
  )
  .handler(async ({ context, data }): Promise<{ rows: StaffStudent[]; total: number }> => {
    const { staff, admin } = await scope(context.supabase, "students", "read");
    let query = admin
      .from("dojo_students")
      .select(STUDENT_COLS, { count: "exact" })
      .eq("owner_id", staff.owner_id)
      .order("full_name", { ascending: true })
      .limit(300);
    if (data.q && data.q.trim()) query = query.ilike("full_name", likeTerm(data.q));
    if (data.status && data.status !== "all") {
      query = data.status === "inactive" ? query.not("status", "in", "(active,frozen)") : query.eq("status", data.status);
    }
    const { data: rows, error, count } = await query;
    if (error) throw new Error(error.message);
    return { rows: (rows ?? []).map(mapStudent), total: count ?? 0 };
  });

function mapStudent(r: any): StaffStudent {
  return {
    id: r.id,
    full_name: r.full_name,
    status: r.status,
    phone: r.phone ?? null,
    email: r.email ?? null,
    photo_url: r.photo_url ?? null,
    current_degree: r.current_degree ?? null,
    belt: (r.belt as BeltLite | null) ?? null,
  };
}

/**
 * Busca de aluno para quem registra presença, graduação ou venda: basta o
 * nível "registrar" no próprio módulo (não exige o módulo Alunos) e devolve
 * só o necessário para escolher o aluno — sem telefone nem e-mail.
 */
export const lookupStaffStudents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        q: z.string().max(120).optional(),
        purpose: z.enum(["checkin", "graduations", "sales"]),
      })
      .parse(i),
  )
  .handler(async ({ context, data }): Promise<StaffStudent[]> => {
    const { staff, admin } = await scopeAny(context.supabase, [
      [data.purpose, "write"],
      ["students", "read"],
    ]);
    let query = admin
      .from("dojo_students")
      .select(`id, full_name, status, photo_url, current_degree, belt:dojo_belts!dojo_students_current_belt_id_fkey(${BELT_COLS})`)
      .eq("owner_id", staff.owner_id)
      .order("full_name", { ascending: true })
      .limit(30);
    if (data.q && data.q.trim()) query = query.ilike("full_name", likeTerm(data.q));
    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);
    return (rows ?? []).map((r: any) => ({ ...mapStudent(r), phone: null, email: null }));
  });

export type StaffStudentDetail = StaffStudent & {
  birth_date: string | null;
  created_at: string;
  guardian_name: string | null;
  guardian_phone: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  emergency_contact_relationship: string | null;
  has_medical_clearance: boolean;
  classes: { id: string; name: string; modality: string | null }[];
  attendance: { total30: number; last: { id: string; checked_in_at: string; class_name: string | null }[] } | null;
  graduations: { id: string; graduation_date: string; degree: number | null; belt: BeltLite | null; scheduled: boolean }[] | null;
};

export const getStaffStudent = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ context, data }): Promise<StaffStudentDetail> => {
    const { staff, admin } = await scope(context.supabase, "students", "read");
    const owner = staff.owner_id;
    const { data: s, error } = await admin
      .from("dojo_students")
      .select(
        `${STUDENT_COLS}, birth_date, created_at, guardian_name, guardian_phone, emergency_contact_name, emergency_contact_phone, emergency_contact_relationship, has_medical_clearance`,
      )
      .eq("id", data.id)
      .eq("owner_id", owner)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!s) throw new Error("Aluno não encontrado no seu dojo.");
    const r = s as any;

    const { data: links } = await admin
      .from("dojo_class_students")
      .select("class:dojo_classes(id, name, modality, status)")
      .eq("owner_id", owner)
      .eq("student_id", data.id)
      .eq("status", "active");

    let attendance: StaffStudentDetail["attendance"] = null;
    if (canAccess(staff.permissions, "checkin", "read")) {
      const since = `${addDaysISO(todayISO(), -30)}T00:00:00-03:00`;
      const [{ count }, { data: last }] = await Promise.all([
        admin
          .from("dojo_attendance")
          .select("id", { count: "exact", head: true })
          .eq("owner_id", owner)
          .eq("student_id", data.id)
          .gte("checked_in_at", since),
        admin
          .from("dojo_attendance")
          .select("id, checked_in_at, dojo_classes(name)")
          .eq("owner_id", owner)
          .eq("student_id", data.id)
          .order("checked_in_at", { ascending: false })
          .limit(8),
      ]);
      attendance = {
        total30: count ?? 0,
        last: (last ?? []).map((a) => ({
          id: a.id,
          checked_in_at: a.checked_in_at,
          class_name: (a.dojo_classes as { name: string } | null)?.name ?? null,
        })),
      };
    }

    let graduations: StaffStudentDetail["graduations"] = null;
    if (canAccess(staff.permissions, "graduations", "read")) {
      const { data: g } = await admin
        .from("dojo_graduations")
        .select(`id, graduation_date, degree, applied_at, belt:dojo_belts(${BELT_COLS})`)
        .eq("owner_id", owner)
        .eq("student_id", data.id)
        .order("graduation_date", { ascending: false })
        .limit(30);
      graduations = (g ?? []).map((x: any) => ({
        id: x.id,
        graduation_date: x.graduation_date,
        degree: x.degree,
        belt: x.belt ?? null,
        scheduled: !x.applied_at,
      }));
    }

    return {
      ...mapStudent(r),
      birth_date: r.birth_date ?? null,
      created_at: r.created_at,
      guardian_name: r.guardian_name ?? null,
      guardian_phone: r.guardian_phone ?? null,
      emergency_contact_name: r.emergency_contact_name ?? null,
      emergency_contact_phone: r.emergency_contact_phone ?? null,
      emergency_contact_relationship: r.emergency_contact_relationship ?? null,
      has_medical_clearance: !!r.has_medical_clearance,
      classes: (links ?? [])
        .map((l: any) => l.class)
        .filter((c: any) => c && (c.status ?? "active") === "active")
        .map((c: any) => ({ id: c.id, name: c.name, modality: c.modality ?? null })),
      attendance,
      graduations,
    };
  });

/* ------------------------------------------------------------------ Turmas */

export type StaffClass = {
  id: string;
  name: string;
  modality: string | null;
  level: string | null;
  status: string | null;
  teacher_name: string | null;
  mine: boolean;
  students: number;
  max_students: number | null;
  schedules: { weekday: number; start_time: string; end_time: string | null }[];
};

export const listStaffClasses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<StaffClass[]> => {
    const { staff, admin } = await scope(context.supabase, "schedule", "read");
    const owner = staff.owner_id;
    const [{ data: classes, error }, { data: schedules }, { data: links }] = await Promise.all([
      admin
        .from("dojo_classes")
        .select("id, name, modality, level, status, teacher_id, teacher_name, max_students, teacher:dojo_team_members(full_name)")
        .eq("owner_id", owner)
        .order("name", { ascending: true }),
      admin.from("dojo_class_schedules").select("class_id, weekday, start_time, end_time").eq("owner_id", owner),
      admin.from("dojo_class_students").select("class_id, status").eq("owner_id", owner).eq("status", "active").limit(20000),
    ]);
    if (error) throw new Error(error.message);

    const counts = new Map<string, number>();
    for (const l of links ?? []) counts.set(l.class_id, (counts.get(l.class_id) ?? 0) + 1);

    return (classes ?? []).map((c: any) => ({
      id: c.id,
      name: c.name,
      modality: c.modality,
      level: c.level,
      status: c.status,
      teacher_name: c.teacher?.full_name ?? c.teacher_name ?? null,
      mine: !!staff.member_id && c.teacher_id === staff.member_id,
      students: counts.get(c.id) ?? 0,
      max_students: c.max_students ?? null,
      schedules: (schedules ?? [])
        .filter((s) => s.class_id === c.id)
        .map((s) => ({
          weekday: s.weekday,
          start_time: (s.start_time ?? "").slice(0, 5),
          end_time: s.end_time ? s.end_time.slice(0, 5) : null,
        }))
        .sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time)),
    }));
  });

/** Turmas ativas para escolher no check-in (não exige o módulo Turmas). */
export const listStaffClassOptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { staff, admin } = await scopeAny(context.supabase, [
      ["checkin", "read"],
      ["schedule", "read"],
    ]);
    const { data, error } = await admin
      .from("dojo_classes")
      .select("id, name, modality, teacher_id")
      .eq("owner_id", staff.owner_id)
      .eq("status", "active")
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      modality: c.modality,
      mine: !!staff.member_id && c.teacher_id === staff.member_id,
    }));
  });

/* -------------------------------------------------------------- Frequência */

export type StaffAttendance = {
  id: string;
  student_id: string | null;
  student_name: string;
  photo_url: string | null;
  class_id: string | null;
  class_name: string | null;
  checked_in_at: string;
  method: string | null;
  source: string | null;
  by_me: boolean;
};

export const listStaffAttendance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ date: isoDay.optional() }).parse(i ?? {}))
  .handler(async ({ context, data }): Promise<StaffAttendance[]> => {
    const { staff, admin } = await scope(context.supabase, "checkin", "read");
    const [from, to] = dayRange(data.date ?? todayISO());
    const { data: rows, error } = await admin
      .from("dojo_attendance")
      .select("id, student_id, class_id, checked_in_at, method, source, created_by, visitor_name, dojo_students(full_name, photo_url), dojo_classes(name)")
      .eq("owner_id", staff.owner_id)
      .gte("checked_in_at", from)
      .lte("checked_in_at", to)
      .order("checked_in_at", { ascending: false })
      .limit(1000);
    if (error) throw new Error(error.message);
    return (rows ?? []).map((r: any) => ({
      id: r.id,
      student_id: r.student_id,
      student_name: r.dojo_students?.full_name ?? r.visitor_name ?? "Aluno",
      photo_url: r.dojo_students?.photo_url ?? null,
      class_id: r.class_id,
      class_name: r.dojo_classes?.name ?? null,
      checked_in_at: r.checked_in_at,
      method: r.method,
      source: r.source,
      by_me: r.created_by === context.userId,
    }));
  });

export const staffRegisterCheckin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ student_id: uuid, class_id: uuid.optional().nullable() }).parse(i))
  .handler(async ({ context, data }): Promise<{ ok: true }> => {
    const { staff, admin } = await scope(context.supabase, "checkin", "write");
    await assertOwned(admin, "dojo_students", data.student_id, staff.owner_id);
    if (data.class_id) await assertOwned(admin, "dojo_classes", data.class_id, staff.owner_id);

    // Limite diário de check-ins por aluno da academia (Check-in › Configurações; renova à meia-noite).
    {
      const { dailyLimitError } = await import("@/lib/dojo/daily-checkin.server");
      const msg = await dailyLimitError(staff.owner_id, data.student_id, "staff");
      if (msg) throw new Error(msg);
    }

    // Nunca duas presenças do aluno na mesma turma no mesmo dia.
    const [from, to] = dayRange(todayISO());
    if (data.class_id) {
      const { data: dup } = await admin
        .from("dojo_attendance")
        .select("id")
        .eq("owner_id", staff.owner_id)
        .eq("student_id", data.student_id)
        .eq("class_id", data.class_id)
        .gte("checked_in_at", from)
        .lte("checked_in_at", to)
        .limit(1);
      if (dup && dup.length > 0) throw new Error("Este aluno já tem presença nesta turma hoje.");
    }

    // Fora da janela de horário da aula só com "Permitir exceções manuais para Professores" ligada.
    {
      const { data: cs } = await admin
        .from("dojo_checkin_settings")
        .select("allow_teacher_exception")
        .eq("owner_id", staff.owner_id)
        .maybeSingle();
      if ((cs as { allow_teacher_exception?: boolean } | null)?.allow_teacher_exception === false) {
        const { validateAndResolveCheckin } = await import("@/lib/dojo/attendance.functions");
        const v = await validateAndResolveCheckin(admin, data.student_id, staff.owner_id, false, data.class_id ?? null);
        if (!v.isValid && v.reason === "outside_window") {
          throw new Error("Fora da janela de horário da aula. A academia não permite exceções manuais para a equipe.");
        }
      }
    }

    const { error } = await admin.from("dojo_attendance").insert({
      owner_id: staff.owner_id,
      student_id: data.student_id,
      class_id: data.class_id ?? null,
      checked_in_at: new Date().toISOString(),
      method: "manual",
      source: "staff_portal",
      created_by: context.userId,
      notes: `Registrado por ${staff.full_name ?? staff.email} (equipe)`,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Desfaz uma presença de HOJE (correção de engano). Presenças de outros dias só o dono altera. */
export const staffRemoveCheckin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ context, data }): Promise<{ ok: true }> => {
    const { staff, admin } = await scope(context.supabase, "checkin", "write");
    const [from, to] = dayRange(todayISO());
    const { data: row, error } = await admin
      .from("dojo_attendance")
      .select("id, checked_in_at")
      .eq("id", data.id)
      .eq("owner_id", staff.owner_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Presença não encontrada no seu dojo.");
    if (row.checked_in_at < from || row.checked_in_at > to) {
      // Comparação por instante: converte para o dia do Brasil antes de recusar.
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(row.checked_in_at));
      if (day !== todayISO()) throw new Error("Só é possível desfazer presenças de hoje. Para outros dias, fale com o dono do dojo.");
    }
    const { error: delErr } = await admin.from("dojo_attendance").delete().eq("id", data.id).eq("owner_id", staff.owner_id);
    if (delErr) throw new Error(delErr.message);
    return { ok: true };
  });

/* -------------------------------------------------------------- Graduações */

export type StaffGraduation = {
  id: string;
  student_id: string | null;
  student_name: string;
  belt: BeltLite | null;
  degree: number | null;
  graduation_date: string;
  evaluator: string | null;
  scheduled: boolean;
};

export const listStaffGraduations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<StaffGraduation[]> => {
    const { staff, admin } = await scope(context.supabase, "graduations", "read");
    const { data: rows, error } = await admin
      .from("dojo_graduations")
      .select(`id, student_id, degree, graduation_date, evaluator, applied_at, dojo_students(full_name), belt:dojo_belts(${BELT_COLS})`)
      .eq("owner_id", staff.owner_id)
      .order("graduation_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return (rows ?? []).map((r: any) => ({
      id: r.id,
      student_id: r.student_id,
      student_name: r.dojo_students?.full_name ?? "Aluno",
      belt: r.belt ?? null,
      degree: r.degree,
      graduation_date: r.graduation_date,
      evaluator: r.evaluator,
      scheduled: !r.applied_at,
    }));
  });

export type StaffBelt = BeltLite & {
  sort_order: number;
  category: string | null;
  min_months: number | null;
  min_classes: number | null;
  criteria_mode: string | null;
  own: boolean;
};

/**
 * Faixas do dojo + catálogo da AMT (faixas globais, `owner_id` nulo), como no
 * painel do dono. `modalities` traz as modalidades em uso na academia (turmas
 * e faixas dos alunos), para a tela abrir no que importa.
 */
export const listStaffBelts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ belts: StaffBelt[]; modalities: string[] }> => {
    const { staff, admin } = await scopeAny(context.supabase, [
      ["belts", "read"],
      ["graduations", "read"],
    ]);
    const owner = staff.owner_id;
    const [{ data, error }, { data: cls }, { data: stu }] = await Promise.all([
      admin
        .from("dojo_belts")
        .select(`${BELT_COLS}, sort_order, category, min_months, min_classes, criteria_mode, owner_id`)
        .or(`owner_id.is.null,owner_id.eq.${owner}`)
        .order("modality")
        .order("sort_order"),
      admin.from("dojo_classes").select("modality").eq("owner_id", owner).eq("status", "active"),
      admin
        .from("dojo_students")
        .select("belt:dojo_belts!dojo_students_current_belt_id_fkey(modality)")
        .eq("owner_id", owner)
        .not("current_belt_id", "is", null)
        .limit(5000),
    ]);
    if (error) throw new Error(error.message);
    const used = new Set<string>();
    for (const c of cls ?? []) if (c.modality) used.add(c.modality);
    for (const s of (stu ?? []) as any[]) if (s.belt?.modality) used.add(s.belt.modality);
    return {
      belts: (data ?? []).map((b: any) => ({ ...b, own: b.owner_id === owner })),
      modalities: [...used],
    };
  });

export const staffRegisterGraduation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        student_id: uuid,
        belt_id: uuid,
        degree: z.number().int().min(0).max(20).default(0),
        graduation_date: isoDay,
        notes: z.string().max(500).optional(),
      })
      .parse(i),
  )
  .handler(async ({ context, data }): Promise<{ ok: true; scheduled: boolean }> => {
    const { staff, admin } = await scope(context.supabase, "graduations", "write");
    const owner = staff.owner_id;
    await assertOwned(admin, "dojo_students", data.student_id, owner);
    // Faixa da academia ou do catálogo da AMT (global) — nunca de outro dojo.
    const { data: belt, error: beltErr } = await admin
      .from("dojo_belts")
      .select("id, modality, max_degrees, owner_id")
      .eq("id", data.belt_id)
      .or(`owner_id.is.null,owner_id.eq.${owner}`)
      .maybeSingle();
    if (beltErr) throw new Error(beltErr.message);
    if (!belt) throw new Error("Faixa não encontrada no seu dojo.");
    if (data.degree > (belt.max_degrees ?? 20)) {
      throw new Error(`Esta faixa vai até ${belt.max_degrees} grau(s).`);
    }

    const today = todayISO();
    const scheduled = data.graduation_date > today;
    // Trava contra duplicidade: mesma faixa/grau/data para o aluno já está registrada.
    const { findExistingGraduations, graduationKey } = await import("@/lib/dojo/graduation-dedupe");
    if ((await findExistingGraduations(admin, [data])).has(graduationKey(data))) {
      throw new Error("Esta graduação já está registrada para o aluno nesta data.");
    }
    const { error } = await admin.from("dojo_graduations").insert({
      owner_id: owner,
      student_id: data.student_id,
      belt_id: data.belt_id,
      degree: data.degree,
      graduation_date: data.graduation_date,
      evaluator: staff.full_name ?? staff.email,
      notes: data.notes ?? null,
      // Hoje ou passado já vale (sem "Parabéns"); data futura fica agendada para o cron.
      applied_at: scheduled ? null : new Date().toISOString(),
    });
    if (error) throw new Error(error.message);

    // Mesma regra do painel do dono: a faixa atual do aluno só muda se a nova
    // graduação for da mesma modalidade e a mais recente dela.
    if (!scheduled) {
      const [{ data: student }, { data: modGrads }] = await Promise.all([
        admin
          .from("dojo_students")
          .select("current_belt_id, belt:dojo_belts!dojo_students_current_belt_id_fkey(modality)")
          .eq("id", data.student_id)
          .eq("owner_id", owner)
          .maybeSingle(),
        admin
          .from("dojo_graduations")
          .select("graduation_date, applied_at, belt:dojo_belts(modality)")
          .eq("owner_id", owner)
          .eq("student_id", data.student_id),
      ]);
      const newMod = belt.modality ?? "jiu-jitsu";
      const currentMod = (student as any)?.belt?.modality ?? null;
      let latest: string | null = null;
      for (const g of (modGrads ?? []) as any[]) {
        if (!g.applied_at) continue;
        if ((g.belt?.modality ?? "jiu-jitsu") !== newMod) continue;
        if (!latest || g.graduation_date > latest) latest = g.graduation_date;
      }
      const isMostRecent = !latest || data.graduation_date >= latest;
      if ((!(student as any)?.current_belt_id || currentMod === null || currentMod === newMod) && isMostRecent) {
        await admin
          .from("dojo_students")
          .update({ current_belt_id: data.belt_id, current_degree: data.degree })
          .eq("id", data.student_id)
          .eq("owner_id", owner);
      }
    }
    return { ok: true, scheduled };
  });

/* -------------------------------------------------------------- Avaliações */

export const listStaffEvaluations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { staff, admin } = await scope(context.supabase, "evaluations", "read");
    const { data, error } = await admin
      .from("dojo_evaluations")
      .select(
        "id, title, description, modality, category, method, total_score, passing_score, min_attendance, min_training_months, active, created_at, items, belt:dojo_belts!dojo_evaluations_belt_id_fkey(name, modality, color_hex)",
      )
      .eq("owner_id", staff.owner_id)
      .order("active", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    return (data ?? []).map((e: any) => ({
      ...e,
      items_count: Array.isArray(e.items) ? e.items.length : 0,
      items: undefined,
    }));
  });

/* ------------------------------------------------------------ Avisos */

export const listStaffAnnouncements = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { staff, admin } = await scope(context.supabase, "announcements", "read");
    const { data, error } = await admin
      .from("dojo_announcements")
      .select("id, title, summary, content, priority, status, publish_at, expires_at, created_at, author_name, created_by, pinned")
      .eq("owner_id", staff.owner_id)
      .eq("status", "published")
      .lte("publish_at", new Date().toISOString())
      .order("pinned", { ascending: false })
      .order("publish_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    const now = Date.now();
    return (data ?? []).map((a) => ({
      id: a.id,
      title: a.title,
      summary: a.summary,
      content: a.content,
      priority: a.priority,
      publish_at: a.publish_at,
      expires_at: a.expires_at,
      expired: !!a.expires_at && new Date(a.expires_at).getTime() < now,
      author_name: a.author_name,
      pinned: a.pinned,
      mine: a.created_by === context.userId,
    }));
  });

export const staffCreateAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        title: z.string().trim().min(3, "Título muito curto").max(160),
        content: z.string().trim().min(3, "Mensagem muito curta").max(8000),
        priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
      })
      .parse(i),
  )
  .handler(async ({ context, data }): Promise<{ ok: true }> => {
    const { staff, admin } = await scope(context.supabase, "announcements", "write");
    const { error } = await admin.from("dojo_announcements").insert({
      owner_id: staff.owner_id,
      title: data.title,
      content: data.content,
      summary: data.content.slice(0, 180),
      priority: data.priority,
      status: "published",
      publish_at: new Date().toISOString(),
      target_scope: "all",
      author_name: staff.full_name ?? staff.email,
      created_by: context.userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Apaga um aviso que o próprio colaborador publicou. */
export const staffDeleteAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ context, data }): Promise<{ ok: true }> => {
    const { staff, admin } = await scope(context.supabase, "announcements", "write");
    const { data: row } = await admin
      .from("dojo_announcements")
      .select("id, created_by")
      .eq("id", data.id)
      .eq("owner_id", staff.owner_id)
      .maybeSingle();
    if (!row) throw new Error("Aviso não encontrado.");
    if (row.created_by !== context.userId) throw new Error("Você só pode apagar avisos que você publicou.");
    const { error } = await admin.from("dojo_announcements").delete().eq("id", data.id).eq("owner_id", staff.owner_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* ------------------------------------------------------------- Competições */

export const listStaffCompetitions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { staff, admin } = await scope(context.supabase, "competitions", "read");
    const { data, error } = await admin
      .from("dojo_competitions")
      .select(
        "id, name, starts_at, ends_at, city, state, venue_name, modality, status, organizer, registration_deadline, entry_fee, is_free, external_url, website",
      )
      .eq("owner_id", staff.owner_id)
      .is("archived_at", null)
      .is("cancelled_at", null)
      .order("starts_at", { ascending: true })
      .limit(300);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

/* ------------------------------------------------------------- Certificados */

export const listStaffCertificates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { staff, admin } = await scope(context.supabase, "certificates", "read");
    const { data, error } = await admin
      .from("dojo_certificates")
      .select("id, issued_at, public_hash, pdf_url, student:dojo_students(full_name, photo_url), template:dojo_certificate_templates(name, category)")
      .eq("owner_id", staff.owner_id)
      .order("issued_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return (data ?? []).map((c: any) => ({
      id: c.id as string,
      issued_at: c.issued_at as string,
      public_hash: c.public_hash as string,
      pdf_url: (c.pdf_url as string | null) ?? null,
      student_name: (c.student?.full_name as string | undefined) ?? "Aluno",
      photo_url: (c.student?.photo_url as string | null) ?? null,
      template_name: (c.template?.name as string | undefined) ?? null,
    }));
  });

/* ------------------------------------------------------------------ Vendas */

/** Formas de pagamento que a equipe registra: pagas na hora, direto com a academia. */
export const STAFF_SALE_METHODS = ["cash", "pix_direct", "debit_direct", "credit_direct"] as const;

/** Formas de venda que a academia aceita (Financeiro › Formas de pagamento › Vendas avulsas). */
export const listStaffSaleMethods = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { staff, admin } = await scope(context.supabase, "sales", "read");
    const { loadChargeMethods } = await import("@/lib/dojo/charge-methods.server");
    const { isMethodAllowed } = await import("@/lib/dojo/charge-methods");
    const cfg = await loadChargeMethods(admin, staff.owner_id);
    return STAFF_SALE_METHODS.filter((m) => isMethodAllowed(cfg, "sale", m));
  });

export const listStaffSales = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { staff, admin } = await scope(context.supabase, "sales", "read");
    const { data, error } = await admin
      .from("dojo_sales")
      .select("id, sold_at, total, discount, status, payment_method, customer_name, notes, student:dojo_students(full_name), items:dojo_sale_items(name, quantity, unit_price)")
      .eq("owner_id", staff.owner_id)
      .order("sold_at", { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    return (data ?? []).map((s: any) => ({
      id: s.id as string,
      sold_at: s.sold_at as string,
      total: Number(s.total ?? 0),
      discount: Number(s.discount ?? 0),
      status: s.status as string,
      payment_method: s.payment_method as string,
      customer: (s.student?.full_name as string | undefined) ?? (s.customer_name as string | null) ?? "Cliente avulso",
      notes: (s.notes as string | null) ?? null,
      items: ((s.items ?? []) as any[]).map((i) => ({ name: i.name as string, quantity: Number(i.quantity), unit_price: Number(i.unit_price) })),
    }));
  });

export const listStaffSaleProducts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { staff, admin } = await scope(context.supabase, "sales", "write");
    const { data, error } = await admin
      .from("dojo_sales_products")
      .select("id, name, kind, price, stock, track_stock, image_url")
      .eq("owner_id", staff.owner_id)
      .eq("active", true)
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const staffCreateSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        student_id: uuid.nullable().optional(),
        customer_name: z.string().trim().max(200).nullable().optional(),
        payment_method: z.enum(STAFF_SALE_METHODS),
        discount: z.number().min(0).max(1_000_000).default(0),
        notes: z.string().max(1000).nullable().optional(),
        items: z
          .array(z.object({ product_id: uuid, quantity: z.number().int().min(1).max(999) }))
          .min(1, "Adicione ao menos um item")
          .max(50),
      })
      .parse(i),
  )
  .handler(async ({ context, data }) => {
    const { staff, admin } = await scope(context.supabase, "sales", "write");
    const owner = staff.owner_id;
    if (data.student_id) await assertOwned(admin, "dojo_students", data.student_id, owner);
    {
      const { loadChargeMethods } = await import("@/lib/dojo/charge-methods.server");
      const { isMethodAllowed } = await import("@/lib/dojo/charge-methods");
      if (!isMethodAllowed(await loadChargeMethods(admin, owner), "sale", data.payment_method)) {
        throw new Error("A academia não aceita esta forma de pagamento em vendas.");
      }
    }

    // Preço e nome vêm do catálogo do dojo, nunca do cliente.
    const ids = [...new Set(data.items.map((i) => i.product_id))];
    const { data: products, error: pErr } = await admin
      .from("dojo_sales_products")
      .select("id, name, kind, price, stock, track_stock, active")
      .eq("owner_id", owner)
      .in("id", ids);
    if (pErr) throw new Error(pErr.message);
    const byId = new Map((products ?? []).map((p) => [p.id, p]));
    const lines = data.items.map((it) => {
      const p = byId.get(it.product_id);
      if (!p || !p.active) throw new Error("Produto não encontrado ou inativo.");
      if (p.track_stock && p.stock != null && p.stock < it.quantity) {
        throw new Error(`Estoque insuficiente de "${p.name}" (restam ${p.stock}).`);
      }
      return { p, quantity: it.quantity, unit_price: Number(p.price), subtotal: Number(p.price) * it.quantity };
    });
    const subtotal = lines.reduce((a, l) => a + l.subtotal, 0);
    if (data.discount > subtotal) throw new Error("O desconto é maior que o total da venda.");
    const total = Math.round((subtotal - data.discount) * 100) / 100;
    const nowIso = new Date().toISOString();
    const description = `Venda — ${lines.map((l) => `${l.quantity}x ${l.p.name}`).join(", ")}`.slice(0, 400);
    const seller = `Registrada por ${staff.full_name ?? staff.email} (equipe)`;
    const notes = [data.notes?.trim(), seller].filter(Boolean).join(" · ");

    // Venda paga na hora vira conta a receber já paga no Financeiro, como no painel do dono.
    let invoice_id: string | null = null;
    if (total > 0) {
      const { data: inv, error: invErr } = await admin
        .from("dojo_invoices")
        .insert({
          owner_id: owner,
          student_id: data.student_id ?? null,
          description,
          amount: total,
          due_date: todayISO(),
          status: "paid",
          paid_at: nowIso,
          method: data.payment_method,
          source: "sale",
        } as never)
        .select("id")
        .single();
      if (invErr) throw new Error(invErr.message);
      invoice_id = (inv as { id: string }).id;
    }

    const { data: sale, error: saleErr } = await admin
      .from("dojo_sales")
      .insert({
        owner_id: owner,
        student_id: data.student_id ?? null,
        customer_name: data.student_id ? null : data.customer_name || null,
        subtotal,
        discount: data.discount,
        total,
        payment_method: data.payment_method,
        status: "paid",
        invoice_id,
        notes,
      } as never)
      .select("id")
      .single();
    if (saleErr) throw new Error(saleErr.message);
    const saleId = (sale as { id: string }).id;

    const { error: itemsErr } = await admin.from("dojo_sale_items").insert(
      lines.map((l) => ({
        sale_id: saleId,
        product_id: l.p.id,
        name: l.p.name,
        kind: l.p.kind,
        quantity: l.quantity,
        unit_price: l.unit_price,
        subtotal: l.subtotal,
      })) as never,
    );
    if (itemsErr) throw new Error(itemsErr.message);

    for (const l of lines) {
      if (!l.p.track_stock || l.p.stock == null) continue;
      await admin
        .from("dojo_sales_products")
        .update({ stock: l.p.stock - l.quantity } as never)
        .eq("id", l.p.id)
        .eq("owner_id", owner);
    }
    return { id: saleId, total };
  });

/* --------------------------------------------------------------- AMT Store */

/** Catálogo da AMT Store (só consulta; pedidos são feitos pelo dono). */
export const listStaffStoreProducts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        search: z.string().max(120).optional(),
        categorySlug: z.string().max(120).optional(),
        offset: z.number().int().min(0).max(10_000).optional(),
      })
      .parse(i ?? {}),
  )
  .handler(async ({ context, data }) => {
    await scope(context.supabase, "store", "read");
    const { getStoreProvider } = await import("@/lib/dojo/store/provider");
    const provider = getStoreProvider(context.supabase);
    const [cats, list] = await Promise.all([
      provider.listCategories(),
      provider.listProducts({
        search: data.search || undefined,
        categorySlug: data.categorySlug || undefined,
        limit: 48,
        offset: data.offset ?? 0,
        sort: "name",
      }),
    ]);
    return {
      categories: cats.filter((c) => c.active && !c.parent_id).map((c) => ({ slug: c.slug, name: c.name })),
      total: list.total,
      items: list.items.map((p) => ({
        id: p.id,
        name: p.name,
        category_name: p.category_name,
        price: p.price,
        compare_at_price: p.compare_at_price,
        stock: p.stock,
        image_url: p.image_url,
        short_description: p.short_description,
      })),
    };
  });
