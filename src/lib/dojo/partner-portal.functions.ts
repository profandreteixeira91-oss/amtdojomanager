import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/**
 * Área do parceiro (Parceiros AMT, fase 2, 31/12/2026, decisões do dono): entrada com código de 6 números pelo
 * WhatsApp do suporte e sessão própria (cookie httpOnly, sem conta no Auth). Regras da sessão em
 * partner-portal/session.server.ts; dados em partner-portal/data.server.ts (comissão só de amt-partners/commission.ts).
 *
 * O código só sai para o número de um parceiro ativo ou pausado, mas a resposta é a mesma para qualquer número, para a
 * página não revelar quem é parceiro. Os códigos ficam em `dojo_amt_partner_login_codes` como HMAC, nunca o código.
 */

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const RESEND_INTERVAL_MS = 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MAX_PER_PHONE_HOUR = 5;
const MAX_PER_IP_HOUR = 15;

async function hashCode(id: string, code: string): Promise<string> {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!secret) throw new Error("Servidor sem chave para proteger os códigos.");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`amt-parceiro:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}:${code}`));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function randomCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(n).padStart(6, "0");
}

/** Passo 1: manda o código para o WhatsApp do parceiro. */
export const requestPartnerLoginCode = createServerFn({ method: "POST" })
  .validator((i: unknown) =>
    z.object({ phone: z.string().trim().min(10, "Informe o WhatsApp com DDD.").max(20) }).parse(i),
  )
  .handler(async ({ data }) => {
    const { normalizePartnerPhone, samePartnerPhone, maskPartnerPhone } =
      await import("@/lib/dojo/partner-portal/shared");
    const { partnerAdmin, clientIp, PARTNER_LOGIN_STATUSES } =
      await import("@/lib/dojo/partner-portal/session.server");
    const phone = normalizePartnerPhone(data.phone);
    if (!phone) throw new Error("Informe o WhatsApp com DDD, ex.: (11) 91234-5678.");

    const db = await partnerAdmin();
    const ip = clientIp();
    const hourAgo = new Date(Date.now() - HOUR_MS).toISOString();
    const { data: last } = await db
      .from("dojo_amt_partner_login_codes")
      .select("created_at")
      .eq("phone", phone)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (last && Date.now() - new Date(last.created_at).getTime() < RESEND_INTERVAL_MS) {
      throw new Error("Aguarde 1 minuto para pedir um novo código.");
    }
    const count = async (col: "phone" | "ip", value: string) => {
      const { count: c } = await db
        .from("dojo_amt_partner_login_codes")
        .select("id", { count: "exact", head: true })
        .eq(col, value)
        .gte("created_at", hourAgo);
      return c ?? 0;
    };
    const [byPhone, byIp] = await Promise.all([
      count("phone", phone),
      ip ? count("ip", ip) : Promise.resolve(0),
    ]);
    if (byPhone >= MAX_PER_PHONE_HOUR || byIp >= MAX_PER_IP_HOUR) {
      throw new Error("Muitos códigos pedidos. Tente novamente em 1 hora.");
    }

    // Parceiro com este celular (gravado só em dígitos, às vezes sem o 55 ou sem o 9 da frente).
    const { data: candidates } = await db
      .from("dojo_amt_partners")
      .select("id, whatsapp, status")
      .in("status", [...PARTNER_LOGIN_STATUSES])
      .like("whatsapp", `%${phone.slice(-8)}`);
    const partner = (candidates ?? []).find((p) =>
      samePartnerPhone(normalizePartnerPhone(p.whatsapp), phone),
    );

    const id = crypto.randomUUID();
    const code = randomCode();
    const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();
    const { error: insErr } = await db.from("dojo_amt_partner_login_codes").insert({
      id,
      affiliate_id: partner?.id ?? null,
      phone,
      code_hash: await hashCode(id, partner ? code : randomCode() + "x"),
      expires_at: expiresAt,
      ip,
    });
    if (insErr) throw new Error("Não foi possível gerar o código agora. Tente novamente.");

    if (partner) {
      const to = normalizePartnerPhone(partner.whatsapp) ?? phone;
      const instance = (
        process.env.AUTH_WHATSAPP_INSTANCE ||
        process.env.SUPPORT_WHATSAPP_INSTANCE ||
        ""
      ).trim();
      try {
        if (!instance) throw new Error("Instância de WhatsApp não configurada.");
        const { evolutionSendText } = await import("@/lib/whatsapp/evolution.server");
        // "Seu código de confirmação" é o texto que a support-inbox reconhece como automático (takeover.ts): não pausa
        // o assistente nem conta como equipe.
        await evolutionSendText(
          instance,
          to,
          `*Parceiros AMT*\n\nSeu código de confirmação é *${code}*.\n\nEle vale por 10 minutos. Não compartilhe este código com ninguém.`,
        );
      } catch (err) {
        await db.from("dojo_amt_partner_login_codes").delete().eq("id", id);
        console.error("[parceiro] falha ao enviar código:", String((err as Error)?.message ?? err));
        throw new Error(
          "Não foi possível enviar o código pelo WhatsApp agora. Tente novamente em instantes.",
        );
      }
    }

    return { codeId: id, phoneMasked: maskPartnerPhone(phone), expiresAt };
  });

/** Passo 2: confere o código e abre a sessão. */
export const verifyPartnerLoginCode = createServerFn({ method: "POST" })
  .validator((i: unknown) =>
    z
      .object({
        codeId: z.guid(),
        code: z
          .string()
          .trim()
          .regex(/^\d{6}$/, "O código tem 6 números."),
      })
      .parse(i),
  )
  .handler(async ({ data }) => {
    const { partnerAdmin, openPartnerSession, PARTNER_LOGIN_STATUSES } =
      await import("@/lib/dojo/partner-portal/session.server");
    const db = await partnerAdmin();
    const { data: row } = await db
      .from("dojo_amt_partner_login_codes")
      .select("id, affiliate_id, code_hash, attempts, expires_at, used_at")
      .eq("id", data.codeId)
      .maybeSingle();
    if (!row || row.used_at) throw new Error("Código inválido. Peça um novo.");
    if (new Date(row.expires_at).getTime() < Date.now())
      throw new Error("O código venceu. Peça um novo.");
    if (row.attempts >= MAX_ATTEMPTS) throw new Error("Muitas tentativas. Peça um novo código.");
    if (!row.affiliate_id || !sameHex(await hashCode(row.id, data.code), row.code_hash)) {
      await db
        .from("dojo_amt_partner_login_codes")
        .update({ attempts: row.attempts + 1 })
        .eq("id", row.id);
      const left = MAX_ATTEMPTS - row.attempts - 1;
      throw new Error(
        left > 0
          ? `Código incorreto. Restam ${left} tentativas.`
          : "Muitas tentativas. Peça um novo código.",
      );
    }
    const { data: claimed } = await db
      .from("dojo_amt_partner_login_codes")
      .update({ used_at: new Date().toISOString() })
      .eq("id", row.id)
      .is("used_at", null)
      .select("id")
      .maybeSingle();
    if (!claimed) throw new Error("Código inválido. Peça um novo.");
    const { data: partner } = await db
      .from("dojo_amt_partners")
      .select("id, status")
      .eq("id", row.affiliate_id)
      .maybeSingle();
    if (!partner || !(PARTNER_LOGIN_STATUSES as readonly string[]).includes(partner.status)) {
      throw new Error("Seu acesso de parceiro não está ativo. Fale com a equipe AMT.");
    }
    await openPartnerSession(partner.id);
    return { ok: true };
  });

export const logoutPartner = createServerFn({ method: "POST" }).handler(async () => {
  const { closePartnerSession } = await import("@/lib/dojo/partner-portal/session.server");
  await closePartnerSession();
  return { ok: true };
});

/** Tudo da área (resumo, indicações, extrato, repasses), ou null sem sessão. */
export const getPartnerPortal = createServerFn({ method: "GET" }).handler(async () => {
  const { currentPartner } = await import("@/lib/dojo/partner-portal/session.server");
  const partner = await currentPartner();
  if (!partner) return null;
  const { loadPortal } = await import("@/lib/dojo/partner-portal/data.server");
  return loadPortal(partner);
});

const optionalText = (max: number) =>
  z
    .string()
    .max(max * 2)
    .transform((v) => v.trim().replace(/\s+/g, " ").slice(0, max));

export const partnerProfileSchema = z.object({
  email: optionalText(160)
    .transform((v) => v.toLowerCase())
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "E-mail inválido."),
  city: optionalText(80),
  state: z
    .string()
    .max(2)
    .transform((v) => v.trim().toUpperCase())
    .refine((v) => !v || /^[A-Z]{2}$/.test(v), "UF inválida."),
  pix_key: optionalText(140),
  document: optionalText(20)
    .transform((v) => v.replace(/[^\d./-]/g, ""))
    .refine((v) => {
      const d = v.replace(/\D/g, "");
      return !v || d.length === 11 || d.length === 14;
    }, "CPF ou CNPJ inválido."),
});

/** O parceiro atualiza os próprios dados de contato e de repasse (nome, WhatsApp e comissão só a AMT muda). */
export const updatePartnerProfile = createServerFn({ method: "POST" })
  .validator((i: unknown) => partnerProfileSchema.parse(i))
  .handler(async ({ data }) => {
    const { requirePartner, partnerAdmin } =
      await import("@/lib/dojo/partner-portal/session.server");
    const partner = await requirePartner();
    const db = await partnerAdmin();
    const { error } = await db
      .from("dojo_amt_partners")
      .update({
        email: data.email || null,
        city: data.city || null,
        state: data.state || null,
        pix_key: data.pix_key || null,
        document: data.document || null,
      })
      .eq("id", partner.id);
    if (error) throw new Error("Não foi possível salvar agora. Tente novamente.");
    return { ok: true };
  });

/** Material que a AMT subiu (arquivos por link assinado de 1 hora). */
export const listPartnerMaterials = createServerFn({ method: "GET" }).handler(async () => {
  const { requirePartner } = await import("@/lib/dojo/partner-portal/session.server");
  await requirePartner();
  const { loadMaterials } = await import("@/lib/dojo/partner-portal/data.server");
  return loadMaterials();
});
