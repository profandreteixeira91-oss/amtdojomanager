import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Parceiros AMT (fase 1, 31/12/2026): pedido para ser parceiro, pela página pública /dojo/parceiros. Fica "pendente"
// em dojo_amt_partners até a AMT aprovar no Control Center (Edge Function `amt-partners`), onde nasce o código. Público e
// sem login: campos curtos, um campo-armadilha para robôs e um teto de pedidos por hora; o mesmo WhatsApp não gera
// pedido repetido (a resposta é a mesma, para não revelar quem já é parceiro).

export const AMT_PARTNER_PROFILES = [
  ["professor", "Professor ou faixa-preta"],
  ["contador", "Contador de academias"],
  ["federacao", "Federação, liga ou evento"],
  ["loja", "Loja de artigos de luta"],
  ["influenciador", "Criador de conteúdo"],
  ["outro", "Outro"],
] as const;

const UFS = new Set(
  "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" "),
);
const MAX_PENDING_PER_HOUR = 30;

const text = (max: number) =>
  z
    .string()
    .max(max * 2)
    .transform((v) => v.trim().replace(/\s+/g, " ").slice(0, max));

export const amtPartnerApplicationSchema = z.object({
  name: text(120).refine((v) => v.length >= 2, "Informe seu nome."),
  whatsapp: z
    .string()
    .max(30)
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => /^[0-9]{10,13}$/.test(v), "WhatsApp com DDD."),
  email: text(160)
    .transform((v) => v.toLowerCase())
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "E-mail inválido.")
    .optional()
    .default(""),
  city: text(80).optional().default(""),
  state: z
    .string()
    .max(2)
    .transform((v) => v.trim().toUpperCase())
    .refine((v) => !v || UFS.has(v), "UF inválida.")
    .optional()
    .default(""),
  profile: z.enum(AMT_PARTNER_PROFILES.map(([v]) => v) as [string, ...string[]]),
  pitch: text(1000).optional().default(""),
  website: z.string().max(200).optional().default(""), // armadilha: pessoa não vê nem preenche
});

export const applyAmtPartner = createServerFn({ method: "POST" })
  .validator((i: unknown) => amtPartnerApplicationSchema.parse(i))
  .handler(async ({ data }) => {
    if (data.website) return { ok: true };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin;
    const { data: existing } = await admin
      .from("dojo_amt_partners")
      .select("id")
      .eq("whatsapp", data.whatsapp)
      .neq("status", "recusado")
      .limit(1);
    if (existing?.length) return { ok: true };
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count } = await admin
      .from("dojo_amt_partners")
      .select("id", { count: "exact", head: true })
      .eq("source", "site")
      .gte("created_at", since);
    if ((count ?? 0) >= MAX_PENDING_PER_HOUR) {
      throw new Error("Recebemos muitos pedidos agora. Tente de novo em alguns minutos.");
    }
    const { error } = await admin.from("dojo_amt_partners").insert({
      name: data.name,
      whatsapp: data.whatsapp,
      email: data.email || null,
      city: data.city || null,
      state: data.state || null,
      profile: data.profile,
      pitch: data.pitch || null,
      status: "pendente",
      source: "site",
    });
    if (error) {
      console.error("[parceiros] pedido não gravado:", error.message);
      throw new Error("Não foi possível enviar agora. Tente de novo em alguns minutos.");
    }
    return { ok: true };
  });
