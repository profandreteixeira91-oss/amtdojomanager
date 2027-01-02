import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * Abre uma sessão na conta da demonstração aberta (/dojo/demonstracao), sem e-mail enviado: o próprio
 * servidor entra com a senha da conta (derivada de um segredo dele) e devolve a sessão.
 *
 * A conta é compartilhada por todos os visitantes. Se a entrada falhar ou o sinal `demo` sumir, e-mail, senha e sinal
 * são repostos, para um visitante não conseguir tomar a conta (o navegador já barra a troca, mas o token permite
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

/**
 * Senha da conta de demonstração, derivada da chave de serviço (segredo que só o servidor tem): não precisa de
 * segredo novo e não aparece em lugar nenhum. Entrar com senha não derruba quem já está dentro (um link mágico
 * novo invalidaria o do visitante que entrou no mesmo instante).
 */
async function demoPassword(): Promise<string> {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("Demonstração indisponível.");
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`dojo-demo:${secret}`),
  );
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Chave de entrada da demonstração. Desde 02/01/2027 (decisão do dono) a demonstração não é mais aberta ao público:
 * o site oferece só o teste grátis e o contato com a equipe. A conta continua para o gerador de vídeos do YouTube
 * (youtube/gerador/lib/demo.mjs), que calcula esta mesma chave com a chave de serviço do .env.local e a manda no
 * cabeçalho `x-demo-key`. Sem segredo novo na hospedagem.
 */
export async function demoEntryKey(): Promise<string | null> {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return null;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`dojo-demo-entrada:${secret}`),
  );
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** A chave recebida confere (comparação sem atalho por tamanho de prefixo). */
export async function isDemoEntryKey(received: string | null): Promise<boolean> {
  const expected = await demoEntryKey();
  if (!expected || !received || received.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ received.charCodeAt(i);
  return diff === 0;
}

export async function openDemoSession(): Promise<{ access_token: string; refresh_token: string }> {
  const account = await demoAccount();
  const password = await demoPassword();
  const url = process.env.SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Demonstração indisponível.");
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const signIn = () => client.auth.signInWithPassword({ email: account.email, password });

  let { data, error } = await signIn();
  if (error || !data.session || data.user?.user_metadata?.demo !== true) {
    // Primeira entrada, ou um visitante trocou e-mail, senha ou o sinal "demo": repõe e tenta de novo.
    const reset = await supabaseAdmin.auth.admin.updateUserById(account.id, {
      email: account.email,
      email_confirm: true,
      password,
      user_metadata: { demo: true, full_name: "Visitante da demonstração" },
    });
    if (reset.error) throw new Error("Demonstração indisponível.");
    ({ data, error } = await signIn());
  }
  if (error || !data.session) throw new Error("Demonstração indisponível.");
  return { access_token: data.session.access_token, refresh_token: data.session.refresh_token };
}
