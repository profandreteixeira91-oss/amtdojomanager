import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

// Ritmo das mensagens automáticas do WhatsApp do suporte (decidido pelo dono em 15/12/2026): no máximo UMA mensagem
// das sequências a cada 2 dias para o mesmo celular, somando as três (boas-vindas do teste em onboarding.ts,
// follow-up depois do teste em followup.ts e leads em leads.ts). Várias mensagens no mesmo dia irritam o cliente.
//
// Não contam: respostas a quem escreveu (Assistente Virtual, equipe, o "Recebi, já te respondo" e o "Pronto" do SAIR),
// porque a pessoa falou primeiro. Contam: as mensagens que a sequência manda por conta própria, gravadas em
// trial_followups com status 'sent'. A trava vale na hora de enviar (cada sequência confere antes de mandar).

/** Intervalo mínimo entre duas mensagens automáticas para o mesmo celular. */
export const AUTO_GAP_MS = 48 * 3600_000;

/**
 * Chave para comparar celulares: DDD + 8 últimos dígitos. O WhatsApp de alguns números vem sem o 9 da frente
 * (5582 8888-7777) e o cadastro grava com ele (5582 98888-7777).
 */
export function phoneKey(raw: string | null | undefined): string | null {
  let d = (raw ?? "").replace(/\D/g, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  if (d.length < 10 || d.length > 11) return null;
  return d.slice(0, 2) + d.slice(-8);
}

/** Última mensagem automática por celular (chave de phoneKey → hora em ms). */
export type AutoSends = Map<string, number>;

/** Quando este celular pode receber a próxima mensagem automática (ms); 0 = já pode. */
export function autoReadyAt(sends: AutoSends, phone: string | null | undefined): number {
  const key = phoneKey(phone);
  const last = key ? sends.get(key) : undefined;
  return last ? last + AUTO_GAP_MS : 0;
}

/** Este celular recebeu mensagem automática há menos de 2 dias? */
export function autoBlocked(sends: AutoSends, phone: string | null | undefined, now = Date.now()): boolean {
  return now < autoReadyAt(sends, phone);
}

/** Anota um envio feito nesta passada (a próxima conferência da mesma passada já enxerga). */
export function markAutoSend(sends: AutoSends, phone: string | null | undefined, at = Date.now()): void {
  const key = phoneKey(phone);
  if (key && at > (sends.get(key) ?? 0)) sends.set(key, at);
}

/** Mensagens automáticas enviadas nos últimos 2 dias, de todas as sequências. */
export async function loadAutoSends(sb: SupabaseClient, now = Date.now()): Promise<AutoSends> {
  const { data, error } = await sb
    .from("trial_followups")
    .select("phone, sent_at")
    .eq("status", "sent")
    .gte("sent_at", new Date(now - AUTO_GAP_MS).toISOString());
  if (error) throw new Error(error.message);
  const sends: AutoSends = new Map();
  for (const r of (data ?? []) as { phone: string | null; sent_at: string }[]) {
    markAutoSend(sends, r.phone, new Date(r.sent_at).getTime());
  }
  return sends;
}
