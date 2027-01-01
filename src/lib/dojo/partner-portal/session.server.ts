import { deleteCookie, getCookie, getRequest, setCookie } from "@tanstack/react-start/server";

/**
 * Sessão da área do parceiro (/parceiro). O parceiro não tem conta no Auth (não vira dono, aluno nem colaborador): o
 * servidor dá um token aleatório num cookie httpOnly e guarda só o SHA-256 dele em `dojo_amt_partner_sessions`. Sair,
 * pausar, recusar ou excluir o parceiro corta o acesso na hora, porque toda leitura confere a sessão e o status.
 */

export const PARTNER_COOKIE = "amt_parceiro";
const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
const TOUCH_MS = 60 * 60 * 1000;

/** Parceiro com acesso à área: ativo, ou pausado (ainda vê extrato e repasses antigos). */
export const PARTNER_LOGIN_STATUSES = ["ativo", "pausado"] as const;

export const PARTNER_COLS =
  "id, code, name, whatsapp, email, city, state, profile, pix_key, document, status, commission_rate, commission_months, approved_at, created_at";

export type PartnerRow = {
  id: string;
  code: string | null;
  name: string;
  whatsapp: string;
  email: string | null;
  city: string | null;
  state: string | null;
  profile: string | null;
  pix_key: string | null;
  document: string | null;
  status: string;
  commission_rate: number;
  commission_months: number;
  approved_at: string | null;
  created_at: string;
};

export async function partnerAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256(text: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function secureCookie(): boolean {
  try {
    return new URL(getRequest().url).protocol === "https:";
  } catch {
    return true;
  }
}

export function clientIp(): string | null {
  try {
    const h = getRequest().headers;
    return (
      h.get("cf-connecting-ip") ||
      h.get("x-real-ip") ||
      (h.get("x-forwarded-for") ?? "").split(",")[0].trim() ||
      null
    );
  } catch {
    return null;
  }
}

/** Cria a sessão e grava o cookie. */
export async function openPartnerSession(affiliateId: string): Promise<void> {
  const db = await partnerAdmin();
  const token = randomToken();
  let userAgent: string | null = null;
  try {
    userAgent = (getRequest().headers.get("user-agent") ?? "").slice(0, 300) || null;
  } catch {
    userAgent = null;
  }
  const { error } = await db.from("dojo_amt_partner_sessions").insert({
    affiliate_id: affiliateId,
    token_hash: await sha256(token),
    user_agent: userAgent,
    expires_at: new Date(Date.now() + SESSION_MS).toISOString(),
  });
  if (error) throw new Error("Não foi possível entrar agora. Tente novamente.");
  // Sessões vencidas do mesmo parceiro saem junto (a tabela não cresce sem parar).
  await db
    .from("dojo_amt_partner_sessions")
    .delete()
    .eq("affiliate_id", affiliateId)
    .lt("expires_at", new Date().toISOString());
  setCookie(PARTNER_COOKIE, token, {
    httpOnly: true,
    secure: secureCookie(),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

/** Parceiro da sessão atual, ou null (sem cookie, sessão vencida ou parceiro sem acesso). */
export async function currentPartner(): Promise<PartnerRow | null> {
  const token = getCookie(PARTNER_COOKIE);
  if (!token || token.length < 20 || token.length > 100) return null;
  const db = await partnerAdmin();
  const { data: session } = await db
    .from("dojo_amt_partner_sessions")
    .select("id, affiliate_id, expires_at, last_seen_at")
    .eq("token_hash", await sha256(token))
    .maybeSingle();
  if (!session || new Date(session.expires_at).getTime() < Date.now()) return null;
  const { data: partner } = await db
    .from("dojo_amt_partners")
    .select(PARTNER_COLS)
    .eq("id", session.affiliate_id)
    .maybeSingle();
  if (!partner) return null;
  const row = partner as unknown as PartnerRow;
  if (!(PARTNER_LOGIN_STATUSES as readonly string[]).includes(row.status)) return null;
  if (Date.now() - new Date(session.last_seen_at).getTime() > TOUCH_MS) {
    await db
      .from("dojo_amt_partner_sessions")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", session.id);
  }
  return {
    ...row,
    commission_rate: Number(row.commission_rate),
    commission_months: Number(row.commission_months),
  };
}

/** Igual a `currentPartner`, mas recusa quando não há sessão (para as ações da área). */
export async function requirePartner(): Promise<PartnerRow> {
  const partner = await currentPartner();
  if (!partner) throw new Error("Sua sessão terminou. Entre de novo com o código do WhatsApp.");
  return partner;
}

export async function closePartnerSession(): Promise<void> {
  const token = getCookie(PARTNER_COOKIE);
  if (token && token.length >= 20 && token.length <= 100) {
    const db = await partnerAdmin();
    await db
      .from("dojo_amt_partner_sessions")
      .delete()
      .eq("token_hash", await sha256(token));
  }
  deleteCookie(PARTNER_COOKIE, { path: "/" });
}
