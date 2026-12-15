import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { type FollowupDeps, OPT_OUT } from "./followup.ts";
import { ORIGIN_LABEL, type OriginDetail, originText, trialLink } from "./origin.ts";
import { autoBlocked, loadAutoSends, markAutoSend, phoneKey } from "./pacing.ts";

export { phoneKey };

// Follow-up dos leads do Dojo Manager (tráfego pago): quem chamou o WhatsApp do suporte, recebeu o link do teste
// grátis e ainda não criou a conta. Assinado pelo Sensei André, equipe AMT; a oferta é o teste grátis de 14 dias e a
// implantação gratuita (sem desconto).
//
//   1. Conseguiu criar a conta? (ou: começou o cadastro e não confirmou o código) — 30 min depois do link
//   2. Implantação gratuita (objeção: "não tenho tempo de cadastrar") — 2 dias depois
//   3. Valor, sem fidelidade e sem multa (objeção: preço) — 2 dias depois
//   4. Cobrança no automático (objeção: "já me viro com planilha") — 2 dias depois
//   5. Oferta de ajuda passo a passo — 2 dias depois
//   6. Último contato — 2 dias depois
//
// No máximo uma mensagem automática a cada 2 dias para o mesmo celular, somando as outras sequências (pacing.ts,
// decidido pelo dono em 15/12/2026).
//
// Quem entra: conversa em que a equipe ou o Assistente Virtual mandou o link do teste (amtdojomanager.com.br/dojo/planos
// ou /dojo/auth) nos últimos 2 dias. O intervalo conta da última mensagem da conversa (do cliente, da equipe ou do
// assistente), então uma conversa em andamento empurra a próxima mensagem; e quando o cliente escreveu e a equipe ainda
// não respondeu, a sequência espera a resposta (o alerta vai para o /admin). Envia das 8h às 21h (Brasília).
//
// A cada passada (pg_cron a cada 10 min, support-inbox?cron=leads) o banco é consultado para cruzar o telefone da
// conversa com o cadastro do Dojo Manager: código do cadastro confirmado (dojo_signup_codes), dono novo com esse
// WhatsApp (user_metadata) ou academia com esse telefone (dojo_academy_profile). Criou a conta: a sequência para, a
// equipe recebe um alerta e as boas-vindas do teste (onboarding.ts) assumem. Pediu o código e não confirmou: a
// mensagem 1 fala disso. A origem do contato (origin.ts: anúncio, Instagram, site, Google, indicação) muda a abertura da
// mensagem 1, vai no link do teste (UTM, para o funil do Dojo) e separa o relatório do /admin por origem.
//
// Para quando o cliente cria a conta, responde SAIR ou é parado no /admin. Mesmas tabelas das outras sequências, com
// system = 'dojo_lead' e owner_id = id da conversa (support_wa_chats). Liga/desliga em app_settings
// 'dojo_lead_followup' (/admin › WhatsApp › Follow-up do teste › Leads).
//
// Os textos citam botões do cadastro (Testar grátis, Receber código no WhatsApp, Confirmar e entrar, Reenviar código)
// e a Implantação assistida: ao mudar o nome de um deles, atualize aqui.

export const LEADS_SETTINGS_KEY = "dojo_lead_followup";
export const LEADS_SYSTEM = "dojo_lead";
export const SIGNATURE = "Sensei André, equipe AMT";

export const TRIAL_BASE_URL = "https://amtdojomanager.com.br/dojo/planos";
const TRIAL_DAYS = 14;
/** Link do teste numa mensagem da conversa: o que coloca a conversa na sequência. */
const LINK_RE = /amtdojomanager\.com\.br\/dojo\/(planos|auth)/i;
/** Mensagem do código do cadastro (owner-signup.functions.ts), enviada pelo mesmo número. */
const CODE_RE = /seu c[oó]digo de confirma[cç][aã]o/i;

/** Link mandado há mais tempo que isto não começa a sequência. */
const START_WINDOW_MS = 2 * 86_400_000;
/** Conversas olhadas: link nos últimos 7 dias (a sequência inteira cabe nisso). */
const LOOKBACK_MS = 7 * 86_400_000;
const MAX_SENDS_PER_RUN = 20;
/** Passo que falha no envio desde a 1ª tentativa há mais que isto: a sequência para (número sem WhatsApp, @lid). */
const FAIL_GIVE_UP_MS = 3 * 3600_000;
/** Resposta "Recebi, já te respondo" no máximo uma vez neste intervalo. */
const ACK_EVERY_MS = 2 * 3600_000;
const ACK_TEXT = "Recebi! Já te respondo por aqui.";

export const LEAD_STEPS = [
  { step: 1, label: "Conseguiu criar a conta?", gapMin: 30, when: "30 min depois do link" },
  { step: 2, label: "Implantação gratuita", gapMin: 48 * 60, when: "2 dias depois" },
  { step: 3, label: "Valor sem fidelidade", gapMin: 48 * 60, when: "2 dias depois" },
  { step: 4, label: "Cobrança no automático", gapMin: 48 * 60, when: "2 dias depois" },
  { step: 5, label: "Ajuda passo a passo", gapMin: 48 * 60, when: "2 dias depois" },
  { step: 6, label: "Último contato", gapMin: 48 * 60, when: "2 dias depois" },
] as const;

/** Das 8h às 21h em Brasília, todos os dias (quem chama pelo anúncio também chama no domingo). */
export function isLeadHours(now = new Date()): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" }).format(now));
  return hour >= 8 && hour < 21;
}

/* ------------------------------ Planejamento ------------------------------ */

export type LeadRecord = { step: number; status: string; sent_at: string };

export type LeadInput = {
  now: Date;
  /** Último link do teste mandado na conversa (fora da sequência). */
  anchorAt: string;
  records: LeadRecord[];
  stopReason: string | null;
  /** Cruzamento com o banco: criou a conta ("signed_up") ou já é academia cliente ("client"). */
  converted: "signed_up" | "client" | null;
  /** O cliente escreveu e ninguém da equipe respondeu ainda. */
  waitingTeam: boolean;
  /** Última mensagem da conversa fora da sequência (cliente, equipe, assistente). */
  lastActivityAt: string;
};

export type LeadPlan =
  | { kind: "send"; step: number }
  | { kind: "wait"; step: number; at: string | null; reason: string | null }
  | { kind: "done" }
  | { kind: "stopped"; reason: string };

const ms = (iso: string) => new Date(iso).getTime();

/** O que fazer agora com esta conversa (sem enviar nada). */
export function planLead(i: LeadInput): LeadPlan {
  if (i.converted) return { kind: "stopped", reason: i.converted };
  if (i.stopReason) return { kind: "stopped", reason: i.stopReason };
  const sent = i.records.filter((r) => r.status === "sent");
  const next = LEAD_STEPS[sent.length];
  if (!next) return { kind: "done" };
  const now = i.now.getTime();
  const failed = i.records.find((r) => r.status === "failed" && r.step === next.step);
  if (failed && now - ms(failed.sent_at) > FAIL_GIVE_UP_MS) return { kind: "stopped", reason: "send_failed" };
  if (sent.length === 0 && now - ms(i.anchorAt) > START_WINDOW_MS) return { kind: "stopped", reason: "too_old" };
  if (i.waitingTeam) return { kind: "wait", step: next.step, at: null, reason: "waiting_team" };
  const lastSent = sent.reduce((max, r) => Math.max(max, ms(r.sent_at)), 0);
  const base = Math.max(lastSent, ms(i.lastActivityAt), ms(i.anchorAt));
  const due = base + next.gapMin * 60_000;
  return now >= due ? { kind: "send", step: next.step } : { kind: "wait", step: next.step, at: new Date(due).toISOString(), reason: null };
}

/* -------------------------------- Mensagens -------------------------------- */

export type LeadMessageCtx = {
  firstName: string | null;
  /** Pediu o código do cadastro e não confirmou. */
  signupStarted: boolean;
  /** Plano mais barato, do catálogo do site. */
  cheapest: { name: string; price: number };
  now: Date;
  /** De onde veio o contato (support_wa_chats.lead_origin). */
  origin?: string | null;
  originDetail?: OriginDetail | null;
};

/** Abertura da mensagem 1 conforme a origem. */
function originLine(origin: string | null | undefined, detail: OriginDetail | null | undefined): string {
  switch (origin) {
    case "meta_ad":
      return ` Vi que você chamou pelo nosso anúncio${detail?.app === "instagram" ? " no Instagram" : detail?.app === "facebook" ? " no Facebook" : ""}.`;
    case "instagram":
      return " Que bom que você chegou pelo nosso Instagram!";
    case "facebook":
      return " Que bom que você chegou pelo nosso Facebook!";
    case "google":
      return " Que bom que você nos encontrou no Google!";
    case "site":
    case "site_chat":
      return " Vi que você veio pelo nosso site.";
    case "referral":
      return " Que bom que você chegou por indicação!";
    default:
      return "";
  }
}

const SIGN = `\n\n— ${SIGNATURE}`;
const OUT = "\n\n_Para não receber estas mensagens, responda SAIR._";
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const SIGNUP_STEPS =
  "1. Abra o link e toque em *Testar grátis* no plano que combina com a sua academia\n" +
  "2. Preencha nome, e-mail, WhatsApp e uma senha\n" +
  "3. Toque em *Receber código no WhatsApp*\n" +
  "4. Digite o código de 6 números e toque em *Confirmar e entrar*";

function greeting(now: Date): string {
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" }).format(now));
  return hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
}

export function leadMessage(step: number, ctx: LeadMessageCtx): string {
  const hi = ctx.firstName ? `Oi, ${ctx.firstName}!` : "Oi!";
  const me = `Aqui é o Sensei André, da equipe AMT. 🥋${originLine(ctx.origin, ctx.originDetail)}`;
  const TRIAL_URL = trialLink(TRIAL_BASE_URL, ctx.origin ?? null, "followup");
  if (step === 1 && ctx.signupStarted) {
    return `${hi} ${me}\n\nVi que você começou o cadastro no *AMT Dojo Manager*, mas ainda não confirmou o código de 6 números que chegou no seu WhatsApp. Falta só esse passo!\n\nO código vale por 10 minutos. Se passou do prazo, toque em *Reenviar código* na tela do cadastro, ou comece de novo por aqui:\n${TRIAL_URL}\n\nTravou em alguma coisa? Me responde aqui que eu te ajudo agora.${OUT}`;
  }
  if (step === 1) {
    return `${hi} ${me}\n\nConseguiu criar a sua conta no *AMT Dojo Manager*? Se travou em algum passo, me conta aqui que eu te ajudo agora.\n\nO caminho é este:\n${SIGNUP_STEPS}\n\n${TRIAL_URL}\n\nSão ${TRIAL_DAYS} dias grátis, sem cartão de crédito.${OUT}`;
  }
  if (step === 2) {
    return `${hi} Uma coisa que muita gente não sabe: a *implantação é gratuita*. 🙌\n\nVocê cria a conta e, em *Implantação assistida*, manda a lista de alunos do jeito que estiver (planilha do Excel, do Google Planilhas ou só os nomes), os planos e as turmas. A nossa equipe cadastra tudo para você.\n\nE, se quiser, os ${TRIAL_DAYS} dias de teste só começam a contar quando a implantação terminar.\n${TRIAL_URL}\n\nQuer ajuda para começar? É só responder aqui.${SIGN}${OUT}`;
  }
  if (step === 3) {
    const perDay = brl(Math.ceil((ctx.cheapest.price / 30) * 100) / 100);
    return `${hi} Sobre o investimento: o plano *${ctx.cheapest.name}* custa ${brl(ctx.cheapest.price)} por mês, cerca de ${perDay} por dia.\n\n• *Sem fidelidade e sem multa*: você cancela quando quiser, pelo próprio painel\n• *${TRIAL_DAYS} dias grátis* para testar antes, sem cartão de crédito\n• *Implantação gratuita*: a nossa equipe cadastra os seus alunos\n\n${TRIAL_URL}\n\nFicou dúvida sobre qual plano escolher? Me pergunta aqui.${SIGN}${OUT}`;
  }
  if (step === 4) {
    return `${hi} O que mais toma tempo do professor costuma ser cobrar mensalidade e conferir quem pagou. No *AMT Dojo Manager*:\n\n• O aluno vê a mensalidade no app e paga com o Pix da sua academia, direto na sua conta\n• Ele manda o comprovante e o sistema confere e dá baixa sozinho\n• No plano Profissional, o lembrete do vencimento vai sozinho pelo WhatsApp da academia, já com o Pix copia e cola\n• O check-in por QR Code pode bloquear quem está em atraso\n\nQuer ver isso funcionando na sua academia? O teste é grátis:\n${TRIAL_URL}${SIGN}${OUT}`;
  }
  if (step === 5) {
    const name = ctx.firstName ? `, ${ctx.firstName}` : "";
    return `${greeting(ctx.now)}${name}! Aqui é o Sensei André de novo. 🥋\n\nSe ainda não deu tempo de criar a conta, sem problema. Se preferir, eu te acompanho por aqui, passo a passo, e em poucos minutos a sua academia já está no sistema.\n\nJá usa planilha ou outro sistema? Na implantação gratuita a gente importa os seus alunos de uma planilha (.xlsx ou .csv).\n\nÉ só responder *QUERO AJUDA*. Ou, se preferir fazer sozinho:\n${TRIAL_URL}${OUT}`;
  }
  return `${hi} Vou parar de te mandar mensagens por aqui para não incomodar. 🙏\n\nQuando quiser organizar a academia, o teste grátis continua valendo: ${TRIAL_DAYS} dias sem cartão de crédito e implantação gratuita.\n${TRIAL_URL}\n\nQualquer dúvida, é só chamar aqui. Bons treinos! 🥋${SIGN}`;
}

/* ------------------------------ Configuração ------------------------------ */

export type LeadSettings = { enabled: boolean };

export async function leadSettings(sb: SupabaseClient): Promise<LeadSettings> {
  const { data } = await sb.from("app_settings").select("value").eq("key", LEADS_SETTINGS_KEY).maybeSingle();
  return { enabled: (data?.value as Partial<LeadSettings> | null)?.enabled === true };
}

export async function saveLeadSettings(sb: SupabaseClient, patch: Partial<LeadSettings>): Promise<LeadSettings> {
  const next = { ...(await leadSettings(sb)), ...patch };
  const { error } = await sb.from("app_settings").upsert({ key: LEADS_SETTINGS_KEY, value: next }, { onConflict: "key" });
  if (error) throw new Error(error.message);
  return next;
}

/* ------------------------------ Telefones ------------------------------ */

/* --------------------------------- Dados --------------------------------- */

type Chat = {
  id: string; remote_jid: string; phone_normalized: string | null; name: string | null;
  academy_owner_id: string | null; bot_handoff_at: string | null;
  lead_origin: string | null; lead_origin_detail: OriginDetail | null;
};
type Msg = { chat_id: string; from_me: boolean; source: string | null; body: string | null; sent_at: string };
type State = { owner_id: string; stopped_at: string | null; stop_reason: string | null; chat_id: string | null; phone: string | null };

/** Cadastro do Dojo Manager por telefone: o cruzamento feito em toda passada. */
type Signups = {
  /** Código do cadastro confirmado (conta criada), por chave do telefone. */
  confirmed: Set<string>;
  /** Último pedido de código não confirmado, por chave do telefone. */
  started: Map<string, string>;
  /** Dono da academia com este telefone (perfil da academia ou WhatsApp do cadastro). */
  owners: Map<string, string>;
};

export type Lead = {
  chat: Chat;
  anchorAt: string;
  state: State | null;
  records: LeadRecord[];
  converted: "signed_up" | "client" | null;
  ownerId: string | null;
  signupStarted: boolean;
  waitingTeam: boolean;
  lastActivityAt: string;
  lastInboundAt: string | null;
};

/** Resposta curta que não pede retorno ("ok", "obrigado", só emoji). */
const fold = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const TRIVIAL = /^(ok|okay|blz|beleza|obrigad[oa]s?|obg|valeu|vlw|show|top|certo|joia|tmj|perfeito|otimo|ta bom|ta|sim|beleza obrigado|ok obrigado)$/;
export const isTrivial = (text: string | null) => {
  const t = fold(text ?? "");
  return !t || TRIVIAL.test(t);
};
/** "Já criei a conta." */
export const CLAIMS_SIGNUP = /\b(criei|cadastrei|me cadastrei|fiz o cadastro|fiz a conta|ja fiz|consegui|conta criada|ja estou usando|to usando|estou usando|ja entrei)\b/;

async function loadSignups(sb: SupabaseClient, deps: FollowupDeps, sinceIso: string): Promise<Signups> {
  const out: Signups = { confirmed: new Set(), started: new Map(), owners: new Map() };
  const [codes, profiles, subs] = await Promise.all([
    sb.from("dojo_signup_codes").select("phone, consumed_at, created_at").order("created_at", { ascending: false }).limit(5000),
    sb.from("dojo_academy_profile").select("owner_id, whatsapp, phone"),
    sb.from("dojo_subscriptions").select("owner_id").gte("created_at", sinceIso),
  ]);
  for (const c of (codes.data ?? []) as { phone: string; consumed_at: string | null; created_at: string }[]) {
    const key = phoneKey(c.phone);
    if (!key) continue;
    if (c.consumed_at) out.confirmed.add(key);
    else if (!out.started.has(key)) out.started.set(key, c.created_at);
  }
  for (const p of (profiles.data ?? []) as { owner_id: string; whatsapp: string | null; phone: string | null }[]) {
    for (const raw of [p.whatsapp, p.phone]) {
      const key = phoneKey(raw);
      if (key && !out.owners.has(key)) out.owners.set(key, p.owner_id);
    }
  }
  // Donos novos: o WhatsApp do cadastro fica no login (user_metadata), antes de existir o perfil da academia.
  for (const s of (subs.data ?? []) as { owner_id: string }[]) {
    try {
      const { data } = await sb.auth.admin.getUserById(s.owner_id);
      const meta = (data?.user?.user_metadata ?? {}) as Record<string, unknown>;
      const key = phoneKey(deps.normalizePhone(String(meta.whatsapp ?? meta.phone ?? "")));
      if (key) out.owners.set(key, s.owner_id);
    } catch {
      /* sem login: fica só o perfil */
    }
  }
  return out;
}

const isSequence = (m: Msg) => m.from_me && m.source === "followup";
const isBotLike = (m: Msg) => m.from_me && ["bot", "auto", "relay"].includes(m.source ?? "");
const isCode = (m: Msg) => m.from_me && CODE_RE.test(m.body ?? "");
const isTeam = (m: Msg) => m.from_me && !isSequence(m) && !isBotLike(m) && !isCode(m);

/** Situação da conversa a partir das mensagens (mais nova primeiro). */
export function readConversation(msgs: Msg[], handoffAt: string | null) {
  let lastActivityAt: string | null = null;
  let lastInboundAt: string | null = null;
  let pendingInbound: string | null = null;
  let lastTeam = 0;
  let lastBot = 0;
  for (const m of msgs) {
    if (!isSequence(m) && (!lastActivityAt || m.sent_at > lastActivityAt)) lastActivityAt = m.sent_at;
    if (!m.from_me) {
      if (!lastInboundAt || m.sent_at > lastInboundAt) lastInboundAt = m.sent_at;
      if (!isTrivial(m.body) && (!pendingInbound || m.sent_at > pendingInbound)) pendingInbound = m.sent_at;
    }
    if (isTeam(m)) lastTeam = Math.max(lastTeam, ms(m.sent_at));
    if (isBotLike(m)) lastBot = Math.max(lastBot, ms(m.sent_at));
  }
  let waitingTeam = false;
  if (pendingInbound) {
    const at = ms(pendingInbound);
    const handedOff = !!handoffAt && ms(handoffAt) >= at - 60_000;
    // Respondido pela equipe, ou pelo assistente sem passar para uma pessoa.
    const answered = lastTeam > at || (lastBot > at && !handedOff);
    waitingTeam = !answered;
  }
  return { lastActivityAt, lastInboundAt, waitingTeam };
}

function conversionOf(chat: Chat, signups: Signups): { converted: Lead["converted"]; ownerId: string | null } {
  const key = phoneKey(chat.phone_normalized);
  if (key && (signups.confirmed.has(key) || signups.owners.has(key))) {
    return { converted: "signed_up", ownerId: key ? signups.owners.get(key) ?? null : null };
  }
  if (chat.academy_owner_id) return { converted: "client", ownerId: chat.academy_owner_id };
  return { converted: null, ownerId: null };
}

/** Conversas com o link do teste nos últimos 7 dias, já cruzadas com o cadastro do Dojo Manager. */
async function loadLeads(
  sb: SupabaseClient, deps: FollowupDeps, now: Date,
  opts: { ownPhone?: string | null; chatIds?: string[]; instance?: string | null } = {},
): Promise<Lead[]> {
  const since = new Date(now.getTime() - LOOKBACK_MS).toISOString();
  let q = sb
    .from("support_wa_messages")
    .select("chat_id, from_me, source, body, sent_at")
    .eq("from_me", true)
    .gte("sent_at", since)
    .or("body.ilike.%amtdojomanager.com.br/dojo/planos%,body.ilike.%amtdojomanager.com.br/dojo/auth%")
    .order("sent_at", { ascending: false })
    .limit(2000);
  if (opts.chatIds) q = q.in("chat_id", opts.chatIds);
  const { data: linkRows, error } = await q;
  if (error) throw new Error(error.message);
  const anchors = new Map<string, string>();
  for (const m of (linkRows ?? []) as Msg[]) {
    if (isSequence(m) || !LINK_RE.test(m.body ?? "")) continue;
    if (!anchors.has(m.chat_id)) anchors.set(m.chat_id, m.sent_at);
  }
  const ids = [...anchors.keys()];
  if (!ids.length) return [];

  const [chatsRes, statesRes, recordsRes, msgsRes, signups] = await Promise.all([
    // Só o número do suporte: o link mandado pela prospecção do AMT Social não abre a sequência.
    (opts.instance
      ? sb.from("support_wa_chats").select("id, remote_jid, phone_normalized, name, academy_owner_id, bot_handoff_at, lead_origin, lead_origin_detail").in("id", ids).eq("instance", opts.instance)
      : sb.from("support_wa_chats").select("id, remote_jid, phone_normalized, name, academy_owner_id, bot_handoff_at, lead_origin, lead_origin_detail").in("id", ids)),
    sb.from("trial_followup_state").select("owner_id, stopped_at, stop_reason, chat_id, phone").eq("system", LEADS_SYSTEM).in("owner_id", ids),
    sb.from("trial_followups").select("owner_id, step, status, sent_at").eq("system", LEADS_SYSTEM).in("owner_id", ids).order("sent_at"),
    sb.from("support_wa_messages").select("chat_id, from_me, source, body, sent_at").in("chat_id", ids).eq("hidden", false).gte("sent_at", since).order("sent_at", { ascending: false }).limit(5000),
    loadSignups(sb, deps, since),
  ]);
  const states = new Map(((statesRes.data ?? []) as State[]).map((s) => [s.owner_id, s]));
  const records = new Map<string, LeadRecord[]>();
  for (const r of (recordsRes.data ?? []) as (LeadRecord & { owner_id: string })[]) {
    records.set(r.owner_id, [...(records.get(r.owner_id) ?? []), r]);
  }
  const msgs = new Map<string, Msg[]>();
  for (const m of (msgsRes.data ?? []) as Msg[]) msgs.set(m.chat_id, [...(msgs.get(m.chat_id) ?? []), m]);

  const leads: Lead[] = [];
  for (const chat of (chatsRes.data ?? []) as Chat[]) {
    if (opts.ownPhone && chat.phone_normalized === opts.ownPhone) continue;
    const anchorAt = anchors.get(chat.id)!;
    const conv = readConversation(msgs.get(chat.id) ?? [], chat.bot_handoff_at);
    const { converted, ownerId } = conversionOf(chat, signups);
    const key = phoneKey(chat.phone_normalized);
    const startedAt = key ? signups.started.get(key) : undefined;
    leads.push({
      chat,
      anchorAt,
      state: states.get(chat.id) ?? null,
      records: records.get(chat.id) ?? [],
      converted,
      ownerId,
      // Pediu o código depois de receber o link (o pedido mais antigo é de outra tentativa).
      signupStarted: !!startedAt && ms(startedAt) >= ms(anchorAt) - 3600_000,
      waitingTeam: conv.waitingTeam,
      lastActivityAt: conv.lastActivityAt ?? anchorAt,
      lastInboundAt: conv.lastInboundAt,
    });
  }
  return leads;
}

const inputOf = (lead: Lead, now: Date): LeadInput => ({
  now,
  anchorAt: lead.anchorAt,
  records: lead.records,
  stopReason: lead.state?.stopped_at ? lead.state.stop_reason ?? "manual" : null,
  converted: lead.converted,
  waitingTeam: lead.waitingTeam,
  lastActivityAt: lead.lastActivityAt,
});

async function saveState(sb: SupabaseClient, chatId: string, patch: Partial<State>) {
  const { error } = await sb.from("trial_followup_state").upsert(
    { system: LEADS_SYSTEM, owner_id: chatId, chat_id: chatId, ...patch, updated_at: new Date().toISOString() },
    { onConflict: "system,owner_id" },
  );
  if (error) throw new Error(error.message);
}

async function saveRecord(sb: SupabaseClient, row: Record<string, unknown>) {
  const { error } = await sb.from("trial_followups").upsert(
    { system: LEADS_SYSTEM, cycle: 1, ...row },
    { onConflict: "system,owner_id,cycle,step" },
  );
  if (error) throw new Error(error.message);
}

async function notifyAdmin(sb: SupabaseClient, chat: Pick<Chat, "id" | "name" | "phone_normalized">, title: string, body: string) {
  const who = chat.name || (chat.phone_normalized ? `+${chat.phone_normalized}` : "Contato do WhatsApp");
  const { error } = await sb.rpc("admin_notify", {
    p_title: title.replace("{who}", who),
    p_body: body.slice(0, 160),
    p_url: `/admin/whatsapp?conversa=${chat.id}`,
    p_tag: `lead-${chat.id}`,
  });
  if (error) console.error("support-inbox: alerta do lead", error.message);
}

const firstNameOf = (name: string | null) => {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  // Nome do perfil do WhatsApp: só usa se parecer um nome (sem emoji, número ou nome de empresa comprido).
  if (!/^\p{L}{2,20}$/u.test(first)) return null;
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
};

/** Para quando a conversa vira conta: registra, avisa a equipe e liga a conversa à academia. */
async function markConverted(sb: SupabaseClient, lead: Lead, reason: string, notify = true) {
  await saveState(sb, lead.chat.id, { stopped_at: new Date().toISOString(), stop_reason: reason, phone: lead.chat.phone_normalized });
  if (reason !== "signed_up") return;
  if (lead.ownerId && !lead.chat.academy_owner_id) {
    await sb.from("support_wa_chats").update({ academy_owner_id: lead.ownerId }).eq("id", lead.chat.id);
  }
  const origin = originText(lead.chat.lead_origin, lead.chat.lead_origin_detail);
  if (notify) {
    await notifyAdmin(sb, lead.chat, "🎉 {who} criou a conta no Dojo Manager", `Lead do WhatsApp${origin ? ` (origem: ${origin})` : ""} virou teste grátis. As boas-vindas do teste seguem daqui.`);
  }
}

/* -------------------------------- Execução -------------------------------- */

type CheapestFn = () => Promise<{ name: string; price: number }>;

/**
 * Uma passada do cron: cruza as conversas com o cadastro (sempre, mesmo fora do horário) e envia o que estiver na vez.
 */
export async function runLeads(
  sb: SupabaseClient,
  deps: FollowupDeps,
  cheapest: CheapestFn,
  opts: { ignoreHours?: boolean; ownPhone?: string | null; instance?: string | null } = {},
) {
  const result = { checked: 0, sent: 0, failed: 0, converted: 0, stopped: 0, skipped: "" };
  if (!(await leadSettings(sb)).enabled) return { ...result, skipped: "desligado" };
  const now = new Date();
  const leads = await loadLeads(sb, deps, now, { ownPhone: opts.ownPhone, instance: opts.instance });
  const due: { lead: Lead; step: number }[] = [];
  for (const lead of leads) {
    if (lead.state?.stopped_at) continue;
    result.checked++;
    const plan = planLead(inputOf(lead, now));
    if (plan.kind === "stopped") {
      if (plan.reason === "too_old" && !lead.records.length && !lead.state) continue; // nunca entrou: não grava nada
      // Alerta de conta criada só para lead recente ou que já recebeu a sequência (ligar não avisa a semana toda).
      const recent = lead.records.length > 0 || now.getTime() - ms(lead.anchorAt) <= START_WINDOW_MS;
      await markConverted(sb, lead, plan.reason, recent);
      if (plan.reason === "signed_up") result.converted++;
      else result.stopped++;
    } else if (plan.kind === "send") due.push({ lead, step: plan.step });
  }
  if (!opts.ignoreHours && !isLeadHours(now)) return { ...result, skipped: "fora do horário (8h às 21h)" };

  const cheap = due.length ? await cheapest() : { name: "Essencial", price: 99.9 };
  // Uma mensagem automática a cada 2 dias por celular, contando as outras sequências (pacing.ts).
  const autoSends = due.length ? await loadAutoSends(sb) : new Map<string, number>();
  for (const { lead, step } of due) {
    if (result.sent + result.failed >= MAX_SENDS_PER_RUN) break;
    const to = lead.chat.phone_normalized ?? lead.chat.remote_jid;
    if (autoBlocked(autoSends, lead.chat.phone_normalized ?? to)) continue;
    const text = leadMessage(step, {
      firstName: firstNameOf(lead.chat.name),
      signupStarted: lead.signupStarted,
      cheapest: cheap,
      now: new Date(),
      origin: lead.chat.lead_origin,
      originDetail: lead.chat.lead_origin_detail,
    });
    const row = { owner_id: lead.chat.id, step, phone: lead.chat.phone_normalized, message: text, chat_id: lead.chat.id };
    try {
      const res = await deps.sendText(to, text);
      await deps.recordOutgoing(to, res, text);
      await saveRecord(sb, { ...row, status: "sent", error: null, sent_at: new Date().toISOString() });
      markAutoSend(autoSends, lead.chat.phone_normalized ?? to);
      await saveState(sb, lead.chat.id, { phone: lead.chat.phone_normalized });
      result.sent++;
      await new Promise((r) => setTimeout(r, 2500)); // ritmo humano entre envios
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // A linha do passo guarda a hora da 1ª falha: passado FAIL_GIVE_UP_MS, a sequência desiste.
      const first = lead.records.find((r) => r.status === "failed" && r.step === step)?.sent_at;
      await saveRecord(sb, { ...row, status: "failed", error: message.slice(0, 300), sent_at: first ?? new Date().toISOString() });
      result.failed++;
    }
  }
  return result;
}

/* --------------------------- Resposta do cliente --------------------------- */

/**
 * Mensagem do cliente numa conversa que recebeu o link do teste. Devolve true quando a sequência cuidou da resposta
 * (o Assistente Virtual não entra):
 * - SAIR: para a sequência;
 * - "já criei": confere no banco na hora;
 * - qualquer outra coisa depois da 1ª mensagem da sequência: alerta para a equipe e um "recebi" (no máximo a cada 2 h);
 *   a sequência espera a equipe responder.
 * Antes da 1ª mensagem da sequência, o assistente continua cuidando da conversa.
 */
export async function leadOnInbound(sb: SupabaseClient, chatId: string, text: string | null, deps: FollowupDeps, instance?: string): Promise<boolean> {
  if (!(await leadSettings(sb)).enabled) return false;
  const [lead] = await loadLeads(sb, deps, new Date(), { chatIds: [chatId], instance });
  if (!lead || lead.state?.stopped_at) return false;
  const to = lead.chat.phone_normalized ?? lead.chat.remote_jid;
  const say = async (reply: string) => {
    try {
      const res = await deps.sendText(to, reply);
      await deps.recordOutgoing(to, res, reply);
    } catch (err) {
      console.error("support-inbox: resposta ao lead não enviada", err instanceof Error ? err.message : err);
    }
  };
  const body = (text ?? "").trim();

  if (OPT_OUT.test(body)) {
    await saveState(sb, chatId, { stopped_at: new Date().toISOString(), stop_reason: "optout", phone: lead.chat.phone_normalized });
    await say("Pronto! Não vou mais mandar mensagens automáticas. Se precisar de algo, é só chamar aqui. 👊");
    return true;
  }
  if (lead.converted) {
    await markConverted(sb, lead, lead.converted);
    return false; // já é cliente: a conversa segue normal (boas-vindas, equipe ou assistente)
  }
  const sentAny = lead.records.some((r) => r.status === "sent");
  if (CLAIMS_SIGNUP.test(fold(body))) {
    await say(
      "Ainda não encontrei uma conta com este WhatsApp. 🤔\n\nSe você usou outro número no cadastro, me manda o e-mail que eu confiro. Se travou em algum passo, me conta onde que eu te ajudo.",
    );
    await notifyAdmin(sb, lead.chat, "🙋 {who} disse que criou a conta", `Não achei cadastro com este WhatsApp. Mensagem: ${body}`);
    return true;
  }
  if (!sentAny) return false;
  if (isTrivial(body)) return true;
  await notifyAdmin(sb, lead.chat, "🙋 {who} respondeu o follow-up do Dojo", body || "Mandou uma mídia");
  if (!(await ackedRecently(sb, chatId))) await say(`${ACK_TEXT} 🙏\n\n— ${SIGNATURE}`);
  return true;
}


async function ackedRecently(sb: SupabaseClient, chatId: string): Promise<boolean> {
  const { count } = await sb
    .from("support_wa_messages")
    .select("id", { count: "exact", head: true })
    .eq("chat_id", chatId).eq("from_me", true).eq("source", "followup")
    .ilike("body", `${ACK_TEXT}%`)
    .gte("sent_at", new Date(Date.now() - ACK_EVERY_MS).toISOString());
  return (count ?? 0) > 0;
}

/* --------------------------------- Painel --------------------------------- */

const REASON_LABEL: Record<string, string> = {
  signed_up: "Criou a conta 🎉",
  client: "Já é academia cliente",
  optout: "Pediu para sair",
  manual: "Parado no /admin",
  too_old: "Link antigo (fora do prazo)",
  send_failed: "Envio falhando (número sem WhatsApp?)",
};

export async function leadsOverview(sb: SupabaseClient, deps: FollowupDeps, cheapest: CheapestFn, ownPhone?: string | null, instance?: string | null) {
  const settings = await leadSettings(sb);
  const now = new Date();
  const leads = await loadLeads(sb, deps, now, { ownPhone, instance });
  const items = leads.map((lead) => {
    const plan = planLead(inputOf(lead, now));
    const stopReason = lead.state?.stopped_at ? lead.state.stop_reason ?? "manual" : plan.kind === "stopped" ? plan.reason : null;
    return {
      chat_id: lead.chat.id,
      name: lead.chat.name,
      phone: lead.chat.phone_normalized,
      origin: lead.chat.lead_origin,
      origin_label: originText(lead.chat.lead_origin, lead.chat.lead_origin_detail),
      ad_title: lead.chat.lead_origin === "meta_ad" ? lead.chat.lead_origin_detail?.ad_title ?? null : null,
      link_at: lead.anchorAt,
      last_inbound_at: lead.lastInboundAt,
      signup_started: lead.signupStarted,
      steps: lead.records.map((r) => ({ step: r.step, status: r.status, sent_at: r.sent_at })),
      stopped: stopReason ? { reason: stopReason, label: REASON_LABEL[stopReason] ?? stopReason, at: lead.state?.stopped_at ?? null } : null,
      next: stopReason ? null
        : plan.kind === "send" ? { step: plan.step, at: now.toISOString(), waiting: null }
        : plan.kind === "wait" ? { step: plan.step, at: plan.at, waiting: plan.reason === "waiting_team" ? "Cliente escreveu: aguardando a equipe" : null }
        : null,
    };
  });
  items.sort((a, b) => b.link_at.localeCompare(a.link_at));
  // Por origem: quantos receberam o link e quantos criaram a conta (o retorno de cada canal).
  const byOrigin = new Map<string, { origin: string; label: string; leads: number; signed_up: number }>();
  for (const i of items) {
    const key = i.origin ?? "unknown";
    const label = key === "unknown" ? "Sem origem" : ORIGIN_LABEL[key as keyof typeof ORIGIN_LABEL] ?? key;
    const row = byOrigin.get(key) ?? { origin: key, label, leads: 0, signed_up: 0 };
    row.leads++;
    if (i.stopped?.reason === "signed_up") row.signed_up++;
    byOrigin.set(key, row);
  }
  const cheap = await cheapest();
  const preview = LEAD_STEPS.flatMap((s) => {
    const base = { firstName: "Nome", signupStarted: false, cheapest: cheap, now };
    const list = [{ step: s.step, label: s.label, when: s.when, variant: "Padrão", text: leadMessage(s.step, base) }];
    if (s.step === 1) {
      list.push({ step: 1, label: s.label, when: s.when, variant: "Pediu o código e não confirmou", text: leadMessage(1, { ...base, signupStarted: true }) });
      list.push({ step: 1, label: s.label, when: s.when, variant: "Veio de anúncio no Instagram", text: leadMessage(1, { ...base, origin: "meta_ad", originDetail: { app: "instagram" } }) });
    }
    return list;
  });
  return {
    settings,
    lead_hours: isLeadHours(now),
    signature: SIGNATURE,
    steps: LEAD_STEPS.map(({ step, label, when }) => ({ step, label, when })),
    preview,
    items,
    summary: {
      total: items.length,
      signed_up: items.filter((i) => i.stopped?.reason === "signed_up").length,
      waiting_team: items.filter((i) => i.next?.waiting).length,
    },
    by_origin: [...byOrigin.values()].sort((a, b) => b.leads - a.leads),
  };
}

export async function leadStop(sb: SupabaseClient, chatId: string) {
  await saveState(sb, chatId, { stopped_at: new Date().toISOString(), stop_reason: "manual" });
}

export async function leadResume(sb: SupabaseClient, chatId: string) {
  const { data } = await sb.from("trial_followup_state").select("stop_reason").eq("system", LEADS_SYSTEM).eq("owner_id", chatId).maybeSingle();
  if (data?.stop_reason === "optout") throw new Error("O cliente pediu para sair: as mensagens automáticas não voltam.");
  if (data?.stop_reason === "signed_up" || data?.stop_reason === "client") throw new Error("Este contato já tem conta no Dojo Manager.");
  // Envio que falhou antes recomeça do zero (senão a sequência desiste de novo na hora).
  await sb.from("trial_followups").delete().eq("system", LEADS_SYSTEM).eq("owner_id", chatId).eq("status", "failed");
  const { error } = await sb.from("trial_followup_state").update({ stopped_at: null, stop_reason: null, updated_at: new Date().toISOString() }).eq("system", LEADS_SYSTEM).eq("owner_id", chatId);
  if (error) throw new Error(error.message);
}
