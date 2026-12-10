/**
 * Faixas atuais do aluno, uma por modalidade, para o app do aluno (Início, Graduações, Carteirinha, Desempenho).
 *
 * Mesma regra do perfil do aluno no painel (`getDojoStudent` › current_belts): a faixa de cada modalidade é a da
 * última graduação aplicada nela (agendada não conta). A faixa do cadastro (`current_belt_id`/`current_degree`)
 * vale para a modalidade dela e vem primeiro; ela também cobre quem tem faixa sem graduação registrada.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeModality } from "@/lib/dojo/modalities";

export const CURRENT_BELT_FIELDS = "id, name, color_hex, stripe_hex, modality, visual, variants, max_degrees, sort_order";

export type StudentBeltEntry = {
  modality: string;
  belt: {
    id: string;
    name: string;
    color_hex: string | null;
    stripe_hex: string | null;
    modality: string | null;
    visual: any;
    variants: any;
    max_degrees: number | null;
    sort_order: number | null;
  };
  degree: number;
  graduation_date: string | null;
};

export async function loadStudentCurrentBelts(
  supabase: SupabaseClient<any>,
  student: { id: string; current_belt_id: string | null; current_degree: number | null },
): Promise<StudentBeltEntry[]> {
  const [{ data: grads }, { data: main }] = await Promise.all([
    supabase
      .from("dojo_graduations")
      .select(`graduation_date, degree, belt_id, belt:dojo_belts(${CURRENT_BELT_FIELDS})`)
      .eq("student_id", student.id)
      .not("applied_at", "is", null)
      .order("graduation_date", { ascending: false })
      .order("created_at", { ascending: false }),
    student.current_belt_id
      ? supabase.from("dojo_belts").select(CURRENT_BELT_FIELDS).eq("id", student.current_belt_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const modOf = (b: { modality?: string | null } | null | undefined) => normalizeModality(b?.modality) || "jiu-jitsu";
  const byModality = new Map<string, StudentBeltEntry>();
  if (main) {
    const mod = modOf(main as any);
    const lastOfMain = (grads ?? []).find((g: any) => g.belt_id === student.current_belt_id);
    byModality.set(mod, {
      modality: mod,
      belt: main as any,
      degree: Number(student.current_degree ?? 0),
      graduation_date: (lastOfMain as any)?.graduation_date ?? null,
    });
  }
  for (const g of (grads ?? []) as any[]) {
    if (!g.belt) continue;
    const mod = modOf(g.belt);
    if (byModality.has(mod)) continue;
    byModality.set(mod, { modality: mod, belt: g.belt, degree: Number(g.degree ?? 0), graduation_date: g.graduation_date });
  }
  return Array.from(byModality.values());
}
