import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { isVivaRotaAutomatic } from "./viva-rota.ts";
import { isAmtSistemasProspect } from "./amt-sistemas.ts";
import { isPartnerWelcome } from "./partners.ts";

// Conversa assumida pela equipe (decidido pelo dono em 15/12/2026): quando alguém da equipe escreve para o contato,
// pelo painel do Control Center ou direto pelo celular do número do suporte, o Assistente Virtual para na hora e
// nenhuma sequência (boas-vindas do teste, follow-up depois do teste, leads) manda mais nada para esse celular.
//
// A parada é a mesma pausa do botão "Pausar assistente" do painel (bot_paused_until = TAKEOVER_UNTIL): para voltar,
// a equipe retoma o assistente na conversa (e retoma a sequência, se quiser, na aba do follow-up).

/** Pausa sem prazo: a mesma que o painel grava ao pausar o assistente da conversa. */
export const TAKEOVER_UNTIL = "2999-12-31T00:00:00Z";

/** A conversa está com a equipe (assumida ou pausada no painel)? */
export function isTakenOver(pausedUntil: string | null | undefined): boolean {
  return !!pausedUntil && pausedUntil >= "2999-01-01";
}

/** Serviço pedido pela pessoa: código do cadastro (Dojo e login do Viva Rota) e aviso da implantação. */
const SYSTEM_TEXT_RE = /seu c[oó]digo de confirma[cç][aã]o|[eé] o seu c[oó]digo do viva rota|a implanta[cç][aã]o d[aeo] .+ foi conclu[ií]da/i;

/** Só o código PIX copia e cola (o aviso de cobrança do Viva Rota manda o código numa mensagem separada). */
const PIX_CODE_RE = /^000201\S*br\.gov\.bcb\.pix\S*$/i;

/** Origens gravadas pelas automações (assistente, chat do site, sequências). */
/** prospeccao: 1ª mensagem e follow-ups da prospecção da AMT Sistemas (amt-sistemas.ts). */
const AUTOMATED = new Set(["bot", "auto", "relay", "followup", "prospeccao"]);

export type OutgoingMessage = { from_me: boolean; source: string | null; body: string | null };

/** Mensagem escrita por uma pessoa da equipe (painel ou celular), e não por uma automação. */
export function isTeamMessage(m: OutgoingMessage): boolean {
  if (!m.from_me) return false;
  if (AUTOMATED.has(m.source ?? "")) return false;
  // Avisos automáticos do app Viva Rota (teste, mensalidade e o PIX deles) também saem pelo número do suporte.
  if (isVivaRotaAutomatic(m.body) || PIX_CODE_RE.test((m.body ?? "").trim())) return false;
  // Prospecção automática da AMT Sistemas (função `prospeccao` do amtsistemas), pelo mesmo número.
  if (isAmtSistemasProspect(m.body)) return false;
  return !isSystemText(m.body);
}

/** Código do cadastro, aviso da implantação ou boas-vindas do Parceiros AMT: mensagem de serviço (não é conversa). */
export function isSystemText(body: string | null | undefined): boolean {
  return SYSTEM_TEXT_RE.test(body ?? "") || isPartnerWelcome(body);
}

/** Sistemas das sequências em trial_followup_state (onboarding.ts, followup.ts, leads.ts). */
const SEQUENCE_SYSTEMS = ["dojo_onboarding", "dojo", "dojo_lead"];

/**
 * A equipe assumiu a conversa: pausa o assistente sem prazo e para as sequências ligadas a ela. Pode ser chamada
 * várias vezes (não mexe no que já está parado). A trava de pacing.ts também bloqueia o celular nas próximas passadas.
 */
export async function takeOver(sb: SupabaseClient, chatId: string): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await sb
    .from("support_wa_chats")
    .update({ bot_paused_until: TAKEOVER_UNTIL, bot_state: null })
    .eq("id", chatId)
    .or(`bot_paused_until.is.null,bot_paused_until.lt.2999-01-01`);
  if (error) throw new Error(error.message);

  // Sequências já ligadas a esta conversa.
  await sb
    .from("trial_followup_state")
    .update({ stopped_at: now, stop_reason: "team", updated_at: now })
    .in("system", SEQUENCE_SYSTEMS)
    .eq("chat_id", chatId)
    .is("stopped_at", null);

  // Leads: o id da conversa é o owner_id. Sem linha ainda (a sequência não começou), cria já parada.
  const { data: lead } = await sb.from("trial_followup_state").select("stopped_at").eq("system", "dojo_lead").eq("owner_id", chatId).maybeSingle();
  if (!lead) {
    await sb.from("trial_followup_state").upsert(
      { system: "dojo_lead", owner_id: chatId, chat_id: chatId, stopped_at: now, stop_reason: "team", updated_at: now },
      { onConflict: "system,owner_id", ignoreDuplicates: true },
    );
  }
}

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

/** Tempo para as automações gravarem a origem da própria mensagem antes de conferir quem escreveu. */
const CLASSIFY_DELAY_MS = 15_000;

/**
 * Mensagem que saiu do número do suporte e chegou pelo webhook (pode ter sido digitada no celular). Espera as
 * automações marcarem a origem e, se foi a equipe, assume a conversa. Não segura a resposta do webhook.
 */
export function scheduleTakeoverCheck(sb: SupabaseClient, chatId: string, messageId: string) {
  const task = (async () => {
    await new Promise((r) => setTimeout(r, CLASSIFY_DELAY_MS));
    const { data } = await sb.from("support_wa_messages").select("from_me, source, body, hidden").eq("message_id", messageId).maybeSingle();
    if (!data || data.hidden) return;
    if (isTeamMessage(data as OutgoingMessage)) await takeOver(sb, chatId);
  })().catch((err) => console.error("support-inbox: equipe assumiu", err instanceof Error ? err.message : err));
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(task);
}
