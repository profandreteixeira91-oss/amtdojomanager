import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { addMonthsISO, calendarISO, dayISO, monthEndISO, todayISO, utcCalendarISO } from "@/lib/dates";
import { resolveDojoIdentity } from "@/lib/dojo/owner-scope";

const uuid = z.string().uuid();

// ============ MEMBERS ============

export const listTeamMembers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("dojo_team_members")
      .select("*")
      .order("full_name");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getTeamMember = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: member, error } = await context.supabase
      .from("dojo_team_members").select("*").eq("id", data.id).maybeSingle();
    if (error) throw new Error(error.message);

    const [payroll, signature] = await Promise.all([
      context.supabase.from("dojo_team_payroll_config").select("*").eq("member_id", data.id).maybeSingle(),
      context.supabase.from("dojo_team_signatures").select("*").eq("member_id", data.id).maybeSingle(),
    ]);

    return {
      member,
      payroll: payroll.data,
      signature: signature.data,
    };
  });

const memberSchema = z.object({
  id: uuid.optional(),
  full_name: z.string().min(1).max(200),
  photo_url: z.string().url().nullable().optional().or(z.literal("")),
  cpf: z.string().nullable().optional(),
  rg: z.string().nullable().optional(),
  birth_date: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  marital_status: z.string().nullable().optional(),
  nationality: z.string().nullable().optional(),
  mother_name: z.string().nullable().optional(),
  father_name: z.string().nullable().optional(),
  education_level: z.string().nullable().optional(),
  emergency_contact_name: z.string().nullable().optional(),
  emergency_contact_phone: z.string().nullable().optional(),
  emergency_contact_relation: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  whatsapp: z.string().nullable().optional(),
  email: z.string().email().nullable().optional().or(z.literal("")),
  address_street: z.string().nullable().optional(),
  address_number: z.string().nullable().optional(),
  address_complement: z.string().nullable().optional(),
  address_neighborhood: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  state: z.string().nullable().optional(),
  zip_code: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  role: z.enum(["teacher", "instructor", "assistant", "receptionist", "finance", "admin", "manager", "other"]).optional(),
  admission_date: z.string().nullable().optional(),
  termination_date: z.string().nullable().optional(),
  professional_registry: z.string().nullable().optional(),
  confederation_name: z.string().nullable().optional(),
  confederation_number: z.string().nullable().optional(),
  belt_id: uuid.nullable().optional(),
  belt_grade: z.number().int().min(0).max(10).nullable().optional(),
  modalities: z.array(z.string()).optional(),
  specialties: z.string().nullable().optional(),
  biography: z.string().nullable().optional(),
  mini_resume: z.string().nullable().optional(),
  professional_photo_url: z.string().url().nullable().optional().or(z.literal("")),
  status: z.enum(["active", "inactive", "leave", "vacation", "terminated"]).optional(),
});

export const TEAM_STATUS_LABEL: Record<string, string> = {
  active: "Ativo", inactive: "Inativo", leave: "Afastado", vacation: "Férias", terminated: "Desligado",
};

export const upsertTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => memberSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { id, ...rest } = data;
    // Campo apagado na tela chega como "": vira null (data vazia quebrava o salvamento no banco).
    const payload = Object.fromEntries(
      Object.entries(rest).map(([k, v]) => [k, typeof v === "string" && v.trim() === "" ? null : typeof v === "string" ? v.trim() : v]),
    ) as typeof rest;
    if (payload.email) payload.email = String(payload.email).toLowerCase();

    if (id) {
      const before = await context.supabase.from("dojo_team_members").select("*").eq("id", id).maybeSingle();
      const prev = before.data as any;
      // O login do colaborador é o e-mail: trocar só no cadastro deixaria o acesso com o e-mail antigo.
      if (prev?.user_id && "email" in payload && (prev.email ?? "").toLowerCase() !== (payload.email ?? "")) {
        throw new Error(
          `Este colaborador já tem login com ${prev.email}. Para trocar o e-mail, desvincule o login em “Acesso ao portal” e crie de novo com o e-mail novo.`,
        );
      }
      const { error } = await context.supabase.from("dojo_team_members").update(payload).eq("id", id);
      if (error) throw new Error(error.message);
      await context.supabase.from("dojo_team_history").insert({
        owner_id: context.userId, member_id: id,
        event_type: "profile_change", description: "Cadastro atualizado",
        before_data: (before.data ?? null) as never,
        after_data: payload as never,
        actor_user_id: context.userId,
      });
      return { id };
    }

    const insertPayload = { ...payload, owner_id: context.userId, full_name: payload.full_name };
    const { data: row, error } = await context.supabase
      .from("dojo_team_members")
      .insert(insertPayload)
      .select("id").single();
    if (error) throw new Error(error.message);

    await context.supabase.from("dojo_team_history").insert({
      owner_id: context.userId, member_id: row.id,
      event_type: "log", description: "Colaborador criado",
      after_data: payload as never, actor_user_id: context.userId,
    });
    return { id: row.id };
  });

export const updateTeamMemberStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    id: uuid,
    status: z.enum(["active", "inactive", "leave", "vacation", "terminated"]),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: prev, error: prevErr } = await context.supabase
      .from("dojo_team_members").select("status, user_id, termination_date").eq("id", data.id).maybeSingle();
    if (prevErr) throw new Error(prevErr.message);
    if (!prev) throw new Error("Colaborador não encontrado");
    const patch: Record<string, unknown> = { status: data.status };
    // Desligado ganha a data de desligamento; ao voltar a ativo, ela é limpa.
    if (data.status === "terminated" && !(prev as any).termination_date) patch.termination_date = todayISO();
    if (data.status === "active") patch.termination_date = null;
    const { error } = await context.supabase.from("dojo_team_members").update(patch as never).eq("id", data.id);
    if (error) throw new Error(error.message);
    // Espelha a situação na base de acesso do Portal da Equipe: só "Ativo" entra. Um login desvinculado não volta.
    const portalActive = data.status === "active" && !!(prev as any).user_id;
    await context.supabase
      .from("dojo_staff_accounts")
      .update({ status: portalActive ? "active" : "inactive" })
      .eq("member_id", data.id);
    await context.supabase.from("dojo_team_history").insert({
      owner_id: context.userId, member_id: data.id,
      event_type: "profile_change",
      description: `Situação: ${TEAM_STATUS_LABEL[(prev as any).status] ?? (prev as any).status ?? "—"} → ${TEAM_STATUS_LABEL[data.status]}`,
      actor_user_id: context.userId,
    });
    return { ok: true, portalActive, hasLogin: !!(prev as any).user_id };
  });

export const deleteTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    // Archive: set status = terminated, keep history intact
    const { error } = await context.supabase.from("dojo_team_members")
      .update({ status: "terminated", termination_date: todayISO() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    // Revoga o acesso ao Portal da Equipe imediatamente.
    await context.supabase
      .from("dojo_staff_accounts")
      .update({ status: "inactive" })
      .eq("member_id", data.id);
    await context.supabase.from("dojo_team_history").insert({
      owner_id: context.userId, member_id: data.id,
      event_type: "profile_change", description: "Colaborador desligado (acesso ao Portal da Equipe revogado)",
      actor_user_id: context.userId,
    });
    return { ok: true };
  });

/**
 * Exclusão definitiva (em massa) de colaboradores.
 * Apaga TODOS os registros de cada membro: folha, pagamentos, presenças,
 * documentos, assinaturas, histórico, contratos e o acesso ao Portal da Equipe.
 */
export const purgeTeamMembers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ ids: z.array(uuid).min(1).max(200) }).parse(i))
  .handler(async ({ data, context }) => {
    // RLS do dono confirma a titularidade antes de qualquer operação privilegiada.
    const { data: owned, error } = await context.supabase
      .from("dojo_team_members")
      .select("id, full_name")
      .in("id", data.ids);
    if (error) throw new Error(error.message);
    const ownedIds = new Set((owned ?? []).map((m) => m.id));
    if (ownedIds.size === 0) throw new Error("Nenhum colaborador encontrado");

    const { purgeTeamMemberCompletely } = await import("@/lib/dojo/team-purge.server");
    const purged: string[] = [];
    const failed: { id: string; error: string }[] = [];
    for (const id of data.ids) {
      if (!ownedIds.has(id)) {
        failed.push({ id, error: "Colaborador não encontrado" });
        continue;
      }
      try {
        const r = await purgeTeamMemberCompletely(id, context.userId);
        purged.push(r.member_id);
      } catch (e) {
        failed.push({ id, error: e instanceof Error ? e.message : "Falha ao excluir" });
      }
    }
    return { ok: failed.length === 0, purged_count: purged.length, purged, failed };
  });


// ============ PERMISSIONS ============

const permissionLevel = z.enum(["none", "read", "write"]);
const permissionMap = z.record(z.string().min(1).max(50), permissionLevel);

export const updateTeamMemberPermissions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: uuid, permissions: permissionMap }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("dojo_team_members")
      .update({ permissions: data.permissions as never })
      .eq("id", data.id)
      .eq("owner_id", context.userId);
    if (error) throw new Error(error.message);
    await context.supabase.from("dojo_team_history").insert({
      owner_id: context.userId,
      member_id: data.id,
      event_type: "profile_change",
      description: "Permissões atualizadas",
      after_data: data.permissions as never,
      actor_user_id: context.userId,
    });
    return { ok: true };
  });

export const linkTeamMemberUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: uuid, email: z.string().email() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: userId, error } = await context.supabase.rpc("dojo_link_team_member_by_email", {
      _member_id: data.id,
      _email: data.email,
    });
    if (error) throw new Error(error.message);
    return { user_id: userId as string };
  });

export const unlinkTeamMemberUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("dojo_team_members")
      .update({ user_id: null })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    // Sem isto o colaborador continuava entrando no Portal da Equipe: o acesso vive em dojo_staff_accounts.
    const { error: saErr } = await context.supabase.from("dojo_staff_accounts").delete().eq("member_id", data.id);
    if (saErr) throw new Error(saErr.message);
    await context.supabase.from("dojo_team_history").insert({
      owner_id: context.userId, member_id: data.id,
      event_type: "log", description: "Login desvinculado (acesso ao sistema e ao Portal da Equipe removido)",
      actor_user_id: context.userId,
    });
    return { ok: true };
  });

/**
 * Cria (ou atualiza a senha de) uma conta de login para um colaborador,
 * usando o e-mail cadastrado no perfil. Apenas o dono do dojo pode chamar.
 * - Se o e-mail ainda não tem usuário: cria via admin.createUser (email_confirm=true)
 * - Se já existe usuário para o e-mail: atualiza a senha via updateUserById
 * - Vincula o user_id ao dojo_team_members
 */
export const setTeamMemberLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z.object({
      id: uuid,
      // Mesmo mínimo da troca de senha feita pelo próprio colaborador no Portal da Equipe.
      password: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres.").max(72),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    // 1) valida propriedade do membro
    const { data: member, error: mErr } = await context.supabase
      .from("dojo_team_members")
      .select("id, owner_id, email, full_name, user_id, role")
      .eq("id", data.id)
      .maybeSingle();
    if (mErr) throw new Error(mErr.message);
    if (!member) throw new Error("Colaborador não encontrado");
    if (member.owner_id !== context.userId) {
      throw new Error("Somente o dono do dojo pode gerenciar logins da equipe");
    }
    const email = (member.email ?? "").trim().toLowerCase();
    if (!email) {
      throw new Error("Cadastre um e-mail válido para este colaborador antes de criar o login");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // 2) cria a conta — ou, se o e-mail já tem conta, decide com segurança
    let userId: string | null = member.user_id ?? null;
    let linkedExisting = false;
    const create = await supabaseAdmin.auth.admin.createUser({
      email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: member.full_name ?? undefined },
      // Marca a conta como criada por esta academia: só nesse caso o dono pode redefinir a senha depois.
      app_metadata: { dojo_staff_owner: member.owner_id },
    });
    if (create.error) {
      const msg = String(create.error.message || "").toLowerCase();
      const alreadyExists =
        msg.includes("already registered") ||
        msg.includes("already been registered") ||
        msg.includes("user already") ||
        msg.includes("duplicate");
      if (!alreadyExists) throw new Error(create.error.message);

      // Localiza a conta pelo e-mail (função do banco que só o dono do colaborador pode chamar; ela já grava o vínculo).
      const { data: found, error: findErr } = await context.supabase.rpc("dojo_link_team_member_by_email", {
        _member_id: member.id,
        _email: email,
      });
      if (findErr || !found) throw new Error(findErr?.message ?? "Não foi possível localizar a conta deste e-mail");
      const foundId = String(found);

      if (member.user_id && member.user_id === foundId) {
        // Login já vinculado a este colaborador: o dono só redefine a senha de conta criada pela própria academia
        // (contas antigas, sem a marca, também valem desde que não sejam de dono de academia).
        const { data: au } = await supabaseAdmin.auth.admin.getUserById(foundId);
        const mark = (au?.user?.app_metadata as Record<string, unknown> | undefined)?.dojo_staff_owner;
        const { data: ownProfile } = await supabaseAdmin
          .from("dojo_academy_profile").select("owner_id").eq("owner_id", foundId).maybeSingle();
        if ((mark && mark !== member.owner_id) || (!mark && ownProfile)) {
          throw new Error(
            "Esta conta não foi criada pela sua academia, então a senha não pode ser trocada aqui. O colaborador pode usar “Esqueci minha senha” na tela de login.",
          );
        }
        const upd = await supabaseAdmin.auth.admin.updateUserById(foundId, { password: data.password });
        if (upd.error) throw new Error(upd.error.message);
      } else {
        // A conta já existia (app do aluno, loja, outra academia). NUNCA troca a senha de uma conta que não foi criada
        // aqui — isso permitiria tomar a conta de outra pessoa digitando o e-mail dela.
        const [{ data: ownProfile }, { data: ownerRows }] = await Promise.all([
          supabaseAdmin.from("dojo_academy_profile").select("owner_id").eq("owner_id", foundId).maybeSingle(),
          supabaseAdmin.from("dojo_users").select("id").eq("auth_user_id", foundId).eq("role", "owner").limit(1),
        ]);
        if (ownProfile || (ownerRows?.length ?? 0) > 0 || foundId === context.userId) {
          await context.supabase.from("dojo_team_members").update({ user_id: member.user_id ?? null }).eq("id", member.id);
          throw new Error(
            "Este e-mail é de uma conta de dono de academia no AMT Dojo Manager e não pode virar login de colaborador. Cadastre outro e-mail para ele.",
          );
        }
        linkedExisting = true;
      }
      userId = foundId;
    } else {
      userId = create.data.user?.id ?? null;
    }

    if (!userId) throw new Error("Não foi possível resolver o usuário criado");

    // 3) vincula ao team_member
    const { error: linkErr } = await context.supabase
      .from("dojo_team_members")
      .update({ user_id: userId, email })
      .eq("id", data.id);
    if (linkErr) throw new Error(linkErr.message);

    // CRÍTICO: a conta de equipe vive em sua própria base (dojo_staff_accounts),
    // vinculada ao dojo pai. Nunca é registrada em dojo_users — colaboradores
    // não são usuários/donos do Dojo Manager e o login deles é independente.
    const { error: saErr } = await supabaseAdmin
      .from("dojo_staff_accounts")
      .upsert(
        {
          owner_id: member.owner_id,
          member_id: member.id,
          auth_user_id: userId,
          email,
          full_name: member.full_name,
          role: member.role,
          status: "active",
        },
        { onConflict: "member_id" },
      );
    if (saErr) throw new Error(saErr.message);

    // Limpa contexto administrativo herdado de versões anteriores — só desta academia (nunca de outros dojos).
    await supabaseAdmin.from("dojo_users").delete().eq("auth_user_id", userId).eq("owner_id", member.owner_id).neq("role", "owner");

    await context.supabase.from("dojo_team_history").insert({
      owner_id: context.userId,
      member_id: data.id,
      event_type: "log",
      description: linkedExisting
        ? "Login vinculado a uma conta que já existia (senha mantida)"
        : member.user_id ? "Senha do login atualizada" : "Login de sistema criado",
      actor_user_id: context.userId,
    });

    return { ok: true, user_id: userId, email, linkedExisting };
  });


/**
 * Público (sem auth): verifica se um e-mail já está cadastrado como membro
 * de equipe em qualquer dojo. Usado pelo fluxo /dojo/auth para impedir
 * que um colaborador crie a própria conta de dono — o login precisa ser
 * criado pelo dono no módulo Equipe.
 */
export const isEmailTeamMember = createServerFn({ method: "POST" })
  .validator((i: unknown) =>
    z.object({ email: z.string().email() }).parse(i),
  )
  .handler(async ({ data }) => {
    const email = data.email.trim().toLowerCase();
    if (!email) return { isTeamMember: false as const };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin
      .from("dojo_team_members")
      .select("id, user_id, status")
      .ilike("email", email)
      .limit(1);
    if (error) throw new Error(error.message);
    const row = rows && rows[0];
    if (!row) return { isTeamMember: false as const };
    return {
      isTeamMember: true as const,
      hasLogin: !!row.user_id,
      status: row.status ?? null,
    };
  });

/**
 * Verifica se o usuário autenticado é um membro de equipe. Se existir uma
 * linha em dojo_team_members com o mesmo e-mail mas sem vínculo com o próprio
 * user_id (ou com status inativo), bloqueia o acesso — o login precisa ser
 * criado pelo dono do dojo dentro do módulo Equipe.
 */
export const checkTeamMemberGate = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: userRes } = await context.supabase.auth.getUser();
    const email = (userRes.user?.email ?? "").trim().toLowerCase();
    if (!email) return { blocked: false as const };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin
      .from("dojo_team_members")
      .select("id, user_id, status, owner_id")
      .ilike("email", email)
      .limit(5);
    if (error) throw new Error(error.message);
    if (!rows || rows.length === 0) return { blocked: false as const };
    // Existe pelo menos uma linha de team_member para este e-mail.
    // Permite acesso somente quando ao menos uma dessas linhas está vinculada
    // ao próprio user_id e ativa.
    const linkedActive = rows.some(
      // Desligado também não entra (antes só "inactive" bloqueava).
      (r) => r.user_id === context.userId && !["inactive", "terminated"].includes(r.status ?? "active"),
    );
    if (linkedActive) return { blocked: false as const };
    const anyLinked = rows.some((r) => !!r.user_id);
    return {
      blocked: true as const,
      reason: anyLinked ? ("inactive" as const) : ("not_provisioned" as const),
    };
  });



export type StaffAcademy = {
  owner_id: string;
  trade_name: string | null;
  legal_name: string | null;
  logo_url: string | null;
  brand_primary: string | null;
  brand_secondary: string | null;
  city: string | null;
  state: string | null;
};

export const getMyTeamPermissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Dono (perfil de academia, identidade owner ou conta própria) tem acesso total;
    // só um vínculo ATIVO de equipe restringe às permissões dadas pelo dono pai.
    const identity = await resolveDojoIdentity(context);
    const { data: academy } = await context.supabase
      .from("dojo_academy_profile")
      .select("owner_id, trade_name, legal_name, logo_url, brand_primary, brand_secondary, city, state")
      .eq("owner_id", identity.ownerId)
      .maybeSingle();

    if (identity.isOwner) {
      return {
        isOwner: true as const,
        permissions: null,
        member: null,
        academy: (academy ?? null) as StaffAcademy | null,
      };
    }

    const row = identity.member;
    // Mesma regra do Portal da Equipe: sem permissões salvas, vale o padrão do cargo (antes o painel bloqueava tudo).
    const { resolveStaffPermissions } = await import("@/lib/dojo/permissions");
    return {
      isOwner: false as const,
      permissions: resolveStaffPermissions(row.permissions as any, row.role) as Record<string, "none" | "read" | "write">,
      member: { id: row.member_id, role: row.role, full_name: row.full_name, owner_id: row.owner_id },
      academy: (academy ?? null) as StaffAcademy | null,
    };
  });


// ============ PAYROLL CONFIG ============

const payrollSchema = z.object({
  member_id: uuid,
  payment_type: z.enum(["fixed", "hourly", "per_class", "percentage", "commission", "contractor", "mei", "autonomous", "other"]),
  base_salary: z.number().nullable().optional(),
  hourly_rate: z.number().nullable().optional(),
  per_class_rate: z.number().nullable().optional(),
  commission_percent: z.number().nullable().optional(),
  commission_on_enrollment: z.number().nullable().optional(),
  commission_on_renewal: z.number().nullable().optional(),
  commission_on_sale: z.number().nullable().optional(),
  bank_name: z.string().nullable().optional(),
  bank_agency: z.string().nullable().optional(),
  bank_account: z.string().nullable().optional(),
  pix_key: z.string().nullable().optional(),
  pix_key_type: z.string().nullable().optional(),
  tax_id: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export const upsertPayrollConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => payrollSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("dojo_team_payroll_config")
      .upsert({ ...data, owner_id: context.userId }, { onConflict: "member_id" });
    if (error) throw new Error(error.message);
    await context.supabase.from("dojo_team_history").insert({
      owner_id: context.userId, member_id: data.member_id,
      event_type: "salary_change", description: "Configuração financeira atualizada",
      after_data: data as never, actor_user_id: context.userId,
    });
    return { ok: true };
  });

// ============ PAYMENTS ============

export const listPayments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    member_id: uuid.optional(),
    month: z.string().optional(), // YYYY-MM
  }).parse(i))
  .handler(async ({ data, context }) => {
    let q = context.supabase.from("dojo_team_payments").select("*, dojo_team_members(full_name, role)").order("created_at", { ascending: false });
    if (data.member_id) q = q.eq("member_id", data.member_id);
    if (data.month) {
      const first = `${data.month}-01`;
      q = q.eq("reference_month", first);
    }
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

const paymentSchema = z.object({
  id: uuid.optional(),
  member_id: uuid,
  kind: z.enum(["salary", "advance", "discount", "bonus", "commission", "overtime", "reimbursement", "other"]),
  reference_month: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  amount: z.number().positive("Informe um valor maior que zero").max(10_000_000),
  hours_worked: z.number().nullable().optional(),
  classes_count: z.number().int().nullable().optional(),
  status: z.enum(["pending", "paid", "canceled"]).optional(),
  due_date: z.string().nullable().optional(),
  paid_at: z.string().nullable().optional(),
  payment_method: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

/**
 * Cada lançamento da folha aparece em Contas a pagar: pendente enquanto não
 * for pago (com o vencimento da folha) e pago no dia do pagamento.
 * Desconto não é saída de caixa (só reduz o líquido) e cancelado sai da lista.
 */
async function ensureExpenseForPayment(supabase: any, ownerId: string, paymentId: string) {
  const { data: pay } = await supabase
    .from("dojo_team_payments")
    .select("id, owner_id, member_id, amount, description, kind, reference_month, due_date, paid_at, status, dojo_team_members(full_name, role, unit_id)")
    .eq("id", paymentId)
    .maybeSingle();
  if (!pay) return;
  if (pay.status === "canceled" || pay.kind === "discount" || !(Number(pay.amount) > 0)) {
    await supabase.from("dojo_expenses").delete().eq("team_payment_id", paymentId);
    return;
  }

  const { data: existing } = await supabase
    .from("dojo_expenses")
    .select("id")
    .eq("team_payment_id", paymentId)
    .maybeSingle();

  const name = pay.dojo_team_members?.full_name ?? "Colaborador";
  const kindLabel: Record<string, string> = {
    salary: "Salário", advance: "Adiantamento", discount: "Desconto",
    bonus: "Bônus", commission: "Comissão", overtime: "Hora extra",
    reimbursement: "Reembolso", other: "Pagamento",
  };
  const description = `${kindLabel[pay.kind] ?? "Pagamento"} — ${name}${pay.description ? ` · ${pay.description}` : ""}`;
  const isPaid = pay.status === "paid";
  const paidAtDate = isPaid && pay.paid_at ? dayISO(pay.paid_at) : null;
  // Pendente: vence na data da folha (ou no fim do mês de referência).
  const due_date =
    pay.due_date ??
    (pay.reference_month ? monthEndISO(String(pay.reference_month).slice(0, 10)) : null) ??
    paidAtDate ??
    todayISO();

  const payload: any = {
    owner_id: ownerId,
    unit_id: pay.dojo_team_members?.unit_id ?? null,
    category: "Folha de pagamento",
    description,
    amount: pay.amount,
    due_date,
    paid_at: isPaid ? (pay.paid_at ?? new Date().toISOString()) : null,
    status: isPaid ? "paid" : "pending",
    team_payment_id: pay.id,
  };

  if (existing) {
    await supabase.from("dojo_expenses").update(payload).eq("id", existing.id);
  } else {
    await supabase.from("dojo_expenses").insert(payload);
  }
}

const PAYMENT_KIND_PT: Record<string, string> = {
  salary: "salário", advance: "adiantamento", discount: "desconto", bonus: "bônus", commission: "comissão",
  overtime: "hora extra", reimbursement: "reembolso", other: "outro",
};

export const upsertPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => paymentSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { id, ...rest } = data;
    let paymentId = id;
    if (id) {
      const { error } = await context.supabase.from("dojo_team_payments").update(rest).eq("id", id);
      if (error) throw new Error(error.message);
    } else {
      const { data: row, error } = await context.supabase.from("dojo_team_payments")
        .insert({ ...rest, owner_id: context.userId }).select("id").single();
      if (error) throw new Error(error.message);
      paymentId = row.id;
      await context.supabase.from("dojo_team_history").insert({
        owner_id: context.userId, member_id: rest.member_id,
        event_type: "payment",
        description: `Lançamento registrado: ${PAYMENT_KIND_PT[rest.kind] ?? rest.kind} de ${Number(rest.amount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}${rest.status === "paid" ? " (pago)" : ""}`,
        after_data: rest as never, actor_user_id: context.userId,
      });
    }
    if (paymentId) await ensureExpenseForPayment(context.supabase, context.userId, paymentId);
    return { id: paymentId };
  });

export const markPaymentPaid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: uuid, paid_at: z.string().optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: cur } = await context.supabase.from("dojo_team_payments").select("status, kind").eq("id", data.id).maybeSingle();
    if (!cur) throw new Error("Lançamento não encontrado");
    if ((cur as any).status === "canceled") throw new Error("Lançamento cancelado não pode ser pago.");
    if ((cur as any).kind === "discount") throw new Error("Desconto não é pago: ele só reduz o salário líquido.");
    const { error } = await context.supabase.from("dojo_team_payments")
      .update({ status: "paid", paid_at: data.paid_at ?? new Date().toISOString() }).eq("id", data.id);
    if (error) throw new Error(error.message);
    await ensureExpenseForPayment(context.supabase, context.userId, data.id);
    return { ok: true };
  });

export const deletePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("dojo_team_payments")
      .update({ status: "canceled" }).eq("id", data.id);
    if (error) throw new Error(error.message);
    await context.supabase.from("dojo_expenses").delete().eq("team_payment_id", data.id);
    return { ok: true };
  });

// ============ AUTO CALC (Agenda-based) ============

function hoursBetween(startTime: string, endTime: string): number {
  const [sh, sm] = String(startTime).split(":").map(Number);
  const [eh, em] = String(endTime).split(":").map(Number);
  const mins = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
  return Math.max(0, mins / 60);
}

/**
 * Ganhos do período conforme o TIPO de pagamento configurado (um só cálculo para o lançamento na ficha e para a
 * prévia da folha). Antes a prévia somava salário + hora + aula sempre: quem mudava de "fixo" para "hora/aula"
 * continuava recebendo o salário antigo junto.
 * Percentual e comissão dependem de receita: entram como lançamento avulso (Comissão).
 */
function earningsFor(cfg: any, hours: number, classes: number) {
  const type = String(cfg?.payment_type ?? "fixed");
  const base = Number(cfg?.base_salary || 0);
  const hourlyRate = Number(cfg?.hourly_rate || 0);
  const perClassRate = Number(cfg?.per_class_rate || 0);
  const r = { type, base: 0, hourlyRate: 0, perClassRate: 0, hourly: 0, perClass: 0 };
  if (type === "fixed") r.base = base;
  else if (type === "hourly") { r.hourlyRate = hourlyRate; r.hourly = hourlyRate * hours; }
  else if (type === "per_class") { r.perClassRate = perClassRate; r.perClass = perClassRate * classes; }
  else if (type === "percentage" || type === "commission") { /* lançado como comissão */ }
  else {
    r.base = base;
    r.hourlyRate = hourlyRate; r.hourly = hourlyRate * hours;
    r.perClassRate = perClassRate; r.perClass = perClassRate * classes;
  }
  return { ...r, total: Math.round((r.base + r.hourly + r.perClass) * 100) / 100 };
}

/** Aulas em que o colaborador foi o professor efetivo (substituto, ou titular travado/atual da turma). */
function isMyOccurrence(o: any, memberId: string) {
  if (o.substitute_teacher_id) return o.substitute_teacher_id === memberId;
  const effective = o.original_teacher_id ?? o.dojo_classes?.teacher_id ?? null;
  return effective === memberId;
}

export const computeMemberEarnings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z.object({
      member_id: uuid,
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    if (data.from > data.to) throw new Error("A data inicial não pode ser depois da final.");
    // Garante as aulas do período na agenda antes de contar.
    const { materializeOccurrences } = await import("@/lib/dojo/class-occurrences.server");
    await materializeOccurrences(context.supabase, context.userId, data.from, data.to).catch(() => 0);

    const [{ data: cfg }, { data: occs }] = await Promise.all([
      context.supabase.from("dojo_team_payroll_config").select("*").eq("member_id", data.member_id).maybeSingle(),
      context.supabase
        .from("dojo_class_occurrences")
        .select("id, start_time, end_time, original_teacher_id, substitute_teacher_id, status, dojo_classes(teacher_id)")
        .gte("occurrence_date", data.from)
        .lte("occurrence_date", data.to)
        .neq("status", "canceled")
        .limit(5000),
    ]);

    const mine = (occs ?? []).filter((o: any) => isMyOccurrence(o, data.member_id));
    const classes = mine.length;
    const hours = mine.reduce((s: number, o: any) => {
      if (!o.start_time || !o.end_time) return s;
      return s + hoursBetween(o.start_time, o.end_time);
    }, 0);

    const c: any = cfg ?? {};
    const e = earningsFor(c, hours, classes);
    return {
      payment_type: e.type,
      has_config: !!cfg,
      base_salary: e.base,
      hourly_rate: e.hourlyRate,
      per_class_rate: e.perClassRate,
      commission_percent: Number(c.commission_percent || 0),
      classes,
      hours: Number(hours.toFixed(2)),
      suggested_amount: e.total,
    };
  });

// ============ PAYROLL CLOSING ============

function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  const start = utcCalendarISO(new Date(Date.UTC(y, m - 1, 1)));
  const end = utcCalendarISO(new Date(Date.UTC(y, m, 1)));
  return { start, end };
}

export const computePayrollPreview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }).parse(i))
  .handler(async ({ data, context }) => {
    const { start, end } = monthBounds(data.month);
    // As aulas do mês precisam existir para contar hora/aula e por aula.
    const { materializeOccurrences } = await import("@/lib/dojo/class-occurrences.server");
    await materializeOccurrences(context.supabase, context.userId, start, monthEndISO(start)).catch(() => 0);
    const [{ data: members }, { data: configs }, { data: occs }, { data: att }, { data: existing }] =
      await Promise.all([
        context.supabase
          .from("dojo_team_members")
          .select("id, full_name, role, status")
          .in("status", ["active", "leave", "vacation"]),
        context.supabase.from("dojo_team_payroll_config").select("*"),
        context.supabase
          .from("dojo_class_occurrences")
          .select("id, start_time, end_time, original_teacher_id, substitute_teacher_id, status, dojo_classes(teacher_id)")
          .gte("occurrence_date", start)
          .lt("occurrence_date", end)
          .neq("status", "canceled")
          .limit(10000),
        context.supabase
          .from("dojo_team_attendance")
          .select("member_id, hours_worked")
          .gte("work_date", start)
          .lt("work_date", end),
        context.supabase
          .from("dojo_team_payments")
          .select("member_id, kind, amount, status")
          .eq("reference_month", start),
      ]);

    const configByMember = new Map((configs ?? []).map((c: any) => [c.member_id, c]));
    const rows = (members ?? []).map((m: any) => {
      const cfg: any = configByMember.get(m.id) ?? {};
      const myOccs = (occs ?? []).filter((o: any) => isMyOccurrence(o, m.id));
      const classes = myOccs.length;
      const scheduleHours = myOccs.reduce((s: number, o: any) => {
        if (!o.start_time || !o.end_time) return s;
        return s + hoursBetween(o.start_time, o.end_time);
      }, 0);
      const attHours = (att ?? [])
        .filter((a: any) => a.member_id === m.id)
        .reduce((s: number, a: any) => s + Number(a.hours_worked || 0), 0);
      const hours = attHours > 0 ? attHours : scheduleHours;

      const e = earningsFor(cfg, hours, classes);
      const proposed = e.total;

      const rowsForMember = (existing ?? []).filter((e: any) => e.member_id === m.id);
      const advances = rowsForMember
        .filter((e: any) => e.kind === "advance" && e.status !== "canceled")
        .reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
      const discounts = rowsForMember
        .filter((e: any) => e.kind === "discount" && e.status !== "canceled")
        .reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
      const bonuses = rowsForMember
        .filter(
          (e: any) =>
            ["bonus", "commission", "overtime", "reimbursement"].includes(e.kind) &&
            e.status !== "canceled",
        )
        .reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
      const alreadyClosed = rowsForMember.some(
        (e: any) => e.kind === "salary" && e.status !== "canceled",
      );

      // Bônus, comissão, hora extra e reembolso já são lançamentos próprios (cada um vira uma conta a pagar):
      // somá-los ao salário pagava duas vezes. O salário líquido desconta só adiantamentos e descontos.
      const net = Math.max(0, Math.round((proposed - advances - discounts) * 100) / 100);

      return {
        member_id: m.id,
        full_name: m.full_name,
        role: m.role,
        status: m.status,
        payment_type: cfg.payment_type ?? null,
        base: e.base,
        hourly_rate: e.hourlyRate,
        per_class_rate: e.perClassRate,
        hours: Number(hours.toFixed(2)),
        classes,
        earnings: proposed,
        bonuses,
        advances,
        discounts,
        net,
        month_total: Math.round((net + bonuses) * 100) / 100,
        already_closed: alreadyClosed,
        has_config: Object.keys(cfg).length > 0,
      };
    });

    return rows;
  });

export const closePayrollMonth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        month: z.string().regex(/^\d{4}-\d{2}$/),
        entries: z
          .array(
            z.object({
              member_id: uuid,
              amount: z.number().nonnegative(),
              description: z.string().optional(),
              hours_worked: z.number().nullable().optional(),
              classes_count: z.number().int().nullable().optional(),
              due_date: z.string().nullable().optional(),
            }),
          )
          .min(1),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { start } = monthBounds(data.month);
    const { data: existing } = await context.supabase
      .from("dojo_team_payments")
      .select("member_id")
      .eq("reference_month", start)
      .eq("kind", "salary")
      .neq("status", "canceled");
    const closedSet = new Set((existing ?? []).map((r: any) => r.member_id));

    const rows = data.entries
      .filter((e) => !closedSet.has(e.member_id) && e.amount > 0)
      .map((e) => ({
        owner_id: context.userId,
        member_id: e.member_id,
        kind: "salary" as const,
        reference_month: start,
        description: e.description ?? `Folha ${data.month}`,
        amount: e.amount,
        hours_worked: e.hours_worked ?? null,
        classes_count: e.classes_count ?? null,
        due_date: e.due_date ?? null,
        status: "pending" as const,
      }));

    if (rows.length === 0) return { created: 0, skipped: data.entries.length };

    const { data: inserted, error } = await context.supabase.from("dojo_team_payments").insert(rows).select("id");
    if (error) throw new Error(error.message);
    // Folha fechada já entra em Contas a pagar (pendente).
    for (const r of (inserted ?? []) as Array<{ id: string }>) {
      await ensureExpenseForPayment(context.supabase, context.userId, r.id);
    }
    return { created: rows.length, skipped: data.entries.length - rows.length };
  });

// ============ ATTENDANCE ============

export const listTeamAttendance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    member_id: uuid.optional(),
    month: z.string().optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    let q = context.supabase.from("dojo_team_attendance").select("*, dojo_team_members(full_name)").order("work_date", { ascending: false });
    if (data.member_id) q = q.eq("member_id", data.member_id);
    if (data.month) {
      const [y, m] = data.month.split("-").map(Number);
      const start = calendarISO(new Date(y, m - 1, 1));
      const end = calendarISO(new Date(y, m, 1));
      q = q.gte("work_date", start).lt("work_date", end);
    }
    const { data: rows, error } = await q.limit(500);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const recordAttendance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    id: uuid.optional(),
    member_id: uuid,
    work_date: z.string(),
    clock_in: z.string().nullable().optional(),
    clock_out: z.string().nullable().optional(),
    break_minutes: z.number().int().min(0).optional(),
    hours_worked: z.number().nullable().optional(),
    justification: z.string().nullable().optional(),
    status: z.enum(["present", "absent", "late", "justified", "leave", "holiday"]).optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { id, ...rest } = data;
    if (id) {
      const { error } = await context.supabase.from("dojo_team_attendance").update(rest).eq("id", id);
      if (error) throw new Error(error.message);
      return { id };
    }
    const { data: row, error } = await context.supabase.from("dojo_team_attendance")
      .insert({ ...rest, owner_id: context.userId }).select("id").single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

// ============ DOCUMENTS ============

export const listTeamDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ member_id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.from("dojo_team_documents")
      .select("*").eq("member_id", data.member_id).is("archived_at", null)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    // Arquivos no bucket privado abrem por link assinado (1 h); URLs externas/antigas seguem como estão.
    return Promise.all(
      (rows ?? []).map(async (r: any) => {
        const path = privateDocPath(r.file_url);
        if (!path) return { ...r, open_url: r.file_url, is_private: false };
        const { data: signed } = await context.supabase.storage.from(TEAM_DOCS_BUCKET).createSignedUrl(path, 3600);
        return { ...r, open_url: signed?.signedUrl ?? null, is_private: true };
      }),
    );
  });

/** Documentos da equipe ficam no bucket privado `dojo-documents`, na pasta do dono (`<owner>/team/<membro>/…`). */
export const TEAM_DOCS_BUCKET = "dojo-documents";
const PRIVATE_PREFIX = `storage:${TEAM_DOCS_BUCKET}/`;
function privateDocPath(fileUrl?: string | null) {
  return fileUrl && fileUrl.startsWith(PRIVATE_PREFIX) ? fileUrl.slice(PRIVATE_PREFIX.length) : null;
}

export const addTeamDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    member_id: uuid,
    kind: z.enum(["contract", "rg", "cpf", "proof", "certificate", "course", "diploma", "other"]),
    title: z.string().trim().min(1).max(200),
    file_url: z.string().url().or(z.string().regex(/^storage:dojo-documents\/[^\s]+$/)),
    file_size: z.number().optional(),
    mime_type: z.string().optional(),
    notes: z.string().optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    // Arquivo privado só pode estar na pasta do próprio dono (a policy do bucket também exige isso).
    const p = privateDocPath(data.file_url);
    if (p && !p.startsWith(`${context.userId}/`)) throw new Error("Arquivo inválido");
    const { data: row, error } = await context.supabase.from("dojo_team_documents")
      .insert({ ...data, owner_id: context.userId }).select("id").single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const archiveTeamDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("dojo_team_documents")
      .update({ archived_at: new Date().toISOString() }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ SIGNATURES (for certificates integration) ============

export const upsertSignature = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    member_id: uuid,
    signature_url: z.string().url(),
    display_name: z.string().min(1),
    role_label: z.string().nullable().optional(),
    belt_label: z.string().nullable().optional(),
    can_sign_certificates: z.boolean().optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("dojo_team_signatures")
      .upsert({ ...data, owner_id: context.userId }, { onConflict: "member_id" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listCertificateSigners = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("dojo_team_signatures")
      .select("*, dojo_team_members(full_name, role, status)")
      .eq("can_sign_certificates", true);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

// ============ HISTORY ============

export const listTeamHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ member_id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.from("dojo_team_history")
      .select("*").eq("member_id", data.member_id).order("created_at", { ascending: false }).limit(200);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

// ============ DASHBOARD ============

export const getTeamDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: members } = await context.supabase
      .from("dojo_team_members").select("id, role, status, birth_date, full_name, photo_url");

    // Mês no fuso do Brasil (no servidor, UTC, a virada do mês chegava 3h antes).
    const today = todayISO();
    const monthStart = `${today.slice(0, 7)}-01`;
    const nextMonth = addMonthsISO(monthStart, 1);

    const { data: payments } = await context.supabase
      .from("dojo_team_payments").select("amount, status, kind")
      .gte("reference_month", monthStart).lt("reference_month", nextMonth);

    const list = members ?? [];
    const active = list.filter((m) => m.status === "active");
    const byRole = (r: string) => active.filter((m) => m.role === r).length;

    const currentMonth = today.slice(5, 7);
    const birthdays = list.filter(
      (m) => m.birth_date && String(m.birth_date).slice(5, 7) === currentMonth && m.status !== "terminated",
    );

    // Saída de caixa da folha: sem cancelados e sem descontos (desconto só reduz o líquido).
    const outflow = (payments ?? []).filter((p) => p.status !== "canceled" && p.kind !== "discount");
    const payroll = outflow.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const payrollPaid = outflow.filter((p) => p.status === "paid").reduce((s, p) => s + Number(p.amount || 0), 0);
    const payrollPending = payroll - payrollPaid;

    return {
      total: list.length,
      active_total: active.length,
      teachers: byRole("teacher"),
      instructors: byRole("instructor"),
      receptionists: byRole("receptionist"),
      admins: byRole("admin") + byRole("manager"),
      birthdays,
      payroll_month_total: payroll,
      payroll_month_paid: payrollPaid,
      payroll_month_pending: payrollPending,
    };
  });
