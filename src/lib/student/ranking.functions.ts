import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStudentAuth } from "@/integrations/supabase/student-auth-middleware";

import { fetchActiveStudent } from "./_me";

export type RankingRow = { id: string; name: string; photo_url: string | null; count: number; rank: number; isMe: boolean };

const TOP = 10;

/** "Maria Souza Lima" → "Maria L." — o colega aparece só com o primeiro nome e a inicial do sobrenome. */
function shortName(full: string | null | undefined): string {
  const parts = String(full ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Aluno";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/**
 * Ordena e numera o ranking no servidor e devolve só o top 10 e a linha do próprio aluno:
 * a lista completa da academia (nomes, fotos e presenças de todos) não vai para o celular.
 * Foto só de quem autorizou o uso de imagem.
 */
async function shapeRanking(
  admin: any,
  students: Array<{ id: string; full_name: string | null; photo_url: string | null }>,
  counts: Record<string, number>,
  meId: string,
): Promise<{ rows: RankingRow[]; total: number }> {
  const sorted = students
    .map((s) => ({ ...s, count: counts[s.id] ?? 0 }))
    .sort((a, b) => b.count - a.count || String(a.full_name ?? "").localeCompare(String(b.full_name ?? ""), "pt-BR"));
  let lastCount: number | null = null;
  let lastRank = 0;
  const ranked = sorted.map((s, idx) => {
    const rank = s.count === lastCount ? lastRank : idx + 1;
    lastCount = s.count;
    lastRank = rank;
    return { ...s, rank };
  });
  const picked = ranked.filter((s, idx) => idx < TOP || s.id === meId);
  const ids = picked.map((p) => p.id);
  const consent = new Map<string, boolean>();
  if (ids.length) {
    const { data } = await admin.from("dojo_students").select("id, image_rights_consent").in("id", ids);
    for (const r of (data ?? []) as any[]) consent.set(r.id, r.image_rights_consent === true);
  }
  return {
    total: ranked.length,
    rows: picked.map((s) => ({
      id: s.id,
      name: s.id === meId ? "Você" : shortName(s.full_name),
      photo_url: s.id === meId || consent.get(s.id) ? s.photo_url ?? null : null,
      count: s.count,
      rank: s.rank,
      isMe: s.id === meId,
    })),
  };
}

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
    const overallShaped = await shapeRanking(supabaseAdmin, academy.students as any[], academy.counts, me.id);
    const overall = { rows: overallShaped.rows, total_students: overallShaped.total };

    // 5) Determina turma efetiva
    const requested = data.classId ?? null;
    const isEnrolled = requested && myClasses.some((c) => c.id === requested);
    const effectiveClassId = isEnrolled ? requested! : myClasses.length === 1 ? myClasses[0].id : null;

    if (!effectiveClassId) {
      return {
        me: { id: me.id, total_checkins: myTotal },
        classes: myClasses,
        classId: null as string | null,
        rows: [] as RankingRow[],
        total_students: 0,
        overall,
      };
    }

    // 6) Ranking da turma escolhida
    const ranking = await computeClassRanking(supabaseAdmin, effectiveClassId, data.period);
    const classShaped = await shapeRanking(supabaseAdmin, ranking.students as any[], ranking.counts, me.id);
    return {
      me: { id: me.id, total_checkins: myTotal },
      classes: myClasses,
      classId: effectiveClassId,
      rows: classShaped.rows,
      total_students: classShaped.total,
      overall,
    };
  });
