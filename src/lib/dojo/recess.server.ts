import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { RecessPeriod } from "@/lib/dojo/recess";

/**
 * Recessos de várias academias (envios ao aluno, lembretes de aula, Radar, Ausências), lidos com a chave de serviço:
 * a tabela só libera o dono no navegador. Só os períodos que ainda importam (terminam a partir de `sinceDay`).
 * Em erro, segue sem recesso: nunca bloqueia um envio por falha de leitura.
 */
export async function loadRecessByOwner(
  ownerIds: readonly string[],
  sinceDay: string,
): Promise<Map<string, RecessPeriod[]>> {
  const out = new Map<string, RecessPeriod[]>();
  const ids = Array.from(new Set(ownerIds.filter(Boolean)));
  if (ids.length === 0) return out;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabaseAdmin
      .from("dojo_recess_periods")
      .select("id, owner_id, title, start_date, end_date")
      .in("owner_id", ids.slice(i, i + 200))
      .gte("end_date", sinceDay);
    if (error) {
      console.warn("[recess] falha ao ler recessos, seguindo sem:", error.message);
      return out;
    }
    for (const r of data ?? []) {
      const list = out.get(r.owner_id) ?? [];
      list.push({ id: r.id, title: r.title, start_date: r.start_date, end_date: r.end_date });
      out.set(r.owner_id, list);
    }
  }
  return out;
}

export async function loadRecess(ownerId: string, sinceDay: string): Promise<RecessPeriod[]> {
  return (await loadRecessByOwner([ownerId], sinceDay)).get(ownerId) ?? [];
}

/** Recessos do dono logado pelo cliente dele (a política libera o próprio dono), terminando a partir de `sinceDay`. */
export async function ownerRecess(
  sb: SupabaseClient<Database>,
  ownerId: string,
  sinceDay: string,
): Promise<RecessPeriod[]> {
  const { data, error } = await sb
    .from("dojo_recess_periods")
    .select("id, title, start_date, end_date")
    .eq("owner_id", ownerId)
    .gte("end_date", sinceDay);
  if (error) {
    console.warn("[recess] falha ao ler recessos, seguindo sem:", error.message);
    return [];
  }
  return (data ?? []) as RecessPeriod[];
}
