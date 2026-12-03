import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStudentAuth } from "@/integrations/supabase/student-auth-middleware";

import { fetchActiveStudent } from "./_me";

/**
 * Ranking do aluno (portal do aluno):
 * - Lista as turmas em que o aluno está matriculado
 * - Se `classId` for informado, calcula o ranking daquela turma (alunos da turma, contando todos os
 *   check-ins de cada um, como no painel do dono). Caso o aluno esteja matriculado apenas em uma turma,
 *   ela é usada automaticamente.
 * - Sempre retorna o total de check-ins do próprio aluno (soma geral).
 */
export const getMyClassRanking = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .validator((i: unknown) =>
    z
      .object({
        classId: z.string().uuid().optional(),
        period: z.enum(["all", "year", "month", "week"]).optional(),
      })
      .parse(i ?? {}),
  )
  .handler(async ({ data, context }) => {
    // 1) Identifica o aluno autenticado
    const me = await fetchActiveStudent<{ id: string; owner_id: string }>(
      context.supabase,
      "id, owner_id",
    );
    if (!me) throw new Error("Aluno não encontrado");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // 2) Turmas em que o aluno está matriculado
    const { data: myEnr, error: enrErr } = await supabaseAdmin
      .from("dojo_class_students")
      .select("class_id, dojo_classes(id, name, modality, color, teacher_name, owner_id)")
      .eq("student_id", me.id);
    if (enrErr) throw new Error(enrErr.message);

    const myClasses = (myEnr ?? [])
      .map((r: any) => r.dojo_classes)
      .filter((c: any) => c && c.owner_id === me.owner_id)
      .map((c: any) => ({
        id: c.id as string,
        name: c.name as string,
        modality: c.modality as string | null,
        color: c.color as string | null,
        teacher_name: c.teacher_name as string | null,
      }));

    // 3) Cálculo em ranking.server.ts — o MESMO usado pelo painel do dono (números sempre iguais).
    const { computeAcademyRanking, computeClassRanking, countStudentCheckins } = await import(
      "@/lib/dojo/ranking.server"
    );
    const myTotal = await countStudentCheckins(supabaseAdmin, me.id);

    // 4) Ranking geral da academia (todos os alunos ativos), sempre calculado para o resumo geral da tela.
    const academy = await computeAcademyRanking(supabaseAdmin, me.owner_id, data.period);
    const overall = {
      students: academy.students.map((s) => ({
        id: s.id,
        full_name: s.full_name,
        photo_url: s.photo_url,
        current_belt_id: s.current_belt_id,
        current_degree: s.current_degree,
      })),
      counts: academy.counts,
      total_students: academy.students.length,
    };

    // 5) Determina turma efetiva
    const requested = data.classId ?? null;
    const isEnrolled = requested && myClasses.some((c) => c.id === requested);
    const effectiveClassId = isEnrolled ? requested! : myClasses.length === 1 ? myClasses[0].id : null;

    if (!effectiveClassId) {
      return {
        me: { id: me.id, total_checkins: myTotal },
        classes: myClasses,
        classId: null as string | null,
        students: [] as any[],
        counts: {} as Record<string, number>,
        overall,
      };
    }

    // 6) Ranking da turma escolhida
    const ranking = await computeClassRanking(supabaseAdmin, effectiveClassId, data.period);
    return {
      me: { id: me.id, total_checkins: myTotal },
      classes: myClasses,
      classId: effectiveClassId,
      students: ranking.students as any[],
      counts: ranking.counts,
      overall,
    };
  });
