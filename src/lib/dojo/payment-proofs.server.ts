/**
 * Comprovantes de PIX (servidor): recebe o arquivo (WhatsApp, página da
 * cobrança ou app do aluno), transcreve, confere com as cobranças em aberto
 * da família (`pix-proof.ts`) e dá baixa sozinho quando tudo bate e a academia
 * deixou a baixa automática ligada. O resto fica em Financeiro › Comprovantes.
 *
 * Transcrição: modelo de visão pelo OpenRouter (OPENROUTER_API_KEY; modelo em
 * PIX_PROOF_OCR_MODEL). O modelo só transcreve o texto; quem decide é a
 * conferência em `pix-proof.ts`. Sem a chave, todo comprovante vai para o dono.
 */
import { todayISO } from "@/lib/dates";
import {
  evaluateProof,
  parseProofText,
  type ProofChecks,
  type ProofInvoice,
} from "@/lib/dojo/pix-proof";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export const PROOFS_BUCKET = "dojo-payment-proofs";
export const PROOF_MAX_BYTES = 8 * 1024 * 1024;
export const PROOF_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "application/pdf": "pdf",
};

const NOT_A_PROOF = "NAO_E_COMPROVANTE";
const OCR_PROMPT = `Transcreva literalmente todo o texto deste documento, linha por linha, na ordem em que aparece, sem comentar, resumir, traduzir ou corrigir nada. Mantenha números, códigos e IDs exatamente como estão. Se não for um comprovante de pagamento ou transferência, responda apenas ${NOT_A_PROOF}.`;

export type ProofSource = "whatsapp" | "pay_page" | "student_app";

export type ProofInvoiceInfo = {
  id: string;
  description: string | null;
  amount: number;
  due_date: string;
  student_id: string | null;
  student_name: string | null;
};

export type ProcessProofResult =
  | { status: "ignored"; reason: string }
  | {
      status: "auto_approved" | "pending_review";
      proofId: string;
      /** O texto foi lido (há o que responder ao responsável). */
      readable: boolean;
      amount: number | null;
      invoices: ProofInvoiceInfo[];
      reason: string | null;
    };

function ocrConfigured(): boolean {
  return Boolean((process.env.OPENROUTER_API_KEY ?? "").trim());
}

/** Texto do comprovante, `""` se não for comprovante e `null` se não deu para ler. */
export async function transcribeProof(bytes: Uint8Array, mime: string): Promise<string | null> {
  const key = (process.env.OPENROUTER_API_KEY ?? "").trim();
  if (!key) return null;
  const model = (process.env.PIX_PROOF_OCR_MODEL ?? "").trim() || "google/gemini-2.5-flash";
  const dataUrl = `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
  const part =
    mime === "application/pdf"
      ? { type: "file", file: { filename: "comprovante.pdf", file_data: dataUrl } }
      : { type: "image_url", image_url: { url: dataUrl } };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30_000);
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "X-Title": "AMT Dojo Manager",
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [{ role: "user", content: [{ type: "text", text: OCR_PROMPT }, part] }],
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      console.warn(
        "[proofs] transcrição falhou:",
        res.status,
        (await res.text().catch(() => "")).slice(0, 200),
      );
      return null;
    }
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = String(json.choices?.[0]?.message?.content ?? "").trim();
    if (!text) return null;
    return text.toUpperCase().includes(NOT_A_PROOF) && text.length < 40 ? "" : text;
  } catch (err) {
    console.warn("[proofs] transcrição falhou:", err instanceof Error ? err.message : err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Alunos da mesma família: mesmo telefone ou CPF de responsável. */
export async function familyStudentIds(
  db: Db,
  ownerId: string,
  studentIds: string[],
): Promise<string[]> {
  if (studentIds.length === 0) return [];
  const { data: base } = await db
    .from("dojo_students")
    .select("id, guardian_phone, guardian_cpf")
    .eq("owner_id", ownerId)
    .in("id", studentIds);
  const ids = new Set<string>(studentIds);
  const cpfs = new Set<string>();
  const phones = new Set<string>();
  const { phoneKey } = await import("@/lib/whatsapp/dojo-whatsapp.server");
  for (const s of (base ?? []) as Array<{
    guardian_phone: string | null;
    guardian_cpf: string | null;
  }>) {
    const cpf = String(s.guardian_cpf ?? "").replace(/\D/g, "");
    if (cpf.length === 11) cpfs.add(cpf);
    const pk = phoneKey(s.guardian_phone);
    if (pk) phones.add(pk);
  }
  if (cpfs.size || phones.size) {
    const { data: all } = await db
      .from("dojo_students")
      .select("id, guardian_phone, guardian_cpf")
      .eq("owner_id", ownerId)
      .or("guardian_phone.not.is.null,guardian_cpf.not.is.null");
    for (const s of (all ?? []) as Array<{
      id: string;
      guardian_phone: string | null;
      guardian_cpf: string | null;
    }>) {
      const cpf = String(s.guardian_cpf ?? "").replace(/\D/g, "");
      const pk = phoneKey(s.guardian_phone);
      if ((cpf && cpfs.has(cpf)) || (pk && phones.has(pk))) ids.add(s.id);
    }
  }
  return Array.from(ids);
}

/** Cobranças em aberto (pendentes ou vencidas) dos alunos, da mais antiga à mais nova. */
export async function openInvoicesOf(
  db: Db,
  ownerId: string,
  studentIds: string[],
): Promise<ProofInvoiceInfo[]> {
  if (studentIds.length === 0) return [];
  const { data, error } = await db
    .from("dojo_invoices")
    .select("id, description, amount, due_date, student_id, student:dojo_students(full_name)")
    .eq("owner_id", ownerId)
    .in("student_id", studentIds)
    .in("status", ["pending", "overdue"])
    .order("due_date", { ascending: true })
    .limit(60);
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id,
    description: r.description ?? null,
    amount: Number(r.amount),
    due_date: String(r.due_date).slice(0, 10),
    student_id: r.student_id ?? null,
    student_name: r.student?.full_name ?? null,
  }));
}

async function academyPix(db: Db, ownerId: string) {
  const { data } = await db
    .from("dojo_payment_settings")
    .select("extras")
    .eq("owner_id", ownerId)
    .maybeSingle();
  const { readNativeBilling } = await import("@/lib/dojo/native-billing.functions");
  return readNativeBilling((data as any)?.extras?.native_billing);
}

/** Baixa das cobranças pelo comprovante: PIX, na data do pagamento. */
export async function settleInvoicesByProof(
  db: Db,
  ownerId: string,
  invoiceIds: string[],
  paidAt: string | null,
) {
  if (invoiceIds.length === 0) return 0;
  const { data, error } = await db
    .from("dojo_invoices")
    .update({
      status: "paid",
      paid_at: paidAt ?? new Date().toISOString(),
      method: "pix",
      payment_provider: "comprovante",
    })
    .eq("owner_id", ownerId)
    .in("id", invoiceIds)
    .in("status", ["pending", "overdue"])
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length as number;
}

function paidAtISO(date: string | null, time: string | null): string | null {
  if (!date) return null;
  return new Date(`${date}T${time ?? "12:00"}:00-03:00`).toISOString();
}

/**
 * Processa um comprovante. `studentIds`: quem pode ter pago (o remetente do
 * WhatsApp ou o aluno da cobrança); a família entra junto para o pagamento
 * de irmãos num PIX só.
 */
export async function processPaymentProof(
  db: Db,
  input: {
    ownerId: string;
    source: ProofSource;
    studentIds: string[];
    senderPhone?: string | null;
    sourceRef?: string | null;
    /** Cobrança de onde o comprovante foi enviado (página/app). */
    invoiceId?: string | null;
    file: { bytes: Uint8Array; mime: string };
  },
): Promise<ProcessProofResult> {
  const { ownerId, source } = input;
  const mime = input.file.mime.toLowerCase();
  if (!PROOF_MIME_EXT[mime])
    return { status: "ignored", reason: "Formato não aceito (envie foto ou PDF)." };
  if (input.file.bytes.byteLength > PROOF_MAX_BYTES)
    return { status: "ignored", reason: "Arquivo maior que 8 MB." };

  if (input.sourceRef) {
    const { data: dup } = await db
      .from("dojo_payment_proofs")
      .select("id")
      .eq("owner_id", ownerId)
      .eq("source_ref", input.sourceRef)
      .maybeSingle();
    if (dup) return { status: "ignored", reason: "Mensagem já processada." };
  }

  const family = await familyStudentIds(db, ownerId, input.studentIds);
  const open = await openInvoicesOf(db, ownerId, family);
  // No WhatsApp só interessa quem tem cobrança em aberto: o resto é conversa.
  if (source === "whatsapp" && open.length === 0)
    return { status: "ignored", reason: "Sem cobranças em aberto." };

  const text = await transcribeProof(input.file.bytes, mime);
  const parsed = text ? parseProofText(text) : null;
  // Foto que não é comprovante (WhatsApp): não guarda nem responde.
  if (source === "whatsapp" && text !== null && (!parsed || !parsed.looksLikePix)) {
    return { status: "ignored", reason: "Não é comprovante de PIX." };
  }

  const cfg = await academyPix(db, ownerId);
  let e2eUsed = false;
  if (parsed?.e2eId) {
    const { data: used } = await db
      .from("dojo_payment_proofs")
      .select("id")
      .eq("owner_id", ownerId)
      .eq("e2e_id", parsed.e2eId)
      .not("status", "in", "(rejected,ignored)")
      .limit(1);
    e2eUsed = (used ?? []).length > 0;
  }

  const candidates: ProofInvoice[] = open.map((i) => ({
    id: i.id,
    amount: i.amount,
    due_date: i.due_date,
  }));
  const evaluation = parsed
    ? evaluateProof({
        text: text ?? "",
        parsed,
        invoices: candidates,
        academy: {
          holderName: cfg.pix_holder_name || null,
          pixKey: cfg.pix_enabled ? cfg.pix_key : null,
        },
        e2eAlreadyUsed: e2eUsed,
        today: todayISO(),
      })
    : null;
  let invoiceIds = evaluation?.invoiceIds ?? [];
  // Enviado da própria cobrança e o valor não decidiu: sugere essa cobrança ao dono.
  if (invoiceIds.length === 0 && input.invoiceId && open.some((i) => i.id === input.invoiceId))
    invoiceIds = [input.invoiceId];

  const auto = Boolean(evaluation?.allOk && cfg.proof_auto_approve && cfg.pix_enabled);
  const reason =
    text === ""
      ? "A leitura indicou que o arquivo não é um comprovante de pagamento."
      : text === null
        ? ocrConfigured()
          ? "Não foi possível ler o comprovante automaticamente: confira a imagem."
          : "Leitura automática desligada: confira a imagem."
        : evaluation?.allOk && !auto
          ? "Tudo confere. A baixa automática está desligada (Financeiro › Formas de pagamento)."
          : (evaluation?.reason ?? null);

  // Arquivo: guardado sempre que vira registro, para o dono ver.
  const ext = PROOF_MIME_EXT[mime];
  const path = `${ownerId}/${todayISO().slice(0, 7)}/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await db.storage
    .from(PROOFS_BUCKET)
    .upload(path, input.file.bytes, { contentType: mime, upsert: false });
  if (upErr) throw new Error(`Não foi possível guardar o comprovante: ${upErr.message}`);

  const checks: ProofChecks & { ocr: boolean } = {
    ...(evaluation?.checks ?? {
      e2e_found: false,
      e2e_date_matches: false,
      e2e_unused: false,
      receiver_matches: false,
      amount_matches: false,
      date_ok: false,
    }),
    ocr: text !== null,
  };
  const studentId =
    open.find((i) => invoiceIds.includes(i.id))?.student_id ?? input.studentIds[0] ?? null;
  const row = {
    owner_id: ownerId,
    student_id: studentId,
    invoice_ids: invoiceIds,
    source,
    sender_phone: input.senderPhone ?? null,
    source_ref: input.sourceRef ?? null,
    file_path: path,
    mime_type: mime,
    status: auto ? "auto_approved" : "pending_review",
    amount: parsed?.amount ?? null,
    paid_at: paidAtISO(parsed?.paidDate ?? null, parsed?.paidTime ?? null),
    e2e_id: parsed?.e2eId ?? null,
    checks,
    reason,
  };
  let { data: saved, error } = await db
    .from("dojo_payment_proofs")
    .insert(row)
    .select("id")
    .single();
  if (error && (error.code === "23505" || /duplicate/i.test(error.message))) {
    if (input.sourceRef && /source_ref/.test(error.message)) {
      await db.storage.from(PROOFS_BUCKET).remove([path]);
      return { status: "ignored", reason: "Mensagem já processada." };
    }
    // Mesmo ID de transação enviado ao mesmo tempo: o segundo vai para o dono.
    ({ data: saved, error } = await db
      .from("dojo_payment_proofs")
      .insert({
        ...row,
        e2e_id: null,
        status: "pending_review",
        checks: { ...checks, e2e_unused: false, e2e_id: row.e2e_id },
        reason: "Este comprovante (mesmo ID da transação) já foi enviado antes.",
      })
      .select("id")
      .single());
    return finish(false);
  }
  if (error) throw new Error(error.message);
  return finish(auto);

  async function finish(approved: boolean): Promise<ProcessProofResult> {
    if (error || !saved) throw new Error(error?.message ?? "Comprovante não gravado");
    if (approved) await settleInvoicesByProof(db, ownerId, invoiceIds, row.paid_at);
    return {
      status: approved ? "auto_approved" : "pending_review",
      proofId: (saved as { id: string }).id,
      readable: text !== null,
      amount: parsed?.amount ?? null,
      invoices: open.filter((i) => invoiceIds.includes(i.id)),
      reason: approved ? null : reason,
    };
  }
}

const brl = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);

/** Resposta ao responsável no WhatsApp depois de ler o comprovante. */
export function proofReplyText(
  result: ProcessProofResult,
  academyName: string | null,
): string | null {
  if (result.status === "ignored" || !result.readable) return null;
  const sign = academyName ? `\n\n_${academyName}_` : "";
  if (result.status === "auto_approved") {
    const lines = result.invoices.map(
      (i) =>
        `• ${[i.student_name?.split(" ")[0], i.description].filter(Boolean).join(" — ")}: ${brl(i.amount)}`,
    );
    return `✅ *Pagamento confirmado!*\n${lines.join("\n")}\n\nObrigado!${sign}`;
  }
  return `Recebemos seu comprovante 👍\nA academia vai conferir e confirmar o pagamento.${sign}`;
}
