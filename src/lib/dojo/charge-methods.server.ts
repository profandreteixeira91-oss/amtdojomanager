// Regra de formas de pagamento por tipo de cobrança, lida no servidor (Financeiro › Formas de pagamento).
// Recebe o cliente que já tem acesso ao dono: o do próprio dono, ou o admin depois de conferir a fatura/aluno.
import { normalizeChargeMethods, type ChargeMethodsConfig } from "./charge-methods";

type Db = { from: (t: string) => any };

export async function loadChargeMethods(db: Db, ownerId: string): Promise<ChargeMethodsConfig & { saved: boolean }> {
  const [{ data: settings }, { data: plans }] = await Promise.all([
    db.from("dojo_payment_settings").select("extras").eq("owner_id", ownerId).maybeSingle(),
    db.from("dojo_plans").select("payment_methods, active").eq("owner_id", ownerId),
  ]);
  return normalizeChargeMethods((settings as any)?.extras?.charge_methods, (plans as any[]) ?? []);
}
