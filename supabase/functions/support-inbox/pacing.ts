import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { isSystemText } from "./takeover.ts";

// Ritmo das mensagens automáticas do WhatsApp do suporte (decidido pelo dono em 15/12/2026): no máximo UMA mensagem
// das sequências a cada 2 dias para o mesmo celular, somando as três (boas-vindas do teste em onboarding.ts,
// follow-up depois do teste em followup.ts e leads em leads.ts). Várias mensagens no mesmo dia irritam o cliente.
//
// Não contam: respostas a quem escreveu (Assistente Virtual, equipe, o "Recebi, já te respondo" e o "Pronto" do SAIR),
// porque a pessoa falou primeiro. Contam: as mensagens que a sequência manda por conta própria, gravadas em
// trial_followups com status 'sent'. A trava vale na hora de enviar (cada sequência confere antes de mandar).
//
// Além disso (pedido do dono em 15/12/2026): nunca mais de uma mensagem no mesmo dia. Se o celular já recebeu hoje
// qualquer mensagem nossa (assistente, equipe ou sequência), a sequência espera o dia seguinte. E conversa assumida
// pela equipe (takeover.ts) não recebe mais nada automático.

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

/**
 * O que trava as mensagens automáticas de cada celular (chaves de phoneKey):
 * - `last`: hora (ms) da última mensagem das sequências (2 dias de intervalo);
 * - `contact`: hora (ms) da última mensagem nossa de qualquer tipo (assistente, equipe ou sequência). Nunca mais de
 *   uma mensagem no mesmo dia (Brasília): a sequência espera o dia seguinte;
 * - `off`: a equipe assumiu a conversa (takeover.ts): nenhuma sequência manda mais nada.
 */
export type AutoSends = { last: Map<string, number>; contact: Map<string, number>; off: Set<string> };

export function emptyAutoSends(): AutoSends {
  return { last: new Map(), contact: new Map(), off: new Set() };
}

const keep = (map: Map<string, number>, key: string, at: number) => {
  if (at > (map.get(key) ?? 0)) map.set(key, at);
};

const DAY_MS = 86_400_000;
const BR_OFFSET_MS = 3 * 3600_000; // Brasília, UTC−3 (sem horário de verão)

/** Início (ms) do dia de Brasília que contém `at`. */
export function brDayStart(at: number): number {
  return Math.floor((at - BR_OFFSET_MS) / DAY_MS) * DAY_MS + BR_OFFSET_MS;
}

/** Quando este celular pode receber a próxima mensagem automática (ms); 0 = já pode; Infinity = nunca. */
export function autoReadyAt(sends: AutoSends, phone: string | null | undefined): number {
  const key = phoneKey(phone);
  if (!key) return 0;
  if (sends.off.has(key)) return Infinity;
  const last = sends.last.get(key);
  const contact = sends.contact.get(key);
  return Math.max(last ? last + AUTO_GAP_MS : 0, contact ? brDayStart(contact) + DAY_MS : 0);
}

/** Este celular ainda não pode receber mensagem automática (2 dias, já falamos hoje ou conversa com a equipe)? */
export function autoBlocked(sends: AutoSends, phone: string | null | undefined, now = Date.now()): boolean {
  return now < autoReadyAt(sends, phone);
}

/** Anota um envio feito nesta passada (a próxima conferência da mesma passada já enxerga). */
export function markAutoSend(sends: AutoSends, phone: string | null | undefined, at = Date.now()): void {
  const key = phoneKey(phone);
  if (!key) return;
  keep(sends.last, key, at);
  keep(sends.contact, key, at);
}

/** Anota outra mensagem nossa para o celular (assistente ou equipe), que segura a sequência até o dia seguinte. */
export function markContact(sends: AutoSends, phone: string | null | undefined, at = Date.now()): void {
  const key = phoneKey(phone);
  if (key) keep(sends.contact, key, at);
}

/** Anota que a equipe assumiu a conversa deste celular. */
export function markTakenOver(sends: AutoSends, phone: string | null | undefined): void {
  const key = phoneKey(phone);
  if (key) sends.off.add(key);
}

/** Carrega as travas: sequências dos últimos 2 dias, mensagens nossas de hoje e conversas com a equipe. */
export async function loadAutoSends(sb: SupabaseClient, now = Date.now()): Promise<AutoSends> {
  const sends = emptyAutoSends();
  const [seq, today, off] = await Promise.all([
    sb.from("trial_followups").select("phone, sent_at").eq("status", "sent").gte("sent_at", new Date(now - AUTO_GAP_MS).toISOString()),
    sb.from("support_wa_messages").select("chat_id, sent_at, body").eq("from_me", true).eq("hidden", false)
      .gte("sent_at", new Date(brDayStart(now)).toISOString()).limit(5000),
    sb.from("support_wa_chats").select("phone_normalized").gte("bot_paused_until", "2999-01-01"),
  ]);
  for (const r of [seq, today, off]) if (r.error) throw new Error(r.error.message);
  for (const r of (seq.data ?? []) as { phone: string | null; sent_at: string }[]) {
    markAutoSend(sends, r.phone, new Date(r.sent_at).getTime());
  }
  const lastByChat = new Map<string, number>();
  for (const r of (today.data ?? []) as { chat_id: string; sent_at: string; body: string | null }[]) {
    // Código do cadastro e aviso da implantação não contam: são serviço pedido pela pessoa.
    if (!isSystemText(r.body)) keep(lastByChat, r.chat_id, new Date(r.sent_at).getTime());
  }
  const chatIds = [...lastByChat.keys()];
  for (let i = 0; i < chatIds.length; i += 200) {
    const { data, error } = await sb.from("support_wa_chats").select("id, phone_normalized").in("id", chatIds.slice(i, i + 200));
    if (error) throw new Error(error.message);
    for (const c of (data ?? []) as { id: string; phone_normalized: string | null }[]) markContact(sends, c.phone_normalized, lastByChat.get(c.id));
  }
  for (const c of (off.data ?? []) as { phone_normalized: string | null }[]) markTakenOver(sends, c.phone_normalized);
  return sends;
}
