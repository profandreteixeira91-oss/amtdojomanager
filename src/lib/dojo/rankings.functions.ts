import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { PRESENT_STATUSES } from "@/lib/dojo/attendance-status";
import { resolvePeriodRange } from "@/lib/dojo/periods";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// ---------- Lista turmas do dojo ----------
export const listRankingClasses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("dojo_classes")
      .select("id, name, modality, level, color, teacher_name, status")
      .eq("owner_id", context.userId)
      .order("name");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

// ---------- Ranking por turma ----------
export const getClassRanking = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z.object({
      classId: z.string().uuid(),
      period: z.enum(["all", "year", "month", "week"]).optional(),
      reference: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Confirma que o usuário é dono da turma (nem o admin da plataforma vê outra academia)
    const { data: cls, error: clsErr } = await supabase
      .from("dojo_classes")
      .select("id, owner_id")
      .eq("id", data.classId)
      .maybeSingle();
    if (clsErr) throw new Error(clsErr.message);
    if (!cls) throw new Error("Turma não encontrada");
    if (cls.owner_id !== userId) throw new Error("Sem permissão para esta turma");

    // Janela temporal (calendário civil no fuso do Brasil)
    const { since: sinceIso, until: untilIso } = resolvePeriodRange(data.period, data.reference);


    // Busca matrículas da turma (sem RLS bloqueando: o owner sempre vê seus alunos).
    // Usamos service-role para garantir que alunos com owner_id divergente por bug
    // histórico também apareçam no ranking do dono da turma.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: enrollments, error: enrErr } = await supabaseAdmin
      .from("dojo_class_students")
      .select("student_id")
      .eq("class_id", data.classId);
    if (enrErr) throw new Error(enrErr.message);

    const studentIds = (enrollments ?? []).map((r: any) => r.student_id).filter(Boolean);
    if (studentIds.length === 0) return { students: [], counts: {} };

    const { data: studentRows, error: stErr } = await supabaseAdmin
      .from("dojo_students")
      .select("id, full_name, photo_url, current_belt_id, current_degree, status")
      .in("id", studentIds);
    if (stErr) throw new Error(stErr.message);

    // Conta TODOS os check-ins do aluno (mesma leitura do perfil do aluno):
    // não filtra por class_id nem por status — reflete o total exibido em
    // "Frequência → Total" na ficha individual.
    // Paginado: o PostgREST devolve no máximo 1000 linhas por requisição. Sem isso, turmas cujos alunos somam
    // mais de 1000 check-ins no período tinham o ranking cortado (e diferente do ranking do app do aluno).
    const PAGE = 1000;
    const attendance: Array<{ student_id: string }> = [];
    for (let from = 0; ; from += PAGE) {
      let attQuery = supabaseAdmin
        .from("dojo_attendance")
        .select("student_id")
        .in("student_id", studentIds)
        .in("status", PRESENT_STATUSES as unknown as string[])
        .order("id", { ascending: true });
      if (sinceIso) attQuery = attQuery.gte("checked_in_at", sinceIso);
      if (untilIso) attQuery = attQuery.lt("checked_in_at", untilIso);
      const { data: page, error: attErr } = await attQuery.range(from, from + PAGE - 1);
      if (attErr) throw new Error(attErr.message);
      attendance.push(...((page ?? []) as Array<{ student_id: string }>));
      if (!page || page.length < PAGE) break;
    }

    const counts: Record<string, number> = {};
    for (const id of studentIds) counts[id] = 0;
    for (const a of attendance ?? []) {
      const sid = (a as any).student_id as string;
      counts[sid] = (counts[sid] ?? 0) + 1;
    }

    const students = (studentRows ?? []).map((s: any) => ({
      id: s.id,
      full_name: s.full_name,
      photo_url: s.photo_url,
      current_belt_id: s.current_belt_id,
      current_degree: s.current_degree,
      status: s.status,
    }));

    return { students, counts };
  });
