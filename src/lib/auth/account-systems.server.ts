// Separação de contas entre o AMT Dojo Manager e a loja AMT Fight Wear (22/12/2026): a parte que usa a chave admin.
// As regras puras ficam em account-systems.ts.
//
// Os dois sistemas usam o mesmo Supabase Auth. Cada login carrega em `app_metadata.systems` a que sistema pertence
// ("dojo", "loja" ou os dois, só para a equipe AMT). `app_metadata` só muda com a chave de administrador — o
// usuário não altera. O Dojo recusa conta só da loja (middleware do servidor e telas de login) e nunca reaproveita
// uma conta da loja como aluno, colaborador ou dono: a pessoa usa outro e-mail. Conta antiga sem a marca continua
// valendo (a migration de 22/12/2026 marcou todas as que existiam).
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { systemsOf, type AccountSystem } from "./account-systems";

export {
  belongsOnlyElsewhere,
  STORE_ACCOUNT_MESSAGE,
  systemsOf,
  type AccountSystem,
} from "./account-systems";

export const DOJO_SYSTEMS = { systems: ["dojo"] as AccountSystem[] };

/** Usuário do Auth pelo e-mail, percorrendo todas as páginas (a API admin não filtra por e-mail). */
export async function findAuthUserByEmail(db: SupabaseClient, email: string): Promise<User | null> {
  const wanted = email.trim().toLowerCase();
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    const user = data.users.find((u) => (u.email ?? "").toLowerCase() === wanted);
    if (user) return user;
    if (data.users.length < 1000) break;
  }
  return null;
}

/** Garante a marca "dojo" numa conta antiga sem marca (não mexe em conta só da loja: quem chama recusa antes). */
export async function ensureDojoSystem(
  db: SupabaseClient,
  user: Pick<User, "id" | "app_metadata">,
): Promise<void> {
  const systems = systemsOf(user.app_metadata);
  if (systems?.includes("dojo")) return;
  const next = Array.from(new Set([...(systems ?? []), "dojo"]));
  const { error } = await db.auth.admin.updateUserById(user.id, {
    app_metadata: { ...(user.app_metadata ?? {}), systems: next },
  });
  if (error) console.error("[account-systems] marca dojo não gravada:", error.message);
}
