import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

// Prospecção da AMT Sistemas (sites, sistemas e automações) no WhatsApp do suporte (decidido pelo dono em 21/12/2026):
// a Edge Function `prospeccao` do repositório amtsistemas manda a 1ª mensagem e os follow-ups pelo número do suporte,
// para empresas que nunca escreveram. Essas conversas ficam na caixa própria "AMT Sistemas" do Control Center, pela
// etiqueta AMT_SISTEMAS_TAG em support_wa_chats.tags:
// - a etiqueta entra sozinha quando sai a mensagem da prospecção (a linha fixa do SAIR, PROSPECT_LINE_RE), menos em
//   conversa ligada a uma academia do Dojo Manager;
// - a mensagem da prospecção é automática: não conta como "equipe assumiu" (takeover.ts);
// - conversa com a etiqueta nunca recebe o menu, o teste do Dojo nem as sequências: o assistente agradece uma vez e
//   passa para a equipe (bot.ts); quem respondeu SAIR recebe só a confirmação; a resposta automática do WhatsApp
//   Business da empresa (isAutoReply) não recebe nada. Quem marca a resposta e o SAIR na
//   prospecção é a própria função `prospeccao` (ela confere as respostas na Evolution).

export const AMT_SISTEMAS_TAG = "AMT Sistemas";
/** Filtro do PostgREST para "tags contém a etiqueta" (cs = contains). */
export const AMT_SISTEMAS_TAGS_FILTER = `{"${AMT_SISTEMAS_TAG}"}`;

const fold = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * Linha fixa do fim de toda mensagem de WhatsApp da prospecção (PROSPECT_OPTOUT_LINE em amtsistemas
 * supabase/functions/prospeccao/ia.ts). As duas últimas são as das mensagens enviadas antes de 21/12/2026.
 * Ao mudar o texto lá, mude aqui e faça o deploy das duas funções.
 */
const PROSPECT_LINE_RE =
  /receber contato da amt sistemas, e so responder sair|se nao quiser receber (nosso contato, e so responder|nossas mensagens, responda) sair|se preferir nao receber mais mensagens, responda sair/;

/** Mensagem da prospecção da AMT Sistemas (1ª mensagem ou follow-up)? */
export function isAmtSistemasProspect(body: string | null | undefined): boolean {
  return PROSPECT_LINE_RE.test(fold(body ?? ""));
}

export function isAmtSistemasChat(tags: string[] | null | undefined): boolean {
  return !!tags?.includes(AMT_SISTEMAS_TAG);
}

/** Pedido para não receber mais (mesma regra da função `prospeccao`). */
export function wantsOptOut(text: string | null | undefined): boolean {
  return /^\s*(sair|parar|pare|stop|cancelar|descadastrar|remover|nao (quero|tenho interesse))\b/.test(fold(text ?? ""));
}

/**
 * Resposta automática do WhatsApp Business da empresa (saudação, ausência, "estamos fechados"): chega segundos depois da
 * nossa mensagem. Não é resposta de verdade: o assistente fica calado e a equipe não é chamada. A mesma regra está em
 * amtsistemas supabase/functions/prospeccao/respostas.ts (isAutoReply), que não conta isso como resposta.
 */
export const AUTO_REPLY_WINDOW_S = 120;
const AUTO_REPLY_RE =
  /agradece (o seu|seu|pelo) contato|obrigad[oa] (pelo|por) (seu |o seu )?contato|seja bem[- ]?vind|bem[- ]?vindo (a|ao|à)|estamos fechad|fora do (nosso )?horario|horario de (atendimento|funcionamento)|em breve (retornaremos|responderemos|entraremos)|retornaremos (o mais breve|em breve|assim que)|mensagem automatica|resposta automatica|no momento nao (podemos|estamos)|como podemos (te )?ajudar|ja nos segue/;

export function isAutoReply(text: string | null | undefined, secondsAfterOurs: number | null): boolean {
  if (secondsAfterOurs !== null && secondsAfterOurs >= 0 && secondsAfterOurs < AUTO_REPLY_WINDOW_S) return true;
  return AUTO_REPLY_RE.test(fold(text ?? ""));
}

/** Põe a etiqueta na conversa, se ela ainda não tem e não é de uma academia. */
export async function markAmtSistemas(sb: SupabaseClient, chatId: string): Promise<void> {
  const { data } = await sb.from("support_wa_chats").select("tags, academy_owner_id").eq("id", chatId).maybeSingle();
  if (!data || data.academy_owner_id || isAmtSistemasChat(data.tags)) return;
  const { error } = await sb.from("support_wa_chats").update({ tags: [...(data.tags ?? []), AMT_SISTEMAS_TAG] }).eq("id", chatId);
  if (error) throw new Error(error.message);
}
