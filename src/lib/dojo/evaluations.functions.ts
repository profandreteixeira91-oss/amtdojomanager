import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { brDayStart, monthStartISO, todayISO, addMonthsISO, dayISO } from "@/lib/dates";
import {
  normalizeStructure,
  sanitizeScores,
  sessionTemplate,
  snapshotOf,
  summarize,
  totalPoints,
  type Structure,
} from "@/lib/dojo/evaluation-scoring";

// Regras de nota, cópia do modelo e resultado sugerido: src/lib/dojo/evaluation-scoring.ts (mesmas da tela).

const UUID = z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, "UUID inválido");
const BELT = "name,color_hex,stripe_hex,max_degrees,modality,visual,variants";

// ---------- Types (compat) ----------
export type EvalCriterion = Structure["categories"][number]["criteria"][number];
export type EvalCategoryNode = Structure["categories"][number];
export type EvalStructure = Structure;

// ---------- Templates ----------
export const listEvalTemplates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("dojo_evaluations")
      .select(`id,title,method,modality,version,active,total_score,passing_score,structure,belt_id,end_belt_id,degree,auto_graduate,updated_at,belt:dojo_belts!dojo_evaluations_belt_id_fkey(${BELT}),end_belt:dojo_belts!dojo_evaluations_end_belt_id_fkey(${BELT})`)
      .eq("owner_id", context.userId)
      .eq("is_library", false)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listLibraryTemplates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("dojo_evaluations")
      .select("id,title,method,modality,description,structure,total_score,passing_score")
      .eq("is_library", true)
      .order("modality", { ascending: true })
      .order("title", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getEvalTemplate = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: UUID }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("dojo_evaluations")
      .select(`*, belt:dojo_belts!dojo_evaluations_belt_id_fkey(${BELT})`)
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);
    const { count } = await context.supabase
      .from("dojo_eval_sessions")
      .select("id", { count: "exact", head: true })
      .eq("template_id", data.id);
    return { ...row, sessions_count: count ?? 0 };
  });

const criterionSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().max(200),
  description: z.string().max(1000).optional().nullable(),
  weight: z.number().min(0).max(100),
  max_score: z.number().min(0).max(10000),
  min_score: z.number().min(0).max(10000),
  required: z.boolean(),
  eliminatory: z.boolean(),
  techniques: z.array(z.string()).default([]),
  library_id: z.string().optional().nullable(),
});
const structureSchema = z.object({
  categories: z.array(z.object({
    id: z.string().min(1).max(64),
    name: z.string().max(120),
    weight: z.number().min(0).max(100),
    library_id: z.string().optional().nullable(),
    criteria: z.array(criterionSchema),
  })),
});

export const saveEvalTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    id: UUID.optional(),
    title: z.string().trim().min(1, "Informe o nome do modelo").max(200),
    description: z.string().max(2000).optional().nullable(),
    modality: z.string().max(80).optional().nullable(),
    category: z.string().max(80).optional().nullable(),
    belt_id: UUID.optional().nullable(),
    end_belt_id: UUID.optional().nullable(),
    degree: z.number().int().min(0).max(10).default(0),
    teacher_id: UUID.optional().nullable(),
    min_training_months: z.number().int().min(0).optional().nullable(),
    min_attendance: z.number().int().min(0).optional().nullable(),
    observations: z.string().max(4000).optional().nullable(),
    method: z.enum(["numeric", "checklist", "pass_fail", "scale", "rubric", "concept"]).default("numeric"),
    scale: z.record(z.string(), z.any()).optional(),
    structure: structureSchema,
    passing_score: z.number().min(0).optional().nullable(),
    active: z.boolean().optional(),
    auto_graduate: z.boolean().optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const structure = normalizeStructure(data.structure);
    for (const c of structure.categories) {
      for (const cr of c.criteria) {
        if (cr.max_score <= cr.min_score) throw new Error(`O critério "${cr.name}" precisa valer mais pontos que a nota mínima dele.`);
      }
    }
    const total = totalPoints(structure);
    if (data.passing_score != null && data.passing_score > total) {
      throw new Error(`A nota mínima (${data.passing_score}) é maior que o total de pontos do modelo (${total}).`);
    }
    if (data.auto_graduate && !data.end_belt_id) throw new Error("Para graduar ao aprovar, escolha a faixa de destino.");

    const payload = {
      title: data.title,
      description: data.description ?? null,
      modality: data.modality ?? null,
      category: data.category ?? null,
      belt_id: data.belt_id ?? null,
      end_belt_id: data.end_belt_id ?? null,
      degree: data.degree,
      teacher_id: data.teacher_id ?? null,
      min_training_months: data.min_training_months ?? null,
      min_attendance: data.min_attendance ?? null,
      observations: data.observations ?? null,
      method: data.method,
      scale: data.scale ?? {},
      structure,
      passing_score: data.passing_score ?? null,
      total_score: total,
      active: data.active ?? true,
      auto_graduate: data.auto_graduate ?? false,
      items: [],
      is_library: false,
    };
    const select = `*, belt:dojo_belts!dojo_evaluations_belt_id_fkey(${BELT})`;
    if (data.id) {
      // Versão sobe quando a estrutura ou a nota mínima mudam (avaliações já criadas guardam a cópia da versão delas).
      const { data: cur } = await context.supabase
        .from("dojo_evaluations").select("structure, passing_score, version").eq("id", data.id).maybeSingle();
      const changed = !!cur && (JSON.stringify(normalizeStructure(cur.structure)) !== JSON.stringify(structure)
        || Number(cur.passing_score ?? -1) !== Number(payload.passing_score ?? -1));
      const { data: row, error } = await context.supabase
        .from("dojo_evaluations")
        .update({ ...payload, ...(changed ? { version: Number(cur?.version ?? 1) + 1 } : {}) } as never)
        .eq("id", data.id)
        .select(select)
        .single();
      if (error) throw new Error(error.message);
      return row;
    }
    const { data: row, error } = await context.supabase
      .from("dojo_evaluations")
      .insert({ ...payload, owner_id: context.userId, version: 1 } as never)
      .select(select).single();
    if (error) throw new Error(error.message);
    return row;
  });

export const duplicateEvalTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: UUID }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: src, error } = await context.supabase
      .from("dojo_evaluations").select("*").eq("id", data.id).single();
    if (error) throw new Error(error.message);
    const structure = normalizeStructure(src.structure);
    const copy: Record<string, unknown> = {
      owner_id: context.userId,
      is_library: false,
      parent_template_id: src.id,
      title: src.is_library ? src.title.replace(/ — .*/, "") : `${src.title} (cópia)`,
      description: src.description,
      modality: src.modality,
      category: src.category,
      // Faixas da biblioteca não são do dojo: o dono escolhe as dele no editor.
      belt_id: src.is_library ? null : src.belt_id,
      end_belt_id: src.is_library ? null : src.end_belt_id,
      degree: src.degree,
      teacher_id: null,
      min_training_months: src.min_training_months,
      min_attendance: src.min_attendance,
      observations: src.observations,
      method: src.method,
      scale: src.scale,
      structure,
      passing_score: src.passing_score,
      total_score: totalPoints(structure),
      active: true,
      version: 1,
      items: src.items ?? [],
      auto_graduate: false,
    };
    const { data: row, error: e2 } = await context.supabase
      .from("dojo_evaluations").insert(copy as never)
      .select(`*, belt:dojo_belts!dojo_evaluations_belt_id_fkey(${BELT})`)
      .single();
    if (e2) throw new Error(e2.message);
    return row;
  });

export const deleteEvalTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: UUID }).parse(i))
  .handler(async ({ data, context }) => {
    // As avaliações já feitas guardam a cópia do modelo (template_snapshot): excluir o modelo não as altera.
    const { error } = await context.supabase
      .from("dojo_evaluations").delete().eq("id", data.id).eq("owner_id", context.userId).eq("is_library", false);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Categories ----------
export const listEvalCategories = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("dojo_eval_categories").select("*")
      .eq("owner_id", context.userId)
      .order("order_index").order("name");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const saveEvalCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    id: UUID.optional(),
    name: z.string().trim().min(1).max(120),
    description: z.string().max(500).optional().nullable(),
    icon: z.string().max(40).optional().nullable(),
    color: z.string().max(20).optional().nullable(),
    order_index: z.number().int().optional(),
    archived: z.boolean().optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const payload = {
      name: data.name,
      description: data.description ?? null,
      icon: data.icon ?? null,
      color: data.color ?? null,
      order_index: data.order_index ?? 0,
      archived: data.archived ?? false,
    };
    if (data.id) {
      const { error } = await context.supabase.from("dojo_eval_categories").update(payload).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    const { data: row, error } = await context.supabase
      .from("dojo_eval_categories").insert({ ...payload, owner_id: context.userId })
      .select("id").single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const deleteEvalCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: UUID }).parse(i))
  .handler(async ({ data, context }) => {
    // Técnicas da categoria ficam sem categoria (FK on delete set null).
    const { error } = await context.supabase.from("dojo_eval_categories").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Techniques ----------
export const listEvalTechniques = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("dojo_eval_techniques")
      .select("*, category:dojo_eval_categories(name,color)")
      .eq("owner_id", context.userId)
      .order("name");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const saveEvalTechnique = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    id: UUID.optional(),
    name: z.string().trim().min(1).max(200),
    description: z.string().max(2000).optional().nullable(),
    category_id: UUID.optional().nullable(),
    image_url: z.string().url().optional().nullable().or(z.literal("")),
    video_id: UUID.optional().nullable(),
    default_score: z.number().min(0).max(1000).default(10),
    required: z.boolean().optional(),
    estimated_seconds: z.number().int().min(0).optional().nullable(),
    tags: z.array(z.string()).optional(),
    observations: z.string().max(2000).optional().nullable(),
    archived: z.boolean().optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const payload = {
      name: data.name,
      description: data.description ?? null,
      category_id: data.category_id ?? null,
      image_url: data.image_url || null,
      video_id: data.video_id ?? null,
      default_score: data.default_score,
      required: data.required ?? false,
      estimated_seconds: data.estimated_seconds ?? null,
      tags: data.tags ?? [],
      observations: data.observations ?? null,
      archived: data.archived ?? false,
    };
    if (data.id) {
      const { error } = await context.supabase.from("dojo_eval_techniques").update(payload).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    const { data: row, error } = await context.supabase
      .from("dojo_eval_techniques").insert({ ...payload, owner_id: context.userId })
      .select("id").single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const deleteEvalTechnique = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: UUID }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("dojo_eval_techniques").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Sessions ----------
const SESSION_LIST =
  "id,status,result,total_score,max_score,percentage,scheduled_at,started_at,finished_at,created_at,updated_at,student_id,template_id,template_snapshot,scores,graduation_id," +
  `student:dojo_students(id,full_name,photo_url,current_belt_id,belt:dojo_belts(${BELT}))`;

export const listEvalSessions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    status: z.string().optional(),
    open: z.boolean().optional(),
    student_id: UUID.optional(),
    limit: z.number().int().min(1).max(1000).optional(),
  }).optional().parse(i))
  .handler(async ({ data, context }) => {
    let q = context.supabase
      .from("dojo_eval_sessions")
      .select(SESSION_LIST)
      .eq("owner_id", context.userId)
      .order("updated_at", { ascending: false })
      .limit(data?.limit ?? 500);
    if (data?.status) q = q.eq("status", data.status);
    if (data?.open === true) q = q.neq("status", "done");
    if (data?.open === false) q = q.eq("status", "done");
    if (data?.student_id) q = q.eq("student_id", data.student_id);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    // Resumo leve para a lista (progresso e título vêm da cópia do modelo)
    return (rows ?? []).map((r: any) => {
      const tpl = sessionTemplate(r);
      const answered = Object.keys(r.scores ?? {}).length;
      const count = tpl ? tpl.structure.categories.reduce((s, c) => s + c.criteria.length, 0) : 0;
      const { scores: _s, template_snapshot: _t, ...rest } = r;
      return { ...rest, template_title: tpl?.title ?? "Modelo excluído", method: tpl?.method ?? "numeric", answered, criteria_count: count };
    });
  });

export const getEvalSession = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: UUID }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("dojo_eval_sessions")
      .select(`*, student:dojo_students(id,full_name,photo_url,current_belt_id,current_degree,belt:dojo_belts(${BELT})), template:dojo_evaluations(*)`)
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);
    const tpl = sessionTemplate(row as any);
    let endBelt = null;
    if (tpl?.end_belt_id) {
      const { data: b } = await context.supabase.from("dojo_belts").select(`id,${BELT}`).eq("id", tpl.end_belt_id).maybeSingle();
      endBelt = b;
    }
    const { data: plan } = await context.supabase.from("dojo_eval_plans").select("*").eq("session_id", data.id).maybeSingle();
    return { ...row, tpl, end_belt: endBelt, plan };
  });

type CreateInput = { template_id: string; student_ids: string[]; scheduled_at?: string | null };

/** Cria uma avaliação por aluno (um ou vários de uma vez, ex.: dia de exame), com a cópia do modelo. */
async function createSessions(supabase: any, userId: string, data: CreateInput) {
  const { data: tpl, error: tErr } = await supabase
    .from("dojo_evaluations").select("*").eq("id", data.template_id).eq("owner_id", userId).maybeSingle();
  if (tErr) throw new Error(tErr.message);
  if (!tpl) throw new Error("Modelo não encontrado.");
  const snapshot = snapshotOf(tpl);
  if (snapshot.structure.categories.every((c) => c.criteria.length === 0)) {
    throw new Error("Este modelo ainda não tem critérios. Abra o modelo e adicione o que será avaliado.");
  }
  const { data: studs } = await supabase
    .from("dojo_students").select("id").in("id", data.student_ids).is("cancelled_at", null);
  const ids = ((studs ?? []) as Array<{ id: string }>).map((s) => s.id);
  if (!ids.length) throw new Error("Nenhum aluno ativo selecionado.");
  const scheduled = data.scheduled_at ? new Date(data.scheduled_at).toISOString() : null;
  const rows = ids.map((sid) => ({
    owner_id: userId,
    template_id: tpl.id,
    template_snapshot: snapshot,
    student_id: sid,
    evaluator_id: userId,
    scheduled_at: scheduled,
    status: scheduled ? "scheduled" : "draft",
    scores: {},
    total_score: 0,
    max_score: snapshot.total_score,
    percentage: 0,
  }));
  const { data: created, error } = await supabase.from("dojo_eval_sessions").insert(rows as never).select("id, student_id");
  if (error) throw new Error(error.message);
  const list = (created ?? []) as Array<{ id: string; student_id: string }>;
  if (scheduled) {
    try {
      const { safeNotifyStudent } = await import("@/lib/push/push.server");
      const when = new Date(scheduled).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      for (const r of list) {
        await safeNotifyStudent(r.student_id, { title: "Avaliação agendada 📋", body: `${snapshot.title} em ${when}`, url: "/app/evaluations", tag: `eval-session-${r.id}` }, "evaluation");
      }
    } catch {}
  }
  return { ids: list.map((r) => r.id) };
}

export const createEvalSessions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    template_id: UUID,
    student_ids: z.array(UUID).min(1, "Escolha pelo menos um aluno").max(200),
    scheduled_at: z.string().optional().nullable(),
  }).parse(i))
  .handler(async ({ data, context }) => createSessions(context.supabase, context.userId, data));

/** Compat: cria uma avaliação para um aluno. */
export const createEvalSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ template_id: UUID, student_id: UUID, scheduled_at: z.string().optional().nullable() }).parse(i))
  .handler(async ({ data, context }) => {
    const res = await createSessions(context.supabase, context.userId, { template_id: data.template_id, student_ids: [data.student_id], scheduled_at: data.scheduled_at });
    return { id: res.ids[0] };
  });

async function loadOwnSession(supabase: any, userId: string, id: string) {
  const { data: sess, error } = await supabase
    .from("dojo_eval_sessions").select("*, template:dojo_evaluations(*)").eq("id", id).eq("owner_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!sess) throw new Error("Avaliação não encontrada.");
  const tpl = sessionTemplate(sess);
  if (!tpl) throw new Error("O modelo desta avaliação foi excluído e ela não tem cópia guardada.");
  return { sess, tpl };
}

/** Salva o andamento (notas, observações, data). Avaliação concluída não muda: use "Reabrir". */
export const updateEvalSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    id: UUID,
    scores: z.record(z.string(), z.any()).optional(),
    observations: z.string().max(4000).optional().nullable(),
    scheduled_at: z.string().optional().nullable(),
    // compat: valores antigos enviados pela tela anterior
    status: z.string().optional(),
    attachments: z.array(z.any()).optional(),
    started_at: z.string().optional().nullable(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { sess, tpl } = await loadOwnSession(context.supabase, context.userId, data.id);
    if (sess.status === "done") throw new Error("Esta avaliação já foi concluída. Use “Reabrir” para corrigir.");
    const patch: Record<string, unknown> = {};
    if (!sess.template_snapshot) patch.template_snapshot = tpl; // avaliações antigas passam a ter a cópia
    if (data.observations !== undefined) patch.observations = data.observations;
    if (data.attachments !== undefined) patch.attachments = data.attachments;
    if (data.scheduled_at !== undefined) {
      patch.scheduled_at = data.scheduled_at ? new Date(data.scheduled_at).toISOString() : null;
      if (sess.status === "draft" || sess.status === "scheduled") patch.status = data.scheduled_at ? "scheduled" : "draft";
    }
    if (data.scores !== undefined) {
      const scores = sanitizeScores(tpl.structure, data.scores);
      const sum = summarize(tpl.structure, scores, tpl.passing_score);
      patch.scores = scores;
      patch.total_score = sum.points;
      patch.max_score = sum.maxPoints;
      patch.percentage = sum.percentage;
      if (Object.keys(scores).length > 0 && sess.status !== "in_progress") {
        patch.status = "in_progress";
        patch.started_at = sess.started_at ?? new Date().toISOString();
      }
    }
    const { error } = await context.supabase.from("dojo_eval_sessions").update(patch as never).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true, savedAt: new Date().toISOString() };
  });

/**
 * Conclui a avaliação: grava as notas (calculadas no servidor), o resultado (o sugerido pelas regras, salvo escolha
 * do professor), o retorno ao aluno e, se pedido, a graduação — uma única vez por avaliação.
 */
export const finishEvalSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    id: UUID,
    result: z.enum(["approved", "failed", "review", "conditional"]).optional(),
    scores: z.record(z.string(), z.any()).optional(),
    observations: z.string().max(4000).optional().nullable(),
    feedback: z.object({
      strong_points: z.string().max(4000).optional().nullable(),
      improvement_points: z.string().max(4000).optional().nullable(),
      comments: z.string().max(4000).optional().nullable(),
      next_evaluation_at: z.string().optional().nullable(),
    }).optional(),
    register_graduation: z.boolean().optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { sess, tpl } = await loadOwnSession(context.supabase, context.userId, data.id);
    if (sess.status === "done") throw new Error("Esta avaliação já foi concluída.");
    const scores = sanitizeScores(tpl.structure, data.scores ?? sess.scores);
    const sum = summarize(tpl.structure, scores, tpl.passing_score);
    if (sum.answered === 0) throw new Error("Dê a nota de pelo menos um critério antes de concluir.");
    if (sum.requiredMissing.length) {
      throw new Error(`Faltam critérios obrigatórios: ${sum.requiredMissing.map((c) => c.name).join(", ")}.`);
    }
    const result = data.result ?? sum.suggested;
    if (!result) throw new Error("Escolha o resultado da avaliação.");

    const now = new Date().toISOString();
    const { error } = await context.supabase.from("dojo_eval_sessions").update({
      status: "done",
      result,
      finished_at: now,
      started_at: sess.started_at ?? now,
      scores,
      total_score: sum.points,
      max_score: sum.maxPoints,
      percentage: sum.percentage,
      template_snapshot: tpl,
      ...(data.observations !== undefined ? { observations: data.observations } : {}),
    } as never).eq("id", data.id);
    if (error) throw new Error(error.message);

    if (data.feedback) {
      const fb = data.feedback;
      const payload = {
        owner_id: context.userId,
        session_id: data.id,
        strong_points: fb.strong_points || null,
        improvement_points: fb.improvement_points || null,
        comments: fb.comments || null,
        next_evaluation_at: fb.next_evaluation_at || null,
      };
      const { data: existing } = await context.supabase.from("dojo_eval_plans").select("id").eq("session_id", data.id).maybeSingle();
      const { error: pErr } = existing
        ? await context.supabase.from("dojo_eval_plans").update(payload).eq("id", existing.id)
        : await context.supabase.from("dojo_eval_plans").insert(payload);
      if (pErr) console.warn("[avaliações] retorno ao aluno:", pErr.message);
    }

    // Graduação: só aprovado (ou com ressalvas), com faixa de destino, e uma vez por avaliação.
    let graduationId: string | null = sess.graduation_id ?? null;
    const wantsGrad = data.register_graduation ?? tpl.auto_graduate;
    if (wantsGrad && !graduationId && tpl.end_belt_id && (result === "approved" || result === "conditional")) {
      const { data: grad, error: gradErr } = await context.supabase.from("dojo_graduations").insert({
        owner_id: context.userId,
        student_id: sess.student_id,
        belt_id: tpl.end_belt_id,
        degree: tpl.degree ?? 0,
        graduation_date: todayISO(),
        notes: `Aprovado na avaliação “${tpl.title}”`,
      } as never).select("id").single();
      if (gradErr) console.warn("[avaliações] graduação:", gradErr.message);
      else {
        graduationId = grad.id;
        await context.supabase.from("dojo_eval_sessions").update({ graduation_id: grad.id } as never).eq("id", data.id);
      }
    }

    try {
      const { safeNotifyStudent } = await import("@/lib/push/push.server");
      const map: Record<string, { title: string; body: string }> = {
        approved: { title: "Avaliação aprovada 🏆", body: "Parabéns! Você foi aprovado(a). Toque para ver o retorno do professor." },
        failed: { title: "Resultado da avaliação", body: "Sua avaliação foi concluída. Toque para ver os detalhes e o retorno do professor." },
        review: { title: "Avaliação em revisão", body: "Seu professor está revisando sua avaliação." },
        conditional: { title: "Aprovação com ressalvas", body: "Você foi aprovado(a) com ressalvas. Confira o retorno do professor." },
      };
      await safeNotifyStudent(sess.student_id, { ...(map[result] ?? map.failed), url: "/app/evaluations", tag: `eval-finish-${data.id}` }, "evaluation");
    } catch {}
    return { ok: true, result, percentage: sum.percentage, graduation_id: graduationId };
  });

/** Reabre uma avaliação concluída para correção. A graduação já registrada (se houver) é mantida. */
export const reopenEvalSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: UUID }).parse(i))
  .handler(async ({ data, context }) => {
    const { sess } = await loadOwnSession(context.supabase, context.userId, data.id);
    if (sess.status !== "done") return { ok: true };
    const { error } = await context.supabase.from("dojo_eval_sessions")
      .update({ status: "in_progress", result: null, finished_at: null } as never).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true, had_graduation: !!sess.graduation_id };
  });

export const deleteEvalSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: UUID }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("dojo_eval_sessions").delete().eq("id", data.id).eq("owner_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Plans (retorno ao aluno) ----------
export const getEvalPlan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ session_id: UUID }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: row } = await context.supabase
      .from("dojo_eval_plans").select("*").eq("session_id", data.session_id).maybeSingle();
    return row;
  });

export const saveEvalPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({
    session_id: UUID,
    strong_points: z.string().optional().nullable(),
    improvement_points: z.string().optional().nullable(),
    recommended_techniques: z.array(UUID).optional(),
    recommended_videos: z.array(UUID).optional(),
    comments: z.string().optional().nullable(),
    next_evaluation_at: z.string().optional().nullable(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const payload = {
      owner_id: context.userId,
      session_id: data.session_id,
      strong_points: data.strong_points ?? null,
      improvement_points: data.improvement_points ?? null,
      recommended_techniques: data.recommended_techniques ?? [],
      recommended_videos: data.recommended_videos ?? [],
      comments: data.comments ?? null,
      next_evaluation_at: data.next_evaluation_at ?? null,
    };
    const { data: existing } = await context.supabase
      .from("dojo_eval_plans").select("id").eq("session_id", data.session_id).maybeSingle();
    if (existing) {
      const { error } = await context.supabase.from("dojo_eval_plans").update(payload).eq("id", existing.id);
      if (error) throw new Error(error.message);
      return { id: existing.id };
    }
    const { data: row, error } = await context.supabase
      .from("dojo_eval_plans").insert(payload).select("id").single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

// ---------- Dashboard ----------
export const evalDashboardStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [sessions, templates] = await Promise.all([
      context.supabase.from("dojo_eval_sessions").select("status,result,percentage,finished_at,scheduled_at").eq("owner_id", context.userId),
      context.supabase.from("dojo_evaluations").select("id", { count: "exact", head: true }).eq("owner_id", context.userId).eq("is_library", false),
    ]);
    const rows = sessions.data ?? [];
    const done = rows.filter((r) => r.status === "done");
    const since30 = brDayStart(dayISO(new Date(Date.now() - 30 * 86400000))).getTime();
    const done30 = done.filter((r) => r.finished_at && new Date(r.finished_at).getTime() >= since30);
    const approvedLike = (r: { result: string | null }) => r.result === "approved" || r.result === "conditional";
    const avg = done.length ? Math.round(done.reduce((s, r) => s + Number(r.percentage || 0), 0) / done.length) : 0;
    const today = todayISO();
    const endToday = brDayStart(today).getTime() + 86400000;

    // Concluídas por mês (últimos 6 meses, calendário do Brasil)
    const months: string[] = [];
    for (let i = 5; i >= 0; i--) months.push(monthStartISO(addMonthsISO(today, -i)).slice(0, 7));
    const monthly = months.map((m) => ({
      month: m,
      count: done.filter((r) => r.finished_at && dayISO(r.finished_at).slice(0, 7) === m).length,
    }));

    return {
      to_apply: rows.filter((r) => r.status !== "done").length,
      scheduled_today: rows.filter((r) => r.status === "scheduled" && r.scheduled_at && new Date(r.scheduled_at).getTime() < endToday).length,
      done_30d: done30.length,
      approval_rate: done.length ? Math.round((done.filter(approvedLike).length / done.length) * 100) : null,
      avg_percentage: avg,
      total_done: done.length,
      templates_count: templates.count ?? 0,
      monthly,
      // compat
      pending: rows.filter((r) => r.status === "draft" || r.status === "in_progress").length,
      scheduled: rows.filter((r) => r.status === "scheduled").length,
      approved: done.filter((r) => r.result === "approved").length,
      failed: done.filter((r) => r.result === "failed").length,
    };
  });
