import { assert, assertEquals } from "jsr:@std/assert@1";
import { isPartnerWelcome } from "../support-inbox/partners.ts";
import { isSystemText, isTeamMessage } from "../support-inbox/takeover.ts";
import { normalizePhone, welcomeText } from "./welcome.ts";

const partner = { name: "João da Silva", code: "SENSEIJOAO", pix_key: null, commission_rate: "0.25", commission_months: 12 };

Deno.test("as boas-vindas são reconhecidas pela support-inbox como automáticas", () => {
  const text = welcomeText(partner);
  assert(text.includes("https://amtdojomanager.com.br/?indicacao=SENSEIJOAO"));
  assert(text.includes("25%") && text.includes("12 meses"));
  assert(isPartnerWelcome(text), "a 1ª frase precisa bater com PARTNER_WELCOME_RE");
  assert(isSystemText(text), "não conta no ritmo das mensagens");
  assertEquals(isTeamMessage({ from_me: true, source: "whatsapp", body: text }), false, "não pausa o assistente");
});

Deno.test("celular do parceiro com DDI", () => {
  assertEquals(normalizePhone("(82) 99999-0000"), "5582999990000");
  assertEquals(normalizePhone("5582999990000"), "5582999990000");
  assertEquals(normalizePhone("123"), null);
});
