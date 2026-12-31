import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  normalizeReferralCode,
  REFERRAL_TRIAL_DAYS,
  referralLink,
  referralShareText,
} from "@/lib/dojo/referral";

export type ReferralRow = {
  id: string;
  academy: string;
  created_at: string;
  status: "em_teste" | "teste_encerrado" | "pago" | "cancelado";
  trial_ends_at: string | null;
  paid_at: string | null;
};

export type ReferralCredit = {
  id: string;
  months: number;
  status: "disponivel" | "usado" | "cancelado";
  created_at: string;
  used_for_due_date: string | null;
};

/** Tela Indique e ganhe: o link do dono, quem ele indicou e os meses grátis. Só o próprio dono. */
export const getMyReferrals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ownerId = context.userId;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as any;
    const { data: dono } = await admin
      .from("dojo_users")
      .select("id")
      .eq("auth_user_id", ownerId)
      .eq("owner_id", ownerId)
      .eq("role", "owner")
      .limit(1);
    if (!dono?.length) throw new Error("Só o dono da academia participa do Indique e ganhe.");

    const { ensureReferralCode } = await import("@/lib/dojo/referral.server");
    const code = await ensureReferralCode(admin, ownerId);

    const [refsRes, creditsRes, profileRes, subRes] = await Promise.all([
      admin
        .from("dojo_referrals")
        .select("id, referred_owner_id, status, created_at, paid_at")
        .eq("referrer_owner_id", ownerId)
        .order("created_at", { ascending: false }),
      admin
        .from("dojo_subscription_credits")
        .select("id, months, status, created_at, used_for_due_date")
        .eq("owner_id", ownerId)
        .order("created_at", { ascending: true }),
      admin
        .from("dojo_academy_profile")
        .select("trade_name, legal_name")
        .eq("owner_id", ownerId)
        .maybeSingle(),
      admin
        .from("dojo_subscriptions")
        .select("subscription_type, status, next_due_date")
        .eq("owner_id", ownerId)
        .maybeSingle(),
    ]);
    if (refsRes.error) throw new Error(refsRes.error.message);
    if (creditsRes.error) throw new Error(creditsRes.error.message);

    const refs = (refsRes.data ?? []) as Array<{
      id: string;
      referred_owner_id: string;
      status: string;
      created_at: string;
      paid_at: string | null;
    }>;
    const ids = refs.map((r) => r.referred_owner_id);
    const [perfis, subs] = ids.length
      ? await Promise.all([
          admin
            .from("dojo_academy_profile")
            .select("owner_id, trade_name, legal_name")
            .in("owner_id", ids),
          admin
            .from("dojo_subscriptions")
            .select("owner_id, status, trial_ends_at")
            .in("owner_id", ids),
        ])
      : [{ data: [] }, { data: [] }];
    const nome = new Map<string, string>(
      (perfis.data ?? []).map((p: any) => [p.owner_id, p.trade_name || p.legal_name || ""]),
    );
    const assinatura = new Map<string, any>((subs.data ?? []).map((s: any) => [s.owner_id, s]));
    const agora = Date.now();

    const referrals: ReferralRow[] = refs.map((r) => {
      const s = assinatura.get(r.referred_owner_id);
      const trialEnds = s?.trial_ends_at ?? null;
      const status: ReferralRow["status"] =
        r.status === "pago"
          ? "pago"
          : r.status === "cancelado"
            ? "cancelado"
            : trialEnds && new Date(trialEnds).getTime() > agora
              ? "em_teste"
              : "teste_encerrado";
      return {
        id: r.id,
        academy: nome.get(r.referred_owner_id) || "Academia (cadastro em andamento)",
        created_at: r.created_at,
        status,
        trial_ends_at: trialEnds,
        paid_at: r.paid_at,
      };
    });

    const profile = profileRes.data as {
      trade_name?: string | null;
      legal_name?: string | null;
    } | null;
    const academy = profile?.trade_name || profile?.legal_name || null;
    const sub = subRes.data as {
      subscription_type?: string | null;
      status?: string | null;
      next_due_date?: string | null;
    } | null;

    return {
      code,
      link: referralLink(code),
      shareText: referralShareText(code, academy),
      trialDays: REFERRAL_TRIAL_DAYS,
      referrals,
      credits: (creditsRes.data ?? []) as ReferralCredit[],
      // Mês grátis automático só no PIX (a cobrança do ciclo não é gerada); no cartão, a AMT aplica.
      billing: {
        type: (sub?.subscription_type ?? null) as "pix" | "card" | null,
        status: sub?.status ?? null,
        nextDueDate: sub?.next_due_date ?? null,
      },
    };
  });

/** Página de cadastro: de quem é o código (só o nome da academia), para mostrar "indicação de …". Público. */
export const getReferralInvite = createServerFn({ method: "GET" })
  .validator((i: unknown) => z.object({ code: z.string().max(40) }).parse(i))
  .handler(async ({ data }) => {
    const code = normalizeReferralCode(data.code);
    if (!code) return null;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as any;
    const { data: row } = await admin
      .from("dojo_referral_codes")
      .select("owner_id")
      .eq("code", code)
      .maybeSingle();
    if (!row?.owner_id) {
      // Parceiros AMT: o mesmo link com o código de um parceiro ativo (mostra o nome que ele usa no programa).
      const { data: affiliate } = await admin
        .from("dojo_amt_partners")
        .select("name")
        .eq("code", code)
        .eq("status", "ativo")
        .maybeSingle();
      return affiliate?.name
        ? { code, academy: String(affiliate.name), trialDays: REFERRAL_TRIAL_DAYS }
        : null;
    }
    const { data: profile } = await admin
      .from("dojo_academy_profile")
      .select("trade_name, legal_name")
      .eq("owner_id", row.owner_id)
      .maybeSingle();
    return {
      code,
      academy: (profile?.trade_name || profile?.legal_name || null) as string | null,
      trialDays: REFERRAL_TRIAL_DAYS,
    };
  });
