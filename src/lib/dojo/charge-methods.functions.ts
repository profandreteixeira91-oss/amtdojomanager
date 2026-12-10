// Financeiro › Formas de pagamento: quais formas cada tipo de cobrança aceita.
// Persistência: dojo_payment_settings.extras.charge_methods = { kinds: { tuition: ["pix", ...], ... } }.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CHARGE_KINDS } from "./charge-methods";
import { loadChargeMethods } from "./charge-methods.server";

const methodEnum = z.enum(["cash", "pix", "card_machine", "payment_link"]);
const kindsSchema = z.object({
  tuition: z.array(methodEnum),
  enrollment_fee: z.array(methodEnum),
  graduation_fee: z.array(methodEnum),
  sale: z.array(methodEnum),
  other: z.array(methodEnum),
});

export const getChargeMethodsConfig = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => loadChargeMethods(context.supabase, context.userId));

export const saveChargeMethodsConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => {
    const parsed = kindsSchema.parse(i);
    for (const { kind, label } of CHARGE_KINDS) {
      if (parsed[kind].length === 0) throw new Error(`Deixe ao menos uma forma de pagamento ligada em “${label}”.`);
      parsed[kind] = [...new Set(parsed[kind])];
    }
    return parsed;
  })
  .handler(async ({ data, context }) => {
    const { data: row } = await context.supabase
      .from("dojo_payment_settings")
      .select("extras")
      .eq("owner_id", context.userId)
      .maybeSingle();
    const extras = { ...(((row as any)?.extras as Record<string, unknown>) ?? {}), charge_methods: { kinds: data } };
    const { error } = row
      ? await context.supabase.from("dojo_payment_settings").update({ extras } as never).eq("owner_id", context.userId)
      : await context.supabase.from("dojo_payment_settings").insert({ owner_id: context.userId, extras } as never);
    if (error) throw new Error(error.message);
    return loadChargeMethods(context.supabase, context.userId);
  });
