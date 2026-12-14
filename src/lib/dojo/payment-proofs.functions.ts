// Comprovantes de PIX: envio pela página da cobrança e pelo app do aluno, e a
// fila do dono (Financeiro › Comprovantes). A leitura e a baixa ficam em
// payment-proofs.server.ts; a conferência, em pix-proof.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { resolveDojoIdentity } from "@/lib/dojo/owner-scope";

const UUID = z.string().uuid();
const MIME = z.enum(["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"]);

async function admin(): Promise<any> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

type Ctx = Parameters<typeof resolveDojoIdentity>[0];

async function requireOwner(context: Ctx): Promise<string> {
  const identity = await resolveDojoIdentity(context);
  if (!identity.isOwner) throw new Error("Somente o dono da academia confere comprovantes.");
  return identity.ownerId;
}

/**
 * Envio do comprovante pela página pública da cobrança ou pelo app do aluno.
 * O id da cobrança é o que dá acesso (como na própria página de pagamento).
 */
export const submitInvoiceProof = createServerFn({ method: "POST" })
  .validator((i: unknown) =>
    z
      .object({
        invoiceId: UUID,
        source: z.enum(["pay_page", "student_app"]),
        mimeType: MIME,
        // 8 MB em base64 ≈ 10,7 milhões de caracteres.
        fileBase64: z.string().min(100).max(11_200_000),
      })
      .parse(i),
  )
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: inv, error } = await db
      .from("dojo_invoices")
      .select("id, owner_id, student_id, status")
      .eq("id", data.invoiceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!inv) throw new Error("Cobrança não encontrada");
    if (inv.status === "paid") return { status: "already_paid" as const };
    if (inv.status === "cancelled" || inv.status === "canceled")
      throw new Error("Esta cobrança foi cancelada.");
    if (!inv.student_id)
      throw new Error("Cobrança sem aluno: envie o comprovante direto para a academia.");

    const since = new Date(Date.now() - 86_400_000).toISOString();
    const { count } = await db
      .from("dojo_payment_proofs")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", inv.owner_id)
      .contains("invoice_ids", [inv.id])
      .gte("created_at", since);
    if ((count ?? 0) >= 5)
      throw new Error("Muitos comprovantes enviados para esta cobrança hoje. Fale com a academia.");

    const { processPaymentProof } = await import("@/lib/dojo/payment-proofs.server");
    const result = await processPaymentProof(db, {
      ownerId: inv.owner_id,
      source: data.source,
      studentIds: [inv.student_id],
      invoiceId: inv.id,
      file: { bytes: new Uint8Array(Buffer.from(data.fileBase64, "base64")), mime: data.mimeType },
    });
    if (result.status === "ignored") throw new Error(result.reason);
    // Ao pagador vai só o resultado: o motivo de uma recusa fica com a academia.
    return {
      status: result.status,
      paidThis: result.status === "auto_approved" && result.invoices.some((i) => i.id === inv.id),
      paidCount: result.status === "auto_approved" ? result.invoices.length : 0,
    };
  });

export type ProofListItem = {
  id: string;
  status: string;
  source: string;
  created_at: string;
  amount: number | null;
  paid_at: string | null;
  e2e_id: string | null;
  reason: string | null;
  checks: Record<string, boolean | string | null>;
  sender_phone: string | null;
  student_name: string | null;
  file_url: string | null;
  mime_type: string | null;
  invoice_ids: string[];
  /** Cobranças que o comprovante quitou ou sugere. */
  invoices: Array<{
    id: string;
    description: string | null;
    amount: number;
    due_date: string;
    status: string;
    student_name: string | null;
  }>;
  /** Cobranças em aberto da família (para escolher na conferência). */
  candidates: Array<{
    id: string;
    description: string | null;
    amount: number;
    due_date: string;
    student_name: string | null;
  }>;
};

export const listPaymentProofs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ view: z.enum(["review", "all"]) }).parse(i))
  .handler(async ({ data, context }): Promise<{ items: ProofListItem[]; pending: number }> => {
    const ownerId = await requireOwner(context);
    const db = await admin();
    let q = db
      .from("dojo_payment_proofs")
      .select("*, student:dojo_students(full_name)")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .limit(data.view === "review" ? 100 : 200);
    if (data.view === "review") q = q.eq("status", "pending_review");
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    const { count: pending } = await db
      .from("dojo_payment_proofs")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId)
      .eq("status", "pending_review");

    const list = (rows ?? []) as any[];
    const invoiceIds = Array.from(new Set(list.flatMap((r) => (r.invoice_ids ?? []) as string[])));
    const invMap = new Map<string, any>();
    if (invoiceIds.length) {
      const { data: invs } = await db
        .from("dojo_invoices")
        .select("id, description, amount, due_date, status, student:dojo_students(full_name)")
        .eq("owner_id", ownerId)
        .in("id", invoiceIds);
      for (const i of (invs ?? []) as any[]) invMap.set(i.id, i);
    }
    const { familyStudentIds, openInvoicesOf } = await import("@/lib/dojo/payment-proofs.server");
    const items: ProofListItem[] = [];
    for (const r of list) {
      let fileUrl: string | null = null;
      if (r.file_path) {
        const { data: signed } = await db.storage
          .from("dojo-payment-proofs")
          .createSignedUrl(r.file_path, 60 * 30);
        fileUrl = signed?.signedUrl ?? null;
      }
      let candidates: ProofListItem["candidates"] = [];
      if (r.status === "pending_review" && r.student_id) {
        const fam = await familyStudentIds(db, ownerId, [r.student_id]);
        candidates = (await openInvoicesOf(db, ownerId, fam)).map((i) => ({
          id: i.id,
          description: i.description,
          amount: i.amount,
          due_date: i.due_date,
          student_name: i.student_name,
        }));
      }
      items.push({
        id: r.id,
        status: r.status,
        source: r.source,
        created_at: r.created_at,
        amount: r.amount != null ? Number(r.amount) : null,
        paid_at: r.paid_at,
        e2e_id: r.e2e_id ?? (r.checks?.e2e_id as string | undefined) ?? null,
        reason: r.reason,
        checks: r.checks ?? {},
        sender_phone: r.sender_phone,
        student_name: r.student?.full_name ?? null,
        file_url: fileUrl,
        mime_type: r.mime_type,
        invoice_ids: r.invoice_ids ?? [],
        invoices: ((r.invoice_ids ?? []) as string[])
          .map((id) => invMap.get(id))
          .filter(Boolean)
          .map((i: any) => ({
            id: i.id,
            description: i.description,
            amount: Number(i.amount),
            due_date: String(i.due_date).slice(0, 10),
            status: i.status,
            student_name: i.student?.full_name ?? null,
          })),
        candidates,
      });
    }
    return { items, pending: pending ?? 0 };
  });

export const countPendingProofs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const identity = await resolveDojoIdentity(context);
    if (!identity.isOwner) return { pending: 0 };
    const db = await admin();
    const { count } = await db
      .from("dojo_payment_proofs")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", identity.ownerId)
      .eq("status", "pending_review");
    return { pending: count ?? 0 };
  });

/**
 * Conferência do dono: aprovar (dá baixa nas cobranças escolhidas), recusar
 * (avisa quem mandou pelo WhatsApp) ou ignorar (não era comprovante).
 */
export const reviewPaymentProof = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        id: UUID,
        action: z.enum(["approve", "reject", "ignore"]),
        invoiceIds: z.array(UUID).max(20).optional(),
        reason: z.string().max(300).optional().nullable(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const ownerId = await requireOwner(context);
    const db = await admin();
    const { data: proof, error } = await db
      .from("dojo_payment_proofs")
      .select("id, status, source, sender_phone, paid_at, e2e_id")
      .eq("id", data.id)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!proof) throw new Error("Comprovante não encontrado");
    if (proof.status !== "pending_review") throw new Error("Este comprovante já foi conferido.");

    const reviewed = { reviewed_by: context.userId, reviewed_at: new Date().toISOString() };
    let paid = 0;
    if (data.action === "approve") {
      const ids = data.invoiceIds ?? [];
      if (ids.length === 0) throw new Error("Escolha as cobranças pagas com este comprovante.");
      const { settleInvoicesByProof } = await import("@/lib/dojo/payment-proofs.server");
      paid = await settleInvoicesByProof(db, ownerId, ids, proof.paid_at);
      const { error: upErr } = await db
        .from("dojo_payment_proofs")
        .update({ status: "approved", invoice_ids: ids, ...reviewed })
        .eq("id", proof.id);
      if (upErr) throw new Error(upErr.message);
    } else {
      const { error: upErr } = await db
        .from("dojo_payment_proofs")
        .update({
          status: data.action === "reject" ? "rejected" : "ignored",
          ...(data.reason ? { reason: data.reason } : {}),
          ...reviewed,
        })
        .eq("id", proof.id);
      if (upErr) throw new Error(upErr.message);
    }

    // Quem mandou pelo WhatsApp fica sabendo da decisão (ignorar não avisa).
    if (proof.source === "whatsapp" && proof.sender_phone && data.action !== "ignore") {
      try {
        const { data: inst } = await db
          .from("dojo_whatsapp_instances")
          .select("instance_name, status, enabled")
          .eq("owner_id", ownerId)
          .maybeSingle();
        if (inst?.status === "connected" && inst.enabled) {
          const { evolutionSendText } = await import("@/lib/whatsapp/evolution.server");
          const text =
            data.action === "approve"
              ? "✅ *Pagamento confirmado pela academia.* Obrigado!"
              : `Não conseguimos confirmar o pagamento do comprovante que você enviou.${data.reason ? `\n${data.reason}` : ""}\nQualquer dúvida, fale com a academia.`;
          await evolutionSendText(inst.instance_name, proof.sender_phone, text);
        }
      } catch (err: any) {
        console.warn("[proofs] aviso no WhatsApp falhou:", err?.message ?? err);
      }
    }
    return { ok: true, paid };
  });
