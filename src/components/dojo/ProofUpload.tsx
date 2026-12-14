// "Já paguei": o aluno ou responsável envia o comprovante do PIX (foto ou PDF)
// pela página da cobrança ou pelo app. O servidor confere e, se tudo bate e a
// academia deixou a baixa automática ligada, a cobrança já fica paga.
import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Clock, Loader2, Upload } from "lucide-react";
import { submitInvoiceProof } from "@/lib/dojo/payment-proofs.functions";

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,application/pdf";
const MAX_BYTES = 8 * 1024 * 1024;

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]+,/, ""));
    r.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    r.readAsDataURL(file);
  });
}

export function ProofUpload({
  invoiceId,
  source,
  onPaid,
  className,
}: {
  invoiceId: string;
  source: "pay_page" | "student_app";
  onPaid?: () => void;
  className?: string;
}) {
  const submit = useServerFn(submitInvoiceProof);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<"paid" | "review" | null>(null);

  async function send(file: File) {
    setError(null);
    const mime = file.type === "image/jpg" ? "image/jpeg" : file.type;
    if (!ACCEPT.split(",").includes(mime))
      return setError("Envie uma foto (JPG, PNG) ou o PDF do comprovante.");
    if (file.size > MAX_BYTES)
      return setError("O arquivo passa de 8 MB. Envie um print do comprovante.");
    setBusy(true);
    try {
      const res = await submit({
        data: { invoiceId, source, mimeType: mime as any, fileBase64: await toBase64(file) },
      });
      if (res.status === "already_paid" || (res.status === "auto_approved" && res.paidThis)) {
        setDone("paid");
        onPaid?.();
      } else {
        setDone("review");
      }
    } catch (e: any) {
      setError(e?.message ?? "Não foi possível enviar o comprovante.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  if (done === "paid") {
    return (
      <div
        className={`flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800 ${className ?? ""}`}
      >
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        <span>Comprovante conferido. Pagamento confirmado!</span>
      </div>
    );
  }
  if (done === "review") {
    return (
      <div
        className={`flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 ${className ?? ""}`}
      >
        <Clock className="mt-0.5 h-4 w-4 shrink-0" />
        <span>Recebemos seu comprovante. A academia vai conferir e confirmar o pagamento.</span>
      </div>
    );
  }
  return (
    <div className={className}>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void send(f);
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-neutral-300 bg-white text-sm font-semibold text-neutral-800 transition hover:border-neutral-400 disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        {busy ? "Conferindo o comprovante…" : "Já paguei: enviar comprovante"}
      </button>
      <p className="mt-1.5 text-center text-[11px] text-neutral-500">
        Foto ou PDF do comprovante do PIX.
      </p>
      {error && <p className="mt-1.5 text-center text-xs text-red-600">{error}</p>}
    </div>
  );
}
