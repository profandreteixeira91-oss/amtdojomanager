import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import {
  type FollowupDeps, OPT_OUT, SYSTEM as FOLLOWUP_SYSTEM, addDays, brDate, brDay, contactOf, daysBetween, followupStop,
  isBusinessHours,
} from "./followup.ts";
import { AUTO_GAP_MS, autoBlocked, loadAutoSends, markAutoSend } from "./pacing.ts";

// Boas-vindas do teste grátis pelo WhatsApp do suporte (instância amt-suporte), assinadas pelo professor que criou o
// AMT Dojo Manager. Para quem acabou de começar o teste de 14 dias: implantação assistida e orientações de uso.
//
//   1. Boas-vindas e os dois caminhos (implantação assistida grátis ou configurar sozinho) — no dia do cadastro
//   2. O que separar para a implantação — 1 dia depois (só para quem não pediu a implantação nem tem alunos)
//   3. Primeiros passos no painel — 3 dias depois (não sai enquanto a AMT está implantando)
//   4. App do Aluno (ou, sem alunos, a oferta de cadastrar por eles) — 7 dias antes do fim do teste
//   5. Teste acabando, link da assinatura — 3 dias antes do fim do teste
//
// Em horário comercial (seg–sáb, 9h–19h de Brasília), uma mensagem por vez, com 18 h no mínimo entre elas. Cada
// passo tem prazo: passado o prazo ou se não fizer sentido para a academia, fica registrado como pulado. Com o teste
// guardado durante a implantação, os passos 4 e 5 esperam a conclusão (o fim do teste ainda vai mudar).
//
// Para quando a academia assina ou sai do teste, quando o cliente responde SAIR (que também desliga o follow-up
// depois do teste) e quando o follow-up depois do teste já começou. Resposta comum não para: a conversa fica com a
// equipe (assistente virtual pausado) e as orientações seguem.
//
// Mesmas tabelas do follow-up depois do teste (followup.ts), com system = 'dojo_onboarding': trial_followups (cada
// passo: sent, failed ou skipped) e trial_followup_state (parada por academia). Liga/desliga em app_settings
// 'trial_onboarding' (/admin › WhatsApp › Follow-up do teste › Boas-vindas). O pg_cron de hora em hora
// (support-inbox?cron=followup) roda as duas sequências.
//
// Os textos citam telas do Dojo Manager (Implantação assistida, Tutorial guiado, Assistente virtual, QR do App,
// Assinatura AMT): ao mudar o nome ou o endereço de uma delas, atualize aqui.

export const ONBOARDING_SETTINGS_KEY = "trial_onboarding";
export const ONBOARDING_SYSTEM = "dojo_onboarding";

/** Quem assina as mensagens. */
export const FOUNDER = { fullName: "André Teixeira", firstName: "André" };

const APP = "https://amtdojomanager.com.br/dojo/app";
const LINKS = {
  implantacao: `${APP}/implantacao`,
  tutorial: `${APP}/tutorial`,
  qr: `${APP}/student-app-qr`,
  assinatura: `${APP}/subscription`,
};

/** Espera depois do cadastro antes da primeira mensagem (o dono ainda está entrando no painel). */
const FIRST_DELAY_MS = 15 * 60_000;
/** Intervalo mínimo entre duas mensagens: uma a cada 2 dias, somando as outras sequências (pacing.ts). */
const MIN_GAP_MS = AUTO_GAP_MS;
/**
 * Cadastro mais antigo que isto (dias) não começa a sequência: não incomodar contas antigas. Folga para quem recebeu
 * uma mensagem de lead pouco antes de criar a conta (as boas-vindas esperam os 2 dias).
 */
const START_WINDOW_DAYS = 4;
/** Academia com pelo menos isto de alunos já se virou sozinha: não recebe o passo da implantação. */
const FEW_STUDENTS = 5;
const BOT_PAUSE_DAYS = 10;
const MAX_SENDS_PER_RUN = 15;

export const ONBOARDING_STEPS = [
  { step: 1, label: "Boas-vindas e implantação", when: "No dia do cadastro (ou no seguinte, se já conversamos no dia)" },
  { step: 2, label: "O que separar para a implantação", when: "2 dias depois" },
  { step: 3, label: "Primeiros passos no painel", when: "4 dias depois" },
  { step: 4, label: "App do Aluno", when: "7 dias antes do fim do teste" },
  { step: 5, label: "Teste acabando", when: "3 dias antes do fim do teste" },
] as const;

/* ------------------------------ Planejamento ------------------------------ */

export type Implementation = { status: string; hold: boolean } | null;
export type OnboardingRecord = { step: number; status: string; sent_at: string };

export type OnboardingInput = {
  now: Date;
  /** Início do teste (criação da assinatura). */
  signupAt: string;
  trialEndsAt: string | null;
  /** dojo_subscriptions.status */
  status: string;
  implementation: Implementation;
  students: number;
  records: OnboardingRecord[];
  stopReason: string | null;
  /** O follow-up depois do teste já mandou mensagem: as boas-vindas acabaram. */
  postTrialStarted: boolean;
};

export type Variant = "default" | "received" | "received_hold" | "draft" | "implemented" | "no_students";

export type OnboardingPlan =
  | { kind: "send"; step: number; variant: Variant }
  | { kind: "skip"; step: number; reason: string }
  | { kind: "wait"; step: number; day: string | null }
  | { kind: "done" }
  | { kind: "stopped"; reason: string };

const isPending = (i: Implementation) => !!i && (i.status === "enviada" || i.status === "em_implantacao");

/** O que fazer agora com esta academia (sem enviar nada). */
export function planOnboarding(input: OnboardingInput): OnboardingPlan {
  if (input.status === "active") return { kind: "stopped", reason: "subscribed" };
  if (input.status !== "trialing") return { kind: "stopped", reason: "not_trialing" };
  if (input.stopReason) return { kind: "stopped", reason: input.stopReason };
  if (input.postTrialStarted) return { kind: "stopped", reason: "post_trial" };

  const resolved = new Set(input.records.filter((r) => r.status !== "failed").map((r) => r.step));
  const next = ONBOARDING_STEPS.find((s) => !resolved.has(s.step))?.step;
  if (!next) return { kind: "done" };

  const now = input.now.getTime();
  const today = brDay(input.now);
  const signupDay = brDay(input.signupAt);
  const age = daysBetween(signupDay, today);
  if (resolved.size === 0 && age > START_WINDOW_DAYS) return { kind: "stopped", reason: "too_old" };

  const endsAt = input.trialEndsAt ? new Date(input.trialEndsAt).getTime() : null;
  if (endsAt !== null && now >= endsAt) return { kind: "skip", step: next, reason: "trial_ended" };

  const impl = input.implementation;
  const pending = isPending(impl);
  const lastSent = input.records
    .filter((r) => r.status === "sent")
    .reduce((max, r) => Math.max(max, new Date(r.sent_at).getTime()), 0);
  const gapReady = lastSent ? lastSent + MIN_GAP_MS : 0;

  /** Na vez se o dia chegou e o intervalo passou; senão, espera (com o dia previsto). */
  const when = (dueDay: string, variant: Variant, notBefore = 0): OnboardingPlan => {
    const ready = Math.max(gapReady, notBefore);
    if (today >= dueDay && now >= ready) return { kind: "send", step: next, variant };
    const readyDay = ready ? brDay(new Date(ready)) : dueDay;
    return { kind: "wait", step: next, day: readyDay > dueDay ? readyDay : dueDay };
  };

  switch (next) {
    case 1:
      return when(signupDay, pending ? (impl!.hold ? "received_hold" : "received") : "default", new Date(input.signupAt).getTime() + FIRST_DELAY_MS);
    case 2:
      if (pending || impl?.status === "concluida") return { kind: "skip", step: 2, reason: "implementation" };
      if (input.students >= FEW_STUDENTS) return { kind: "skip", step: 2, reason: "has_students" };
      if (age > 4) return { kind: "skip", step: 2, reason: "expired" };
      return when(addDays(signupDay, 2), impl?.status === "rascunho" ? "draft" : "default");
    case 3:
      if (pending) return { kind: "skip", step: 3, reason: "implementation" };
      if (age > 7) return { kind: "skip", step: 3, reason: "expired" };
      return when(addDays(signupDay, 4), impl?.status === "concluida" ? "implemented" : "default");
    case 4:
    case 5: {
      if (pending && impl!.hold) return { kind: "wait", step: next, day: null };
      if (endsAt === null) return { kind: "skip", step: next, reason: "no_end" };
      const endDay = brDay(new Date(endsAt));
      if (next === 4) {
        if (today >= addDays(endDay, -3)) return { kind: "skip", step: 4, reason: "expired" };
        return when(addDays(endDay, -7), input.students === 0 ? "no_students" : "default");
      }
      return when(addDays(endDay, -3), "default");
    }
    default:
      return { kind: "done" };
  }
}

/* -------------------------------- Mensagens -------------------------------- */

export type MessageCtx = { firstName: string | null; endDay: string | null };

const OUT = "\n\n_Para não receber estas mensagens, responda SAIR._";
const SIGN = `\n\n— ${FOUNDER.firstName}, AMT Dojo Manager`;

export function onboardingMessage(step: number, variant: Variant, ctx: MessageCtx): string {
  const hello = ctx.firstName ? `Olá, ${ctx.firstName}!` : "Olá!";
  const hi = ctx.firstName ? `Oi, ${ctx.firstName}!` : "Oi!";
  const intro = `${hello} Aqui é o ${FOUNDER.fullName}, professor faixa preta e criador do *AMT Dojo Manager*. Que bom ter você aqui! 🥋`;

  if (step === 1 && (variant === "received" || variant === "received_hold")) {
    const hold = variant === "received_hold"
      ? "\n\nSeu teste grátis fica guardado: ele começa a contar quando a implantação terminar."
      : "";
    return `${intro}\n\nRecebemos o seu pedido de *implantação assistida*. A nossa equipe vai conferir os dados e cadastrar academia, planos, turmas, equipe e alunos. Se faltar alguma informação, falamos com você por aqui, e você recebe um aviso quando estiver tudo pronto.${hold}\n\nEnquanto isso, dá para conhecer o painel com o *Tutorial guiado*, que mostra na tela cada botão a clicar:\n${LINKS.tutorial}\n\nQualquer dúvida, é só responder esta mensagem.${OUT}`;
  }
  if (step === 1) {
    // Quem veio pelo Indique e ganhe testa por 30 dias: a mensagem cita a data, não o número de dias.
    const valendo = ctx.endDay ? ` já está valendo, até ${brDate(ctx.endDay)}` : " já está valendo";
    return `${intro}\n\nO seu teste grátis${valendo}. Para começar, você tem dois caminhos:\n\n*1. A AMT cadastra tudo para você, de graça*\nNa *Implantação assistida* você informa os planos, as turmas, a equipe e a lista de alunos, e a nossa equipe coloca tudo no sistema. Se quiser, o teste só começa a contar quando a implantação terminar.\n${LINKS.implantacao}\n\n*2. Você configura por conta própria*\nO *Tutorial guiado* mostra na tela cada botão a clicar.\n${LINKS.tutorial}\n\nQualquer dúvida, é só responder esta mensagem.${OUT}`;
  }

  if (step === 2 && variant === "draft") {
    return `${hi} Vi que você começou a *implantação assistida* e ainda não enviou. Falta pouco! 👊\n\nPode enviar do jeito que estiver: se faltar alguma coisa, a nossa equipe chama você aqui no WhatsApp. Para terminar, abra a implantação e clique em *Enviar para a AMT*:\n${LINKS.implantacao}${SIGN}${OUT}`;
  }
  if (step === 2) {
    return `${hi} Quer que a AMT cadastre a sua academia? Separe o que você já tem, do jeito que estiver:\n\n• *Alunos:* planilha do Excel ou do Google Planilhas (.xlsx ou .csv). Só o nome é obrigatório. Sem planilha, dá para digitar os nomes.\n• *Planos:* valores das mensalidades e como você recebe (Pix, dinheiro, maquininha ou link).\n• *Turmas:* dias, horários e professor de cada uma.\n• *Equipe:* nome e função de quem trabalha com você.\n• *Logo* da academia.\n\nDepois é só preencher e clicar em *Enviar para a AMT*:\n${LINKS.implantacao}\n\nSe faltar alguma coisa, a nossa equipe chama você aqui no WhatsApp.${SIGN}${OUT}`;
  }

  if (step === 3 && variant === "implemented") {
    return `${hi} A sua academia já está no *AMT Dojo Manager*. Três coisas para aproveitar o teste:\n\n1. Confira em *Alunos* e *Turmas* se está tudo certo.\n2. Divulgue o *App do Aluno*: em *QR do App* tem o cartaz para imprimir.\n3. Ficou com dúvida em alguma tela? O *Tutorial guiado* mostra cada clique, e o *Assistente virtual* (no menu do painel) responde na hora.\n\nOu me responda aqui.${SIGN}${OUT}`;
  }
  if (step === 3) {
    return `${hi} Umas orientações para deixar o sistema pronto. Siga nesta ordem, pelo menu do painel:\n\n1. *Minha conta*: dados e logo da academia\n2. *Modalidades e Faixas*\n3. *Planos*: valores das mensalidades\n4. *Turmas*: dias e horários\n5. *Alunos*: cadastro e matrícula\n\nTravou em alguma tela? O *Tutorial guiado* mostra cada clique, e o *Assistente virtual* (logo abaixo dele no menu) responde dúvidas na hora. Ou me responda aqui.\n\nSe preferir, a implantação assistida continua grátis:\n${LINKS.implantacao}${SIGN}${OUT}`;
  }

  if (step === 4 && variant === "no_students") {
    return `${hi} Notei que a academia ainda não tem alunos no *AMT Dojo Manager*. É com eles no sistema que dá para ver o check-in, as mensalidades e o App do Aluno funcionando de verdade.\n\nSe você tem a lista em planilha, a gente cadastra para você, de graça:\n${LINKS.implantacao}\n\nOu cadastre alguns em *Alunos* só para testar.${SIGN}${OUT}`;
  }
  if (step === 4) {
    return `${hi} Já colocou os seus alunos no *App do Aluno*? 📱\n\nPelo app o aluno faz check-in, vê os horários, a carteirinha, as faturas e as graduações. Não precisa baixar nada da loja: ele abre pelo link ou pelo QR Code da academia e entra com o e-mail cadastrado na ficha.\n\nEm *QR do App* você imprime o cartaz para a recepção ou copia o link para mandar no grupo da turma:\n${LINKS.qr}${SIGN}${OUT}`;
  }

  const until = ctx.endDay ? ` vai até ${brDate(ctx.endDay)}` : " está terminando";
  return `${hi} O seu teste grátis do *AMT Dojo Manager*${until}.\n\nPara continuar usando, é só escolher o plano em *Assinatura AMT*. Tudo o que você cadastrou continua lá:\n${LINKS.assinatura}\n\nFicou alguma dúvida ou falta testar alguma coisa? Me responda aqui que eu ajudo.${SIGN}${OUT}`;
}

/* ------------------------------ Configuração ------------------------------ */

export type OnboardingSettings = { enabled: boolean };

export async function onboardingSettings(sb: SupabaseClient): Promise<OnboardingSettings> {
  const { data } = await sb.from("app_settings").select("value").eq("key", ONBOARDING_SETTINGS_KEY).maybeSingle();
  return { enabled: (data?.value as Partial<OnboardingSettings> | null)?.enabled === true };
}

export async function saveOnboardingSettings(sb: SupabaseClient, patch: Partial<OnboardingSettings>): Promise<OnboardingSettings> {
  const next = { ...(await onboardingSettings(sb)), ...patch };
  const { error } = await sb.from("app_settings").upsert({ key: ONBOARDING_SETTINGS_KEY, value: next }, { onConflict: "key" });
  if (error) throw new Error(error.message);
  return next;
}

/* --------------------------------- Dados --------------------------------- */

type Sub = { owner_id: string; status: string; plan_code: string | null; trial_ends_at: string | null; created_at: string };
type State = { owner_id: string; stopped_at: string | null; stop_reason: string | null; chat_id: string | null; phone: string | null };
type Row = OnboardingRecord & { owner_id: string; message: string | null };

type Data = {
  states: Map<string, State>;
  records: Map<string, Row[]>;
  postTrial: Set<string>;
  implementations: Map<string, NonNullable<Implementation>>;
};

async function loadData(sb: SupabaseClient, ids: string[]): Promise<Data> {
  const data: Data = { states: new Map(), records: new Map(), postTrial: new Set(), implementations: new Map() };
  if (!ids.length) return data;
  const [states, rows, impls] = await Promise.all([
    sb.from("trial_followup_state").select("owner_id, stopped_at, stop_reason, chat_id, phone").eq("system", ONBOARDING_SYSTEM).in("owner_id", ids),
    sb.from("trial_followups").select("system, owner_id, step, status, sent_at, message").in("system", [ONBOARDING_SYSTEM, FOLLOWUP_SYSTEM]).in("owner_id", ids).order("sent_at"),
    sb.from("dojo_implementation_requests").select("owner_id, status, trial_after_implementation, updated_at").in("owner_id", ids).neq("status", "cancelada").order("updated_at", { ascending: false }),
  ]);
  for (const s of (states.data ?? []) as State[]) data.states.set(s.owner_id, s);
  for (const r of (rows.data ?? []) as (Row & { system: string })[]) {
    if (r.system === FOLLOWUP_SYSTEM) {
      if (r.status === "sent") data.postTrial.add(r.owner_id);
    } else data.records.set(r.owner_id, [...(data.records.get(r.owner_id) ?? []), r]);
  }
  for (const i of (impls.data ?? []) as { owner_id: string; status: string; trial_after_implementation: boolean }[]) {
    if (!data.implementations.has(i.owner_id)) data.implementations.set(i.owner_id, { status: i.status, hold: i.trial_after_implementation === true });
  }
  return data;
}

async function studentCount(sb: SupabaseClient, ownerId: string): Promise<number> {
  const { count } = await sb.from("dojo_students").select("id", { count: "exact", head: true }).eq("owner_id", ownerId);
  return count ?? 0;
}

function inputFor(sub: Sub, data: Data, students: number, now: Date): OnboardingInput {
  const state = data.states.get(sub.owner_id);
  return {
    now,
    signupAt: sub.created_at,
    trialEndsAt: sub.trial_ends_at,
    status: sub.status,
    implementation: data.implementations.get(sub.owner_id) ?? null,
    students,
    records: data.records.get(sub.owner_id) ?? [],
    stopReason: state?.stopped_at ? state.stop_reason ?? "manual" : null,
    postTrialStarted: data.postTrial.has(sub.owner_id),
  };
}

async function saveState(sb: SupabaseClient, ownerId: string, patch: Partial<State>) {
  const { error } = await sb.from("trial_followup_state").upsert(
    { system: ONBOARDING_SYSTEM, owner_id: ownerId, ...patch, updated_at: new Date().toISOString() },
    { onConflict: "system,owner_id" },
  );
  if (error) throw new Error(error.message);
}

async function saveRecord(sb: SupabaseClient, row: Record<string, unknown>) {
  const { error } = await sb.from("trial_followups").upsert(
    { system: ONBOARDING_SYSTEM, cycle: 1, ...row },
    { onConflict: "system,owner_id,cycle,step" },
  );
  if (error) throw new Error(error.message);
}

/* -------------------------------- Execução -------------------------------- */

/** Uma passada do cron: pula o que não cabe mais e envia o que estiver na vez (uma mensagem por academia). */
export async function runOnboarding(sb: SupabaseClient, deps: FollowupDeps, opts: { ignoreHours?: boolean } = {}) {
  const result = { checked: 0, sent: 0, failed: 0, passed: 0, stopped: 0, skipped: "" };
  if (!(await onboardingSettings(sb)).enabled) return { ...result, skipped: "desligado" };
  if (!opts.ignoreHours && !isBusinessHours()) return { ...result, skipped: "fora do horário comercial" };

  const { data: subsData, error } = await sb.from("dojo_subscriptions").select("owner_id, status, plan_code, trial_ends_at, created_at").eq("status", "trialing");
  if (error) throw new Error(error.message);
  const subs = (subsData ?? []) as Sub[];
  const data = await loadData(sb, subs.map((s) => s.owner_id));
  // Uma mensagem automática a cada 2 dias por celular, contando as outras sequências (pacing.ts).
  const autoSends = await loadAutoSends(sb);

  outer: for (const sub of subs) {
    if (data.states.get(sub.owner_id)?.stopped_at) continue;
    result.checked++;
    const students = await studentCount(sb, sub.owner_id);
    for (let guard = 0; guard < ONBOARDING_STEPS.length + 1; guard++) {
      const now = new Date();
      const plan = planOnboarding(inputFor(sub, data, students, now));
      if (plan.kind === "stopped") {
        await saveState(sb, sub.owner_id, { stopped_at: now.toISOString(), stop_reason: plan.reason });
        result.stopped++;
        break;
      }
      if (plan.kind === "skip") {
        const row = { owner_id: sub.owner_id, step: plan.step, status: "skipped", sent_at: now.toISOString(), message: plan.reason, error: null };
        await saveRecord(sb, row);
        data.records.set(sub.owner_id, [...(data.records.get(sub.owner_id) ?? []), row as Row]);
        result.passed++;
        continue;
      }
      if (plan.kind !== "send") break;
      if (result.sent + result.failed >= MAX_SENDS_PER_RUN) break outer;

      const contact = await contactOf(sb, sub.owner_id, deps);
      if (!contact.phone) {
        await saveState(sb, sub.owner_id, { stopped_at: now.toISOString(), stop_reason: "no_phone" });
        result.stopped++;
        break;
      }
      if (autoBlocked(autoSends, contact.phone)) break;
      const text = onboardingMessage(plan.step, plan.variant, {
        firstName: contact.firstName,
        endDay: sub.trial_ends_at ? brDay(sub.trial_ends_at) : null,
      });
      const row = { owner_id: sub.owner_id, step: plan.step, phone: contact.phone, message: text };
      try {
        const res = await deps.sendText(contact.phone, text);
        const chatId = await deps.recordOutgoing(contact.phone, res, text);
        await saveRecord(sb, { ...row, status: "sent", error: null, chat_id: chatId, sent_at: new Date().toISOString() });
        markAutoSend(autoSends, contact.phone);
        if (chatId) {
          // A conversa é desta academia e quem responde é a equipe (o assistente fica quieto).
          await sb.from("support_wa_chats").update({
            academy_owner_id: sub.owner_id,
            bot_paused_until: new Date(Date.now() + BOT_PAUSE_DAYS * 86_400_000).toISOString(),
          }).eq("id", chatId);
        }
        await saveState(sb, sub.owner_id, { chat_id: chatId ?? data.states.get(sub.owner_id)?.chat_id ?? null, phone: contact.phone });
        result.sent++;
        await new Promise((r) => setTimeout(r, 2500)); // ritmo humano entre envios
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await saveRecord(sb, { ...row, status: "failed", error: message.slice(0, 300), sent_at: new Date().toISOString() });
        result.failed++;
      }
      break;
    }
  }
  return result;
}

/* --------------------------- Resposta do cliente --------------------------- */

/**
 * Mensagem do cliente numa conversa cuja última mensagem automática foi das boas-vindas. SAIR desliga as
 * boas-vindas e o follow-up depois do teste e devolve true (o assistente não entra). Qualquer outra resposta devolve
 * false: a conversa segue com a equipe e as orientações continuam.
 */
export async function onboardingOnInbound(sb: SupabaseClient, chatId: string, text: string | null, deps: FollowupDeps): Promise<boolean> {
  const { data: last } = await sb.from("trial_followups").select("system, owner_id").eq("chat_id", chatId).eq("status", "sent").order("sent_at", { ascending: false }).limit(1).maybeSingle();
  if (!last || last.system !== ONBOARDING_SYSTEM) return false;
  if (!OPT_OUT.test((text ?? "").trim())) return false;
  const ownerId = String(last.owner_id);
  const { data: state } = await sb.from("trial_followup_state").select("stop_reason").eq("system", ONBOARDING_SYSTEM).eq("owner_id", ownerId).maybeSingle();
  if (state?.stop_reason === "optout") return true;
  await saveState(sb, ownerId, { stopped_at: new Date().toISOString(), stop_reason: "optout" });
  try {
    await followupStop(sb, ownerId, "optout");
  } catch (err) {
    console.error("support-inbox: SAIR nas boas-vindas não parou o follow-up", err instanceof Error ? err.message : err);
  }
  const { data: chat } = await sb.from("support_wa_chats").select("remote_jid, phone_normalized").eq("id", chatId).maybeSingle();
  const to = chat?.phone_normalized ?? chat?.remote_jid ?? null;
  if (to) {
    const reply = "Pronto! Não vamos mais mandar mensagens automáticas. Se precisar de algo, é só chamar aqui. 👊";
    try {
      const res = await deps.sendText(to, reply);
      await deps.recordOutgoing(to, res, reply);
    } catch (err) {
      console.error("support-inbox: resposta do SAIR não enviada", err instanceof Error ? err.message : err);
    }
  }
  return true;
}

/* --------------------------------- Painel --------------------------------- */

const REASON_LABEL: Record<string, string> = {
  subscribed: "Assinou",
  not_trialing: "Saiu do teste",
  optout: "Pediu para sair",
  post_trial: "Teste acabou (segue no follow-up)",
  manual: "Parado no /admin",
  no_phone: "Sem WhatsApp",
  too_old: "Cadastro antigo (fora do prazo)",
  team: "Equipe assumiu a conversa",
};

export const SKIP_LABEL: Record<string, string> = {
  implementation: "Pediu a implantação",
  has_students: "Já tem alunos",
  expired: "Passou do prazo",
  trial_ended: "Teste acabou",
  no_end: "Teste sem data de fim",
};

export async function onboardingOverview(sb: SupabaseClient, deps: FollowupDeps) {
  const settings = await onboardingSettings(sb);
  const since = new Date(Date.now() - 45 * 86_400_000).toISOString();
  const [{ data: trialing }, { data: touched }] = await Promise.all([
    sb.from("dojo_subscriptions").select("owner_id, status, plan_code, trial_ends_at, created_at").eq("status", "trialing"),
    sb.from("trial_followup_state").select("owner_id").eq("system", ONBOARDING_SYSTEM).gte("updated_at", since),
  ]);
  const subs = new Map(((trialing ?? []) as Sub[]).map((s) => [s.owner_id, s]));
  const extra = ((touched ?? []) as { owner_id: string }[]).map((t) => t.owner_id).filter((id) => !subs.has(id));
  if (extra.length) {
    const { data } = await sb.from("dojo_subscriptions").select("owner_id, status, plan_code, trial_ends_at, created_at").in("owner_id", extra);
    for (const s of (data ?? []) as Sub[]) subs.set(s.owner_id, s);
  }
  const list = [...subs.values()];
  const data = await loadData(sb, list.map((s) => s.owner_id));
  const now = new Date();
  const items = [];
  for (const sub of list) {
    const [students, contact] = await Promise.all([studentCount(sb, sub.owner_id), contactOf(sb, sub.owner_id, deps)]);
    const plan = planOnboarding(inputFor(sub, data, students, now));
    const state = data.states.get(sub.owner_id);
    const reason = state?.stopped_at ? state.stop_reason ?? "manual" : plan.kind === "stopped" ? plan.reason : null;
    const impl = data.implementations.get(sub.owner_id) ?? null;
    items.push({
      owner_id: sub.owner_id,
      academy: contact.academy,
      first_name: contact.firstName,
      phone: contact.phone,
      plan_code: sub.plan_code,
      status: sub.status,
      signup_at: sub.created_at,
      trial_ends_at: sub.trial_ends_at,
      students,
      implementation: impl ? { status: impl.status, hold: impl.hold } : null,
      chat_id: state?.chat_id ?? null,
      steps: (data.records.get(sub.owner_id) ?? []).map((r) => ({
        step: r.step,
        status: r.status,
        sent_at: r.sent_at,
        note: r.status === "skipped" ? SKIP_LABEL[String(r.message)] ?? String(r.message ?? "") : null,
      })),
      stopped: reason ? { reason, label: REASON_LABEL[reason] ?? reason, at: state?.stopped_at ?? null } : null,
      next: reason ? null
        : plan.kind === "send" ? { step: plan.step, day: brDay(now), waiting: null }
        : plan.kind === "skip" ? { step: plan.step, day: brDay(now), waiting: "Será pulada" }
        : plan.kind === "wait" ? { step: plan.step, day: plan.day, waiting: plan.day ? null : "Espera a implantação" }
        : null,
    });
  }
  items.sort((a, b) => String(b.signup_at).localeCompare(String(a.signup_at)));
  const ctx: MessageCtx = { firstName: "Nome", endDay: addDays(brDay(now), 3) };
  const preview: { step: number; label: string; when: string; variant: string; text: string }[] = [];
  const variants: Record<number, [Variant, string][]> = {
    1: [["default", "Padrão"], ["received_hold", "Já pediu a implantação"]],
    2: [["default", "Padrão"], ["draft", "Começou e não enviou"]],
    3: [["default", "Configurando sozinho"], ["implemented", "Implantação concluída"]],
    4: [["default", "Com alunos"], ["no_students", "Sem alunos"]],
    5: [["default", "Padrão"]],
  };
  for (const s of ONBOARDING_STEPS) {
    for (const [variant, label] of variants[s.step]) {
      preview.push({ step: s.step, label: s.label, when: s.when, variant: label, text: onboardingMessage(s.step, variant, ctx) });
    }
  }
  return {
    settings,
    business_hours: isBusinessHours(),
    founder: FOUNDER.fullName,
    steps: ONBOARDING_STEPS,
    preview,
    items,
  };
}

export async function onboardingStop(sb: SupabaseClient, ownerId: string) {
  await saveState(sb, ownerId, { stopped_at: new Date().toISOString(), stop_reason: "manual" });
}

export async function onboardingResume(sb: SupabaseClient, ownerId: string) {
  const { data } = await sb.from("trial_followup_state").select("stop_reason").eq("system", ONBOARDING_SYSTEM).eq("owner_id", ownerId).maybeSingle();
  if (data?.stop_reason === "optout") throw new Error("O cliente pediu para sair: as mensagens automáticas não voltam.");
  const { error } = await sb.from("trial_followup_state").update({ stopped_at: null, stop_reason: null, updated_at: new Date().toISOString() }).eq("system", ONBOARDING_SYSTEM).eq("owner_id", ownerId);
  if (error) throw new Error(error.message);
}
