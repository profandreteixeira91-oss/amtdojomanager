// Cron — Processa assinaturas e graduações.
import { createFileRoute } from "@tanstack/react-router";
import { checkInternalHookAuth } from "@/lib/security/hook-auth";

export const Route = createFileRoute("/api/public/hooks/apply-scheduled-graduations")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = checkInternalHookAuth(request);
        if (denied) return denied;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { sendPushToStudent } = await import("@/lib/push/push.server");

        const todayDate = new Date();
        const todayISO = new Intl.DateTimeFormat("en-CA", {
          timeZone: "America/Sao_Paulo",
        }).format(todayDate);

        // ============================================================
        // 1) GRADUAÇÕES AGENDADAS
        // ============================================================
        const { data: pendingGrads } = await (supabaseAdmin as any)
          .from("dojo_graduations")
          .select("id, owner_id, student_id, belt_id, degree, graduation_date, created_at")
          .is("applied_at", null)
          .lte("graduation_date", todayISO)
          .order("graduation_date", { ascending: true })
          .limit(200);

        let gradsApplied = 0;
        if (pendingGrads?.length) {
          const beltIds = [...new Set(pendingGrads.map((g: any) => g.belt_id).filter(Boolean))];
          const { data: belts } = await (supabaseAdmin as any)
            .from("dojo_belts")
            .select("id, name, modality")
            .in("id", beltIds);
          const beltById = new Map((belts ?? []).map((b: any) => [b.id, b]));

          for (const g of pendingGrads) {
            try {
              const { data: claimed } = await (supabaseAdmin as any)
                .from("dojo_graduations")
                .update({ applied_at: new Date().toISOString() })
                .eq("id", g.id)
                .is("applied_at", null)
                .select("id")
                .maybeSingle();
              if (!claimed) continue;

              const { data: student } = await (supabaseAdmin as any)
                .from("dojo_students")
                .select("id, status, current_belt_id, cancelled_at, dojo_belts:current_belt_id(modality)")
                .eq("id", g.student_id)
                .maybeSingle();

              const currentMod = (student as any)?.dojo_belts?.modality ?? null;
              const belt = beltById.get(g.belt_id) as any;
              const newMod = belt?.modality ?? "jiu-jitsu";

              const { data: newer } = await (supabaseAdmin as any)
                .from("dojo_graduations")
                .select("id, graduation_date, dojo_belts:belt_id(modality)")
                .eq("student_id", g.student_id)
                .not("applied_at", "is", null)
                .gt("graduation_date", g.graduation_date);
              const hasNewerSameMod = (newer ?? []).some(
                (n: any) => (n?.dojo_belts?.modality ?? "jiu-jitsu") === newMod,
              );

              if (!hasNewerSameMod && (!student?.current_belt_id || currentMod === null || currentMod === newMod)) {
                const { error: updErr } = await (supabaseAdmin as any)
                  .from("dojo_students")
                  .update({ current_belt_id: g.belt_id, current_degree: g.degree ?? 0 })
                  .eq("id", g.student_id);
                if (updErr) {
                  // Devolve a graduação para a fila: a próxima execução tenta de novo.
                  await (supabaseAdmin as any)
                    .from("dojo_graduations")
                    .update({ applied_at: null })
                    .eq("id", g.id);
                  throw new Error(`atualizar faixa do aluno: ${updErr.message}`);
                }
              }
              gradsApplied++;

              // "Parabéns" só para graduação de verdade: aluno ativo e data que não
              // seja anterior ao registro (histórico lançado depois não é cerimônia).
              const createdDay = g.created_at
                ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(g.created_at))
                : null;
              const backdated = !!createdDay && String(g.graduation_date).slice(0, 10) < createdDay;
              if (student && !student.cancelled_at && student.status === "active" && !backdated) {
                const belt = beltById.get(g.belt_id) as any;
                const degreeTxt = typeof g.degree === "number" && g.degree > 0 ? ` — ${g.degree}º grau` : "";
                await sendPushToStudent(g.student_id, {
                  title: "Parabéns pela graduação! 🥋",
                  body: `Você foi graduado(a): ${belt?.name ?? "Nova faixa"}${degreeTxt}.`,
                  url: "/app/graduations",
                  tag: `graduation-${g.id}`,
                }, "graduation");
              }
            } catch (err: any) {
              console.error("[apply-scheduled-graduations] graduação", g.id, err?.message ?? err);
            }
          }
        }

        // ============================================================
        // 2) RENOVAÇÃO: CONTAS DO MERCADO PAGO PASSAM PARA A AMT PAGAMENTOS
        // ============================================================
        // Desde 28/12/2026 a assinatura é só por Pix Automático ou cartão, no núcleo da AMT Pagamentos: o PIX avulso
        // do Mercado Pago não é mais gerado. Uma semana antes da renovação, a conta antiga (PIX avulso ou cartão sem
        // recorrência no MP) ganha a assinatura no núcleo, com o primeiro vencimento na renovação, e o aviso no topo do
        // painel ("Renove pelo novo pagamento"). O mês grátis do Indique e ganhe ainda pula o ciclo do PIX antigo.
        const { AMTPAG_MIGRATION_DAYS, AMTPAG_GRACE_DAYS } = await import("@/lib/dojo/subscription-amtpag");
        const ahead = new Date(`${todayISO}T12:00:00-03:00`);
        ahead.setDate(ahead.getDate() + AMTPAG_MIGRATION_DAYS);
        const aheadISO = ahead.toISOString().slice(0, 10);

        let migrations = 0;
        let creditsUsed = 0;
        let extraCharges = 0;
        const srv = await import("@/lib/dojo/subscription-amtpag.server");
        if (srv.amtpagConfigured()) {
          const columns =
            "id, owner_id, status, plan_code, plan_amount, price_table, billing_period, trial_ends_at, current_period_end, " +
            "next_due_date, subscription_type, amtpag_assinatura_id, current_payment_status, last_payment_id, mp_preapproval_id";
          const [pixSubs, cardSubs] = await Promise.all([
            (supabaseAdmin as any)
              .from("dojo_subscriptions")
              .select(columns)
              .eq("subscription_type", "pix")
              .eq("status", "active")
              .is("amtpag_assinatura_id", null)
              .lte("next_due_date", aheadISO)
              .not("current_payment_status", "eq", "pending")
              .limit(100),
            (supabaseAdmin as any)
              .from("dojo_subscriptions")
              .select(columns)
              .eq("subscription_type", "card")
              .in("status", ["active", "authorized"])
              .is("amtpag_assinatura_id", null)
              .is("mp_preapproval_id", null)
              .lte("current_period_end", `${aheadISO}T23:59:59-03:00`)
              .limit(100),
          ]);

          const { subscriptionAmountNow, subscriptionReason } = await import("@/lib/dojo/subscription.functions");
          const { applySubscriptionCredit } = await import("@/lib/dojo/referral.server");
          const { DOJO_HOST } = await import("@/lib/dojo-hosts");
          for (const sub of [...(pixSubs.data ?? []), ...(cardSubs.data ?? [])]) {
            try {
              // Mês grátis do Indique e ganhe: o ciclo do PIX antigo fica quitado e a passagem fica para o próximo.
              if (sub.subscription_type === "pix" && (await applySubscriptionCredit(supabaseAdmin, sub.id))) {
                creditsUsed++;
                continue;
              }
              const { data: owner } = await supabaseAdmin.auth.admin.getUserById(sub.owner_id);
              const email = owner.user?.email;
              if (!email) continue;
              const period = sub.billing_period === "annual" ? "annual" : "monthly";
              // Sempre o valor do plano (sem valor avulso).
              const amount = await subscriptionAmountNow({ ...sub, next_charge_amount: null, next_charge_due_date: null });
              await srv.amtpagCheckoutUrl(supabaseAdmin, sub, {
                period,
                amount,
                description: subscriptionReason(sub.plan_code, period),
                email,
                origin: `https://${DOJO_HOST}`,
              });
              await (supabaseAdmin as any)
                .from("dojo_subscriptions")
                .update({ current_payment_status: "pending" })
                .eq("id", sub.id);
              migrations++;
            } catch (err) {
              console.error("[renovação AMT Pagamentos]", sub.id, (err as Error)?.message ?? err);
            }
          }

          // Cobrança à parte (decisão do dono, 28/12/2026): o ciclo cobra só o valor do plano; o valor avulso da AMT
          // maior que o plano (ex.: pró-rata da troca do vencimento) vira, uma semana antes, uma cobrança avulsa da
          // diferença no núcleo, paga pelo dono na tela Assinatura. Criada, o valor avulso sai da conta.
          const { extraChargeCents } = await import("@/lib/dojo/subscription-amtpag");
          const { data: withExtra } = await (supabaseAdmin as any)
            .from("dojo_subscriptions")
            .select(`${columns}, next_charge_amount, next_charge_due_date, next_charge_note`)
            .not("amtpag_assinatura_id", "is", null)
            .not("next_charge_amount", "is", null)
            .lte("next_charge_due_date", aheadISO)
            .limit(100);
          for (const sub of (withExtra ?? []) as any[]) {
            try {
              const plan = await subscriptionAmountNow({ ...sub, next_charge_amount: null, next_charge_due_date: null });
              const cents = extraChargeCents(sub.next_charge_amount, plan);
              if (cents <= 0) {
                console.warn("[cobrança à parte] valor avulso não maior que o plano, não aplicado", sub.id);
                continue;
              }
              const { data: owner } = await supabaseAdmin.auth.admin.getUserById(sub.owner_id);
              const email = owner.user?.email;
              if (!email) continue;
              await srv.createExtraCharge(supabaseAdmin, sub, {
                cents,
                due: String(sub.next_charge_due_date).slice(0, 10),
                note: sub.next_charge_note ?? null,
                email,
                origin: `https://${DOJO_HOST}`,
              });
              await (supabaseAdmin as any)
                .from("dojo_subscriptions")
                .update({ next_charge_amount: null, next_charge_due_date: null, next_charge_note: null })
                .eq("id", sub.id);
              extraCharges++;
            } catch (err) {
              console.error("[cobrança à parte]", sub.id, (err as Error)?.message ?? err);
            }
          }
        }

        // ============================================================
        // 3) SUSPENSÃO POR ATRASO
        // ============================================================
        // PIX antigo e AMT Pagamentos: suspende 5 dias depois do vencimento sem pagamento (o aviso do núcleo marca
        // "approved" quando o ciclo é pago).
        const graceDate = new Date(`${todayISO}T12:00:00-03:00`);
        graceDate.setDate(graceDate.getDate() - AMTPAG_GRACE_DAYS);
        const fiveDaysAgoISO = graceDate.toISOString().slice(0, 10);

        const { data: overdueSubs } = await (supabaseAdmin as any)
          .from("dojo_subscriptions")
          .select("id")
          .in("subscription_type", ["pix", "amtpag"])
          .eq("status", "active")
          .lte("next_due_date", fiveDaysAgoISO)
          .not("current_payment_status", "eq", "approved")
          .limit(100);

        if (overdueSubs?.length) {
          const ids = overdueSubs.map((s: any) => s.id);
          await (supabaseAdmin as any)
            .from("dojo_subscriptions")
            .update({ status: "suspended" })
            .in("id", ids);
        }

        // Mês grátis do Indique e ganhe nas contas da AMT Pagamentos: vai ao núcleo como crédito (o ciclo nasce pago).
        let creditsSent = 0;
        try {
          const { data: unsent } = await (supabaseAdmin as any)
            .from("dojo_subscription_credits")
            .select("owner_id")
            .eq("status", "disponivel")
            .is("amtpag_sent_at", null)
            .limit(200);
          for (const ownerId of new Set<string>((unsent ?? []).map((c: any) => c.owner_id))) {
            creditsSent += await srv.pushCredits(supabaseAdmin, ownerId);
          }
        } catch (err) {
          console.error("[indicação AMT Pagamentos]", (err as Error)?.message ?? err);
        }

        // ============================================================
        // 4) INDIQUE E GANHE — indicada que paga no cartão
        // ============================================================
        // O PIX qualifica no pagamento (applyApprovedSubscriptionPix). No cartão o Mercado Pago cobra sozinho e não
        // avisa cada parcela: confere aqui se a indicada já teve uma mensalidade aprovada.
        let referralsQualified = 0;
        try {
          const { data: pendentes } = await (supabaseAdmin as any)
            .from("dojo_referrals")
            .select("referred_owner_id")
            .eq("status", "cadastrado")
            .limit(200);
          const ids = (pendentes ?? []).map((r: any) => r.referred_owner_id);
          if (ids.length) {
            const { data: cartoes } = await (supabaseAdmin as any)
              .from("dojo_subscriptions")
              .select("owner_id, mp_preapproval_id")
              .in("owner_id", ids)
              .eq("subscription_type", "card")
              .eq("status", "active")
              .not("mp_preapproval_id", "is", null);
            const key = process.env.STORE_MERCADOPAGO_ACCESS_TOKEN || process.env.MERCADOPAGO_ACCESS_TOKEN;
            if (cartoes?.length && key) {
              const { qualifyReferral } = await import("@/lib/dojo/referral.server");
              for (const c of cartoes) {
                const r = await fetch(
                  `https://api.mercadopago.com/authorized_payments/search?preapproval_id=${encodeURIComponent(c.mp_preapproval_id)}&limit=20`,
                  { headers: { Authorization: `Bearer ${key}` } },
                );
                if (!r.ok) continue;
                const body: any = await r.json().catch(() => null);
                const pagou = (body?.results ?? []).some(
                  (p: any) =>
                    String(p.payment?.status ?? p.status ?? "").toLowerCase() === "approved" &&
                    Number(p.transaction_amount ?? 0) > 0,
                );
                if (pagou && (await qualifyReferral(supabaseAdmin, c.owner_id))) referralsQualified++;
              }
            }
          }
        } catch (err) {
          console.error("[indicação cartão]", (err as Error)?.message ?? err);
        }

        return Response.json({ 
          ok: true, 
          today: todayISO, 
          gradsApplied, 
          migrations,
          creditsUsed,
          creditsSent,
          extraCharges,
          referralsQualified,
          suspended: overdueSubs?.length ?? 0 
        });
      },
    },
  },
});
