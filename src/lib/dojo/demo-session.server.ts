import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * Abre uma sessão na conta da demonstração aberta (/dojo/demonstracao), sem senha nem e-mail enviado:
 * o admin gera um link mágico e o próprio servidor o troca por uma sessão.
 *
 * A conta é compartilhada por todos os visitantes. Antes de cada entrada o e-mail e o sinal `demo` são
 * conferidos (e repostos), para um visitante não conseguir tomar a conta (o navegador já barra a troca, mas o token permite
 * chamar o Auth direto).
 */
async function demoAccount(): Promise<{ id: string; email: string }> {
  const { data, error } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", "dojo_demo")
    .maybeSingle();
  if (error) throw new Error("Demonstração indisponível.");
  const value = (data?.value ?? null) as { owner_id?: string; email?: string } | null;
  if (!value?.owner_id) throw new Error("Demonstração indisponível.");
  return { id: value.owner_id, email: value.email ?? "demonstracao@amtdojomanager.com.br" };
}

export async function openDemoSession(): Promise<{ access_token: string; refresh_token: string }> {
  const account = await demoAccount();
  const current = await supabaseAdmin.auth.admin.getUserById(account.id);
  if (current.error || !current.data.user) throw new Error("Demonstração indisponível.");
  const user = current.data.user;
  if (user.email !== account.email || user.user_metadata?.demo !== true) {
    const reset = await supabaseAdmin.auth.admin.updateUserById(account.id, {
      email: account.email,
      email_confirm: true,
      user_metadata: { demo: true, full_name: "Visitante da demonstração" },
    });
    if (reset.error) throw new Error("Demonstração indisponível.");
  }

  const link = await supabaseAdmin.auth.admin.generateLink({
    type: "magiclink",
    email: account.email,
  });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash) throw new Error("Demonstração indisponível.");

  const url = process.env.SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Demonstração indisponível.");
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
  if (error || !data.session) throw new Error("Demonstração indisponível.");
  return { access_token: data.session.access_token, refresh_token: data.session.refresh_token };
}
