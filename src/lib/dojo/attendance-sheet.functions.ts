import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { PRESENT_STATUSES } from "@/lib/dojo/attendance-status";
import { addDaysISO, brDayStart, dayISO, todayISO } from "@/lib/dates";
import { recessDaysBetween } from "@/lib/dojo/recess";
import { ownerRecess } from "@/lib/dojo/recess.server";
import {
  ABSENT_DAYS,
  ATTENDANCE_WINDOW_DAYS,
  findAbsentStudents,
  type RadarStudent,
} from "@/lib/dojo/radar";
import {
  buildAttendanceSheet,
  SHEET_MAX_DAYS,
  type SheetAttendance,
  type SheetTable,
} from "@/lib/dojo/attendance-sheet";

/**
 * Check-in › Lista de presença e Ausências. Só leitura, da conta do dono logado e, com uma unidade escolhida, dessa
 * unidade (mais o que não tem unidade). As regras ficam nas funções puras: `attendance-sheet.ts` (P/F por dia de
 * aula) e `findAbsentStudents` em `radar.ts` (a mesma lista de "alunos sumidos" do Radar).
 */

const PAGE = 1000;
const MAX_PAGES = 30;
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const unitIdSchema = z.guid().nullable().optional();

type Sb = SupabaseClient<Database>;

/** Presenças (aluno, turma, dia do Brasil) desde `since` (ISO), em páginas. */
async function loadAttendance(
  sb: Sb,
  owner: string,
  unit: string | null,
  since: string,
  until?: string,
): Promise<SheetAttendance[]> {
  const out: SheetAttendance[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    let q = sb
      .from("dojo_attendance")
      .select("student_id, class_id, checked_in_at")
      .eq("owner_id", owner)
      .in("status", PRESENT_STATUSES as unknown as string[])
      .gte("checked_in_at", since)
      .not("student_id", "is", null);
    if (until) q = q.lt("checked_in_at", until);
    if (unit) q = q.or(`unit_id.eq.${unit},unit_id.is.null`);
    const { data, error } = await q
      .order("checked_in_at", { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) {
      out.push({
        student_id: r.student_id,
        class_id: r.class_id ?? null,
        day: dayISO(r.checked_in_at),
      });
    }
    if ((data?.length ?? 0) < PAGE) break;
  }
  return out;
}

export const attendanceSheet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        from: isoDay,
        to: isoDay,
        classId: z.guid().nullable().optional(),
        unitId: unitIdSchema,
      })
      .refine((v) => v.to >= v.from, "O fim do período vem antes do início.")
      .refine(
        (v) => (Date.parse(v.to) - Date.parse(v.from)) / 86400000 < SHEET_MAX_DAYS,
        `Escolha um período de até ${SHEET_MAX_DAYS} dias.`,
      )
      .parse(i),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{ today: string; from: string; to: string; tables: SheetTable[] }> => {
      const sb = context.supabase;
      const owner = context.userId;
      const unit = data.unitId ?? null;

      let classQ = sb
        .from("dojo_classes")
        .select("id, name, status, dojo_class_schedules(weekday)")
        .eq("owner_id", owner)
        .eq("status", "active")
        .order("name");
      if (data.classId) classQ = classQ.eq("id", data.classId);
      if (unit) classQ = classQ.or(`unit_id.eq.${unit},unit_id.is.null`);
      const { data: classRows, error: classErr } = await classQ;
      if (classErr) throw new Error(classErr.message);
      const classes = (classRows ?? []).map((c) => ({
        id: c.id as string,
        name: c.name as string,
        weekdays: ((c.dojo_class_schedules ?? []) as { weekday: number }[]).map((s) =>
          Number(s.weekday),
        ),
      }));
      const classIds = classes.map((c) => c.id);
      if (!classIds.length) return { today: todayISO(), from: data.from, to: data.to, tables: [] };

      const [roster, students, attendance, recess] = await Promise.all([
        sb
          .from("dojo_class_students")
          .select("class_id, student_id, enrolled_at, status")
          .eq("owner_id", owner)
          .in("class_id", classIds)
          .eq("status", "active"),
        sb.from("dojo_students").select("id, full_name, status").eq("owner_id", owner),
        loadAttendance(
          sb,
          owner,
          unit,
          brDayStart(data.from).toISOString(),
          brDayStart(addDaysISO(data.to, 1)).toISOString(),
        ),
        ownerRecess(sb, owner, data.from),
      ]);
      if (roster.error) throw new Error(roster.error.message);
      if (students.error) throw new Error(students.error.message);

      const tables = buildAttendanceSheet({
        from: data.from,
        to: data.to,
        today: todayISO(),
        classes,
        roster: (roster.data ?? []).map((r) => ({
          class_id: r.class_id as string,
          student_id: r.student_id as string,
          enrolled_at: r.enrolled_at ? dayISO(r.enrolled_at) : null,
        })),
        students: (students.data ?? []) as { id: string; full_name: string; status: string }[],
        attendance: attendance.filter((a) => !a.class_id || classIds.includes(a.class_id)),
        recess,
      });
      return { today: todayISO(), from: data.from, to: data.to, tables };
    },
  );

export type AbsenceRow = {
  studentId: string;
  name: string;
  classes: string[];
  last: string | null;
  days: number;
  detail: string;
  /** Presenças nos últimos 30 dias e nos 30 anteriores (para ver quem está caindo). */
  last30: number;
  prev30: number;
};

/**
 * Ausências: alunos ativos sem check-in há `minDays` dias ou mais (a regra do Radar, com o mesmo padrão de 14
 * dias), e quem está treinando bem menos que no mês anterior (metade ou menos, tendo treinado 4+ vezes antes).
 */
export const absenceReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({ unitId: unitIdSchema, minDays: z.number().int().min(7).max(60).optional() })
      .parse(i ?? {}),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{
      today: string;
      minDays: number;
      usesCheckin: boolean;
      absent: AbsenceRow[];
      dropping: AbsenceRow[];
    }> => {
      const sb = context.supabase;
      const owner = context.userId;
      const unit = data.unitId ?? null;
      const today = todayISO();
      const minDays = data.minDays ?? ABSENT_DAYS;

      let studentQ = sb
        .from("dojo_students")
        .select("id, full_name, status, created_at, birth_date, frozen_until")
        .eq("owner_id", owner)
        .eq("status", "active");
      if (unit) studentQ = studentQ.or(`unit_id.eq.${unit},unit_id.is.null`);
      const [students, roster, attendance, recess] = await Promise.all([
        studentQ,
        sb
          .from("dojo_class_students")
          .select("student_id, status, dojo_classes(name)")
          .eq("owner_id", owner)
          .eq("status", "active"),
        loadAttendance(
          sb,
          owner,
          unit,
          brDayStart(addDaysISO(today, -ATTENDANCE_WINDOW_DAYS)).toISOString(),
        ),
        ownerRecess(sb, owner, addDaysISO(today, -ATTENDANCE_WINDOW_DAYS)),
      ]);
      if (students.error) throw new Error(students.error.message);
      if (roster.error) throw new Error(roster.error.message);

      const lastCheckin: Record<string, string> = {};
      const last30: Record<string, number> = {};
      const prev30: Record<string, number> = {};
      const cut30 = addDaysISO(today, -30);
      for (const a of attendance) {
        if (!lastCheckin[a.student_id] || a.day > lastCheckin[a.student_id])
          lastCheckin[a.student_id] = a.day;
        if (a.day > cut30) last30[a.student_id] = (last30[a.student_id] ?? 0) + 1;
        else prev30[a.student_id] = (prev30[a.student_id] ?? 0) + 1;
      }
      const classesOf: Record<string, string[]> = {};
      for (const r of roster.data ?? []) {
        const name = (r.dojo_classes as { name?: string } | null)?.name;
        if (name) (classesOf[r.student_id as string] ??= []).push(name);
      }

      const list = (students.data ?? []) as RadarStudent[];
      const toRow = (
        s: RadarStudent,
        extra: { last: string | null; days: number; detail: string },
      ): AbsenceRow => ({
        studentId: s.id,
        name: s.full_name,
        classes: (classesOf[s.id] ?? []).sort((a, b) => a.localeCompare(b, "pt-BR")),
        last: extra.last,
        days: extra.days,
        detail: extra.detail,
        last30: last30[s.id] ?? 0,
        prev30: prev30[s.id] ?? 0,
      });

      const absent = findAbsentStudents(list, lastCheckin, today, minDays, recess).map((a) =>
        toRow(a.s, a),
      );
      const absentIds = new Set(absent.map((a) => a.studentId));
      // Treinando bem menos: metade ou menos do ritmo da janela anterior. Com recesso, cada janela conta as aulas no
      // ritmo dos seus dias sem recesso (recesso não é queda); sem recesso, os números são os próprios contadores.
      const activeLast = 30 - recessDaysBetween(addDaysISO(cut30, 1), today, recess);
      // A janela anterior vai de hoje - 60 até hoje - 30 (o início da busca): 31 dias.
      const activePrev = 31 - recessDaysBetween(addDaysISO(today, -60), cut30, recess);
      const recessNote = activeLast < 30 || activePrev < 31 ? ", sem contar o recesso" : "";
      const paceLast = (id: string) => ((last30[id] ?? 0) * 30) / Math.max(1, activeLast);
      const pacePrev = (id: string) => ((prev30[id] ?? 0) * 31) / Math.max(1, activePrev);
      const dropping = (activeLast >= 7 && activePrev >= 7 ? list : [])
        .filter((s) => !absentIds.has(s.id))
        .filter((s) => (prev30[s.id] ?? 0) >= 4 && paceLast(s.id) * 2 <= pacePrev(s.id))
        .map((s) => {
          const last = lastCheckin[s.id] ?? null;
          const days = last ? Math.round((Date.parse(today) - Date.parse(last)) / 86400000) : 0;
          return toRow(s, {
            last,
            days,
            detail: `${last30[s.id] ?? 0} aulas nos últimos 30 dias (${prev30[s.id]} nos 30 anteriores${recessNote})`,
          });
        })
        .sort(
          (a, b) =>
            paceLast(a.studentId) / Math.max(1, pacePrev(a.studentId)) -
            paceLast(b.studentId) / Math.max(1, pacePrev(b.studentId)),
        );

      return { today, minDays, usesCheckin: attendance.length > 0, absent, dropping };
    },
  );
