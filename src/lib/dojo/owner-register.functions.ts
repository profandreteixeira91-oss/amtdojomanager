import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { signupOriginSchema } from "@/lib/dojo/funnel";
import { referralCodeSchema } from "@/lib/dojo/referral";

/**
 * Registra o usuário autenticado como DONO de dojo em `dojo_users`.
 *
 * Invariantes:
 * - só grava se a conta não for de aluno (`student_accounts`) nem de colaborador
 *   (`dojo_staff_accounts` / `dojo_team_members` de outro dono);
 * - dono novo precisa já ter assinatura (criada no cadastro com código do WhatsApp);
 *   sem ela devolve `signup_required` e o login manda a pessoa para o cadastro;
 * - idempotente (upsert por auth_user_id + owner_id);
 * - roda no servidor — o cliente admin nunca é carregado no navegador.
 */
export const registerDojoOwner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) =>
    z
      .object({ name: z.string().trim().max(200).optional(), origin: signupOriginSchema, referralCode: referralCodeSchema })
      .parse(data ?? {}),
  )
  .handler(async ({ context, data }) => {
    const userId = context.userId;
    const email = (context.claims?.email as string | undefined) ?? null;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const [studentRes, staffRes, teamRes] = await Promise.all([
      supabaseAdmin.from("student_accounts").select("id").eq("auth_user_id", userId).limit(1),
      supabaseAdmin.from("dojo_staff_accounts").select("id").eq("auth_user_id", userId).limit(1),
      email
        ? supabaseAdmin.from("dojo_team_members").select("id").eq("email", email).limit(1)
        : Promise.resolve({ data: [] as { id: string }[] }),
    ]);

    if ((studentRes.data ?? []).length > 0) return { registered: false, reason: "student" as const };
    if ((staffRes.data ?? []).length > 0) return { registered: false, reason: "staff" as const };
    if (((teamRes as { data: unknown[] | null }).data ?? []).length > 0) {
      return { registered: false, reason: "staff" as const };
    }

    const { data: existing } = await supabaseAdmin
      .from("dojo_users")
      .select("id")
      .eq("auth_user_id", userId)
      .eq("owner_id", userId)
      .limit(1);

    // Dono novo só pelo cadastro com código no WhatsApp (verifyDojoSignupCode), que cria a assinatura de teste.
    // Conta criada direto na API de login (ou cliente da loja) não vira dono sozinha: 21/12/2026 um script fez
    // isso e usou o painel sem teste nem verificação.
    if ((existing ?? []).length === 0) {
      const { data: sub } = await supabaseAdmin
        .from("dojo_subscriptions")
        .select("owner_id")
        .eq("owner_id", userId)
        .limit(1);
      if ((sub ?? []).length === 0) return { registered: false, reason: "signup_required" as const };
    }

    const { error } = await supabaseAdmin.from("dojo_users").upsert(
      {
        auth_user_id: userId,
        owner_id: userId,
        role: "owner",
        email,
        name: data.name ?? (context.claims?.["full_name"] as string | undefined) ?? null,
        status: "active",
      },
      { onConflict: "auth_user_id, owner_id" },
    );
    if (error) throw new Error(`Não foi possível registrar a conta: ${error.message}`);

    // Conta que acabou de virar dono (ex.: cliente da loja): grava de onde veio, para o funil no Control Center.
    // Donos que já existiam não ganham origem nova a cada login; quem veio pelo cadastro com código já tem a sua.
    if ((existing ?? []).length === 0) {
      const origin = data.origin ?? null;
      const { error: originErr } = await supabaseAdmin.from("dojo_signup_attribution").upsert(
        {
          owner_id: userId,
          utm_source: origin?.utm_source ?? null,
          utm_medium: origin?.utm_medium ?? null,
          utm_campaign: origin?.utm_campaign ?? null,
          referrer_host: origin?.referrer_host ?? null,
          landing_path: origin?.landing_path ?? null,
          first_seen_at: origin?.first_seen_at ?? null,
        },
        { onConflict: "owner_id", ignoreDuplicates: true },
      );
      if (originErr) console.error("[dojo-owner] origem do cadastro não gravada:", originErr.message);
      if (data.referralCode) {
        const { attachReferral } = await import("@/lib/dojo/referral.server");
        await attachReferral(supabaseAdmin, userId, data.referralCode);
      }
    }

    return { registered: true as const };
  });
