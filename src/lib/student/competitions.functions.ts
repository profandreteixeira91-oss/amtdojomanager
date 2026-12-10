// Visão do aluno: lista competições liberadas pela sua academia, detalhes,
// interesse/confirmação e envio de documentos. A RLS libera as competições da academia
// (get_my_student_owner_id); aqui também se aplica o público-alvo (turma/faixa) e só saem
// colunas que o aluno pode ver: observações da academia (`notes`) e dados de pagamento ficam fora.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStudentAuth } from "@/integrations/supabase/student-auth-middleware";
import { fetchActiveStudent } from "./_me";

const uuid = z.string().regex(/^[0-9a-fA-F-]{32,36}$/);

const COMPETITION_COLS =
  "id, name, scope, modality, organization, city, state, venue, start_at, end_at, registration_deadline, official_url, registration_url, price, currency";
const ATHLETE_COLS = "status, category, weight_class, belt_name, registration_number";

/** Status que a academia já assumiu: a partir daqui o aluno não muda mais pelo app. */
const LOCKED_STATUS = new Set(["registered", "weigh_in", "competing", "finished"]);

type Me = { id: string; owner_id: string; current_belt_id: string | null };
type Targeted = { visibility: string | null; target_class_ids: string[] | null; target_belt_ids: string[] | null };

async function loadMe(supabase: any): Promise<Me | null> {
  return fetchActiveStudent<Me>(supabase, "id, owner_id, current_belt_id");
}

async function myClassIds(supabase: any, studentId: string): Promise<Set<string>> {
  const { data } = await supabase.from("dojo_class_students").select("class_id").eq("student_id", studentId).eq("status", "active");
  return new Set(((data ?? []) as Array<{ class_id: string }>).map((r) => r.class_id));
}

/** "all" para todos; "class"/"belt" só para quem está numa turma/faixa alvo; "custom" vale qualquer um dos dois. */
function visibleTo(row: Targeted, me: Me, classIds: Set<string>) {
  const v = row.visibility ?? "all";
  if (v === "all") return true;
  const byClass = (row.target_class_ids ?? []).some((id) => classIds.has(id));
  const byBelt = !!me.current_belt_id && (row.target_belt_ids ?? []).includes(me.current_belt_id);
  if (v === "class") return byClass;
  if (v === "belt") return byBelt;
  return byClass || byBelt;
}

export const listStudentCompetitions = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const me = await loadMe(context.supabase);
    if (!me) return [];
    const { data, error } = await context.supabase
      .from("academy_competitions")
      .select(`id, visibility, target_class_ids, target_belt_ids, professor_name, competition:competitions(${COMPETITION_COLS})`)
      .eq("owner_id", me.owner_id);
    if (error) throw new Error(error.message);
    const classIds = await myClassIds(context.supabase, me.id);
    const rows = ((data ?? []) as any[]).filter((r) => r.competition && visibleTo(r, me, classIds));

    const { data: mine } = await context.supabase
      .from("academy_competition_athletes")
      .select("academy_competition_id, status")
      .eq("student_id", me.id);
    const myStatus = new Map(((mine ?? []) as Array<{ academy_competition_id: string; status: string }>).map((a) => [a.academy_competition_id, a.status]));

    return rows.map((r) => ({
      id: r.id as string,
      professor_name: (r.professor_name ?? null) as string | null,
      my_status: myStatus.get(r.id) ?? null,
      competition: r.competition as {
        id: string;
        name: string;
        scope: string | null;
        modality: string | null;
        organization: string | null;
        city: string | null;
        state: string | null;
        venue: string | null;
        start_at: string | null;
        end_at: string | null;
        registration_deadline: string | null;
        official_url: string | null;
        registration_url: string | null;
        price: number | null;
        currency: string | null;
      },
    }));
  });

async function loadVisible(supabase: any, id: string) {
  const me = await loadMe(supabase);
  if (!me) throw new Error("Aluno não encontrado");
  const { data: row, error } = await supabase
    .from("academy_competitions")
    .select(`id, visibility, target_class_ids, target_belt_ids, professor_name, competition:competitions(${COMPETITION_COLS})`)
    .eq("id", id)
    .eq("owner_id", me.owner_id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!row || !visibleTo(row, me, await myClassIds(supabase, me.id))) throw new Error("Competição não encontrada");
  return { me, row };
}

export const getStudentCompetition = createServerFn({ method: "POST" })
  .middleware([requireStudentAuth])
  .validator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { me, row } = await loadVisible(context.supabase, data.id);

    const [{ data: athlete }, { data: hotels }, { data: transport }] = await Promise.all([
      context.supabase
        .from("academy_competition_athletes")
        .select(ATHLETE_COLS)
        .eq("academy_competition_id", data.id)
        .eq("student_id", me.id)
        .maybeSingle(),
      context.supabase
        .from("academy_competition_hotels")
        .select("name, address, check_in, check_out, phone")
        .eq("academy_competition_id", data.id),
      context.supabase
        .from("academy_competition_transport")
        .select("kind, departure_at, return_at, driver, seats")
        .eq("academy_competition_id", data.id),
    ]);

    const { visibility: _v, target_class_ids: _c, target_belt_ids: _b, ...safeRow } = row as any;
    return { row: safeRow, athlete: athlete ?? null, hotels: hotels ?? [], transport: transport ?? [] };
  });

export const setMyInterest = createServerFn({ method: "POST" })
  .middleware([requireStudentAuth])
  .validator((i: unknown) =>
    z.object({
      academy_competition_id: uuid,
      status: z.enum(["interested", "confirmed", "cancelled"]),
      category: z.string().trim().max(120).optional().nullable(),
      weight_class: z.string().trim().max(80).optional().nullable(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { me } = await loadVisible(context.supabase, data.academy_competition_id);

    const { data: current } = await context.supabase
      .from("academy_competition_athletes")
      .select("status")
      .eq("academy_competition_id", data.academy_competition_id)
      .eq("student_id", me.id)
      .maybeSingle();
    if (current && LOCKED_STATUS.has(current.status)) {
      throw new Error("Sua inscrição já está com a academia. Para mudar, fale com o professor.");
    }

    // Só os campos do aluno: as observações e o pagamento que a academia registrou não são tocados.
    const payload: Record<string, unknown> = {
      owner_id: me.owner_id,
      academy_competition_id: data.academy_competition_id,
      student_id: me.id,
      status: data.status,
    };
    if (data.category !== undefined) payload.category = data.category || null;
    if (data.weight_class !== undefined) payload.weight_class = data.weight_class || null;

    const { data: row, error } = await context.supabase
      .from("academy_competition_athletes")
      .upsert(payload as never, { onConflict: "academy_competition_id,student_id" })
      .select(ATHLETE_COLS)
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const uploadMyCompetitionDocument = createServerFn({ method: "POST" })
  .middleware([requireStudentAuth])
  .validator((i: unknown) =>
    z.object({
      academy_competition_id: uuid,
      kind: z.string(),
      title: z.string().min(1),
      file_url: z.string().url().optional().nullable(),
      notes: z.string().optional().nullable(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { me } = await loadVisible(context.supabase, data.academy_competition_id);
    const { data: row, error } = await context.supabase
      .from("academy_competition_documents")
      .insert({
        owner_id: me.owner_id,
        academy_competition_id: data.academy_competition_id,
        student_id: me.id,
        kind: data.kind,
        title: data.title,
        file_url: data.file_url ?? null,
        notes: data.notes ?? null,
      } as never)
      .select("id, kind, title, file_url, created_at")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });
