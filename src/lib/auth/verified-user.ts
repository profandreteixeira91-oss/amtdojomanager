import { isAuthRetryableFetchError, type SupabaseClient, type User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/**
 * Usuário logado para as guardas de rota (beforeLoad), que rodam a cada clique no menu.
 *
 * A sessão salva é lida localmente; a confirmação no servidor do Supabase (getUser) acontece no máximo a cada
 * 5 minutos ou quando o token muda. Antes, todo clique esperava essa chamada de rede, e uma queda momentânea
 * dela deslogava a pessoa. Agora, sem rede, a sessão local continua valendo (as funções do servidor conferem o
 * token de qualquer forma).
 *
 * Cada área tem o próprio cliente (painel, equipe, aluno), com sessão separada: passe o cliente da área.
 */
const VERIFY_EVERY_MS = 5 * 60_000;
type Verified = { token: string; user: User; at: number };
/** Qualquer cliente do Supabase (os da área têm tipos de banco diferentes; aqui só importa o login). */
type AuthClient = { auth: SupabaseClient["auth"] };
const verifiedByClient = new WeakMap<AuthClient, Verified>();

export async function getVerifiedUser(client: AuthClient = supabase): Promise<User | null> {
  const {
    data: { session },
  } = await client.auth.getSession();
  if (!session) {
    verifiedByClient.delete(client);
    return null;
  }
  const verified = verifiedByClient.get(client);
  if (
    verified &&
    verified.token === session.access_token &&
    Date.now() - verified.at < VERIFY_EVERY_MS
  ) {
    return verified.user;
  }
  const { data, error } = await client.auth.getUser();
  if (data.user) {
    verifiedByClient.set(client, { token: session.access_token, user: data.user, at: Date.now() });
    return data.user;
  }
  if (error && isAuthRetryableFetchError(error)) return session.user;
  verifiedByClient.delete(client);
  return null;
}
