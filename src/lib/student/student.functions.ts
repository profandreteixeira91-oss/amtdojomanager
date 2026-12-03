import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStudentAuth } from "@/integrations/supabase/student-auth-middleware";
import { fetchActiveStudent, getActiveStudentId } from "./_me";
import { dayISO, eachDayISO, todayISO, weekdayISO } from "@/lib/dates";

// ============ Perfil / branding ============

export const getMyStudent = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const data = await fetchActiveStudent<any>(
      context.supabase,
      "id, owner_id, full_name, email, phone, photo_url, current_belt_id, current_degree, checkin_pin, qr_token, birth_date, cpf, address, street, address_number, address_complement, neighborhood, city, state, zip, emergency_contact_name, emergency_contact_phone, emergency_contact_relationship, notes",
    );
    return data;
  });

// ============ Carteirinha digital ============

export const getMyDigitalCard = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const student = await fetchActiveStudent<any>(
      context.supabase,
      "id, owner_id, unit_id, full_name, photo_url, current_belt_id, current_degree, checkin_pin, qr_token, created_at",
    );
    if (!student) return null;

    // Gera credenciais automaticamente se ainda não existirem
    let pin = student.checkin_pin;
    let qr = student.qr_token;
    if (!pin || !qr) {
      const { data: creds } = await context.supabase.rpc("ensure_my_student_credentials");
      const row = Array.isArray(creds) ? creds[0] : creds;
      if (row) {
        pin = row.checkin_pin ?? pin;
        qr = row.qr_token ?? qr;
      }
    }

    const [{ data: belt }, { data: academy }, { data: unit }, { data: enrollment }] = await Promise.all([
      student.current_belt_id
        ? context.supabase
            .from("dojo_belts")
            .select("name, color_hex, stripe_hex, modality, visual, variants, max_degrees")
            .eq("id", student.current_belt_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      context.supabase
        .from("dojo_academy_profile")
        .select("trade_name, legal_name, logo_url, brand_primary, brand_secondary, city, state")
        .eq("owner_id", student.owner_id)
        .maybeSingle(),
      student.unit_id
        ? context.supabase.from("dojo_units").select("name").eq("id", student.unit_id).maybeSingle()
        : Promise.resolve({ data: null }),
      context.supabase
        .from("dojo_enrollments")
        .select("start_date, status")
        .eq("student_id", student.id)
        .order("start_date", { ascending: true })
        .limit(1)
        .maybeSingle(),
    ]);

    return {
      student: { ...student, checkin_pin: pin, qr_token: qr },
      belt,
      academy,
      unit,
      registration_number: student.id.slice(0, 8).toUpperCase(),
      enrollment_date: enrollment?.start_date ?? student.created_at,
    };
  });



export const getMyBranding = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    // Resolver o owner_id correto: dono do dojo (auth.uid()) OU, se o usuário
    // for aluno, o owner do dojo dele. Evita cruzamento quando o mesmo e-mail
    // aparece como aluno em outra academia.
    const { data: ownerRow } = await context.supabase
      .from("dojo_academy_profile")
      .select("trade_name, legal_name, logo_url, brand_primary, brand_secondary, phone, whatsapp, email, city, state")
      .eq("owner_id", context.userId)
      .limit(1)
      .maybeSingle();
    if (ownerRow) return ownerRow;

    const { data: studentOwnerId } = await context.supabase.rpc("get_my_student_owner_id");
    if (!studentOwnerId) return null;
    const { data, error } = await context.supabase
      .from("dojo_academy_profile")
      .select("trade_name, legal_name, logo_url, brand_primary, brand_secondary, phone, whatsapp, email, city, state")
      .eq("owner_id", studentOwnerId as string)
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  });

const profileUpdateSchema = z.object({
  phone: z.string().max(30).optional().nullable(),
  photo_url: z.string().url().max(1000).optional().nullable(),
  address: z.string().max(300).optional().nullable(),
  street: z.string().max(200).optional().nullable(),
  address_number: z.string().max(20).optional().nullable(),
  address_complement: z.string().max(100).optional().nullable(),
  neighborhood: z.string().max(100).optional().nullable(),
  city: z.string().max(100).optional().nullable(),
  state: z.string().max(2).optional().nullable(),
  zip: z.string().max(20).optional().nullable(),
  emergency_contact_name: z.string().max(120).optional().nullable(),
  emergency_contact_phone: z.string().max(30).optional().nullable(),
  emergency_contact_relationship: z.string().max(60).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

export const updateMyProfile = createServerFn({ method: "POST" })
  .middleware([requireStudentAuth])
  .validator((i: unknown) => profileUpdateSchema.parse(i))
  .handler(async ({ data, context }) => {
    const me = await fetchActiveStudent<{ id: string }>(context.supabase, "id");
    if (!me) throw new Error("Aluno não encontrado");
    const { error } = await context.supabase.from("dojo_students").update(data).eq("id", me.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ Anamnese ============

const anamnesisSchema = z.object({
  medical_conditions: z.string().max(1000).optional().nullable(),
  medications: z.string().max(1000).optional().nullable(),
  allergies: z.string().max(1000).optional().nullable(),
  surgeries: z.string().max(1000).optional().nullable(),
  injuries: z.string().max(1000).optional().nullable(),
  physical_activity_level: z.string().max(200).optional().nullable(),
  objectives: z.string().max(1000).optional().nullable(),
  smoking: z.boolean().nullable().optional(),
  alcohol: z.boolean().nullable().optional(),
  heart_issues: z.boolean().nullable().optional(),
  diabetes: z.boolean().nullable().optional(),
  hypertension: z.boolean().nullable().optional(),
  asthma: z.boolean().nullable().optional(),
  pregnant: z.boolean().nullable().optional(),
  other: z.string().max(2000).optional().nullable(),
  health_card_number: z.string().max(60).optional().nullable(),
});

export const getMyAnamnesis = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const data = await fetchActiveStudent<any>(
      context.supabase,
      "anamnesis, health_insurance, has_medical_clearance, medical_clearance_date",
    );
    return data ?? null;
  });

export const updateMyAnamnesis = createServerFn({ method: "POST" })
  .middleware([requireStudentAuth])
  .validator((i: unknown) =>
    z.object({
      anamnesis: anamnesisSchema,
      health_insurance: z.string().max(200).optional().nullable(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const me = await fetchActiveStudent<{ id: string; anamnesis: unknown }>(context.supabase, "id, anamnesis");
    if (!me) throw new Error("Aluno não encontrado");
    // Mescla com a ficha existente: o zod descarta chaves que o aluno não edita
    // (ex.: autism, weight, height, doctor_contact, gravadas pela academia ou
    // pela matrícula online) e substituir o JSON inteiro as apagava.
    const current =
      me.anamnesis && typeof me.anamnesis === "object" && !Array.isArray(me.anamnesis)
        ? (me.anamnesis as Record<string, unknown>)
        : {};
    const { error } = await context.supabase
      .from("dojo_students")
      .update({ anamnesis: { ...current, ...data.anamnesis }, health_insurance: data.health_insurance ?? null })
      .eq("id", me.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ Consentimentos (LGPD) ============

export const getMyConsents = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const data = await fetchActiveStudent<any>(
      context.supabase,
      "lgpd_consent, facial_recognition_consent, image_rights_consent, terms_accepted, lgpd_consent_at, facial_recognition_consent_at",
    );
    return data ?? null;
  });

export const updateMyConsents = createServerFn({ method: "POST" })
  .middleware([requireStudentAuth])
  .validator((i: unknown) =>
    z.object({
      lgpd_consent: z.boolean(),
      facial_recognition_consent: z.boolean(),
      image_rights_consent: z.boolean(),
      terms_accepted: z.boolean(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const meId = await getActiveStudentId(context.supabase);
    if (!meId) throw new Error("Aluno não encontrado");
    const now = new Date().toISOString();
    const { error } = await context.supabase
      .from("dojo_students")
      .update({
        lgpd_consent: data.lgpd_consent,
        facial_recognition_consent: data.facial_recognition_consent,
        image_rights_consent: data.image_rights_consent,
        terms_accepted: data.terms_accepted,
        lgpd_consent_at: data.lgpd_consent ? now : null,
        facial_recognition_consent_at: data.facial_recognition_consent ? now : null,
      })
      .eq("id", meId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });



// ============ Foto de perfil (upload) ============

export const uploadMyPhoto = createServerFn({ method: "POST" })
  .middleware([requireStudentAuth])
  .validator((i: unknown) =>
    z.object({
      data_url: z.string().min(30).max(6_500_000), // ~5MB base64
      content_type: z.string().max(100).default("image/jpeg"),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const _meId = await getActiveStudentId(context.supabase); const me = _meId ? (await context.supabase.from("dojo_students").select("id, owner_id").eq("id", _meId).maybeSingle()).data : null;
    if (!me) throw new Error("Aluno não encontrado");
    // decode base64
    const match = data.data_url.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) throw new Error("Formato de imagem inválido");
    const contentType = match[1] || data.content_type || "image/jpeg";
    const b64 = match[2];
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const ext = contentType.split("/")[1]?.split("+")[0] ?? "jpg";
    const path = `${me.owner_id}/${me.id}-${Date.now()}.${ext}`;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: upErr } = await supabaseAdmin.storage
      .from("dojo-students")
      .upload(path, bytes, { contentType, upsert: true });
    if (upErr) throw new Error(upErr.message);
    const { data: pub } = supabaseAdmin.storage.from("dojo-students").getPublicUrl(path);
    const url = pub.publicUrl;
    const { error } = await supabaseAdmin.from("dojo_students").update({ photo_url: url }).eq("id", me.id);
    if (error) throw new Error(error.message);
    return { url };
  });

// ============ Avaliações do aluno ============

export const getMyEvaluations = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const _meId = await getActiveStudentId(context.supabase); const me = _meId ? (await context.supabase.from("dojo_students").select("id").eq("id", _meId).maybeSingle()).data : null;
    if (!me) return [];
    const { data, error } = await context.supabase
      .from("dojo_eval_sessions")
      .select(
        // Cópia do modelo guardada na avaliação (o aluno não lê o modelo em si) + retorno do professor.
        // Só agendadas e concluídas: rascunhos e notas parciais ficam no painel do professor.
        "id, status, result, total_score, max_score, percentage, scheduled_at, started_at, finished_at, scores, template_snapshot, plan:dojo_eval_plans(strong_points, improvement_points, comments, next_evaluation_at)",
      )
      .eq("student_id", me.id)
      .in("status", ["done", "scheduled"])
      .order("scheduled_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });


// ============ Home / dashboard ============

export const getMyHome = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const student = await fetchActiveStudent<any>(
      context.supabase,
      "id, owner_id, full_name, photo_url, current_belt_id, current_degree",
    );
    if (!student) return null;

    const [{ data: belt }, { data: lastCheckin }, { data: lastGrad }, { data: openInvoices }, { data: unread }] =
      await Promise.all([
        student.current_belt_id
          ? context.supabase.from("dojo_belts").select("name, color_hex, stripe_hex, modality, visual, variants, max_degrees").eq("id", student.current_belt_id).maybeSingle()
          : Promise.resolve({ data: null }),
        context.supabase
          .from("dojo_attendance")
          .select("checked_in_at, method")
          .eq("student_id", student.id)
          .order("checked_in_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        context.supabase
          .from("dojo_graduations")
          .select("graduation_date, degree, dojo_belts(name, color_hex)")
          .eq("student_id", student.id)
          // Agendada só aparece para o aluno no dia (quando o cron aplica).
          .not("applied_at", "is", null)
          .order("graduation_date", { ascending: false })
          .limit(1)
          .maybeSingle(),
        context.supabase
          .from("dojo_invoices")
          .select("id, amount, due_date, status")
          .eq("student_id", student.id)
          .in("status", ["pending", "overdue"])
          // Regra: só conta como PENDÊNCIA se a data de vencimento já chegou
          // (vencido) ou é HOJE. Cobranças futuras = aluno em dia.
          .lte("due_date", todayISO())
          .order("due_date", { ascending: true })
          .limit(3),
        context.supabase
          .from("dojo_student_notifications")
          .select("id", { count: "exact", head: true })
          .is("read_at", null),
      ]);

    return {
      student,
      belt,
      lastCheckin,
      lastGraduation: lastGrad,
      openInvoices: openInvoices ?? [],
      unreadNotifications: (unread as { count?: number } | null)?.count ?? 0,
    };
  });

// ============ Agenda ============

export const getMyAgenda = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .validator((i: unknown) =>
    z.object({ from: z.string().optional(), to: z.string().optional() }).parse(i ?? {}),
  )
  .handler(async ({ data, context }) => {
    const _meId = await getActiveStudentId(context.supabase); const me = _meId ? (await context.supabase.from("dojo_students").select("id").eq("id", _meId).maybeSingle()).data : null;
    if (!me) return [];
    const { data: enrolls } = await context.supabase
      .from("dojo_class_students")
      .select("class_id")
      .eq("student_id", me.id)
      .eq("status", "active");
    const classIds = Array.from(new Set((enrolls ?? []).map((e) => e.class_id)));
    if (classIds.length === 0) return [];

    const from = data.from ?? todayISO();
    const to = data.to ?? dayISO(Date.now() + 14 * 86400000);

    // 1) Ocorrências materializadas (autoritativas: status, cancelamentos, remarcações)
    const { data: matOcc } = await context.supabase
      .from("dojo_class_occurrences")
      .select("id, class_id, schedule_id, occurrence_date, start_time, end_time, status, dojo_classes(name, modality, teacher_name, color, space_id, unit_id)")
      .in("class_id", classIds)
      .gte("occurrence_date", from)
      .lte("occurrence_date", to);

    // 2) Fallback: deriva do calendário semanal para turmas sem ocorrências geradas
    const { data: classes } = await context.supabase
      .from("dojo_classes")
      .select("id, name, modality, teacher_name, color, space_id, unit_id, schedules:dojo_class_schedules(id, weekday, start_time, end_time)")
      .in("id", classIds);

    const materializedKeys = new Set(
      (matOcc ?? []).map((o) => `${o.class_id}|${o.occurrence_date}|${o.schedule_id ?? ""}`),
    );

    const derived: any[] = [];

    for (const cls of classes ?? []) {
      const schedules = (cls as any).schedules ?? [];
      if (schedules.length === 0) continue;
      for (const iso of eachDayISO(from, to)) {
        const weekday = weekdayISO(iso);
        for (const s of schedules) {
          if (s.weekday !== weekday) continue;
          const key = `${cls.id}|${iso}|${s.id}`;
          const fallbackKey = `${cls.id}|${iso}|`;
          if (materializedKeys.has(key) || materializedKeys.has(fallbackKey)) continue;
          derived.push({
            id: `sched:${s.id}:${iso}`,
            class_id: cls.id,
            schedule_id: s.id,
            occurrence_date: iso,
            start_time: s.start_time,
            end_time: s.end_time,
            status: "scheduled",
            dojo_classes: {
              name: (cls as any).name,
              modality: (cls as any).modality,
              teacher_name: (cls as any).teacher_name,
              color: (cls as any).color,
              space_id: (cls as any).space_id,
              unit_id: (cls as any).unit_id,
            },
          });
        }
      }
    }

    // Deduplica por turma + dia + horário de início: uma aula por registro.
    // Ocorrências materializadas têm prioridade sobre as derivadas do calendário.
    const dedupeKey = (o: any) =>
      `${o.class_id}|${o.occurrence_date}|${(o.start_time ?? "").slice(0, 5)}`;
    const unique = new Map<string, any>();
    for (const occ of [...(matOcc ?? []), ...derived]) {
      const key = dedupeKey(occ);
      if (!unique.has(key)) unique.set(key, occ);
    }

    const all = [...unique.values()];
    all.sort((a: any, b: any) => {
      if (a.occurrence_date !== b.occurrence_date) return a.occurrence_date < b.occurrence_date ? -1 : 1;
      return (a.start_time ?? "") < (b.start_time ?? "") ? -1 : 1;
    });
    return all;
  });


// ============ Check-in ============

export const selfCheckin = createServerFn({ method: "POST" })
  .middleware([requireStudentAuth])
  .validator((i: unknown) =>
    z.object({
      method: z.enum(["app", "qr", "pin", "fixed_qr"]).default("app"),
      lat: z.number().min(-90).max(90).optional().nullable(),
      lng: z.number().min(-180).max(180).optional().nullable(),
      accuracy: z.number().min(0).max(100000).optional().nullable(),
      classId: z.string().uuid().optional().nullable(),

    }).parse(i ?? {}),
  )
  .handler(async ({ data, context }) => {
    const me = await fetchActiveStudent<{ id: string; owner_id: string; unit_id: string | null }>(
      context.supabase,
      "id, owner_id, unit_id",
    );
    if (!me) throw new Error("Aluno não encontrado");

    const { data: settings } = await context.supabase
      .from("dojo_checkin_settings")
      .select("min_interval_minutes, allow_multiple_daily, geo_required, geo_lat, geo_lng, geo_radius_m, allow_gps_checkin, allow_pin_checkin, allow_qr_checkin, allow_fixed_qr_checkin, allow_photo_checkin")
      .eq("owner_id", me.owner_id)
      .maybeSingle();
    const s = settings as any;
    const minInterval = s?.min_interval_minutes ?? 30;

    // Método habilitado?
    const methodEnabled: Record<string, boolean> = {
      app: s?.allow_gps_checkin ?? true,
      qr: s?.allow_qr_checkin ?? true,
      pin: s?.allow_pin_checkin ?? true,
      fixed_qr: s?.allow_fixed_qr_checkin ?? true,
      photo: s?.allow_photo_checkin ?? false,
    };
    if (!methodEnabled[data.method]) {
      throw new Error("Este método de check-in não está habilitado pela sua academia.");
    }

    // Regra do plano: suspensão de check-ins por inadimplência
    {
      const { assertCheckinAllowed } = await import("@/lib/dojo/financial-block.server");
      await assertCheckinAllowed(context.supabase, me.id);
    }

    // Limite diário de check-ins por aluno (renova à meia-noite)
    {
      const { dailyLimitError } = await import("@/lib/dojo/daily-checkin.server");
      const msg = await dailyLimitError(me.owner_id, me.id, "student");
      if (msg) throw new Error(msg);
    }

    // Validação por localização (apenas para check-in por app/GPS)
    if (data.method === "app" && s?.geo_required) {
      if (s.geo_lat == null || s.geo_lng == null) {
        throw new Error("A academia ainda não configurou a localização de check-in. Peça ao instrutor para configurar.");
      }
      if (data.lat == null || data.lng == null) {
        throw new Error("Ative a localização do dispositivo para realizar o check-in.");
      }
      const radius = s.geo_radius_m ?? 50;
      const distance = haversineMeters(data.lat, data.lng, Number(s.geo_lat), Number(s.geo_lng));
      if (distance > radius) {
        throw new Error(`Você está a ${Math.round(distance)}m da academia. É preciso estar a até ${radius}m para fazer check-in.`);
      }
    }

    const { data: last } = await context.supabase
      .from("dojo_attendance")
      .select("checked_in_at")
      .eq("student_id", me.id)
      .order("checked_in_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (last?.checked_in_at) {
      const diffMin = (Date.now() - new Date(last.checked_in_at).getTime()) / 60000;
      if (diffMin < minInterval) {
        throw new Error(`Aguarde ${Math.ceil(minInterval - diffMin)} minuto(s) para um novo check-in.`);
      }
    }

    const { validateAndResolveCheckin } = await import("@/lib/dojo/attendance.functions");
    const validation = await validateAndResolveCheckin(
      context.supabase,
      me.id,
      me.owner_id,
      false,
      data.classId
    );

    if (!validation.isValid) {
      if (validation.reason === "multiple_classes") {
        return { error: "MULTIPLE_CLASSES", availableClasses: validation.availableClasses };
      }
      if (validation.reason === "duplicate_checkin") {
        throw new Error("Você já realizou o check-in desta aula.");
      }
      if (validation.reason === "outside_window") {
        throw new Error("Fora da janela permitida para check-in.");
      }
      throw new Error("Não há nenhuma aula disponível para check-in neste momento.");
    }

    const { error } = await context.supabase.from("dojo_attendance").insert({
      student_id: me.id,
      owner_id: me.owner_id,
      unit_id: me.unit_id ?? null,
      class_id: validation.classId,
      method: data.method,

      source: "student_app",
      status: "present",
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export const getMyAttendance = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .validator((i: unknown) =>
    z.object({ limit: z.number().int().min(1).max(200).optional() }).parse(i ?? {}),
  )
  .handler(async ({ data, context }) => {
    const _meId = await getActiveStudentId(context.supabase); const me = _meId ? (await context.supabase.from("dojo_students").select("id").eq("id", _meId).maybeSingle()).data : null;
    if (!me) return [];
    const { data: rows } = await context.supabase
      .from("dojo_attendance")
      .select("id, checked_in_at, method, status, notes")
      .eq("student_id", me.id)
      .order("checked_in_at", { ascending: false })
      .limit(data.limit ?? 60);
    return rows ?? [];
  });

// ============ Graduações ============

export const getMyGraduations = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const _meId = await getActiveStudentId(context.supabase); const me = _meId ? (await context.supabase.from("dojo_students").select("id, current_belt_id, current_degree").eq("id", _meId).maybeSingle()).data : null;
    if (!me) return { current: null, history: [] };
    const [{ data: current }, { data: history }] = await Promise.all([
      me.current_belt_id
        ? context.supabase.from("dojo_belts").select("id, name, color_hex, stripe_hex, modality, visual, variants, max_degrees").eq("id", me.current_belt_id).maybeSingle()
        : Promise.resolve({ data: null }),
      context.supabase
        .from("dojo_graduations")
        .select("id, graduation_date, degree, evaluator, notes, dojo_belts(name, color_hex, stripe_hex, modality, visual, variants, max_degrees)")
        .eq("student_id", me.id)
        .not("applied_at", "is", null)
        .order("graduation_date", { ascending: false }),
    ]);
    return { current: current ? { ...current, degree: me.current_degree ?? 0 } : null, history: history ?? [] };
  });

// ============ Certificados ============

export const getMyCertificates = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const _meId = await getActiveStudentId(context.supabase); const me = _meId ? (await context.supabase.from("dojo_students").select("id").eq("id", _meId).maybeSingle()).data : null;
    if (!me) return [];
    const { data } = await context.supabase
      .from("dojo_certificates")
      .select("id, public_hash, pdf_url, issued_at, values, dojo_graduations(graduation_date, dojo_belts(name, color_hex))")
      .eq("student_id", me.id)
      .order("issued_at", { ascending: false });
    return data ?? [];
  });

// ============ Financeiro ============

export const getMyInvoices = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const _meId = await getActiveStudentId(context.supabase); const me = _meId ? (await context.supabase.from("dojo_students").select("id").eq("id", _meId).maybeSingle()).data : null;
    if (!me) return [];
    const { data } = await context.supabase
      .from("dojo_invoices")
      .select("id, description, amount, due_date, paid_at, status, payment_link, method")
      .eq("student_id", me.id)
      .order("due_date", { ascending: false })
      .limit(60);
    return data ?? [];
  });

// ============ Competições ============

export const getMyCompetitions = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const _meId = await getActiveStudentId(context.supabase); const me = _meId ? (await context.supabase.from("dojo_students").select("id, owner_id").eq("id", _meId).maybeSingle()).data : null;
    if (!me) return { upcoming: [], mine: [] };
    const nowIso = new Date().toISOString();
    const [{ data: upcoming }, { data: mine }] = await Promise.all([
      context.supabase
        .from("dojo_competitions")
        .select("id, name, banner_url, starts_at, ends_at, city, state, external_url, entry_fee")
        .gte("starts_at", nowIso)
        .order("starts_at", { ascending: true })
        .limit(12),
      context.supabase
        .from("dojo_competition_athletes")
        .select("id, status, category, belt, dojo_competitions(id, name, starts_at, external_url, banner_url, city, state)")
        .eq("student_id", me.id)
        .order("created_at", { ascending: false }),
    ]);
    return { upcoming: upcoming ?? [], mine: mine ?? [] };
  });

// ============ Vídeos ============

export const getMyVideos = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .validator((i: unknown) =>
    z.object({ q: z.string().optional(), categoryId: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, "UUID inválido").optional() }).parse(i ?? {}),
  )
  .handler(async ({ data, context }) => {
    let q = context.supabase
      .from("dojo_videos")
      .select("id, title, description, thumbnail_url, duration_seconds, category_id, published_at, video_source, video_url")
      .order("published_at", { ascending: false })
      .limit(60);
    if (data.q) q = q.ilike("title", `%${data.q}%`);
    if (data.categoryId) q = q.eq("category_id", data.categoryId);
    const { data: rows } = await q;
    return rows ?? [];
  });

// ============ Notificações ============

export const getMyNotifications = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("dojo_student_notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    return data ?? [];
  });

export const markNotificationRead = createServerFn({ method: "POST" })
  .middleware([requireStudentAuth])
  .validator((i: unknown) => z.object({ id: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, "UUID inválido") }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("dojo_student_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ Contratos do aluno ============

export const listMyContracts = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("dojo_student_contracts")
      .select(
        "id, title, contract_number, status, plan_name, monthly_value, start_date, end_date, expires_at, signed_at, sent_at, created_at, pdf_url",
      )
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getMyContract = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .validator((i: unknown) =>
    z.object({
      id: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, "UUID inválido"),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { resolveStudentContract } = await import("./contracts.server");
    return resolveStudentContract(context.supabase, data.id);
  });

// ============ Multi-aluno (login compartilhado) ============

export const listMyStudents = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("list_my_students");
    if (error) throw new Error(error.message);
    return (data ?? []) as Array<{
      id: string;
      full_name: string;
      photo_url: string | null;
      owner_id: string;
      unit_id: string | null;
      current_belt_id: string | null;
      current_degree: number | null;
    }>;
  });

// ============ Grade de aulas (todas as turmas do dojo — somente leitura) ============

export const getDojoClassGrid = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const meId = await getActiveStudentId(context.supabase);
    if (!meId) return { classes: [], units: [], myClassIds: [] };

    const { data: me } = await context.supabase
      .from("dojo_students")
      .select("id, owner_id")
      .eq("id", meId)
      .maybeSingle();
    if (!me) return { classes: [], units: [], myClassIds: [] };

    const [{ data: classes, error: classesError }, { data: units }, { data: mine }] = await Promise.all([
      context.supabase
        .from("dojo_classes")
        .select(
          "id, name, modality, teacher_name, color, unit_id, max_students, level, status, schedules:dojo_class_schedules(id, weekday, start_time, end_time)",
        )
        .eq("owner_id", me.owner_id)
        .order("name"),
      context.supabase.from("dojo_units").select("id, name").eq("owner_id", me.owner_id),
      context.supabase
        .from("dojo_class_students")
        .select("class_id")
        .eq("student_id", me.id)
        .eq("status", "active"),
    ]);
    if (classesError) throw new Error(classesError.message);

    return {
      classes: (classes ?? [])
        .filter((c: any) => c.status !== "inactive")
        .map((c: any) => ({ ...c, capacity: c.max_students ?? null })),
      units: units ?? [],
      myClassIds: Array.from(new Set((mine ?? []).map((m: any) => m.class_id))),
    };
  });

