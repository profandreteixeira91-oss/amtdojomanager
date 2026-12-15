import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

// Viva Rota dos Milagres no WhatsApp do suporte (decidido pelo dono em 15/12/2026): o app manda o código de login e os
// avisos de cobrança pelo número do suporte, e comerciantes escrevem para anunciar. Essas conversas ficam na caixa
// própria "Viva Rota" do Control Center, marcada pela etiqueta VIVA_ROTA_TAG em support_wa_chats.tags:
// - a etiqueta entra sozinha quando uma mensagem (nossa ou do contato) cita o Viva Rota, menos em conversa ligada a
//   uma academia do Dojo Manager (cliente do Dojo continua em Clientes; a equipe marca à mão se quiser);
// - a equipe marca e desmarca a etiqueta à mão no painel;
// - conversa com a etiqueta nunca recebe o menu nem o teste do Dojo: o assistente passa para a equipe.

export const VIVA_ROTA_TAG = "Viva Rota";
/** Filtro do PostgREST para "tags contém a etiqueta" (cs = contains). */
export const VIVA_ROTA_TAGS_FILTER = `{"${VIVA_ROTA_TAG}"}`;

export const VIVA_ROTA_URL = "https://vivarota.amtsistemas.com.br";

const fold = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** A mensagem fala do Viva Rota dos Milagres? Textos prontos da divulgação sempre citam o nome. */
export function mentionsVivaRota(text: string | null | undefined): boolean {
  return /\b(viva[\s_-]*rota|rota dos milagres)\b/.test(fold(text ?? ""));
}

/**
 * Mensagem automática do app Viva Rota (código de login, avisos do teste e da mensalidade): sai pelo número do suporte
 * sem ser a equipe conversando. Textos em viva-rota-milagres/supabase/functions/_shared (whatsapp-code.ts e
 * notify-text.ts): ao mudá-los lá, confira esta regra.
 */
export function isVivaRotaAutomatic(body: string | null | undefined): boolean {
  const t = fold(body ?? "");
  return /e o seu codigo do viva rota|mensagem automatica do viva rota|mensagem automatica da amt sistemas, desenvolvedora do app/.test(t);
}

export function isVivaRotaChat(tags: string[] | null | undefined): boolean {
  return !!tags?.includes(VIVA_ROTA_TAG);
}

/** Põe a etiqueta na conversa, se ela ainda não tem e não é de uma academia. */
export async function markVivaRota(sb: SupabaseClient, chatId: string): Promise<void> {
  const { data } = await sb.from("support_wa_chats").select("tags, academy_owner_id").eq("id", chatId).maybeSingle();
  if (!data || data.academy_owner_id || isVivaRotaChat(data.tags)) return;
  const { error } = await sb.from("support_wa_chats").update({ tags: [...(data.tags ?? []), VIVA_ROTA_TAG] }).eq("id", chatId);
  if (error) throw new Error(error.message);
}
