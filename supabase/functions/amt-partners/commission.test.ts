import { assertEquals } from "jsr:@std/assert@1";
import { addMonths, eligible, periodOf, previousPeriod, statement, type Payment } from "./commission.ts";

const terms = { rate: 0.25, months: 12 };
const ref = [{ owner_id: "a", created_at: "2027-01-02T12:00:00Z" }];
const pay = (id: string, paid_at: string, extra: Partial<Payment> = {}): Payment => ({
  id,
  owner_id: "a",
  kind: "ciclo",
  status: "paga",
  method: "pix",
  amount: 99.9,
  paid_amount: 99.9,
  paid_at,
  ...extra,
});

Deno.test("mês do extrato no horário de Brasília", () => {
  assertEquals(periodOf("2027-02-01T02:00:00Z"), "2027-01");
  assertEquals(periodOf("2027-02-01T03:00:00Z"), "2027-02");
  assertEquals(previousPeriod("2027-01-10T12:00:00Z"), "2026-12");
  assertEquals(addMonths("2027-01-31T10:00:00Z", 1), "2027-02-28T10:00:00.000Z");
});

Deno.test("só pagamento de verdade da assinatura, dentro de 12 meses do 1º", () => {
  const payments = [
    pay("antes", "2027-01-01T12:00:00Z"), // antes da indicação
    pay("p1", "2027-01-20T12:00:00Z"),
    pay("cred", "2027-02-20T12:00:00Z", { method: "credito", paid_amount: 0 }),
    pay("site", "2027-02-21T12:00:00Z", { kind: "site", paid_amount: 49.9 }),
    pay("aberta", "2027-03-20T12:00:00Z", { status: "pendente", paid_at: null, paid_amount: null }),
    pay("avulsa", "2027-03-25T12:00:00Z", { kind: "avulsa", paid_amount: 40 }),
    pay("p12", "2028-01-19T12:00:00Z"),
    pay("p13", "2028-01-20T12:00:00Z"), // fim da janela
  ];
  const ids = eligible(ref, payments, terms).map((l) => l.payment_id);
  assertEquals(ids, ["p1", "avulsa", "p12"]);
  assertEquals(eligible(ref, payments, terms)[0].commission, 24.98);
});

Deno.test("extrato do mês, sem repetir o que já foi repassado, e desconto do estorno", () => {
  const payments = [pay("p1", "2027-01-20T12:00:00Z"), pay("p2", "2027-02-20T12:00:00Z")];
  const jan = statement("2027-01", ref, payments, [], terms);
  assertEquals([jan.total, jan.lines.length], [24.98, 1]);
  const payouts = [{ period: "2027-01", items: jan.lines.map(({ payment_id, owner_id, base, commission }) => ({ payment_id, owner_id, base, commission })) }];
  // o repasse de janeiro não muda o próprio extrato (para mostrar igual ao pago)
  assertEquals(statement("2027-01", ref, payments, payouts, terms).total, 24.98);
  assertEquals(statement("2027-02", ref, payments, payouts, terms).total, 24.98);
  // p1 estornado depois de repassado: fevereiro desconta
  payments[0].status = "estornada";
  const fev = statement("2027-02", ref, payments, payouts, terms);
  assertEquals(fev.total, 0);
  assertEquals(fev.lines.map((l) => [l.payment_id, l.commission, l.reversal]), [["p2", 24.98, false], ["p1", -24.98, true]]);
  // o desconto entra uma vez só
  const payouts2 = [...payouts, { period: "2027-02", items: fev.lines.map(({ payment_id, owner_id, base, commission }) => ({ payment_id, owner_id, base, commission })) }];
  assertEquals(statement("2027-03", ref, payments, payouts2, terms).lines.length, 0);
});

Deno.test("indicação cancelada não gera comissão", () => {
  const payments = [pay("p1", "2027-01-20T12:00:00Z")];
  assertEquals(eligible([{ ...ref[0], status: "cancelado" }], payments, terms).length, 0);
});
