// Chatbot da academia (Comercial › Chatbot) — funções do painel do dono: fluxos (lista, criar do modelo, editor,
// rascunho, publicar, ligar/desligar, excluir) e os dados de verdade do simulador. Sempre dono de verdade
// (requireDojoOwner) e chave admin filtrando pelo dono; a tabela dojo_chatbot_flows só é lida pelo dono (RLS) e só o
// servidor grava. Publicar confere o fluxo com as fontes do Dojo (conferirRascunho do pacote): o que o robô usa
// nunca tem bloco quebrado nem consulta que o Dojo não tem.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireDojoOwner } from "@/integrations/supabase/auth-middleware";
import type { DadosChatbot } from "@/lib/dojo/chatbot/consultas";

/* eslint-disable @typescript-eslint/no-explicit-any -- cliente admin do Supabase (tabela nova, sem tipos gerados aqui) */
type Admin = any;

const TABELA = "dojo_chatbot_flows";
const MAX_FLUXOS = 20;
const MAX_RASCUNHO = 400_000;

async function admin(): Promise<Admin> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function nomeDaAcademia(db: Admin, ownerId: string): Promise<string> {
  const { data } = await db
    .from("dojo_academy_profile")
    .select("trade_name, legal_name")
    .eq("owner_id", ownerId)
    .maybeSingle();
  return (data?.trade_name || data?.legal_name || "").trim() || "sua academia";
}

export type FluxoResumo = {
  id: string;
  nome: string;
  ativo: boolean;
  publicadoEm: string | null;
  /** O rascunho tem mudança que ainda não foi publicada. */
  pendente: boolean;
  atualizadoEm: string;
};

export const listChatbotFlows = createServerFn({ method: "GET" })
  .middleware([requireDojoOwner])
  .handler(async ({ context }): Promise<{ fluxos: FluxoResumo[] }> => {
    const db = await admin();
    const { data, error } = await db
      .from(TABELA)
      .select("id, name, active, draft, published, published_at, updated_at")
      .eq("owner_id", context.userId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return {
      fluxos: ((data ?? []) as any[]).map((f) => ({
        id: f.id,
        nome: f.name,
        ativo: !!f.active,
        publicadoEm: f.published_at ?? null,
        pendente: !f.published || JSON.stringify(f.draft) !== JSON.stringify(f.published),
        atualizadoEm: f.updated_at,
      })),
    };
  });

export const createChatbotFlow = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) =>
    z.object({ nome: z.string().trim().min(1).max(80), modelo: z.enum(["academia", "branco"]) }).parse(i),
  )
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    const db = await admin();
    const { count } = await db
      .from(TABELA)
      .select("id", { count: "exact", head: true })
      .eq("owner_id", context.userId);
    if ((count ?? 0) >= MAX_FLUXOS) throw new Error(`Limite de ${MAX_FLUXOS} fluxos. Exclua um que não usa mais.`);
    const { fluxoEmBrancoAcademia, fluxoModeloAcademia } = await import("@/lib/dojo/chatbot/modelo");
    const draft = data.modelo === "academia" ? fluxoModeloAcademia() : fluxoEmBrancoAcademia();
    const { data: row, error } = await db
      .from(TABELA)
      .insert({ owner_id: context.userId, name: data.nome, draft, active: true })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

/** O que o editor do pacote (@amtsistemas/atendimento/react) precisa, mais os contatos de teste do simulador. */
export const getChatbotEditor = createServerFn({ method: "GET" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => z.object({ id: z.guid() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const [{ data: f, error }, { data: outros }, nome, { data: alunos }] = await Promise.all([
      db
        .from(TABELA)
        .select("id, name, active, draft, published_at")
        .eq("owner_id", context.userId)
        .eq("id", data.id)
        .maybeSingle(),
      db
        .from(TABELA)
        .select("id, name, active, published")
        .eq("owner_id", context.userId)
        .neq("id", data.id)
        .order("created_at", { ascending: true }),
      nomeDaAcademia(db, context.userId),
      db
        .from("dojo_students")
        .select("id, full_name, status, phone, guardian_phone")
        .eq("owner_id", context.userId)
        .is("cancelled_at", null)
        .order("full_name", { ascending: true })
        .limit(300),
    ]);
    if (error) throw new Error(error.message);
    if (!f) throw new Error("Fluxo não encontrado.");
    const situacao: Record<string, string> = { trial: "experimental", frozen: "trancado", inactive: "inativo" };
    return {
      editor: {
        id: f.id as string,
        nome: f.name as string,
        ativo: !!f.active,
        publicadoEm: (f.published_at ?? null) as string | null,
        rascunho: f.draft,
        outros: ((outros ?? []) as any[]).map((o) => ({
          id: o.id as string,
          nome: o.name as string,
          ativo: !!o.active,
          publicado: o.published ?? null,
        })),
        pix: null,
        empresaId: context.userId,
        nomeEmpresa: nome,
        horario: null,
        fuso: "America/Sao_Paulo",
        admin: true,
      },
      contatosTeste: ((alunos ?? []) as any[]).map((a) => ({
        id: a.id as string,
        nome: String(a.full_name ?? "").trim() || "Aluno",
        detalhe:
          [situacao[String(a.status)], a.phone || a.guardian_phone ? null : "sem celular na ficha"]
            .filter(Boolean)
            .join(", ") || undefined,
      })),
    };
  });

export const saveChatbotDraft = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) =>
    z.object({ id: z.guid(), nome: z.string().trim().min(1).max(80), rascunho: z.unknown() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { rascunhoSchema } = await import("@amtsistemas/atendimento");
    const r = rascunhoSchema.safeParse(data.rascunho);
    if (!r.success) throw new Error("O rascunho veio com formato inválido.");
    if (JSON.stringify(r.data).length > MAX_RASCUNHO)
      throw new Error("O fluxo ficou grande demais. Divida em dois fluxos.");
    const db = await admin();
    const { error } = await db
      .from(TABELA)
      .update({ name: data.nome, draft: r.data, updated_at: new Date().toISOString() })
      .eq("owner_id", context.userId)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const, salvoEm: new Date().toISOString() };
  });

export const publishChatbotFlow = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => z.object({ id: z.guid() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const [{ data: f, error }, { data: outros }] = await Promise.all([
      db.from(TABELA).select("id, draft").eq("owner_id", context.userId).eq("id", data.id).maybeSingle(),
      db.from(TABELA).select("id").eq("owner_id", context.userId).neq("id", data.id),
    ]);
    if (error) throw new Error(error.message);
    if (!f) throw new Error("Fluxo não encontrado.");
    const { conferirRascunho, podePublicar } = await import("@amtsistemas/atendimento");
    const { FONTES_IDS } = await import("@/lib/dojo/chatbot/consultas");
    const { fluxo, problemas } = conferirRascunho(
      f.draft,
      ((outros ?? []) as any[]).map((o) => o.id as string),
      { fontes: FONTES_IDS },
    );
    if (!fluxo || !podePublicar(problemas)) return { ok: false as const, problemas };
    const agora = new Date().toISOString();
    const { error: e2 } = await db
      .from(TABELA)
      .update({ published: fluxo, published_at: agora, active: true, updated_at: agora })
      .eq("owner_id", context.userId)
      .eq("id", data.id);
    if (e2) throw new Error(e2.message);
    return { ok: true as const, problemas };
  });

export const setChatbotFlowActive = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => z.object({ id: z.guid(), ativo: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { error } = await db
      .from(TABELA)
      .update({ active: data.ativo, updated_at: new Date().toISOString() })
      .eq("owner_id", context.userId)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const deleteChatbotFlow = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => z.object({ id: z.guid() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { error } = await db.from(TABELA).delete().eq("owner_id", context.userId).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/**
 * Dados de verdade para o simulador do editor: como se o contato do aluno escrevesse (o celular dele, ou o do
 * responsável, e todos os alunos com esse celular), ou um número sem cadastro (`studentId` nulo). Só leitura.
 */
export const chatbotSimulatorData = createServerFn({ method: "POST" })
  .middleware([requireDojoOwner])
  .validator((i: unknown) => z.object({ studentId: z.guid().nullable() }).parse(i))
  .handler(async ({ data, context }): Promise<{ dados: DadosChatbot; hoje: string }> => {
    const db = await admin();
    const { loadChatbotData, contactPhoneOf, studentIdsByPhone } = await import("@/lib/dojo/chatbot/chatbot.server");
    const { todayISO } = await import("@/lib/dates");
    const { dojoPublicOrigin } = await import("@/lib/asaas/dojo-credentials.server");
    // Aluno sem celular na ficha: o robô não reconheceria ninguém, e o simulador mostra isso (número sem cadastro).
    let ids: string[] = [];
    if (data.studentId) {
      const phone = await contactPhoneOf(db, context.userId, data.studentId);
      ids = phone ? await studentIdsByPhone(db, context.userId, phone) : [];
    }
    const hoje = todayISO();
    const dados = await loadChatbotData(db, context.userId, ids, { hoje, origem: dojoPublicOrigin() });
    return { dados, hoje };
  });
