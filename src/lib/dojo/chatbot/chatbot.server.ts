// Chatbot da academia — leitura dos dados de verdade para as Consultas (só no servidor, chave admin, sempre filtrando
// pelo dono): dados públicos da academia (grade, planos, unidades: os mesmos do Site, loadSiteData), recesso e, para
// um contato reconhecido pelo celular, as mensalidades em aberto, o PIX da academia e o progresso na graduação.
// O resultado (DadosChatbot) é só o necessário para as respostas: nada de CPF, RG, endereço nem outros alunos.
import type { TipoChave } from "@amtsistemas/atendimento";
import { normalizePhone, phoneKey, recipientFor } from "@/lib/whatsapp/dojo-whatsapp.server";
import { currentOrUpcomingRecess, type RecessPeriod } from "@/lib/dojo/recess";
import { graduationProgress, lastGraduationByStudent, meetsGraduationCriteria } from "@/lib/dojo/graduation-progress";
import type { AlunoChatbot, DadosChatbot, FaturaChatbot, PixChatbot } from "@/lib/dojo/chatbot/consultas";

/* eslint-disable @typescript-eslint/no-explicit-any -- linhas das consultas do Supabase (chave admin) */
type Db = any;

/** Máximo de mensalidades em aberto listadas por aluno (as mais antigas primeiro). */
const MAX_FATURAS = 12;

const TIPO_CHAVE: Record<string, TipoChave> = {
  cpf: "cpf",
  cnpj: "cnpj",
  email: "email",
  phone: "telefone",
  random: "aleatoria",
};

/** Aluno cancelado ou trancado: a regra dos helpers de identidade (get_my_student_id / is_my_student). */
export function acessoBloqueado(s: { cancelled_at?: string | null; status?: string | null }): boolean {
  return !!s.cancelled_at || s.status === "frozen";
}

/** Alunos cujo celular (ou o do responsável) é o do contato. Vazio = número sem cadastro. */
export async function studentIdsByPhone(db: Db, ownerId: string, phone: string | null): Promise<string[]> {
  const key = phoneKey(phone);
  if (!key) return [];
  const { data, error } = await db.from("dojo_students").select("id, phone, guardian_phone").eq("owner_id", ownerId);
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[])
    .filter((s) => phoneKey(s.phone) === key || phoneKey(s.guardian_phone) === key)
    .map((s) => s.id as string);
}

/** Celular com que o aluno fala com a academia (menor com responsável → o do responsável), para o simulador. */
export async function contactPhoneOf(db: Db, ownerId: string, studentId: string): Promise<string | null> {
  const { data } = await db
    .from("dojo_students")
    .select("id, owner_id, full_name, phone, guardian_phone, birth_date, whatsapp_opt_out")
    .eq("owner_id", ownerId)
    .eq("id", studentId)
    .maybeSingle();
  if (!data) return null;
  return recipientFor(data)?.phone ?? normalizePhone(data.phone) ?? normalizePhone(data.guardian_phone);
}

async function todasAsPaginas<T>(pagina: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: any }>) {
  const out: T[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await pagina(de, de + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) return out;
  }
}

async function carregarContato(
  db: Db,
  ownerId: string,
  studentIds: string[],
  origem: string,
): Promise<DadosChatbot["contato"]> {
  const { data: students, error } = await db
    .from("dojo_students")
    .select(
      "id, full_name, status, cancelled_at, current_belt_id, current_degree, graduation_criteria_mode, graduation_min_classes, graduation_min_months, created_at",
    )
    .eq("owner_id", ownerId)
    .in("id", studentIds);
  if (error) throw new Error(error.message);
  const lista = (students ?? []) as any[];
  if (!lista.length) return null;
  const ids = lista.map((s) => s.id as string);

  const [invRes, beltsRes, gradsRows, settingsRes] = await Promise.all([
    db
      .from("dojo_invoices")
      .select("id, student_id, amount, description, due_date, charge_kind, asaas_charge_id")
      .eq("owner_id", ownerId)
      .in("student_id", ids)
      .in("status", ["pending", "overdue"])
      .order("due_date", { ascending: true })
      .limit(MAX_FATURAS * ids.length),
    db
      .from("dojo_belts")
      .select("id, name, modality, min_months, min_classes, criteria_mode, sort_order")
      // Faixas da academia e as globais (owner_id nulo), como a tela de Graduações enxerga.
      .or(`owner_id.eq.${ownerId},owner_id.is.null`),
    todasAsPaginas((de, ate) =>
      db
        .from("dojo_graduations")
        .select("student_id, belt_id, graduation_date, degree")
        .eq("owner_id", ownerId)
        .in("student_id", ids)
        .not("applied_at", "is", null)
        .order("id")
        .range(de, ate),
    ),
    db.from("dojo_payment_settings").select("extras").eq("owner_id", ownerId).maybeSingle(),
  ]);
  for (const r of [invRes, beltsRes]) if (r.error) throw new Error(r.error.message);

  // Regra das formas de pagamento por tipo de cobrança (Financeiro › Formas de pagamento) e o PIX da academia.
  const { readNativeBilling } = await import("@/lib/dojo/native-billing.functions");
  const { loadChargeMethods } = await import("@/lib/dojo/charge-methods.server");
  const { methodsForKind } = await import("@/lib/dojo/charge-methods");
  const cfg = readNativeBilling((settingsRes.data as any)?.extras?.native_billing);
  const temPix = cfg.pix_enabled && !!cfg.pix_key;
  const metodos = temPix ? await loadChargeMethods(db, ownerId) : null;

  const faturasPor = new Map<string, FaturaChatbot[]>();
  for (const f of (invRes.data ?? []) as any[]) {
    const lista = faturasPor.get(f.student_id) ?? [];
    if (lista.length >= MAX_FATURAS) continue;
    lista.push({
      id: f.id,
      valor: Number(f.amount),
      vencimento: String(f.due_date).slice(0, 10),
      descricao: f.description ?? null,
      link: `${origem}/dojo/pay/${f.id}`,
      noPix: temPix && !f.asaas_charge_id && !!metodos && methodsForKind(metodos, f.charge_kind).includes("pix"),
    });
    faturasPor.set(f.student_id, lista);
  }

  // Graduação: a mesma conta da tela (graduation-progress.ts), com as presenças desde a última graduação.
  const beltById = new Map(((beltsRes.data ?? []) as any[]).map((b) => [b.id as string, b]));
  const ultima = lastGraduationByStudent(gradsRows as any[]);
  const alunos: AlunoChatbot[] = [];
  for (const s of lista) {
    const desde = ultima.get(s.id)?.graduation_date ?? s.created_at ?? "1970-01-01";
    const presencas = await todasAsPaginas<{ checked_in_at: string }>((de, ate) =>
      db
        .from("dojo_attendance")
        .select("checked_in_at")
        .eq("owner_id", ownerId)
        .eq("student_id", s.id)
        .gte("checked_in_at", desde)
        .order("checked_in_at")
        .range(de, ate),
    );
    const p = graduationProgress(s, {
      beltById,
      lastGrad: ultima.get(s.id),
      attendance: presencas.map((x) => x.checked_in_at),
    });
    const faixa = (p.current_belt as any)?.name ? String((p.current_belt as any).name) : null;
    alunos.push({
      id: s.id,
      nome: String(s.full_name ?? "").trim() || "Aluno",
      bloqueado: acessoBloqueado(s),
      faturas: faturasPor.get(s.id) ?? [],
      graduacao: faixa
        ? {
            faixa,
            grau: p.current_degree,
            criterio: p.criteria_mode,
            minAulas: p.min_classes,
            minMeses: p.min_months,
            aulas: p.attendance_since,
            meses: p.months_since,
            apto: meetsGraduationCriteria(p),
          }
        : null,
    });
  }

  // Um PIX só com tudo o que entra no PIX (irmãos juntos, como no lembrete de cobrança).
  let pix: PixChatbot | null = null;
  const noPix = alunos.flatMap((a) => a.faturas.filter((f) => f.noPix));
  if (temPix && noPix.length) {
    const { buildPixBrCode } = await import("@/lib/pix/brcode");
    const total = Math.round(noPix.reduce((t, f) => t + f.valor, 0) * 100) / 100;
    pix = {
      copiaECola: buildPixBrCode({
        pixKey: cfg.pix_key,
        pixKeyType: cfg.pix_key_type,
        merchantName: cfg.pix_holder_name || "RECEBEDOR",
        merchantCity: "BRASIL",
        amount: total,
        txid: noPix[0].id.replace(/-/g, "").slice(0, 25),
      }),
      chave: cfg.pix_key,
      tipoChave: TIPO_CHAVE[cfg.pix_key_type] ?? "aleatoria",
      valorCentavos: Math.round(total * 100),
      baixaAutomatica: cfg.proof_auto_approve,
    };
  }
  return { alunos, pix };
}

/**
 * Tudo o que as Consultas precisam para um contato (`studentIds` vazio = número sem cadastro). `origem` = endereço
 * público do Dojo, para o link da cobrança.
 */
export async function loadChatbotData(
  db: Db,
  ownerId: string,
  studentIds: string[],
  opts: { hoje: string; origem: string },
): Promise<DadosChatbot> {
  const { loadSiteData } = await import("@/lib/dojo/site/site-data.server");
  const [site, recessRes, contato] = await Promise.all([
    loadSiteData(db, ownerId, { semEndereco: true }),
    db.from("dojo_recess_periods").select("title, start_date, end_date").eq("owner_id", ownerId),
    studentIds.length ? carregarContato(db, ownerId, studentIds, opts.origem) : Promise.resolve(null),
  ]);
  if (recessRes.error) throw new Error(recessRes.error.message);
  const rec = currentOrUpcomingRecess(opts.hoje, (recessRes.data ?? []) as RecessPeriod[]);
  return {
    academia: { nome: site?.academy.name ?? "Academia" },
    turmas: site?.classes ?? [],
    unidades: site?.units ?? [],
    planos: site?.plans ?? [],
    recesso: rec
      ? { titulo: rec.period.title, inicio: rec.period.start_date, fim: rec.period.end_date, ativo: rec.active }
      : null,
    contato,
  };
}
