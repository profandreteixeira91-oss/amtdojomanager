import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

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
// O cálculo fica em ranking.server.ts, o mesmo usado pelo app do aluno: os números são sempre iguais.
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

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { computeClassRanking } = await import("@/lib/dojo/ranking.server");
    return computeClassRanking(supabaseAdmin, data.classId, data.period, data.reference);
  });

// ---------- Ranking geral da academia (mesmo do app do aluno) ----------
export const getAcademyRanking = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z.object({
      period: z.enum(["all", "year", "month", "week"]).optional(),
      reference: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    }).parse(i ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { computeAcademyRanking } = await import("@/lib/dojo/ranking.server");
    // Sempre a academia do próprio usuário (owner_id = userId).
    return computeAcademyRanking(supabaseAdmin, context.userId, data.period, data.reference);
  });
