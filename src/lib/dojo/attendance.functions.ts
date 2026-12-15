import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { PRESENT_STATUSES } from "@/lib/dojo/attendance-status";
import { brDayStart, dayISO, monthStartISO, todayISO } from "@/lib/dates";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { resolveDojoIdentity } from "@/lib/dojo/owner-scope";


function randomPin() {
  return String(Math.floor(100000 + Math.random() * 900000));
}
function randomToken() {
  return crypto.randomUUID().replace(/-/g, "");
}

// Resolve which class a check-in belongs to, validation rules included.
export async function validateAndResolveCheckin(
  supabase: any,
  studentId: string,
  ownerId: string,
  isOverride = false,
  preferredClassId?: string | null,
): Promise<{ 
  classId: string | null; 
  isValid: boolean; 
  reason?: string; 
  availableClasses?: any[];
  windowMins?: { pre: number; post: number };
}> {
  // Load settings
  const { data: settings } = await supabase
    .from("dojo_checkin_settings")
    .select("*")
    .eq("owner_id", ownerId)
    .maybeSingle();

  const preWindow = settings?.checkin_window_pre_mins ?? 10;
  const postWindow = settings?.checkin_window_post_mins ?? 30;
  const blockDuplicate = settings?.block_duplicate_checkin ?? true;

  // Student enrollments
  const { data: enrolls } = await supabase
    .from("dojo_class_students")
    .select("class_id")
    .eq("student_id", studentId)
    .eq("status", "active");
  
  const classIds = (enrolls ?? []).map((r: any) => r.class_id).filter(Boolean);
  if (classIds.length === 0) {
    return { classId: null, isValid: false, reason: "student_not_enrolled" };
  }

  // Compute "now" in the academy's local timezone (default: America/Sao_Paulo).
  // Server runs in UTC (Cloudflare Workers) while schedules are stored in dojo local time,
  // so we normalize by extracting weekday + minute-of-day via Intl in the target TZ.
  const timezone = settings?.timezone || "America/Sao_Paulo";
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now).reduce((acc: any, p) => { acc[p.type] = p.value; return acc; }, {});
  const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const weekday = weekdayMap[parts.weekday] ?? new Date().getDay();
  const hh = parseInt(parts.hour === "24" ? "0" : parts.hour, 10);
  const mm = parseInt(parts.minute, 10);
  const ss = parseInt(parts.second, 10);
  const nowMinutes = hh * 60 + mm + ss / 60;

  // Check schedules for today (also include neighboring weekdays to handle midnight edge cases)
  const { data: schedules } = await supabase
    .from("dojo_class_schedules")
    .select("class_id, start_time, end_time, weekday, dojo_classes(name, modality)")
    .in("class_id", classIds)
    .eq("weekday", weekday);

  if (!schedules || schedules.length === 0) {
    return { classId: null, isValid: false, reason: "no_classes_today" };
  }

  const validMatches: any[] = [];

  for (const s of schedules) {
    const [h, m, sec] = String(s.start_time).split(":").map(Number);
    const startMinutes = h * 60 + m + (sec || 0) / 60;
    const windowStartMin = startMinutes - preWindow;
    const windowEndMin = startMinutes + postWindow;

    if (nowMinutes >= windowStartMin && nowMinutes <= windowEndMin) {
      validMatches.push(s);
    }
  }

  if (validMatches.length === 0) {
    return {
      classId: null,
      isValid: isOverride,
      reason: "outside_window",
      windowMins: { pre: preWindow, post: postWindow }
    };
  }

  // Check for duplicates — restrict to the CURRENT schedule window so a class
  // that runs multiple times on the same day (e.g. 08:00 e 18:00) allows one
  // check-in per horário.
  const classIdToUse = preferredClassId || (validMatches.length === 1 ? validMatches[0].class_id : null);

  if (classIdToUse && blockDuplicate) {
    const currentMatch = validMatches.find((m: any) => m.class_id === classIdToUse) || validMatches[0];
    const [sh, sm, ssec] = String(currentMatch.start_time).split(":").map(Number);
    const startMin = sh * 60 + sm + (ssec || 0) / 60;
    // Instante real de um minuto do dia local (o banco guarda em UTC). Antes as janelas eram montadas como
    // "2026-12-01T17:20:00" sem fuso, o banco lia como UTC e a busca olhava 3 h antes: a trava nunca achava o
    // check-in anterior e o aluno ficava com presença duplicada (ex.: o app reaberto refazia o check-in do QR).
    const at = (mins: number) => new Date(now.getTime() - (nowMinutes - mins) * 60_000).toISOString();
    const winFrom = at(startMin - preWindow);
    const winTo = at(startMin + postWindow);
    // Turma com um único horário hoje: um check-in por dia. Com mais de um horário (ex.: 08:00 e 18:00): um por horário.
    const sameClassToday = schedules.filter((s: any) => s.class_id === classIdToUse).length;
    const [classFrom, classTo] = sameClassToday <= 1 ? [at(0), at(24 * 60)] : [winFrom, winTo];
    const [sameClass, noClass] = await Promise.all([
      supabase
        .from("dojo_attendance")
        .select("id", { count: "exact", head: true })
        .eq("student_id", studentId)
        .eq("class_id", classIdToUse)
        .in("status", PRESENT_STATUSES as unknown as string[])
        .gte("checked_in_at", classFrom)
        .lt("checked_in_at", classTo),
      // Presença lançada sem turma (ex.: manual/retroativa) dentro da janela desta aula também conta.
      supabase
        .from("dojo_attendance")
        .select("id", { count: "exact", head: true })
        .eq("student_id", studentId)
        .is("class_id", null)
        .in("status", PRESENT_STATUSES as unknown as string[])
        .gte("checked_in_at", winFrom)
        .lte("checked_in_at", winTo),
    ]);

    if ((sameClass.count ?? 0) > 0 || (noClass.count ?? 0) > 0) {
      return { classId: classIdToUse, isValid: false, reason: "duplicate_checkin" };
    }
  }

  if (validMatches.length > 1 && !preferredClassId) {
    return { 
      classId: null, 
      isValid: false, 
      reason: "multiple_classes", 
      availableClasses: validMatches.map(m => ({
        id: m.class_id,
        name: m.dojo_classes?.name,
        modality: m.dojo_classes?.modality ?? null,
        start_time: m.start_time,
        end_time: m.end_time,
      }))
    };
  }

  return { classId: classIdToUse, isValid: true };
}

// Keep legacy export but proxy it to avoid breaking other files temporarily
export async function resolveClassForCheckin(
  supabase: any,
  studentId: string,
): Promise<string | null> {
  const { data: student } = await supabase.from("dojo_students").select("owner_id").eq("id", studentId).single();
  const res = await validateAndResolveCheckin(supabase, studentId, student?.owner_id);
  return res.classId;
}

// ============ ATTENDANCE ============
export const listAttendance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        unitId: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, "UUID inválido").optional(),
        studentId: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, "UUID inválido").optional(),
        from: z.string().optional(),
        to: z.string().optional(),
        limit: z.number().int().min(1).max(500).optional(),
      })
      .parse(i ?? {}),
  )
  .handler(async ({ data, context }) => {
    // Filtra pela academia: só com a RLS, o banco varria as presenças de todas as academias até achar as desta
    // (academia com pouco movimento recente estourava o tempo da consulta e o Histórico ficava carregando).
    const { ownerId } = await resolveDojoIdentity(context);
    const build = () => {
      let q = context.supabase
        .from("dojo_attendance")
        .select("*, dojo_students(id, full_name), dojo_units(id, name)")
        .eq("owner_id", ownerId)
        .order("checked_in_at", { ascending: false })
        .order("id", { ascending: false });
      if (data.unitId) q = q.eq("unit_id", data.unitId);
      if (data.studentId) q = q.eq("student_id", data.studentId);
      if (data.from) q = q.gte("checked_in_at", data.from);
      if (data.to) q = q.lte("checked_in_at", data.to);
      return q;
    };
    // Histórico de UM aluno sem limite informado (ficha do aluno): traz tudo, em páginas de 1000 (limite do
    // PostgREST). Antes a ficha pedia só 200 e mostrava esse corte como "Total", diferente do app do aluno.
    if (data.studentId && data.limit == null) {
      const PAGE = 1000;
      const all: any[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data: rows, error } = await build().range(from, from + PAGE - 1);
        if (error) throw new Error(error.message);
        all.push(...(rows ?? []));
        if (!rows || rows.length < PAGE) break;
      }
      return all;
    }
    const { data: rows, error } = await build().limit(data.limit ?? 200);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const attendanceStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // "Hoje" e "mês" no fuso do Brasil (o servidor roda em UTC), iguais aos da tela de Check-in.
    const today = todayISO();
    const startDay = brDayStart(today).toISOString();
    const startWeek = new Date(brDayStart(today).getTime() - 7 * 86400000).toISOString();
    const startMonth = brDayStart(monthStartISO(today)).toISOString();
    const [d, w, m] = await Promise.all([
      context.supabase.from("dojo_attendance").select("id", { count: "exact", head: true }).in("status", PRESENT_STATUSES as unknown as string[]).gte("checked_in_at", startDay),
      context.supabase.from("dojo_attendance").select("id", { count: "exact", head: true }).in("status", PRESENT_STATUSES as unknown as string[]).gte("checked_in_at", startWeek),
      context.supabase.from("dojo_attendance").select("id", { count: "exact", head: true }).in("status", PRESENT_STATUSES as unknown as string[]).gte("checked_in_at", startMonth),
    ]);
    return { today: d.count ?? 0, week: w.count ?? 0, month: m.count ?? 0 };
  });

export const manualCheckin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        studentId: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, "UUID inválido"),
        unitId: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, "UUID inválido").optional().nullable(),
        classId: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, "UUID inválido").optional().nullable(),
        notes: z.string().max(400).optional().nullable(),
        force: z.boolean().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const [{ data: studentRow }, isTeacher, { data: settings }] = await Promise.all([
      context.supabase.from("dojo_students").select("owner_id").eq("id", data.studentId).maybeSingle(),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "moderator" as any }), // 'teacher' mapping to 'moderator' enum
      context.supabase
        .from("dojo_checkin_settings")
        .select("allow_admin_exception, allow_teacher_exception")
        .eq("owner_id", context.userId)
        .maybeSingle(),
    ]);
    if (!studentRow) throw new Error("Aluno não encontrado");

    // Limite diário de check-ins por aluno: vale também para o dono (não há exceção).
    {
      const { dailyLimitError } = await import("@/lib/dojo/daily-checkin.server");
      const msg = await dailyLimitError(studentRow.owner_id, data.studentId, "staff");
      if (msg) throw new Error(msg);
    }

    // Exceção de horário (check-in fora da janela da aula), conforme Check-in › Configurações:
    // dono do aluno → "Permitir exceções manuais para Administradores"; professor → "... para Professores".
    // (O papel "admin" da plataforma não age em alunos de outra academia.)
    const isOwner = studentRow.owner_id === context.userId;
    const exceptionAllowed = isOwner
      ? (settings as any)?.allow_admin_exception !== false
      : !!isTeacher.data && (settings as any)?.allow_teacher_exception !== false;

    const validation = await validateAndResolveCheckin(
      context.supabase,
      data.studentId,
      context.userId,
      exceptionAllowed,
      data.classId
    );

    // `force` (pedido após "fora da janela") só vale quando a exceção é permitida — e nunca passa por cima de
    // duplicidade nem de turma ambígua.
    if (!validation.isValid) {
      if (validation.reason === "outside_window") {
        if (!exceptionAllowed) {
          throw new Error(
            "Fora da janela de horário da aula. As exceções manuais estão desativadas em Check-in › Configurações.",
          );
        }
        if (!data.force) throw new Error("OUTSIDE_WINDOW");
      } else if (validation.reason === "multiple_classes") {
        return { error: "MULTIPLE_CLASSES", availableClasses: validation.availableClasses };
      } else if (validation.reason === "duplicate_checkin") {
        throw new Error("Este aluno já tem check-in nesta aula.");
      } else if (!(exceptionAllowed && data.force)) {
        throw new Error("Não há nenhuma aula disponível para check-in neste momento.");
      }
    }

    let warning: string | null = null;
    try {
      const { overdueWarning } = await import("@/lib/dojo/financial-block.server");
      warning = await overdueWarning(context.supabase, data.studentId);
    } catch {
      /* aviso é opcional */
    }

    const { data: row, error } = await context.supabase
      .from("dojo_attendance")
      .insert({
        student_id: data.studentId,
        unit_id: data.unitId ?? null,
        class_id: validation.classId || data.classId || null,
        method: "manual",
        notes: data.notes ?? null,
        created_by: context.userId,
        owner_id: context.userId,
        checked_in_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    try {
      const { safeNotifyStudent } = await import("@/lib/push/push.server");
      await safeNotifyStudent(data.studentId, {
        title: "Check-in registrado ✅",
        body: "Sua presença foi confirmada. Bons treinos!",
        url: "/app/agenda",
        tag: `attendance-${row.id}`,
      }, "attendance_confirmed");
    } catch {}
    return { id: row.id, warning };
  });

export const checkinByCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        code: z.string().min(4).max(64),
        unitId: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, "UUID inválido").optional().nullable(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const code = data.code.trim();
    const { data: student, error } = await context.supabase
      .from("dojo_students")
      .select("id, full_name, unit_id, owner_id")
      .or(`checkin_pin.eq.${code},qr_token.eq.${code}`)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!student) throw new Error("Aluno não encontrado para este código");

    // Forma de check-in habilitada no kiosk (Check-in › Configurações) e intervalo mínimo entre check-ins.
    const isPin = /^\d+$/.test(code);
    const { data: settings } = await context.supabase
      .from("dojo_checkin_settings")
      .select("allow_pin_checkin, allow_qr_checkin, min_interval_minutes")
      .eq("owner_id", student.owner_id)
      .maybeSingle();
    const s = settings as any;
    if (isPin ? s?.allow_pin_checkin === false : s?.allow_qr_checkin === false) {
      throw new Error(isPin ? "O check-in por PIN está desativado nesta academia." : "O check-in por QR pessoal está desativado nesta academia.");
    }

    // Regra do plano / da academia: suspensão de check-ins por inadimplência
    {
      const { assertCheckinAllowed } = await import("@/lib/dojo/financial-block.server");
      await assertCheckinAllowed(context.supabase, student.id);
    }

    // Limite diário de check-ins por aluno (renova à meia-noite)
    {
      const { dailyLimitError } = await import("@/lib/dojo/daily-checkin.server");
      const msg = await dailyLimitError(student.owner_id, student.id, "student");
      if (msg) throw new Error(msg);
    }

    const minInterval = s?.min_interval_minutes ?? 30;
    if (minInterval > 0) {
      const { data: last } = await context.supabase
        .from("dojo_attendance")
        .select("checked_in_at")
        .eq("student_id", student.id)
        .order("checked_in_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (last?.checked_in_at) {
        const diffMin = (Date.now() - new Date(last.checked_in_at).getTime()) / 60000;
        if (diffMin < minInterval) {
          throw new Error(`Aguarde ${Math.ceil(minInterval - diffMin)} minuto(s) para um novo check-in.`);
        }
      }
    }

    const validation = await validateAndResolveCheckin(
      context.supabase,
      student.id,
      student.owner_id
    );

    if (!validation.isValid) {
      if (validation.reason === "outside_window") {
        throw new Error("Fora da janela permitida para check-in.");
      }
      if (validation.reason === "duplicate_checkin") {
        throw new Error("Você já realizou o check-in desta aula.");
      }
      if (validation.reason === "multiple_classes") {
        // Para Kiosk/PIN, não temos como mostrar seletor facilmente no handler atual, 
        // mas as regras dizem que se houver 2 válidas deve pedir seleção.
        // Por enquanto, bloqueamos com mensagem.
        throw new Error("Múltiplas aulas disponíveis. Use o check-in manual ou selecione a turma.");
      }
      throw new Error("Não há nenhuma aula disponível para check-in neste momento.");
    }

    const { data: att, error: e2 } = await context.supabase
      .from("dojo_attendance")
      .insert({
        student_id: student.id,
        unit_id: data.unitId ?? student.unit_id ?? null,
        class_id: validation.classId,
        method: isPin ? "pin" : "qr",
        created_by: context.userId,
        owner_id: context.userId,
        checked_in_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (e2) throw new Error(e2.message);
    let warning: string | null = null;
    try {
      const { overdueWarning } = await import("@/lib/dojo/financial-block.server");
      warning = await overdueWarning(context.supabase, student.id);
    } catch {
      /* aviso é opcional */
    }
    return { id: att.id, student, warning };
  });

// ============ CHECK-IN RETROATIVO ============
// Permite ao dono do dojo registrar uma presença em uma data passada.
// Não valida janela de horário (é retroativo por natureza), mas evita duplicidade
// no mesmo dia/turma e garante que o aluno pertence ao dono autenticado.
export const retroactiveCheckin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        studentId: z.string().uuid("Aluno inválido"),
        checkedInAt: z.string().min(10).max(40),
        unitId: z.string().uuid().optional().nullable(),
        classId: z.string().uuid().optional().nullable(),
        notes: z.string().max(400).optional().nullable(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const when = new Date(data.checkedInAt);
    if (Number.isNaN(when.getTime())) throw new Error("Data inválida");
    if (when.getTime() > Date.now() + 60_000) throw new Error("A data não pode ser no futuro");

    // Aluno precisa pertencer ao dono autenticado (RLS já filtra, confirmamos aqui)
    const { data: student, error: sErr } = await context.supabase
      .from("dojo_students")
      .select("id, full_name, unit_id, cancelled_at")
      .eq("id", data.studentId)
      .maybeSingle();
    if (sErr) throw new Error(sErr.message);
    if (!student) throw new Error("Aluno não encontrado");

    // Duplicidade: mesmo aluno, mesmo dia e mesma turma
    // Dia do check-in no fuso do Brasil (setHours no servidor UTC fazia o "dia" ir das 21h às 20h59).
    const dayStart = brDayStart(dayISO(when));
    const dayEnd = new Date(dayStart.getTime() + 86400000 - 1);

    let dupQ = context.supabase
      .from("dojo_attendance")
      .select("id")
      .eq("student_id", data.studentId)
      .gte("checked_in_at", dayStart.toISOString())
      .lte("checked_in_at", dayEnd.toISOString());
    if (data.classId) dupQ = dupQ.eq("class_id", data.classId);
    const { data: dup } = await dupQ.limit(1);
    if (dup && dup.length > 0) {
      throw new Error("Já existe um check-in para este aluno nesta data/turma.");
    }
    // Limite diário de check-ins por aluno no dia do check-in retroativo.
    {
      const { dailyLimitError } = await import("@/lib/dojo/daily-checkin.server");
      const msg = await dailyLimitError(context.userId, data.studentId, "staff", when);
      if (msg) throw new Error(msg);
    }

    const { data: row, error } = await context.supabase
      .from("dojo_attendance")
      .insert({
        student_id: data.studentId,
        unit_id: data.unitId ?? student.unit_id ?? null,
        class_id: data.classId ?? null,
        method: "manual",
        source: "retroactive",
        status: "present",
        notes: data.notes ?? "Check-in retroativo",
        created_by: context.userId,
        owner_id: context.userId,
        checked_in_at: when.toISOString(),
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    return { id: row.id, studentName: student.full_name };
  });

export const deleteAttendance = createServerFn({ method: "POST" })

  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, "UUID inválido") }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("dojo_attendance").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ STUDENT CODES ============
export const regenerateStudentCodes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z.object({
      studentId: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, "UUID inválido"),
      resetPin: z.boolean().optional(),
      resetQr: z.boolean().optional(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const patch: { checkin_pin?: string; qr_token?: string } = {};
    if (data.resetPin !== false) patch.checkin_pin = randomPin();
    if (data.resetQr !== false) patch.qr_token = randomToken();
    const { error } = await context.supabase
      .from("dojo_students")
      .update(patch as any)
      .eq("id", data.studentId);

    if (error) throw new Error(error.message);
    return patch;
  });

// ============ PARTNER INTEGRATIONS ============
export const listPartnerIntegrations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("dojo_partner_integrations")
      .select("*")
      .order("provider");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const savePartnerIntegration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z.object({
      provider: z.enum(["gympass", "totalpass"]),
      enabled: z.boolean().optional(),
      apiKeyHint: z.string().max(80).optional().nullable(),
      webhookSecret: z.string().max(200).optional().nullable(),
      unitId: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, "UUID inválido").optional().nullable(),
      config: z.record(z.string(), z.any()).optional(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const payload = {
      provider: data.provider,
      enabled: data.enabled ?? false,
      api_key_hint: data.apiKeyHint ?? null,
      webhook_secret: data.webhookSecret ?? null,
      unit_id: data.unitId ?? null,
      config: (data.config ?? {}) as any,
      owner_id: context.userId,
    };
    const { error } = await context.supabase
      .from("dojo_partner_integrations")
      .upsert(payload as any, { onConflict: "owner_id,provider" });

    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listPartnerCheckins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ limit: z.number().int().min(1).max(500).optional() }).parse(i ?? {}))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("dojo_partner_checkins")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(data.limit ?? 100);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });
