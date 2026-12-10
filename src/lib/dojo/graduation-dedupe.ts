/**
 * Trava contra graduação duplicada: a mesma faixa e grau para o mesmo aluno na mesma data é um único
 * registro. Clique repetido no envio (que é lento: cobranças e avisos) gravava a graduação, a taxa e o
 * "Parabéns" várias vezes. Usada por todos os caminhos que registram graduação manualmente.
 */
export type GraduationKeyInput = { student_id: string; belt_id: string; degree: number; graduation_date: string };

export const graduationKey = (g: GraduationKeyInput) =>
  `${g.student_id}|${g.belt_id}|${Number(g.degree ?? 0)}|${String(g.graduation_date).slice(0, 10)}`;

/** Graduações já gravadas que coincidem com as pedidas, pela chave aluno + faixa + grau + data. */
export async function findExistingGraduations(
  sb: any,
  items: GraduationKeyInput[],
): Promise<Map<string, { id: string; student_id: string; belt_id: string; degree: number; fee_amount: number | null }>> {
  const found = new Map<string, any>();
  if (!items.length) return found;
  const studentIds = Array.from(new Set(items.map((i) => i.student_id)));
  const dates = Array.from(new Set(items.map((i) => String(i.graduation_date).slice(0, 10))));
  const { data, error } = await sb
    .from("dojo_graduations")
    .select("id, student_id, belt_id, degree, graduation_date, fee_amount, created_at")
    .in("student_id", studentIds)
    .in("graduation_date", dates)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  for (const g of (data ?? []) as any[]) {
    const key = graduationKey(g);
    if (!found.has(key)) found.set(key, g); // o mais antigo é o "original"
  }
  return found;
}
