// deno test supabase/functions/support-inbox/pacing.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";

import { AUTO_GAP_MS, autoBlocked, autoReadyAt, markAutoSend, phoneKey } from "./pacing.ts";
import { LEAD_STEPS, planLead } from "./leads.ts";
import { ONBOARDING_STEPS, planOnboarding } from "./onboarding.ts";

const H = 3600_000;

Deno.test("celular com e sem o 9 é o mesmo", () => {
  assertEquals(phoneKey("5582988887777"), phoneKey("55 82 8888-7777"));
  assertEquals(phoneKey("123"), null);
});

Deno.test("uma mensagem automática a cada 2 dias por celular, somando as sequências", () => {
  const sends = new Map<string, number>();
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

Deno.test("leads: só a 1ª sai 30 min depois do link; as outras, 2 dias depois da última mensagem", () => {
  assertEquals(LEAD_STEPS[0].gapMin, 30);
  for (const s of LEAD_STEPS.slice(1)) assertEquals(s.gapMin, 48 * 60, s.label);
  const anchor = "2026-12-15T12:00:00Z";
  const first = planLead({
    now: new Date("2026-12-15T12:31:00Z"), anchorAt: anchor, records: [], stopReason: null, converted: null,
    waitingTeam: false, lastActivityAt: anchor,
  });
  assertEquals(first, { kind: "send", step: 1 });
  const records = [{ step: 1, status: "sent", sent_at: "2026-12-15T12:31:00Z" }];
  const sameDay = planLead({
    now: new Date("2026-12-15T20:00:00Z"), anchorAt: anchor, records, stopReason: null, converted: null,
    waitingTeam: false, lastActivityAt: anchor,
  });
  assertEquals(sameDay.kind, "wait");
  const later = planLead({
    now: new Date("2026-12-17T12:32:00Z"), anchorAt: anchor, records, stopReason: null, converted: null,
    waitingTeam: false, lastActivityAt: anchor,
  });
  assertEquals(later, { kind: "send", step: 2 });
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
