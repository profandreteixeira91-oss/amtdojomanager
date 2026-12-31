import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

// Parceiros AMT no WhatsApp do suporte (31/12/2026): a Edge Function `amt-partners` manda as boas-vindas com o link
// quando a AMT aprova o parceiro (amt-partners/welcome.ts). Aqui:
// - a mensagem é automática (takeover.ts: não pausa o assistente nem conta no ritmo das mensagens, pacing.ts);
// - a conversa ganha a etiqueta PARTNER_TAG (menos se for de uma academia) e, com ela, nunca recebe o menu, o teste do
//   Dojo, a origem nem as sequências: o assistente agradece uma vez e passa para a equipe (bot.ts).
// A regra reconhece a 1ª frase de welcomeText: mudou lá, mude aqui e faça o deploy das duas funções.

export const PARTNER_TAG = "Parceiro AMT";

const fold = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const PARTNER_WELCOME_RE = /seu cadastro no parceiros amt foi aprovado/;

/** Boas-vindas do Parceiros AMT (amt-partners/welcome.ts)? */
export function isPartnerWelcome(body: string | null | undefined): boolean {
  return PARTNER_WELCOME_RE.test(fold(body ?? ""));
}

export function isPartnerChat(tags: string[] | null | undefined): boolean {
  return !!tags?.includes(PARTNER_TAG);
}

/** Põe a etiqueta na conversa, se ela ainda não tem e não é de uma academia. */
export async function markPartner(sb: SupabaseClient, chatId: string): Promise<void> {
  const { data } = await sb.from("support_wa_chats").select("tags, academy_owner_id").eq("id", chatId).maybeSingle();
  if (!data || data.academy_owner_id || isPartnerChat(data.tags)) return;
  const { error } = await sb.from("support_wa_chats").update({ tags: [...(data.tags ?? []), PARTNER_TAG] }).eq("id", chatId);
  if (error) throw new Error(error.message);
}
