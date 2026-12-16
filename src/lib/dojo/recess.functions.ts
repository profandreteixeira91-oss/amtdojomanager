import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireStudentAuth } from "@/integrations/supabase/student-auth-middleware";
import { addDaysISO, todayISO } from "@/lib/dates";
import { resolveDojoIdentity } from "@/lib/dojo/owner-scope";
import {
  currentOrUpcomingRecess,
  recessRangeLabel,
  recessReturnDay,
  validateRecess,
  type RecessPeriod,
} from "@/lib/dojo/recess";

/**
 * Recesso (Minha conta › Recesso). Regras em `recess.ts`; aqui só leitura e gravação. Só o dono grava (a tabela só
 * libera o dono); o app do aluno lê o aviso do recesso pelo servidor.
 */

export type RecessRow = RecessPeriod & { id: string; announcement_id: string | null };

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const WEEKDAYS = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
];
const weekday = (iso: string) => WEEKDAYS[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

async function ownerOnly(context: Parameters<typeof resolveDojoIdentity>[0]) {
  const identity = await resolveDojoIdentity(context);
  if (!identity.isOwner) throw new Error("Só o dono da academia configura o recesso.");
  return identity.ownerId;
}

export const listRecessPeriods = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ today: string; periods: RecessRow[] }> => {
    const { ownerId } = await resolveDojoIdentity(context);
    const { data, error } = await context.supabase
      .from("dojo_recess_periods")
      .select("id, title, start_date, end_date, announcement_id")
      .eq("owner_id", ownerId)
      .order("start_date", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return { today: todayISO(), periods: (data ?? []) as RecessRow[] };
  });

export const saveRecessPeriod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        id: z.guid().optional(),
        title: z.string().trim().min(1).max(80),
        start_date: isoDay,
        end_date: isoDay,
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const ownerId = await ownerOnly(context);
    const problem = validateRecess(data);
    if (problem) throw new Error(problem);

    // Dois recessos no mesmo dia confundem a lista e o aviso: um período por vez.
    let overlap = context.supabase
      .from("dojo_recess_periods")
      .select("id, title, start_date, end_date")
      .eq("owner_id", ownerId)
      .lte("start_date", data.end_date)
      .gte("end_date", data.start_date)
      .limit(1);
    if (data.id) overlap = overlap.neq("id", data.id);
    const { data: clash, error: clashErr } = await overlap;
    if (clashErr) throw new Error(clashErr.message);
    if (clash?.[0]) {
      throw new Error(
        `Já existe o recesso “${clash[0].title}” (${recessRangeLabel(clash[0])}) nessas datas.`,
      );
    }

    const row = { title: data.title, start_date: data.start_date, end_date: data.end_date };
    const { data: saved, error } = data.id
      ? await context.supabase
          .from("dojo_recess_periods")
          .update(row)
          .eq("id", data.id)
          .eq("owner_id", ownerId)
          .select("id")
          .single()
      : await context.supabase
          .from("dojo_recess_periods")
          .insert({ ...row, owner_id: ownerId })
          .select("id")
          .single();
    if (error) throw new Error(error.message);
    return { id: saved.id as string };
  });

export const deleteRecessPeriod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: z.guid() }).parse(i))
  .handler(async ({ data, context }) => {
    const ownerId = await ownerOnly(context);
    const { error } = await context.supabase
      .from("dojo_recess_periods")
      .delete()
      .eq("id", data.id)
      .eq("owner_id", ownerId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Texto do aviso do recesso (quadro de avisos e notificação). */
export function recessAnnouncementText(p: Pick<RecessPeriod, "title" | "start_date" | "end_date">) {
  const back = recessReturnDay(p);
  const range =
    p.start_date === p.end_date
      ? `no dia ${dmy(p.start_date)}`
      : `de ${dmy(p.start_date)} a ${dmy(p.end_date)}`;
  const summary = `Não teremos aulas ${range}. Voltamos na ${weekday(back)}, ${dmy(back)}.`;
  return { title: p.title, summary };
}

/**
 * "Avisar os alunos": publica um aviso fixado no quadro de avisos (que notifica os alunos pelo fluxo de sempre) e
 * guarda o aviso no recesso, para não avisar duas vezes. O aviso sai do quadro no dia da volta.
 */
export const announceRecess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: z.guid() }).parse(i))
  .handler(async ({ data, context }) => {
    const ownerId = await ownerOnly(context);
    const { data: recess, error } = await context.supabase
      .from("dojo_recess_periods")
      .select("id, title, start_date, end_date, announcement_id")
      .eq("id", data.id)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!recess) throw new Error("Recesso não encontrado.");
    if (recess.announcement_id) throw new Error("Os alunos já foram avisados deste recesso.");
    if (recess.end_date < todayISO()) throw new Error("Este recesso já terminou.");

    const text = recessAnnouncementText(recess);
    const back = recessReturnDay(recess);
    const { data: ann, error: annErr } = await context.supabase
      .from("dojo_announcements")
      .insert({
        owner_id: ownerId,
        created_by: context.userId,
        title: text.title,
        summary: text.summary,
        content: text.summary,
        priority: "high",
        status: "published",
        pinned: true,
        send_notification: true,
        target_scope: "all",
        publish_at: new Date().toISOString(),
        expires_at: new Date(`${back}T23:59:59-03:00`).toISOString(),
      })
      .select()
      .single();
    if (annErr) throw new Error(annErr.message);

    const { notifyStudentsForAnnouncement } = await import("@/lib/dojo/announcements.functions");
    await notifyStudentsForAnnouncement(context.supabase, ownerId, ann);
    const { error: linkErr } = await context.supabase
      .from("dojo_recess_periods")
      .update({ announcement_id: ann.id })
      .eq("id", recess.id)
      .eq("owner_id", ownerId);
    if (linkErr) throw new Error(linkErr.message);
    return { announcementId: ann.id as string };
  });

/** App do aluno: recesso em andamento ou que começa nos próximos 15 dias. */
export const getMyRecessNotice = createServerFn({ method: "GET" })
  .middleware([requireStudentAuth])
  .handler(async ({ context }) => {
    const { data: ownerId } = await context.supabase.rpc("get_my_student_owner_id");
    if (!ownerId) return null;
    const today = todayISO();
    const { loadRecess } = await import("@/lib/dojo/recess.server");
    const found = currentOrUpcomingRecess(
      today,
      await loadRecess(ownerId as string, addDaysISO(today, -1)),
    );
    if (!found) return null;
    const { period, active } = found;
    return {
      title: period.title,
      active,
      range: recessRangeLabel(period, today),
      returnDay: recessReturnDay(period),
      summary: recessAnnouncementText(period).summary,
    };
  });
