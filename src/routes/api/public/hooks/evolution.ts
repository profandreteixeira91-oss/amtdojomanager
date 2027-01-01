// Webhook da Evolution API (uma instância de WhatsApp por academia).
//
// Autenticação própria: cada instância tem um segredo aleatório, enviado
// pela Evolution no header x-amt-webhook-secret (v2) ou na query ?secret=.
// Eventos tratados:
// - connection.update: mantém o status da conexão no painel;
// - messages.upsert: resposta SAIR/PARAR desliga o WhatsApp do aluno (ou do
//   responsável); VOLTAR religa. Foto ou PDF de quem tem cobrança em aberto
//   passa pela leitura de comprovante de PIX (payment-proofs.server.ts): o
//   que confere dá baixa e o responsável recebe a confirmação. O resto (e o que
//   saiu do próprio número) vai para o Chatbot da academia, se ele estiver
//   ligado (src/lib/dojo/chatbot/whatsapp.server.ts).
import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "crypto";

const OPT_OUT = new Set(["SAIR", "PARAR", "STOP", "CANCELAR", "DESCADASTRAR"]);
const OPT_IN = new Set(["VOLTAR", "ATIVAR", "RECEBER"]);

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function textOf(message: any): string {
  return String(
    message?.conversation ??
      message?.extendedTextMessage?.text ??
      message?.ephemeralMessage?.message?.extendedTextMessage?.text ??
      "",
  );
}

/** Foto ou PDF da mensagem (também dentro de mensagens temporárias ou com legenda). */
function mediaOf(message: any): { mimetype: string } | null {
  const m = message?.ephemeralMessage?.message ?? message?.viewOnceMessage?.message ?? message ?? {};
  const doc = m.documentMessage ?? m.documentWithCaptionMessage?.message?.documentMessage;
  if (m.imageMessage) return { mimetype: String(m.imageMessage.mimetype ?? "image/jpeg").split(";")[0] };
  if (doc && /pdf|image\//i.test(String(doc.mimetype ?? ""))) return { mimetype: String(doc.mimetype).split(";")[0] };
  return null;
}

/** Telefone de quem mandou a mensagem (ignora grupos e ids @lid sem número). */
function senderPhone(data: any): string | null {
  const key = data?.key ?? {};
  const candidates = [key.remoteJid, key.senderPn, key.remoteJidAlt, key.participantAlt, data?.sender];
  for (const c of candidates) {
    const v = String(c ?? "");
    if (v.endsWith("@s.whatsapp.net")) return v.split("@")[0];
  }
  return null;
}

export const Route = createFileRoute("/api/public/hooks/evolution")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: any;
        try {
          body = await request.json();
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }
        const instanceName = String(body?.instance?.instanceName ?? body?.instance ?? "").trim();
        if (!instanceName) return new Response("Missing instance", { status: 400 });

        const { adminDb, INSTANCES_TABLE, phoneKey } = await import("@/lib/whatsapp/dojo-whatsapp.server");
        const db = await adminDb();
        const { data: inst } = await db
          .from(INSTANCES_TABLE)
          .select("owner_id, instance_name, webhook_secret, status")
          .eq("instance_name", instanceName)
          .maybeSingle();
        const provided =
          request.headers.get("x-amt-webhook-secret") ?? new URL(request.url).searchParams.get("secret") ?? "";
        if (!inst || !provided || !sameSecret(provided, String(inst.webhook_secret))) {
          return new Response("Unauthorized", { status: 401 });
        }

        const event = String(body?.event ?? "").toLowerCase().replace(/_/g, ".");
        const data = body?.data ?? {};

        if (event === "connection.update") {
          const state = String(data?.state ?? "").toLowerCase();
          const status = state === "open" ? "connected" : state === "connecting" ? "connecting" : "disconnected";
          const patch: Record<string, unknown> = { status, last_status_at: new Date().toISOString() };
          if (status === "connected") {
            patch.connected_at = new Date().toISOString();
            const jid = String(data?.wuid ?? body?.sender ?? "");
            const number = jid.split("@")[0].replace(/\D/g, "");
            if (number) patch.phone_number = number;
            if (data?.profileName) patch.profile_name = String(data.profileName);
          }
          await db.from(INSTANCES_TABLE).update(patch).eq("owner_id", inst.owner_id);
          return Response.json({ ok: true, status });
        }

        if (event === "messages.upsert") {
          const msg = Array.isArray(data?.messages) ? data.messages[0] : data;
          const toChatbot = async () => {
            const { chatbotOnWebhook } = await import("@/lib/dojo/chatbot/whatsapp.server");
            const r = await chatbotOnWebhook(db, inst, body);
            return Response.json({ ok: true, chatbot: r.mensagens });
          };
          if (msg?.key?.fromMe) return toChatbot();
          const media = mediaOf(msg?.message);
          if (media) {
            const proof = await handleProof(db, inst, instanceName, msg, media.mimetype);
            if (!proof.ignored) return Response.json(proof);
            return toChatbot();
          }
          const word = textOf(msg?.message).trim().toUpperCase().replace(/[^A-Z]/g, "");
          const optOut = OPT_OUT.has(word);
          const optIn = OPT_IN.has(word);
          if (!optOut && !optIn) return toChatbot();
          const from = senderPhone(msg);
          const key = phoneKey(from);
          if (!from || !key) return Response.json({ ignored: true, reason: "no-phone" });

          const { data: students } = await db
            .from("dojo_students")
            .select("id, phone, guardian_phone")
            .eq("owner_id", inst.owner_id);
          const ids = ((students ?? []) as any[])
            .filter((s) => phoneKey(s.phone) === key || phoneKey(s.guardian_phone) === key)
            .map((s) => s.id as string);
          if (ids.length) {
            await db.from("dojo_students").update({ whatsapp_opt_out: optOut }).in("id", ids);
            if (optOut) {
              // tira da fila o que ainda não saiu para esse número, menos as cobranças (obrigatórias)
              const { MANDATORY_WHATSAPP_CATEGORIES } = await import("@/lib/whatsapp/templates");
              await db
                .from("dojo_whatsapp_outbox")
                .update({ status: "skipped", last_error: "Aluno respondeu SAIR" })
                .eq("owner_id", inst.owner_id)
                .in("student_id", ids)
                .eq("status", "pending")
                .or(`category.is.null,category.not.in.(${[...MANDATORY_WHATSAPP_CATEGORIES].join(",")})`);
            }
          }
          try {
            const { evolutionSendText } = await import("@/lib/whatsapp/evolution.server");
            await evolutionSendText(
              instanceName,
              from,
              optOut
                ? "Pronto! Você não vai mais receber os avisos da academia por WhatsApp (aulas, comunicados e outros). Os avisos de cobrança das mensalidades continuam chegando. Para voltar a receber tudo, responda VOLTAR."
                : "Pronto! Você voltou a receber as notificações da academia por WhatsApp.",
            );
          } catch (err: any) {
            console.warn("[evolution-webhook] confirmação não enviada:", err?.message ?? err);
          }
          return Response.json({ ok: true, students: ids.length, optOut });
        }

        return Response.json({ ignored: true, event });
      },
    },
  },
});

/**
 * Comprovante de PIX recebido no WhatsApp da academia: quem mandou precisa ser
 * aluno ou responsável com cobrança em aberto. Responde só quando leu.
 */
async function handleProof(
  db: any,
  inst: any,
  instanceName: string,
  msg: any,
  mimetype: string,
): Promise<{ ignored?: true; reason?: string; ok?: boolean; proof?: string }> {
  const from = senderPhone(msg);
  const { phoneKey } = await import("@/lib/whatsapp/dojo-whatsapp.server");
  const key = phoneKey(from);
  if (!from || !key || !msg?.key?.id) return { ignored: true, reason: "no-phone" };
  const { data: students } = await db
    .from("dojo_students")
    .select("id, phone, guardian_phone")
    .eq("owner_id", inst.owner_id);
  const ids = ((students ?? []) as any[])
    .filter((s) => phoneKey(s.phone) === key || phoneKey(s.guardian_phone) === key)
    .map((s) => s.id as string);
  if (ids.length === 0) return { ignored: true, reason: "unknown-sender" };

  try {
    const { evolutionGetMediaBase64, evolutionSendText } = await import("@/lib/whatsapp/evolution.server");
    const { processPaymentProof, proofReplyText } = await import("@/lib/dojo/payment-proofs.server");
    // Antes de baixar: sem cobrança em aberto, a foto é só conversa.
    const { count } = await db
      .from("dojo_invoices")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", inst.owner_id)
      .in("student_id", ids)
      .in("status", ["pending", "overdue"]);
    if (!count) return { ignored: true, reason: "nothing-open" };

    const media = await evolutionGetMediaBase64(instanceName, {
      key: { id: String(msg.key.id), remoteJid: msg.key.remoteJid, fromMe: false },
      message: msg.message,
    });
    if (!media) return { ignored: true, reason: "no-media" };
    const result = await processPaymentProof(db, {
      ownerId: inst.owner_id,
      source: "whatsapp",
      studentIds: ids,
      senderPhone: from,
      sourceRef: `wa:${msg.key.id}`,
      file: { bytes: new Uint8Array(Buffer.from(media.base64, "base64")), mime: media.mimetype ?? mimetype },
    });
    if (result.status !== "ignored") {
      const { data: profile } = await db
        .from("dojo_academy_profile")
        .select("trade_name, legal_name")
        .eq("owner_id", inst.owner_id)
        .maybeSingle();
      const reply = proofReplyText(result, profile?.trade_name || profile?.legal_name || null);
      if (reply) await evolutionSendText(instanceName, from, reply).catch(() => undefined);
    }
    // Foto que não é comprovante: segue para o chatbot (a academia vê na caixa de conversas).
    if (result.status === "ignored") return { ignored: true, reason: "not-a-proof" };
    return { ok: true, proof: result.status };
  } catch (err: any) {
    console.warn("[evolution-webhook] comprovante:", err?.message ?? err);
    return { ok: false };
  }
}
