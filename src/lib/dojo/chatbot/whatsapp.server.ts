// Chatbot da academia no WhatsApp (fase 3): o webhook da Evolution (/api/public/hooks/evolution) entrega aqui as
// mensagens do número da academia, com o robô ligado (dojo_chatbot_settings.enabled). Só no servidor, chave admin.
//
// - Mensagem do contato: grava na conversa e, se a academia pode usar o robô (chatbot-billing.ts) e a conversa não
//   está com a academia, roda o motor do pacote @amtsistemas/atendimento com os fluxos publicados e as Consultas
//   (consultas.ts, com os dados de verdade carregados só quando o fluxo chega numa consulta) e manda as respostas.
// - Mensagem "de mim" (saiu do número da academia): se não foi o robô nem outra automação do sistema
//   (sent-registry.server.ts), foi a academia digitando: a conversa passa para ela e o robô para por
//   `pause_hours` (0 = até a academia devolver no painel).
// - Pedidos ao sistema do fluxo (ação `sistema`): a aula experimental vira aluno experimental e aviso ao dono.
// Só receptivo: nada aqui começa conversa.

import {
  assumidaPelaEquipe,
  decidir,
  envioDaMensagem,
  fluxoSchema,
  jidIgnorado,
  lerWebhook,
  pausaAte,
  paraCanal,
  proximoPasso,
  qrPngBase64,
  type Acao,
  type Estado,
  type FluxoPublicado,
  type MensagemRecebida,
  type ResolverConsulta,
} from "@amtsistemas/atendimento";

/* eslint-disable @typescript-eslint/no-explicit-any -- cliente admin do Supabase e formato livre da Evolution */
type Db = any;

/** Pausa sem prazo: a academia devolve a conversa ao robô no painel. */
export const TAKEOVER_UNTIL = "2999-12-31T00:00:00Z";

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type ChatbotSettings = { enabled: boolean; pause_hours: number };

export async function loadChatbotSettings(db: Db, ownerId: string): Promise<ChatbotSettings> {
  const { data } = await db
    .from("dojo_chatbot_settings")
    .select("enabled, pause_hours")
    .eq("owner_id", ownerId)
    .maybeSingle();
  return { enabled: !!data?.enabled, pause_hours: Number(data?.pause_hours ?? 12) };
}

/** Até quando o robô fica parado depois que a academia assumiu (ou o robô passou para ela). */
export function pausedUntil(now: Date, pauseHours: number): string {
  return pauseHours > 0 ? pausaAte(now, pauseHours) : TAKEOVER_UNTIL;
}

type Inst = { owner_id: string; instance_name: string };

/** Entrada do webhook (messages.upsert). Nunca lança: erro de uma mensagem não derruba o webhook. */
export async function chatbotOnWebhook(db: Db, inst: Inst, body: unknown): Promise<{ mensagens: number }> {
  const settings = await loadChatbotSettings(db, inst.owner_id);
  if (!settings.enabled) return { mensagens: 0 };
  const payload = { ...(body as Record<string, unknown>), instance: inst.instance_name };
  let n = 0;
  for (const item of lerWebhook(payload)) {
    if (item.evento !== "mensagem" || jidIgnorado(item.jid)) continue;
    try {
      if (item.deMim) await fromAcademy(db, inst, settings, item);
      else await fromContact(db, inst, settings, item);
      n++;
    } catch (e) {
      console.error("[chatbot] webhook", inst.owner_id, e instanceof Error ? e.message : e);
    }
  }
  return { mensagens: n };
}

const CONV_COLS = "id, status, state, bot_paused_until, unread, contact_name, phone, updated_at";

async function conversationFor(db: Db, ownerId: string, m: MensagemRecebida, createAs: "encerrada" | "humano") {
  const { data: found } = await db
    .from("dojo_chatbot_conversations")
    .select(CONV_COLS)
    .eq("owner_id", ownerId)
    .eq("jid", m.jid)
    .maybeSingle();
  if (found) return { conv: found, novo: false };
  const { data, error } = await db
    .from("dojo_chatbot_conversations")
    .insert({
      owner_id: ownerId,
      jid: m.jid.slice(0, 120),
      phone: m.telefone,
      contact_name: m.nome,
      status: createAs,
    })
    .select(CONV_COLS)
    .single();
  if (!error) return { conv: data, novo: true };
  // Duas mensagens ao mesmo tempo: a outra já criou.
  const again = await db
    .from("dojo_chatbot_conversations")
    .select(CONV_COLS)
    .eq("owner_id", ownerId)
    .eq("jid", m.jid)
    .single();
  if (again.error) throw new Error(again.error.message);
  return { conv: again.data, novo: false };
}

async function saveMessage(
  db: Db,
  ownerId: string,
  conversationId: string,
  m: {
    externalId: string | null;
    direction: "in" | "out";
    origin: "contato" | "robo" | "equipe";
    type: string;
    body: string | null;
    media?: unknown;
  },
): Promise<boolean> {
  const row = {
    owner_id: ownerId,
    conversation_id: conversationId,
    external_id: m.externalId,
    direction: m.direction,
    origin: m.origin,
    type: m.type.slice(0, 20),
    body: m.body ? m.body.slice(0, 8000) : null,
    media: m.media ?? null,
  };
  if (!m.externalId) {
    const { error } = await db.from("dojo_chatbot_messages").insert(row);
    if (error) throw new Error(error.message);
    return true;
  }
  const { data, error } = await db
    .from("dojo_chatbot_messages")
    .upsert(row, { onConflict: "conversation_id,external_id", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}

/** Saiu do número da academia: se não foi automático, a academia assumiu a conversa. */
async function fromAcademy(db: Db, inst: Inst, settings: ChatbotSettings, m: MensagemRecebida) {
  const { wasSentBySystem } = await import("@/lib/whatsapp/sent-registry.server");
  // O envio automático guarda o id logo depois de a Evolution responder; o webhook pode chegar antes.
  for (const ms of [2500, 3500]) {
    await espera(ms);
    if (await wasSentBySystem(m.id)) return;
  }
  const { conv } = await conversationFor(db, inst.owner_id, m, "humano");
  const saved = await saveMessage(db, inst.owner_id, conv.id, {
    externalId: m.id,
    direction: "out",
    origin: "equipe",
    type: m.tipo,
    body: m.texto || null,
  });
  if (!saved) return;
  const now = new Date();
  await db
    .from("dojo_chatbot_conversations")
    .update({
      status: "humano",
      state: assumidaPelaEquipe(conv.state, now),
      bot_paused_until: pausedUntil(now, settings.pause_hours),
      last_message_at: now.toISOString(),
    })
    .eq("id", conv.id);
}

async function academyName(db: Db, ownerId: string): Promise<string> {
  const { data } = await db
    .from("dojo_academy_profile")
    .select("trade_name, legal_name")
    .eq("owner_id", ownerId)
    .maybeSingle();
  return (data?.trade_name || data?.legal_name || "").trim() || "academia";
}

async function publishedFlows(db: Db, ownerId: string): Promise<FluxoPublicado[]> {
  const { data } = await db
    .from("dojo_chatbot_flows")
    .select("id, name, active, published")
    .eq("owner_id", ownerId)
    .eq("active", true)
    .not("published", "is", null);
  const out: FluxoPublicado[] = [];
  for (const f of (data ?? []) as any[]) {
    const p = fluxoSchema.safeParse(f.published);
    if (p.success) out.push({ id: f.id, nome: f.name, ativo: true, fluxo: p.data });
  }
  return out;
}

/**
 * Resolvedor das Consultas para este contato. Os dados (faturas, graduação, grade…) só são carregados se o fluxo
 * chegar numa consulta: o motor roda uma vez "a seco" e, se pediu consulta, roda de novo com os dados.
 */
async function realResolver(db: Db, ownerId: string, phone: string | null): Promise<ResolverConsulta> {
  const { loadChatbotData, studentIdsByPhone } = await import("@/lib/dojo/chatbot/chatbot.server");
  const { criarResolver } = await import("@/lib/dojo/chatbot/consultas");
  const { todayISO } = await import("@/lib/dates");
  const { dojoPublicOrigin } = await import("@/lib/asaas/dojo-credentials.server");
  const ids = phone ? await studentIdsByPhone(db, ownerId, phone) : [];
  const hoje = todayISO();
  const dados = await loadChatbotData(db, ownerId, ids, { hoje, origem: dojoPublicOrigin() });
  return criarResolver(dados, hoje);
}

/** Mensagem do contato: grava e, se for a vez do robô, responde. */
async function fromContact(db: Db, inst: Inst, settings: ChatbotSettings, m: MensagemRecebida) {
  const { conv, novo } = await conversationFor(db, inst.owner_id, m, "encerrada");
  const saved = await saveMessage(db, inst.owner_id, conv.id, {
    externalId: m.id,
    direction: "in",
    origin: "contato",
    type: m.tipo,
    body: m.texto || null,
  });
  if (!saved) return; // o webhook repetiu o mesmo evento
  await db
    .from("dojo_chatbot_conversations")
    .update({
      last_message_at: m.recebidaEm.toISOString(),
      unread: (conv.unread ?? 0) + 1,
      ...(m.nome && !conv.contact_name ? { contact_name: m.nome } : {}),
      ...(m.telefone && !conv.phone ? { phone: m.telefone } : {}),
    })
    .eq("id", conv.id);

  // Áudio, foto sem legenda, figurinha: fica para a academia (o robô só entende texto).
  if (!m.texto.trim()) return;

  const { loadChatbotAccess } = await import("@/lib/dojo/chatbot/chatbot-billing.server");
  const { access } = await loadChatbotAccess(db, inst.owner_id);
  const [fluxos, nomeEmpresa] = await Promise.all([
    publishedFlows(db, inst.owner_id),
    academyName(db, inst.owner_id),
  ]);
  if (!fluxos.length) return;

  const now = new Date();
  const phone = m.telefone ?? conv.phone ?? null;
  let resolver: ResolverConsulta | null = null;

  // Até 3 tentativas: se outra mensagem do mesmo contato mudou a conversa no meio, recalcula com o estado novo.
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const { data: atual } = await db
      .from("dojo_chatbot_conversations")
      .select("state, status, bot_paused_until, contact_name, updated_at")
      .eq("id", conv.id)
      .single();
    if (!atual) return;
    const d = decidir(
      { estado: atual.state, status: atual.status, roboPausadoAte: atual.bot_paused_until },
      { recebidaEm: m.recebidaEm },
      now,
      access.liberado,
    );
    if (!d.responder) return;

    const entrada = { texto: m.texto, recebidaEm: m.recebidaEm, primeiraDoContato: novo };
    const base = {
      fluxos,
      nomeEmpresa,
      nomeContato: atual.contact_name ?? m.nome ?? undefined,
      reiniciarAposHoras: 12,
    };
    let pediuConsulta = false;
    let r = proximoPasso(d.estado, entrada, {
      ...base,
      consultar: resolver ?? (() => ((pediuConsulta = true), { situacao: "vazio", acoes: [] })),
    });
    if (!resolver && pediuConsulta) {
      resolver = await realResolver(db, inst.owner_id, phone);
      r = proximoPasso(d.estado, entrada, { ...base, consultar: resolver });
    }

    const status = r.estado.status;
    const { data: salvo } = await db
      .from("dojo_chatbot_conversations")
      .update({
        state: r.estado as Estado,
        status,
        bot_paused_until: status === "humano" ? pausedUntil(now, settings.pause_hours) : null,
      })
      .eq("id", conv.id)
      .eq("updated_at", atual.updated_at)
      .select("id");
    if (!salvo?.length) continue;

    await runSystemActions(db, inst.owner_id, phone, r.acoes);
    await reply(db, inst, conv.id, m.jid, r.acoes);
    if (status === "humano") await notifyHandoff(inst.owner_id, atual.contact_name ?? m.nome ?? phone);
    return;
  }
  console.error("[chatbot] conversa mudando sem parar", conv.id);
}

async function reply(db: Db, inst: Inst, conversationId: string, to: string, acoes: readonly Acao[]) {
  const { evolutionSend, EvolutionError } = await import("@/lib/whatsapp/evolution.server");
  for (const item of paraCanal(acoes)) {
    if (item.para !== "cliente") continue;
    const envio = await envioDaMensagem(inst.instance_name, to, item.mensagem, qrPngBase64);
    let externalId: string | null = null;
    try {
      externalId = await evolutionSend(inst.instance_name, envio.rota, envio.corpo);
    } catch (e) {
      console.error(
        "[chatbot] envio",
        conversationId,
        e instanceof EvolutionError ? `${e.status} ${e.message}` : e,
      );
      if (e instanceof EvolutionError && (e.status >= 500 || e.status === 0)) break; // servidor fora: não insiste
      continue;
    }
    await saveMessage(db, inst.owner_id, conversationId, {
      externalId,
      direction: "out",
      origin: "robo",
      type:
        envio.tipo === "texto" && item.mensagem.tipo === "texto" && /\n1\. /.test(item.mensagem.texto)
          ? "menu"
          : envio.tipo,
      body: envio.texto,
      media: item.mensagem.tipo === "midia" ? item.mensagem.midia : undefined,
    }).catch((e) => console.error("[chatbot] gravar envio", e instanceof Error ? e.message : e));
  }
  await db
    .from("dojo_chatbot_conversations")
    .update({ last_message_at: new Date().toISOString() })
    .eq("id", conversationId);
}

/** "(11) 99999-0000" a partir do número do WhatsApp (55 + DDD + número). */
export function formatWhatsappPhone(phone: string | null): string | null {
  const d = String(phone ?? "").replace(/\D/g, "");
  const br = d.startsWith("55") && (d.length === 12 || d.length === 13) ? d.slice(2) : d;
  if (br.length === 11) return `(${br.slice(0, 2)}) ${br.slice(2, 7)}-${br.slice(7)}`;
  if (br.length === 10) return `(${br.slice(0, 2)}) ${br.slice(2, 6)}-${br.slice(6)}`;
  return d || null;
}

async function runSystemActions(db: Db, ownerId: string, phone: string | null, acoes: readonly Acao[]) {
  for (const a of acoes) {
    if (a.tipo !== "sistema") continue;
    try {
      if (a.fonte === "experimental") await registerTrialClass(db, ownerId, phone, a.dados);
    } catch (e) {
      console.error("[chatbot] pedido ao sistema", a.fonte, e instanceof Error ? e.message : e);
    }
  }
}

/**
 * Aula experimental pedida no robô: cria o aluno experimental (entra no Radar em "Experimentais para matricular")
 * e avisa o dono. Se o número já é de um aluno, não cria outro: só avisa.
 */
async function registerTrialClass(db: Db, ownerId: string, phone: string | null, dados: Record<string, string>) {
  const nome = (dados.nome ?? "").trim().slice(0, 120) || "Interessado do WhatsApp";
  const idade = (dados.idade ?? "").trim().slice(0, 20);
  const dia = (dados.dia ?? "").trim().slice(0, 60);
  const { studentIdsByPhone } = await import("@/lib/dojo/chatbot/chatbot.server");
  const existing = phone ? await studentIdsByPhone(db, ownerId, phone) : [];
  const quando = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const detalhe = [idade && `${idade} anos`, dia && `dia: ${dia}`].filter(Boolean).join(", ");
  if (!existing.length) {
    const { error } = await db.from("dojo_students").insert({
      owner_id: ownerId,
      full_name: nome,
      phone: formatWhatsappPhone(phone),
      status: "trial",
      notes: `Pediu aula experimental pelo chatbot do WhatsApp em ${quando}${detalhe ? ` (${detalhe})` : ""}.`,
    });
    if (error) throw new Error(error.message);
  }
  const { sendPushToDojoOwner } = await import("@/lib/push/dojo-owner-push.server");
  await sendPushToDojoOwner(ownerId, "enrollments", {
    title: "Aula experimental pedida no WhatsApp",
    body: `${nome}${detalhe ? ` · ${detalhe}` : ""}${existing.length ? " · número já cadastrado" : ""}`,
    url: "/dojo/app/chatbot/conversas",
    tag: `dojo-chatbot-trial-${phone ?? nome}`,
  });
}

/** O robô passou a conversa para a academia: avisa o dono (push). */
async function notifyHandoff(ownerId: string, who: string | null) {
  const { sendPushToDojoOwner } = await import("@/lib/push/dojo-owner-push.server");
  await sendPushToDojoOwner(ownerId, "enrollments", {
    title: "Conversa do chatbot para a academia",
    body: `${who || "Um contato"} quer falar com a equipe no WhatsApp.`,
    url: "/dojo/app/chatbot/conversas",
    tag: `dojo-chatbot-handoff-${who ?? ""}`,
  });
}
