// Mensagens que o próprio sistema mandou pelo WhatsApp da academia (lembretes, cobranças, confirmações, robô do
// chatbot). A Evolution devolve no webhook, como "de mim", tudo o que sai do número, inclusive o que a academia digita
// no celular: o que está aqui foi automático; o que não está, a academia escreveu (o chatbot passa a conversa para
// ela). Tabela dojo_whatsapp_sent, só o servidor lê e grava; guarda 7 dias. Nunca lança.

const KEEP_DAYS = 7;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cliente admin (tabela só do servidor)
async function db(): Promise<any> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Guarda o id de uma mensagem que o sistema acabou de mandar. */
export async function registerSentMessage(instanceName: string, messageId: string | null): Promise<void> {
  if (!messageId) return;
  try {
    const sb = await db();
    await sb
      .from("dojo_whatsapp_sent")
      .upsert(
        { message_id: messageId.slice(0, 200), instance_name: instanceName.slice(0, 120) },
        { onConflict: "message_id", ignoreDuplicates: true },
      );
    // Limpeza de vez em quando, sem rotina à parte.
    if (Math.random() < 0.02) {
      const limit = new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString();
      await sb.from("dojo_whatsapp_sent").delete().lt("created_at", limit);
    }
  } catch (err) {
    console.warn("[whatsapp] id do envio não guardado:", err instanceof Error ? err.message : err);
  }
}

/** A mensagem "de mim" saiu do sistema? */
export async function wasSentBySystem(messageId: string): Promise<boolean> {
  try {
    const sb = await db();
    const { data } = await sb
      .from("dojo_whatsapp_sent")
      .select("message_id")
      .eq("message_id", messageId)
      .maybeSingle();
    return !!data;
  } catch {
    // Sem como conferir: melhor não tirar a conversa do robô à toa.
    return true;
  }
}
