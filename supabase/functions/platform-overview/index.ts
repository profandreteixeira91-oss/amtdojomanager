import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { adminClient, assertControlCenterAdmin, corsHeaders, errorResponse, HttpError, json, withCors } from "../_shared/control-center.ts";

// Relatório da plataforma e exclusão de contas de academia para o Control Center da AMT (amtsistemas.com.br/admin).
//
// Chamada pelo navegador do /admin com o token de sessão do Control Center (projeto amt-sistemas). Quem chama
// precisa ser admin ativo de lá: o token é conferido no Auth do amt-sistemas e a permissão pela função
// public.is_control_center_admin do mesmo projeto. Nenhum segredo deste projeto sai daqui, e os dados das
// academias se resumem ao que a AMT precisa para acompanhar a assinatura (sem alunos individualmente).
//
// Deploy: npx supabase functions deploy platform-overview --project-ref gudjmkiyprgwgxmzbgji --no-verify-jwt
//
// GET/POST -> { customers, plans, apk, support, amt_fees, funnel } com as academias, assinaturas, downloads do app,
//             chamados e o funil dos últimos 90 dias (visitas do site -> início do cadastro -> contas -> pagantes;
//             agregados por public.platform_dojo_funnel, sem dados de quem visitou).
// POST { action: "delete_preview", owner_id }          -> prévia da exclusão (registros, logins, arquivos)
// POST { action: "delete_account", owner_id, confirm } -> exclui a conta; confirm = nome ou e-mail da academia
// A exclusão é feita por public.platform_dojo_account_deletion (regras e travas descritas na migration).

const CLOSED_TICKET_STATUSES = ["resolvido", "fechado", "concluido", "closed", "resolved"];
const FUNNEL_DAYS = 90;

type FunnelAccount = {
  owner_id: string; created_at: string; source: string | null; medium: string | null; campaign: string | null; landing_path: string | null;
};
type FunnelReport = { accounts?: FunnelAccount[] } & Record<string, unknown>;

// Planos do Dojo Manager (preço de tabela atual, dez/2026). Manter igual a SAAS_PLANS em src/lib/dojo/saas-plans.ts e a
// dojo_plan_price() no banco. Quem assinava antes (price_table "2026-11") paga o preço antigo: o MRR usa plan_amount.
const PLANS = [
  { code: "inicio", name: "Início", price: 69.9 },
  { code: "essencial", name: "Essencial", price: 99.9 },
  { code: "profissional", name: "Profissional", price: 159.9 },
  { code: "premium", name: "Premium", price: 269.9 },
  { code: "legacy", name: "Legado", price: null },
] as const;
const PLAN_BY_CODE = new Map<string, (typeof PLANS)[number]>(PLANS.map((plan) => [plan.code, plan]));
const PAYMENT_METHOD: Record<string, string> = { pix: "Pix (Mercado Pago)", card: "Cartão (Mercado Pago)", amtpag: "AMT Pagamentos" };

type Subscription = {
  owner_id: string; status: string; plan_code: string | null; plan_amount: number | null; billing_period?: string | null; trial_ends_at: string | null;
  current_period_end: string | null; next_due_date: string | null; current_payment_status: string | null;
  subscription_type: string | null; cancelled_at: string | null; created_at: string; updated_at: string;
};

/** pagante | liberado | teste | teste_vencido | pendente | cancelado | sem_assinatura */
function groupOf(subscription: Subscription | undefined, now: number): string {
  if (!subscription) return "sem_assinatura";
  const status = subscription.status;
  // Ativa sem pagamento aprovado = acesso liberado manualmente, ou cobrança da AMT Pagamentos ainda não paga.
  if (status === "active" || status === "authorized") return subscription.current_payment_status === "approved" ? "pagante" : "liberado";
  if (status === "trialing" || status === "trial") {
    return subscription.trial_ends_at && new Date(subscription.trial_ends_at).getTime() < now ? "teste_vencido" : "teste";
  }
  if (status === "cancelled" || status === "canceled") return "cancelado";
  return "pendente"; // pending, suspended, paused
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const normalize = (value: unknown) => String(value ?? "").trim().toLowerCase();

type DeletionResult = {
  owner_id: string; name: string | null; email: string | null; rows: number; tables: Record<string, number>;
  logins?: number; files?: number; logins_deleted?: number; logins_kept?: number;
  storage?: Array<{ bucket: string; path: string }>;
};

async function runDeletion(admin: SupabaseClient, ownerId: string, execute: boolean): Promise<DeletionResult> {
  const { data, error } = await admin.rpc("platform_dojo_account_deletion", { p_owner: ownerId, p_execute: execute });
  // Exceções levantadas pela função (P0001) já vêm com mensagem pronta para exibir.
  if (error) throw new HttpError(error.code === "P0001" ? 409 : 500, error.code === "P0001" ? error.message : "Não foi possível processar a exclusão.");
  return data as DeletionResult;
}

async function deleteAccount(admin: SupabaseClient, action: string, body: Record<string, unknown>): Promise<Response> {
  const ownerId = String(body.owner_id ?? "");
  if (!UUID_RE.test(ownerId)) throw new HttpError(400, "Conta não informada.");
  const preview = await runDeletion(admin, ownerId, false);
  if (action === "delete_preview") return json(preview);

  const confirm = normalize(body.confirm);
  if (!confirm || (confirm !== normalize(preview.name) && confirm !== normalize(preview.email))) {
    throw new HttpError(400, "Para confirmar, digite exatamente o nome ou o e-mail da academia.");
  }
  const result = await runDeletion(admin, ownerId, true);

  // Arquivos do Storage (logos, fotos, certificados, vídeos): só pela API, depois que os dados já saíram.
  let filesDeleted = 0;
  let filesFailed = 0;
  const byBucket = new Map<string, string[]>();
  for (const file of result.storage ?? []) byBucket.set(file.bucket, [...(byBucket.get(file.bucket) ?? []), file.path]);
  for (const [bucket, paths] of byBucket) {
    for (let i = 0; i < paths.length; i += 100) {
      const chunk = paths.slice(i, i + 100);
      const { error } = await admin.storage.from(bucket).remove(chunk);
      if (error) filesFailed += chunk.length;
      else filesDeleted += chunk.length;
    }
  }
  const { storage: _storage, ...summary } = result;
  return json({ ...summary, files_deleted: filesDeleted, files_failed: filesFailed });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
  try {
    await assertControlCenterAdmin(req);
    const admin = adminClient();

    const body = req.method === "POST" ? await req.json().catch(() => ({})) as Record<string, unknown> : {};
    const action = String(body.action ?? "");
    if (action === "delete_preview" || action === "delete_account") {
      return withCors(req, await deleteAccount(admin, action, body));
    }
    // Indique e ganhe fora do automático (cartão antigo do Mercado Pago, plano anual): a AMT aplicou o mês grátis.
    // Na AMT Pagamentos mensal o crédito vai sozinho para o núcleo (amtpag_sent_at) e não passa por aqui.
    if (action === "credit_applied") {
      const owner = String(body.owner_id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(owner)) return withCors(req, json({ error: "Academia inválida." }, 400));
      const { data: credit } = await admin.from("dojo_subscription_credits").select("id")
        .eq("owner_id", owner).eq("status", "disponivel").is("amtpag_sent_at", null).order("created_at").limit(1).maybeSingle();
      if (!credit) return withCors(req, json({ error: "Esta academia não tem mês grátis para aplicar." }, 404));
      const { error } = await admin.from("dojo_subscription_credits").update({
        status: "usado", used_at: new Date().toISOString(),
        used_for_due_date: new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }),
      }).eq("id", credit.id).eq("status", "disponivel");
      if (error) throw new Error(error.code);
      return withCors(req, json({ ok: true }));
    }

    const since30 = new Date(Date.now() - 30 * 86400000).toISOString();
    const [subscriptions, profiles, users, students, apkVersions, apkDownloads, tickets, fees] = await Promise.all([
      admin.from("dojo_subscriptions").select("owner_id, status, plan_code, plan_amount, billing_period, trial_ends_at, current_period_end, next_due_date, current_payment_status, subscription_type, cancelled_at, created_at, updated_at"),
      admin.from("dojo_academy_profile").select("owner_id, trade_name, legal_name, email, phone, whatsapp, city, state, slug, created_at"),
      admin.from("dojo_users").select("owner_id, role, name, email").eq("role", "owner"),
      admin.from("dojo_students").select("owner_id, status"),
      admin.from("dojo_app_apk_versions").select("owner_id, version_name, is_published, created_at"),
      admin.from("dojo_app_apk_downloads").select("owner_id, created_at"),
      admin.from("dojo_support_tickets").select("id, owner_id, subject, category, status, priority, last_message_at, unread_by_admin, created_at")
        .order("last_message_at", { ascending: false, nullsFirst: false }).limit(200),
      admin.from("dojo_split_transactions").select("amt_fee_amount, status, paid_at").gte("paid_at", since30),
    ]);
    // Indique e ganhe (complementar, como o funil): quem indicou quem e os meses grátis por aplicar.
    const [referrals, credits] = await Promise.all([
      admin.from("dojo_referrals").select("referrer_owner_id, referred_owner_id, status"),
      admin.from("dojo_subscription_credits").select("owner_id, months, status, amtpag_sent_at"),
    ]);
    if (referrals.error || credits.error) console.error("platform-overview: indicações indisponíveis");
    const referralRows = (referrals.error ? [] : referrals.data ?? []) as Array<{ referrer_owner_id: string; referred_owner_id: string; status: string }>;
    // Meses já enviados à AMT Pagamentos são aplicados por ela: não entram em "por aplicar".
    const creditRows = ((credits.error ? [] : credits.data ?? []) as Array<{ owner_id: string; months: number; status: string; amtpag_sent_at: string | null }>)
      .filter((row) => !row.amtpag_sent_at);
    // O funil é complementar: se falhar, o relatório sai sem ele em vez de quebrar a tela inteira.
    const funnelResult = await admin.rpc("platform_dojo_funnel", { p_days: FUNNEL_DAYS });
    if (funnelResult.error) console.error("platform-overview: funil indisponível", funnelResult.error.code);
    const failed = [subscriptions, profiles, users, students, apkVersions, apkDownloads, tickets, fees].find((result) => result.error);
    if (failed?.error) throw new Error(failed.error.code);

    const now = Date.now();
    // Uma assinatura por dono; se houver mais de uma, vale a atualizada por último.
    const subscriptionByOwner = new Map<string, Subscription>();
    for (const item of (subscriptions.data ?? []) as Subscription[]) {
      const current = subscriptionByOwner.get(item.owner_id);
      if (!current || item.updated_at > current.updated_at) subscriptionByOwner.set(item.owner_id, item);
    }
    const profileByOwner = new Map((profiles.data ?? []).map((item) => [item.owner_id, item]));
    const userByOwner = new Map((users.data ?? []).map((item) => [item.owner_id, item]));
    // A conta da demonstração aberta (/dojo/demonstracao, academia fictícia) não é cliente.
    const demoSetting = await admin.from("app_settings").select("value").eq("key", "dojo_demo").maybeSingle();
    const demoOwner = (demoSetting.data?.value as { owner_id?: string } | null)?.owner_id ?? null;
    const owners = Array.from(new Set([...subscriptionByOwner.keys(), ...profileByOwner.keys()]))
      .filter((owner) => owner !== demoOwner);

    // Donos sem perfil nem cadastro em dojo_users: nome e e-mail vêm do Auth.
    const authEmail = new Map<string, string>();
    await Promise.all(owners.filter((owner) => !profileByOwner.get(owner)?.email && !userByOwner.get(owner)?.email).map(async (owner) => {
      const { data } = await admin.auth.admin.getUserById(owner);
      if (data?.user?.email) authEmail.set(owner, data.user.email);
    }));

    const count = (rows: Array<{ owner_id: string }> | null, owner: string) => (rows ?? []).filter((row) => row.owner_id === owner).length;

    const customers = owners.map((owner) => {
      const subscription = subscriptionByOwner.get(owner);
      const profile = profileByOwner.get(owner);
      const user = userByOwner.get(owner);
      const email = profile?.email || user?.email || authEmail.get(owner) || null;
      const ownerStudents = (students.data ?? []).filter((student) => student.owner_id === owner);
      // Sem assinatura ainda vale o Premium (dojo_plan_effective no banco).
      const planCode = subscription ? subscription.plan_code ?? "legacy" : "premium";
      const plan = PLAN_BY_CODE.get(planCode);
      return {
        id: owner,
        name: profile?.trade_name || profile?.legal_name || user?.name || email || "Academia sem nome",
        code: profile?.slug ?? null,
        owner_name: user?.name ?? null,
        owner_email: email,
        phone: profile?.whatsapp || profile?.phone || null,
        city: profile?.city ? [profile.city, profile.state].filter(Boolean).join("/") : null,
        plan: planCode,
        plan_name: plan?.name ?? planCode,
        payment_method: subscription?.subscription_type ? PAYMENT_METHOD[subscription.subscription_type] ?? subscription.subscription_type : null,
        status: subscription?.status ?? null,
        group: groupOf(subscription, now),
        // No anual, plan_amount é o valor do ano: o MRR conta 1/12.
        amount_monthly: subscription?.plan_amount === null || subscription?.plan_amount === undefined
          ? null
          : Math.round((Number(subscription.plan_amount) / (subscription.billing_period === "annual" ? 12 : 1)) * 100) / 100,
        trial_ends_at: subscription?.trial_ends_at ?? null,
        current_period_end: subscription?.current_period_end ?? null,
        next_due_date: subscription?.next_due_date ?? null,
        last_payment_status: subscription?.current_payment_status ?? null,
        created_at: profile?.created_at ?? subscription?.created_at ?? null,
        students: ownerStudents.length,
        active_students: ownerStudents.filter((student) => student.status === "active" || student.status === "ativo").length,
        apk_downloads: count(apkDownloads.data, owner),
        open_tickets: (tickets.data ?? []).filter((ticket) => ticket.owner_id === owner && !CLOSED_TICKET_STATUSES.includes(ticket.status)).length,
        referred_by_id: referralRows.find((row) => row.referred_owner_id === owner)?.referrer_owner_id ?? null,
        referrals: referralRows.filter((row) => row.referrer_owner_id === owner).length,
        referrals_paid: referralRows.filter((row) => row.referrer_owner_id === owner && row.status === "pago").length,
        free_months_available: creditRows.filter((row) => row.owner_id === owner && row.status === "disponivel")
          .reduce((sum, row) => sum + (row.months ?? 1), 0),
      };
    });

    const nameById = new Map(customers.map((customer) => [customer.id, customer.name]));
    const customersWithReferrer = customers.map(({ referred_by_id, ...customer }) => ({
      ...customer,
      referred_by: referred_by_id ? nameById.get(referred_by_id) ?? "Academia" : null,
    }));
    const plans = PLANS.map((plan) => {
      const inPlan = customers.filter((customer) => customer.plan === plan.code);
      const paying = inPlan.filter((customer) => customer.group === "pagante");
      return {
        code: plan.code,
        name: plan.name,
        price: plan.price,
        customers: inPlan.length,
        paying: paying.length,
        trial: inPlan.filter((customer) => customer.group === "teste").length,
        mrr: paying.reduce((sum, customer) => sum + (customer.amount_monthly ?? 0), 0),
      };
    });
    const openTickets = (tickets.data ?? []).filter((ticket) => !CLOSED_TICKET_STATUSES.includes(ticket.status));

    // Funil: cada conta nova com o nome, a situação da assinatura e os alunos de hoje (para "ativadas" e "pagantes").
    const customerById = new Map(customers.map((customer) => [customer.id, customer]));
    const funnelData = funnelResult.error ? null : funnelResult.data as FunnelReport | null;
    const funnel = funnelData ? {
      ...funnelData,
      accounts: (funnelData.accounts ?? []).map((account) => {
        const customer = customerById.get(account.owner_id);
        return {
          ...account,
          name: customer?.name ?? "Conta sem academia",
          group: customer?.group ?? "sem_assinatura",
          students: customer?.students ?? 0,
        };
      }),
    } : null;
    return withCors(req, json({
      system: "amt-dojo-manager",
      generated_at: new Date(now).toISOString(),
      customers: customersWithReferrer,
      plans,
      apk: {
        published_versions: (apkVersions.data ?? []).filter((version) => version.is_published).length,
        academies_with_apk: new Set((apkVersions.data ?? []).filter((version) => version.is_published).map((version) => version.owner_id)).size,
        downloads: (apkDownloads.data ?? []).length,
        downloads_last_30d: (apkDownloads.data ?? []).filter((download) => download.created_at >= since30).length,
      },
      support: openTickets.slice(0, 20).map((ticket) => ({
        id: ticket.id,
        customer_id: ticket.owner_id,
        customer_name: nameById.get(ticket.owner_id) ?? null,
        subject: ticket.subject,
        category: ticket.category,
        status: ticket.status,
        priority: ticket.priority,
        unread: Boolean(ticket.unread_by_admin),
        last_message_at: ticket.last_message_at ?? ticket.created_at,
      })),
      open_tickets: openTickets.length,
      amt_fees: {
        last_30d: (fees.data ?? []).reduce((sum, fee) => sum + Number(fee.amt_fee_amount ?? 0), 0),
        transactions_last_30d: (fees.data ?? []).length,
      },
      funnel,
    }));
  } catch (error) {
    return withCors(req, errorResponse("platform-overview", error));
  }
});
