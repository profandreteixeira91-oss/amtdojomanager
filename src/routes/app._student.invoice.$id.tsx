import { brDate } from "@/lib/format";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { qrToDataURL } from "@/lib/qrcode-lazy";
import { ArrowLeft, Copy, RefreshCw, CheckCircle2, Clock, QrCode as QrIcon, Link as LinkIcon, Info } from "lucide-react";
import {
  getMyInvoice,
  payMyInvoicePix,
  syncMyInvoicePayment,
} from "@/lib/student/payments.functions";
import { getNativeBillingForInvoice } from "@/lib/dojo/native-billing.functions";
import { ProofUpload } from "@/components/dojo/ProofUpload";
import { buildPixBrCode, normalizePixKey } from "@/lib/pix/brcode";
import { ListSkeleton, brl } from "@/components/student/ui";

export const Route = createFileRoute("/app/_student/invoice/$id")({
  head: () => ({ meta: [{ title: "Pagamento — Portal do Aluno" }] }),
  component: InvoicePage,
});

const PIX_TYPE_LABEL: Record<string, string> = {
  cpf: "CPF",
  cnpj: "CNPJ",
  email: "E-mail",
  phone: "Telefone",
  random: "Chave aleatória",
};

function InvoicePage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const getInv = useServerFn(getMyInvoice);
  const pay = useServerFn(payMyInvoicePix);
  const sync = useServerFn(syncMyInvoicePayment);
  const getNb = useServerFn(getNativeBillingForInvoice);

  const { data: invoice, refetch } = useQuery({
    queryKey: ["student", "invoice", id],
    queryFn: () => getInv({ data: { id } }),
  });

  const { data: nb } = useQuery({
    queryKey: ["student", "invoice-native", id],
    queryFn: () => getNb({ data: { invoice_id: id } }),
  });

  const [pix, setPix] = useState<{
    qr_code_base64: string | null;
    copy_paste: string | null;
    expires_at: string | null;
    amount: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [nativeQr, setNativeQr] = useState<string | null>(null);
  const [nativeCopyPaste, setNativeCopyPaste] = useState<string | null>(null);

  const paid = invoice?.status === "paid";

  const hasNativePix = Boolean(nb?.pix_enabled && nb?.pix_key);
  const hasPaymentLink = Boolean(nb?.payment_link_enabled && nb?.payment_link_url);
  // PIX aceito para o tipo desta cobrança (Financeiro › Formas de pagamento).
  const pixAccepted = !(nb as any)?.accepted || (nb as any).accepted.includes("pix");
  const hasAmtPay = pixAccepted && (Boolean((invoice as any)?.payment_id) || (!hasNativePix && !hasPaymentLink && nb?.pix_enabled));

  // Gera QR PIX no padrão BR Code (EMV) para leitura por apps bancários
  useEffect(() => {
    if (!hasNativePix || !nb?.pix_key || !invoice) {
      setNativeQr(null);
      setNativeCopyPaste(null);
      return;
    }
    try {
      const payload = buildPixBrCode({
        pixKey: nb.pix_key,
        pixKeyType: nb.pix_key_type,
        merchantName: nb.pix_holder_name || "RECEBEDOR",
        merchantCity: "BRASIL",
        amount: Number(invoice.amount) || 0,
        txid: (invoice.id ?? "").replace(/-/g, "").slice(0, 25),
        description: invoice.description ?? undefined,
      });
      setNativeCopyPaste(payload);
      qrToDataURL(payload, { width: 320, margin: 1, errorCorrectionLevel: "M" })
        .then((url) => setNativeQr(url))
        .catch(() => setNativeQr(null));
    } catch {
      setNativeQr(null);
      setNativeCopyPaste(null);
    }
  }, [hasNativePix, nb?.pix_key, nb?.pix_holder_name, invoice?.id, invoice?.amount, invoice?.description]);

  async function generateAmtPay() {
    setLoading(true);
    try {
      const r = await pay({ data: { invoice_id: id } });
      setPix({
        qr_code_base64: r.qr_code_base64,
        copy_paste: r.copy_paste,
        expires_at: r.expires_at,
        amount: r.amount,
      });
    } catch (e: any) {
      toast.error(e?.message ?? "Falha ao gerar Pix");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!pix || paid) return;
    const t = setInterval(async () => {
      try {
        const r = await sync({ data: { invoice_id: id } });
        if (r.status === "paid") {
          toast.success("Pagamento confirmado!");
          await qc.invalidateQueries({ queryKey: ["student", "invoices"] });
          await refetch();
        }
      } catch {
        /* noop */
      }
    }, 5000);
    return () => clearInterval(t);
  }, [pix, paid, id, sync, refetch, qc]);

  if (!invoice) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-4">
        <ListSkeleton rows={2} height={140} />
      </div>
    );
  }
  const overdue = !paid && invoice.status !== "canceled" && invoice.due_date < new Date().toISOString().slice(0, 10);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <Link to="/app/finance" className="inline-flex h-9 items-center gap-1.5 rounded-xl pr-3 text-[13px] font-semibold text-neutral-500">
        <ArrowLeft className="h-4 w-4" /> Financeiro
      </Link>

      <div
        className="rounded-[22px] p-5 text-white shadow-[0_10px_30px_-18px_rgba(0,0,0,0.5)]"
        style={{ background: paid ? "linear-gradient(135deg,#047857,#059669)" : overdue ? "linear-gradient(135deg,#991b1b,#dc2626)" : "linear-gradient(135deg,#111,#262626)" }}
      >
        <div className="text-[12.5px] font-medium text-white/70">{invoice.description ?? "Mensalidade"}</div>
        <div className="mt-1 text-[34px] font-extrabold leading-none tracking-tight">{brl(invoice.amount)}</div>
        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11.5px] font-semibold">
          {paid ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
          {paid ? "Paga" : overdue ? `Venceu em ${brDate(invoice.due_date)}` : `Vence em ${brDate(invoice.due_date)}`}
        </div>
      </div>

      {paid && (
        <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-800 ring-1 ring-emerald-100">
          <CheckCircle2 className="h-5 w-5" />
          <span>Cobrança já paga. Obrigado!</span>
        </div>
      )}

      {!paid && (
        <>
          {/* Cobrança nativa — PIX */}
          {hasNativePix && (
            <div className="space-y-3 rounded-[22px] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_10px_30px_-18px_rgba(0,0,0,0.18)] ring-1 ring-black/[0.05]">
              <div className="flex items-center gap-2">
                <QrIcon className="h-5 w-5 text-emerald-600" />
                <h2 className="text-sm font-bold">Pagar com PIX</h2>
              </div>
              {nativeQr && (
                <img
                  src={nativeQr}
                  alt="QR Code PIX"
                  className="mx-auto h-60 w-60 rounded-2xl ring-1 ring-neutral-200"
                />
              )}
              <div className="space-y-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                    {PIX_TYPE_LABEL[nb!.pix_key_type] ?? "Chave"} do favorecido
                  </div>
                  <div className="flex gap-2">
                    <input
                      readOnly
                      value={normalizePixKey(nb!.pix_key, nb!.pix_key_type)}
                      className="flex-1 rounded-xl bg-neutral-50 px-3 py-2 text-[13px] ring-1 ring-neutral-200"
                    />
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(normalizePixKey(nb!.pix_key, nb!.pix_key_type));
                        toast.success("Chave copiada");
                      }}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-neutral-900 text-white active:scale-95"
                      aria-label="Copiar"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {nb!.pix_holder_name && (
                  <div className="text-xs text-neutral-600">
                    <span className="font-semibold">Titular:</span> {nb!.pix_holder_name}
                  </div>
                )}
                {nativeCopyPaste && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                      PIX Copia e Cola
                    </div>
                    <div className="flex gap-2">
                      <input
                        readOnly
                        value={nativeCopyPaste}
                        className="flex-1 truncate rounded-xl bg-neutral-50 px-3 py-2 text-[13px] ring-1 ring-neutral-200"
                      />
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(nativeCopyPaste);
                          toast.success("Código copiado");
                        }}
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-neutral-900 text-white active:scale-95"
                        aria-label="Copiar código"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
                <ProofUpload
                  invoiceId={invoice.id}
                  source="student_app"
                  onPaid={() => {
                    void refetch();
                    qc.invalidateQueries({ queryKey: ["student"] });
                  }}
                />
              </div>
            </div>
          )}

          {/* Link fixo de pagamento */}
          {hasPaymentLink && (
            <a
              href={nb!.payment_link_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[14px] font-bold text-white"
              style={{ background: "var(--sa-button, var(--sa-primary, #dc2626))" }}
            >
              <LinkIcon className="h-4 w-4" />
              {nb!.payment_link_label || "Pagar agora"}
            </a>
          )}

          {/* Instruções extras */}
          {nb?.instructions && (
            <div className="rounded-[22px] bg-white p-4 text-[13px] text-neutral-700 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_10px_30px_-18px_rgba(0,0,0,0.18)] ring-1 ring-black/[0.05]">
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                Instruções do dojo
              </div>
              <p className="whitespace-pre-wrap">{nb.instructions}</p>
            </div>
          )}

          {/* Fallback / AMT Pay (Mercado Pago) */}
          {hasAmtPay && !pix && (invoice.status !== "paid") && (
            <button
              onClick={generateAmtPay}
              disabled={loading}
              className="h-12 w-full rounded-2xl text-[14px] font-bold text-white disabled:opacity-60"
              style={{ background: "var(--sa-button, var(--sa-primary, #dc2626))" }}
            >
              {loading ? "Gerando Pix…" : "Gerar Pix via AMT Pay"}
            </button>
          )}
          
          {!hasNativePix && !hasPaymentLink && !nb?.pix_enabled && !paid && (
            <div className="rounded-2xl bg-amber-50 p-4 text-xs text-amber-800 ring-1 ring-amber-100">
              <Info className="mr-1 inline h-4 w-4 -translate-y-0.5" />
              {(nb as any)?.accepted?.some((m: string) => m === "cash" || m === "card_machine")
                ? `Pague na academia: ${[(nb as any).accepted.includes("cash") && "dinheiro", (nb as any).accepted.includes("card_machine") && "cartão na maquininha"].filter(Boolean).join(" ou ")}.`
                : "Combine o pagamento direto com a academia: não há pagamento online para esta cobrança."}
            </div>
          )}

          {hasAmtPay && pix && (
            <div className="space-y-3 rounded-[22px] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_10px_30px_-18px_rgba(0,0,0,0.18)] ring-1 ring-black/[0.05]">
              {pix.qr_code_base64 && (
                <img
                  src={pix.qr_code_base64}
                  alt="QR Code Pix"
                  className="mx-auto h-60 w-60 rounded-2xl ring-1 ring-neutral-200"
                />
              )}
              {pix.copy_paste && (
                <div>
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                    Pix Copia e Cola
                  </div>
                  <div className="flex gap-2">
                    <input
                      readOnly
                      value={pix.copy_paste}
                      className="flex-1 rounded-xl bg-neutral-50 px-3 py-2 text-[13px] ring-1 ring-neutral-200"
                    />
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(pix.copy_paste ?? "");
                        toast.success("Código copiado");
                      }}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-neutral-900 text-white active:scale-95"
                      aria-label="Copiar"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
              {pix.expires_at && (
                <div className="flex items-center gap-2 text-[11px] text-neutral-500">
                  <Clock className="h-3.5 w-3.5" />
                  Expira em {new Date(pix.expires_at).toLocaleString("pt-BR")}
                </div>
              )}
              <button
                onClick={async () => {
                  const r = await sync({ data: { invoice_id: id } });
                  if (r.status === "paid") {
                    toast.success("Pagamento confirmado!");
                    await qc.invalidateQueries({ queryKey: ["student", "invoices"] });
                    await refetch();
                  } else {
                    toast.info("Ainda não recebemos. Estamos verificando automaticamente.");
                  }
                }}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-neutral-100 text-[13px] font-semibold text-neutral-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Já paguei — verificar
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
