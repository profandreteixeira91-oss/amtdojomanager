// Chatbot da academia (Comercial › Chatbot) — o robô no WhatsApp da academia: ligar e desligar, a assinatura à parte
// (chatbot-billing.ts) e a caixa de conversas (assumir, responder, devolver ao robô). Sempre dono de verdade
// (requireDojoOwner) e chave admin filtrando pelo dono: as tabelas do chatbot só são lidas pelo dono (RLS) e só o
// servidor grava. A conversa só vale para quem escreveu com o robô ligado (whatsapp.server.ts).
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireDojoOwner } from "@/integrations/supabase/auth-middleware";
import { dojoOriginFromRequest } from "@/lib/dojo-hosts";
import {
  ACCESS_TEXT,
  CHATBOT_ANNUAL_PRICE,
  CHATBOT_MONTHLY_PRICE,
  chatbotSubscriptionLabel,
  chatbotSubscriptionLive,
  planCanBuyChatbot,
  planIncludesChatbot,
} from "@/lib/dojo/chatbot/chatbot-billing";

/* eslint-disable @typescript-eslint/no-explicit-any -- cliente admin do Supabase */
type Admin = any;

async function admin(): Promise<Admin> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export type ChatbotWhatsappInfo = {
  enabled: boolean;
  pauseHours: number;
  /** Pode ligar o robô agora; se não, o porquê. */
  liberado: boolean;
  motivo: string | null;
  incluso: boolean;
  podeAssinar: boolean;
  assinatura: {
    label: string;
    ativa: boolean;
    status: string | null;
    periodo: "monthly" | "annual" | null;
    pendente: boolean;
  } | null;
  precos: { mensal: number; anual: number };
  whatsapp: { conectado: boolean; numero: string | null } | null;
  /** Fluxos ativos e publicados (sem nenhum, o robô não tem o que responder). */
  fluxosProntos: number;
  paraResponder: number;
};

export const getChatbotWhatsapp = createServerFn({ method: "GET" })
  .middleware([requireDojoOwner])
  .handler(async ({ context }): Promise<ChatbotWhatsappInfo> => {
    const db = await admin();
    const { loadChatbotAccess } = await import("@/lib/dojo/chatbot/chatbot-billing.server");
    const { loadChatbotSettings } = await import("@/lib/dojo/chatbot/whatsapp.server");
    const [{ access, system, addon }, settings, { data: inst }, { count: prontos }, { count: equipe }] =
      await Promise.all([
        loadChatbotAccess(db, context.userId),
        loadChatbotSettings(db, context.userId),
        db
          .from("dojo_whatsapp_instances")
          .select("status, phone_number")
          .eq("owner_id", context.userId)
          .maybeSingle(),
        db
          .from("dojo_chatbot_flows")
          .select("id", { count: "exact", head: true })
          .eq("owner_id", context.userId)
          .eq("active", true)
          .not("published", "is", null),
        db
          .from("dojo_chatbot_conversations")
          .select("id", { count: "exact", head: true })
          .eq("owner_id", context.userId)
          .eq("status", "humano")
          .gt("unread", 0),
      ]);
    return {
      enabled: settings.enabled,
      pauseHours: settings.pause_hours,
      liberado: access.liberado,
      motivo: access.liberado ? null : ACCESS_TEXT[access.motivo],
      incluso: planIncludesChatbot(system),
      podeAssinar: planCanBuyChatbot(system),
      assinatura: addon
        ? {
            label: chatbotSubscriptionLabel(addon),
            ativa: chatbotSubscriptionLive(addon),
            status: addon.status,
            periodo: addon.billing_period,
            pendente: addon.current_payment_status === "pending" || !addon.current_period_end,
          }
        : null,
      precos: { mensal: CHATBOT_MONTHLY_PRICE, anual: CHATBOT_ANNUAL_PRICE },
      whatsapp: inst
        ? { conectado: inst.status === "connected", numero: (inst.phone_number as string | null) ?? null }
        : null,
      fluxosProntos: prontos ?? 0,
      paraResponder: equipe ?? 0,
    };
  });

export const saveChatbotSettings = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) =>
    z.object({ enabled: z.boolean(), pauseHours: z.number().int().min(0).max(168) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const db = await admin();
    if (data.enabled) {
      const { loadChatbotAccess } = await import("@/lib/dojo/chatbot/chatbot-billing.server");
      const { access } = await loadChatbotAccess(db, context.userId);
      if (!access.liberado) throw new Error(ACCESS_TEXT[access.motivo]);
    }
    const { error } = await db.from("dojo_chatbot_settings").upsert(
      {
        owner_id: context.userId,
        enabled: data.enabled,
        pause_hours: data.pauseHours,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "owner_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/** Checkout da assinatura do chatbot (Essencial e Profissional; no Premium é incluso). */
export const startChatbotCheckout = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => z.object({ period: z.enum(["monthly", "annual"]) }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const srv = await import("@/lib/dojo/chatbot/chatbot-billing.server");
    const system = await srv.loadSystemSubscription(db, context.userId);
    if (planIncludesChatbot(system)) throw new Error("O chatbot já vem incluso no seu plano.");
    if (!planCanBuyChatbot(system))
      throw new Error("O plano Início não tem o WhatsApp da academia. Suba de plano em Assinatura AMT.");
    const { amtpagConfigured } = await import("@/lib/dojo/subscription-amtpag.server");
    if (!amtpagConfigured())
      throw new Error("A cobrança ainda não está configurada pela AMT. Fale com o suporte.");
    const { data: user } = await context.supabase.auth.getUser();
    const email = user.user?.email;
    if (!email) throw new Error("E-mail do dono indisponível");
    const meta = (user.user?.user_metadata ?? {}) as { full_name?: unknown; name?: unknown };
    const name =
      typeof meta.full_name === "string" ? meta.full_name : typeof meta.name === "string" ? meta.name : null;
    try {
      const url = await srv.chatbotCheckoutUrl(db, context.userId, {
        period: data.period,
        email,
        name,
        origin: dojoOriginFromRequest(getRequest()),
      });
      return { url };
    } catch (e) {
      console.error("[chatbot] checkout", (e as Error)?.message ?? e);
      throw new Error(
        e instanceof srv.ErroAmtPagamentos
          ? `Não foi possível abrir o pagamento: ${e.message}`
          : "Não foi possível abrir o pagamento agora. Tente de novo em instantes.",
      );
    }
  });

/** Cancela a assinatura do chatbot. O robô continua até o fim do período já pago. */
export const cancelChatbotSubscription = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .handler(async ({ context }) => {
    const srv = await import("@/lib/dojo/chatbot/chatbot-billing.server");
    await srv.cancelChatbotSubscription(await admin(), context.userId);
    return { ok: true as const };
  });

// ───────────────────────── Caixa de conversas ─────────────────────────

export type ConversaItem = {
  id: string;
  nome: string | null;
  telefone: string | null;
  /** robo: o robô responde · equipe: a academia está com a conversa. */
  situacao: "robo" | "equipe";
  pausadaAte: string | null;
  naoLidas: number;
  ultimaEm: string | null;
  ultima: { texto: string | null; tipo: string; origem: "contato" | "robo" | "equipe" } | null;
};

function situacaoDe(c: { status: string; bot_paused_until: string | null }, now: Date): "robo" | "equipe" {
  if (c.status !== "humano" || !c.bot_paused_until) return "robo";
  const ate = Date.parse(c.bot_paused_until);
  return Number.isFinite(ate) && ate > now.getTime() ? "equipe" : "robo";
}

export const listChatbotConversations = createServerFn({ method: "GET" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => z.object({ busca: z.string().trim().max(60).optional() }).parse(i ?? {}))
  .handler(async ({ data, context }): Promise<{ conversas: ConversaItem[] }> => {
    const db = await admin();
    let q = db
      .from("dojo_chatbot_conversations")
      .select("id, contact_name, phone, status, bot_paused_until, unread, last_message_at")
      .eq("owner_id", context.userId)
      .not("last_message_at", "is", null)
      .order("last_message_at", { ascending: false })
      .limit(100);
    const busca = data.busca?.replace(/[%_,()]/g, " ").trim();
    if (busca) {
      const digits = busca.replace(/\D/g, "");
      q = digits.length >= 4
        ? q.or(`contact_name.ilike.%${busca}%,phone.ilike.%${digits}%`)
        : q.ilike("contact_name", `%${busca}%`);
    }
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    const convs = (rows ?? []) as any[];
    const last = new Map<string, any>();
    if (convs.length) {
      const { data: msgs } = await db
        .from("dojo_chatbot_messages")
        .select("conversation_id, body, type, origin, created_at")
        .eq("owner_id", context.userId)
        .in(
          "conversation_id",
          convs.map((c) => c.id),
        )
        .order("created_at", { ascending: false })
        .limit(600);
      for (const m of (msgs ?? []) as any[]) if (!last.has(m.conversation_id)) last.set(m.conversation_id, m);
    }
    const now = new Date();
    return {
      conversas: convs.map((c) => {
        const m = last.get(c.id);
        return {
          id: c.id,
          nome: c.contact_name ?? null,
          telefone: c.phone ?? null,
          situacao: situacaoDe(c, now),
          pausadaAte: c.bot_paused_until ?? null,
          naoLidas: Number(c.unread ?? 0),
          ultimaEm: c.last_message_at ?? null,
          ultima: m ? { texto: m.body ?? null, tipo: m.type, origem: m.origin } : null,
        };
      }),
    };
  });

export type MensagemItem = {
  id: number;
  origem: "contato" | "robo" | "equipe";
  tipo: string;
  texto: string | null;
  midia: { url?: string; nome?: string; tipo?: string } | null;
  em: string;
};

async function loadConversation(db: Admin, ownerId: string, id: string) {
  const { data, error } = await db
    .from("dojo_chatbot_conversations")
    .select("id, jid, contact_name, phone, status, state, bot_paused_until, unread")
    .eq("owner_id", ownerId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Conversa não encontrada.");
  return data as any;
}

export const openChatbotConversation = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => z.object({ id: z.guid() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const c = await loadConversation(db, context.userId, data.id);
    const { data: msgs, error } = await db
      .from("dojo_chatbot_messages")
      .select("id, origin, type, body, media, created_at")
      .eq("owner_id", context.userId)
      .eq("conversation_id", c.id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    if (c.unread) await db.from("dojo_chatbot_conversations").update({ unread: 0 }).eq("id", c.id);
    const { studentIdsByPhone } = await import("@/lib/dojo/chatbot/chatbot.server");
    const ids = c.phone ? await studentIdsByPhone(db, context.userId, c.phone) : [];
    const { data: alunos } = ids.length
      ? await db.from("dojo_students").select("id, full_name, status").in("id", ids).limit(5)
      : { data: [] };
    return {
      conversa: {
        id: c.id as string,
        nome: (c.contact_name ?? null) as string | null,
        telefone: (c.phone ?? null) as string | null,
        situacao: situacaoDe(c, new Date()),
        pausadaAte: (c.bot_paused_until ?? null) as string | null,
      },
      alunos: ((alunos ?? []) as any[]).map((a) => ({
        id: a.id as string,
        nome: String(a.full_name ?? ""),
        status: String(a.status ?? ""),
      })),
      mensagens: ((msgs ?? []) as any[])
        .reverse()
        .map((m): MensagemItem => ({
          id: Number(m.id),
          origem: m.origin,
          tipo: m.type,
          texto: m.body ?? null,
          midia: m.media ?? null,
          em: m.created_at,
        })),
    };
  });

/** A academia responde pelo painel: sai pelo WhatsApp da academia e a conversa fica com ela. */
export const replyChatbotConversation = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => z.object({ id: z.guid(), texto: z.string().trim().min(1).max(4000) }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const c = await loadConversation(db, context.userId, data.id);
    const { data: inst } = await db
      .from("dojo_whatsapp_instances")
      .select("instance_name, status")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!inst || inst.status !== "connected")
      throw new Error("O WhatsApp da academia está desconectado. Conecte em WhatsApp para responder.");
    const { evolutionSendText } = await import("@/lib/whatsapp/evolution.server");
    let externalId: string | null;
    try {
      externalId = await evolutionSendText(inst.instance_name, c.jid, data.texto);
    } catch (e) {
      console.error("[chatbot] resposta do painel", (e as Error)?.message ?? e);
      throw new Error("Não foi possível enviar agora. Confira a conexão do WhatsApp e tente de novo.");
    }
    const { assumidaPelaEquipe } = await import("@amtsistemas/atendimento");
    const { loadChatbotSettings, pausedUntil } = await import("@/lib/dojo/chatbot/whatsapp.server");
    const settings = await loadChatbotSettings(db, context.userId);
    const now = new Date();
    await db.from("dojo_chatbot_messages").insert({
      owner_id: context.userId,
      conversation_id: c.id,
      external_id: externalId,
      direction: "out",
      origin: "equipe",
      type: "texto",
      body: data.texto,
    });
    await db
      .from("dojo_chatbot_conversations")
      .update({
        status: "humano",
        state: assumidaPelaEquipe(c.state, now),
        bot_paused_until: pausedUntil(now, settings.pause_hours),
        last_message_at: now.toISOString(),
        unread: 0,
      })
      .eq("id", c.id);
    return { ok: true as const };
  });

/** Assumir (o robô para nesta conversa) ou devolver ao robô (a próxima mensagem do contato começa do Início). */
export const setChatbotConversationOwner = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => z.object({ id: z.guid(), com: z.enum(["equipe", "robo"]) }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const c = await loadConversation(db, context.userId, data.id);
    const { assumidaPelaEquipe, devolvidaAoRobo } = await import("@amtsistemas/atendimento");
    const now = new Date();
    if (data.com === "equipe") {
      const { loadChatbotSettings, pausedUntil } = await import("@/lib/dojo/chatbot/whatsapp.server");
      const settings = await loadChatbotSettings(db, context.userId);
      await db
        .from("dojo_chatbot_conversations")
        .update({
          status: "humano",
          state: assumidaPelaEquipe(c.state, now),
          bot_paused_until: pausedUntil(now, settings.pause_hours),
        })
        .eq("id", c.id);
    } else {
      await db
        .from("dojo_chatbot_conversations")
        .update({ status: "encerrada", state: devolvidaAoRobo(c.state, now), bot_paused_until: null })
        .eq("id", c.id);
    }
    return { ok: true as const };
  });
