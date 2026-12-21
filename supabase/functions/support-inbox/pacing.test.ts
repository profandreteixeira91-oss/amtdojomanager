// deno test supabase/functions/support-inbox/pacing.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";

import { AUTO_GAP_MS, autoBlocked, autoReadyAt, brDayStart, emptyAutoSends, markAutoSend, markContact, markTakenOver, phoneKey } from "./pacing.ts";
import { isSystemText, isTakenOver, isTeamMessage, TAKEOVER_UNTIL } from "./takeover.ts";
import { isVivaRotaChat, mentionsVivaRota, VIVA_ROTA_TAG, VIVA_ROTA_TAGS_FILTER } from "./viva-rota.ts";
import { AMT_SISTEMAS_TAGS_FILTER, isAmtSistemasChat, isAmtSistemasProspect, isAutoReply, wantsOptOut } from "./amt-sistemas.ts";
import { LEAD_STEPS, planLead } from "./leads.ts";
import { ONBOARDING_STEPS, planOnboarding } from "./onboarding.ts";

const H = 3600_000;

Deno.test("celular com e sem o 9 é o mesmo", () => {
  assertEquals(phoneKey("5582988887777"), phoneKey("55 82 8888-7777"));
  assertEquals(phoneKey("123"), null);
});

Deno.test("uma mensagem automática a cada 2 dias por celular, somando as sequências", () => {
  const sends = emptyAutoSends();
  const t0 = Date.UTC(2026, 11, 15, 15);
  assertEquals(autoBlocked(sends, "5582988887777", t0), false);
  markAutoSend(sends, "5582988887777", t0);
  assert(autoBlocked(sends, "558288887777", t0 + 3 * H), "mesmo celular sem o 9");
  assert(autoBlocked(sends, "5582988887777", t0 + 47 * H));
  assertEquals(autoBlocked(sends, "5582988887777", t0 + 48 * H), false);
  assertEquals(autoReadyAt(sends, "5582988887777"), t0 + AUTO_GAP_MS);
  assertEquals(autoBlocked(sends, "5582911112222", t0 + H), false, "outro celular não espera");
  markAutoSend(sends, "5582988887777", t0 - 10 * H);
  assertEquals(autoReadyAt(sends, "5582988887777"), t0 + AUTO_GAP_MS, "guarda a mais recente");
});

Deno.test("leads: 4 mensagens; a 1ª no dia seguinte ao link, das 9h; as outras, 2 dias depois", () => {
  assertEquals(LEAD_STEPS.length, 4);
  for (const s of LEAD_STEPS.slice(1)) assertEquals(s.gapMin, 48 * 60, s.label);
  const anchor = "2026-12-15T12:00:00Z"; // 9h em Brasília
  const base = { anchorAt: anchor, stopReason: null, converted: null, waitingTeam: false, lastActivityAt: anchor };
  assertEquals(planLead({ ...base, now: new Date("2026-12-15T23:59:00Z"), records: [] }), {
    kind: "wait", step: 1, at: "2026-12-16T12:00:00.000Z", reason: null,
  }, "nunca no mesmo dia do link");
  assertEquals(planLead({ ...base, now: new Date("2026-12-16T12:00:00Z"), records: [] }), { kind: "send", step: 1 });
  // Link às 23h30 de Brasília: o dia seguinte começa em 30 min, mas a mensagem espera as 9h.
  const late = "2026-12-16T02:30:00Z";
  assertEquals(planLead({ ...base, anchorAt: late, lastActivityAt: late, now: new Date("2026-12-16T11:59:00Z"), records: [] }).kind, "wait");
  const records = [{ step: 1, status: "sent", sent_at: "2026-12-16T12:00:00Z" }];
  assertEquals(planLead({ ...base, now: new Date("2026-12-17T20:00:00Z"), records }).kind, "wait");
  assertEquals(planLead({ ...base, now: new Date("2026-12-18T12:00:00Z"), records }), { kind: "send", step: 2 });
  const all = [1, 2, 3, 4].map((step) => ({ step, status: "sent", sent_at: "2026-12-16T12:00:00Z" }));
  assertEquals(planLead({ ...base, now: new Date("2026-12-30T12:00:00Z"), records: all }), { kind: "done" });
});

Deno.test("nunca mais de uma mensagem no mesmo dia: quem já falou com a gente hoje espera o dia seguinte", () => {
  const sends = emptyAutoSends();
  const noon = Date.UTC(2026, 11, 15, 15); // 12h em Brasília
  markContact(sends, "5582988887777", noon - 2 * H); // o assistente respondeu hoje às 10h
  assert(autoBlocked(sends, "5582988887777", noon));
  assertEquals(autoReadyAt(sends, "5582988887777"), brDayStart(noon) + 24 * H);
  assertEquals(autoBlocked(sends, "5582988887777", brDayStart(noon) + 24 * H), false, "no dia seguinte já pode");
  assertEquals(brDayStart(noon), Date.UTC(2026, 11, 15, 3), "meia-noite de Brasília");
  assertEquals(autoBlocked(sends, "5582911112222", noon), false);
});

Deno.test("equipe assumiu: nada automático para o celular, e só mensagem de pessoa conta", () => {
  const sends = emptyAutoSends();
  markTakenOver(sends, "5582988887777");
  assert(autoBlocked(sends, "558288887777", Date.UTC(2027, 5, 1)));
  assert(isTakenOver(TAKEOVER_UNTIL));
  assertEquals(isTakenOver("2026-12-20T00:00:00Z"), false, "pausa curta das sequências não é a equipe");
  assertEquals(isTakenOver(null), false);
  assert(isTeamMessage({ from_me: true, source: "whatsapp", body: "Oi, aqui é o André" }));
  assert(isTeamMessage({ from_me: true, source: null, body: null }), "foto mandada do celular");
  for (const source of ["bot", "followup", "auto", "relay"]) assertEquals(isTeamMessage({ from_me: true, source, body: "x" }), false, source);
  assertEquals(isTeamMessage({ from_me: false, source: "whatsapp", body: "oi" }), false);
  assertEquals(isTeamMessage({ from_me: true, source: "whatsapp", body: "*AMT Dojo Manager*\n\nSeu código de confirmação é *123456*." }), false);
  assertEquals(isTeamMessage({ from_me: true, source: "whatsapp", body: "A implantação da Academia X foi concluída: planos..." }), false);
});

Deno.test("Viva Rota: código de login, avisos e PIX do app não são a equipe; a conversa vai para a caixa própria", () => {
  const code = "*123456* é o seu código do Viva Rota dos Milagres.\n\nUse logo: ele vale por pouco tempo.\n\n_Mensagem automática da AMT Sistemas, desenvolvedora do app._";
  const notice = "Olá, Ana!\nA mensalidade do Viva Rota dos Milagres está em aberto.\n\n_Mensagem automática do Viva Rota dos Milagres (AMT Sistemas)._";
  const pix = "00020101021226870014br.gov.bcb.pix2565qrcode.exemplo.com/pix/v2/abc5204000053039865802BR6304ABCD";
  for (const body of [code, notice, pix]) assertEquals(isTeamMessage({ from_me: true, source: "whatsapp", body }), false, body.slice(0, 30));
  assert(isSystemText(code), "o código de login é serviço, como o do Dojo");
  assertEquals(isSystemText(notice), false, "o aviso de cobrança conta como mensagem nossa do dia");
  assert(isTeamMessage({ from_me: true, source: "whatsapp", body: "Oi! Vi que você quer anunciar no Viva Rota, posso ajudar?" }));
  for (const t of ["Quero anunciar no Viva Rota", "vivarota", "viva-rota dos milagres", "Rota dos Milagres"]) assert(mentionsVivaRota(t), t);
  assertEquals(mentionsVivaRota("Quero testar o Dojo Manager"), false);
  assert(isVivaRotaChat(["Site", VIVA_ROTA_TAG]));
  assertEquals(isVivaRotaChat([]), false);
  assertEquals(VIVA_ROTA_TAGS_FILTER, '{"Viva Rota"}');
});

Deno.test("AMT Sistemas: a mensagem da prospecção não é a equipe e leva a conversa para a caixa própria", () => {
  const first = "Olá, equipe da Padaria Sol! Sou o André, da AMT Sistemas.\n\nSe não quiser receber contato da AMT Sistemas, é só responder SAIR.";
  const old = "Oi! Vi a Oficina Norte no mapa.\n\nSe não quiser receber nosso contato, é só responder SAIR.";
  const followup = "Passando para retomar a ideia do site.\n\nSe preferir não receber mais mensagens, responda SAIR.";
  for (const body of [first, old, followup]) {
    assert(isAmtSistemasProspect(body), body.slice(0, 30));
    assertEquals(isTeamMessage({ from_me: true, source: "whatsapp", body }), false, body.slice(0, 30));
  }
  assertEquals(isTeamMessage({ from_me: true, source: "prospeccao", body: "qualquer texto" }), false);
  assertEquals(isAmtSistemasProspect("Oi! Quer testar o Dojo Manager?"), false);
  assert(isTeamMessage({ from_me: true, source: "whatsapp", body: "Oi! Sobre o site da padaria, posso te ligar?" }));
  for (const t of ["SAIR", "sair por favor", "Não quero", "nao tenho interesse", " Parar"]) assert(wantsOptOut(t), t);
  assertEquals(wantsOptOut("Quero saber o preço do site"), false);
  assert(isAmtSistemasProspect("Quer ver exemplos?*\n\n_Se não quiser receber nossas mensagens, responda SAIR._"), "texto de dez/2026");
  // Respostas automáticas do WhatsApp Business das empresas (vistas em 03/12/2026) não são resposta de uma pessoa.
  for (const t of ["‎Dona Coxita agradece seu contato. Como podemos ajudar?", "Boa noite, estamos fechados! Funcionamento das 18 às 00 horas",
    "Seja bem-vindo ao Mahr Gastronomia!", "Já nos segue no Instagram? Seguimos de volta"]) assert(isAutoReply(t, 3600), t);
  assert(isAutoReply("Quanto custa?", 20), "chegou 20 s depois: automática");
  assertEquals(isAutoReply("Oi, quanto custa um site?", 3600), false);
  assertEquals(isAutoReply("Tenho interesse, me liga amanhã", null), false);
  assert(isAmtSistemasChat(["AMT Sistemas"]));
  assertEquals(AMT_SISTEMAS_TAGS_FILTER, '{"AMT Sistemas"}');
});

Deno.test("boas-vindas: o passo 2 espera 2 dias depois da 1ª mensagem", () => {
  assertEquals(ONBOARDING_STEPS[1].when, "2 dias depois");
  const base = {
    signupAt: "2026-12-15T13:00:00Z", trialEndsAt: "2026-12-29T13:00:00Z", status: "trialing", implementation: null,
    students: 0, stopReason: null, postTrialStarted: false,
  };
  const records = [{ step: 1, status: "sent", sent_at: "2026-12-15T13:20:00Z" }];
  assertEquals(planOnboarding({ ...base, records, now: new Date("2026-12-16T15:00:00Z") }).kind, "wait");
  assertEquals(planOnboarding({ ...base, records, now: new Date("2026-12-17T13:00:00Z") }).kind, "wait", "ainda não fez 48 h");
  assertEquals(planOnboarding({ ...base, records, now: new Date("2026-12-17T13:21:00Z") }), { kind: "send", step: 2, variant: "default" });
});
