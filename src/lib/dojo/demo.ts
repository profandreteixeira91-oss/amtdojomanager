/**
 * Demonstração aberta do painel do dono (/dojo/demonstracao): uma conta fictícia, só para olhar.
 *
 * A conta tem `user_metadata.demo = true` e a academia dela é recriada todo dia pela função
 * `dojo_demo_reseed()` do banco. Nada que o visitante faz é salvo, em três camadas:
 *  - no banco, o trigger `zz_dojo_demo_guard` recusa INSERT/UPDATE/DELETE pedidos com o token da demonstração;
 *  - no servidor, os clientes do Supabase (o do usuário e o admin) recusam gravações durante um pedido da demonstração;
 *  - no navegador, o cliente do Supabase recusa gravações antes de sair (mesma mensagem, sem ida ao servidor).
 */

export const DEMO_READONLY_MESSAGE =
  "Na demonstração as alterações não são salvas. Crie sua conta grátis para usar com a sua academia.";

type MaybeDemoUser = { user_metadata?: Record<string, unknown> | null } | null | undefined;

export function isDemoUser(user: MaybeDemoUser): boolean {
  return user?.user_metadata?.demo === true;
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json =
      typeof atob === "function" ? atob(padded) : Buffer.from(padded, "base64").toString("binary");
    return JSON.parse(decodeURIComponent(escape(json))) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * O token (com ou sem "Bearer ") é da conta da demonstração? Lê o JWT sem conferir a assinatura: serve só para
 * BLOQUEAR, e quem forjasse o sinal só conseguiria se bloquear.
 */
export function isDemoToken(authorization: string | null | undefined): boolean {
  if (!authorization) return false;
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (token.split(".").length !== 3) return false;
  const payload = decodeJwtPayload(token);
  const meta = payload?.user_metadata as Record<string, unknown> | undefined;
  return meta?.demo === true;
}

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Pedido ao Supabase que grava? Tabelas (POST/PATCH/PUT/DELETE em /rest/v1, menos /rpc), arquivos
 * (/storage/v1/object), a própria conta (/auth/v1/user) e a administração do Auth (/auth/v1/admin). Funções RPC passam: as que gravam são barradas
 * pelo trigger do banco (o token continua o da demonstração).
 */
export function isSupabaseWrite(url: string, method: string): boolean {
  if (READ_METHODS.has(method.toUpperCase())) return false;
  let path: string;
  try {
    path = new URL(url).pathname;
  } catch {
    return false;
  }
  if (path.startsWith("/rest/v1/")) return !path.startsWith("/rest/v1/rpc/");
  if (path.startsWith("/storage/v1/object")) {
    // Listar e assinar URLs são POST, mas só leem.
    return !/^\/storage\/v1\/object\/(list|sign)\//.test(path);
  }
  // Trocar e-mail, senha ou dados da conta compartilhada; e a administração do Auth.
  return path === "/auth/v1/user" || path.startsWith("/auth/v1/admin");
}

/** Sair da demonstração só encerra a sessão deste navegador: o "sair" global derrubaria todos os visitantes. */
function isLogout(url: string): boolean {
  try {
    return new URL(url).pathname === "/auth/v1/logout";
  } catch {
    return false;
  }
}

function requestParts(input: RequestInfo | URL, init?: RequestInit) {
  const isRequest = typeof Request !== "undefined" && input instanceof Request;
  const url = isRequest ? input.url : String(input);
  const method = init?.method ?? (isRequest ? input.method : "GET");
  const headers = new Headers(isRequest ? input.headers : undefined);
  if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  return { url, method, authorization: headers.get("authorization") };
}

/** Resposta no formato de erro do PostgREST: o supabase-js a devolve como `error.message`. */
function demoBlockedResponse(): Response {
  return new Response(
    JSON.stringify({
      message: DEMO_READONLY_MESSAGE,
      error: DEMO_READONLY_MESSAGE,
      code: "42501",
      details: null,
      hint: null,
    }),
    { status: 403, headers: { "content-type": "application/json" } },
  );
}

/**
 * Envolve o fetch de um cliente do Supabase: gravação pedida com o token da demonstração (ou, no servidor,
 * durante um pedido da demonstração: `extraDemoCheck`) volta recusada sem sair.
 */
export function demoGuardedFetch(base: typeof fetch, extraDemoCheck?: () => boolean): typeof fetch {
  return (input, init) => {
    const { url, method, authorization } = requestParts(input, init);
    if (isLogout(url) && isDemoToken(authorization)) {
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    if (
      isSupabaseWrite(url, method) &&
      (isDemoToken(authorization) || extraDemoCheck?.() === true)
    ) {
      return Promise.resolve(demoBlockedResponse());
    }
    return base(input, init);
  };
}
