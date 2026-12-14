// Financeiro › Comprovantes: comprovantes de PIX enviados por alunos e
// responsáveis (WhatsApp, página da cobrança, app). O que conferiu já deu baixa
// sozinho; aqui o dono resolve o que ficou "A conferir" com um toque.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  MessageCircle,
  Smartphone,
  X,
  Globe,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  listPaymentProofs,
  reviewPaymentProof,
  type ProofListItem,
} from "@/lib/dojo/payment-proofs.functions";
import { brl, brDate } from "@/components/dojo/finance/shared";

const STATUS: Record<string, { label: string; cls: string }> = {
  auto_approved: { label: "Baixa automática", cls: "bg-green-50 text-green-700 border-green-200" },
  approved: { label: "Aprovado por você", cls: "bg-green-50 text-green-700 border-green-200" },
  pending_review: { label: "A conferir", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  rejected: { label: "Recusado", cls: "bg-red-50 text-red-700 border-red-200" },
  ignored: { label: "Ignorado", cls: "bg-neutral-50 text-neutral-600 border-neutral-200" },
};

const SOURCE: Record<string, { label: string; icon: React.ComponentType<{ className?: string }> }> =
  {
    whatsapp: { label: "WhatsApp", icon: MessageCircle },
    pay_page: { label: "Página da cobrança", icon: Globe },
    student_app: { label: "App do aluno", icon: Smartphone },
  };

const CHECKS: Array<[string, string]> = [
  ["amount_matches", "Valor bate com cobrança em aberto"],
  ["receiver_matches", "Recebedor é a academia"],
  ["e2e_found", "Tem ID da transação"],
  ["e2e_unused", "ID nunca usado antes"],
  ["e2e_date_matches", "Data bate com o ID"],
  ["date_ok", "Data recente"],
];

export function FinanceProofs() {
  const [view, setView] = useState<"review" | "all">("review");
  const list = useServerFn(listPaymentProofs);
  const q = useQuery({
    queryKey: ["dojo", "payment-proofs", view],
    queryFn: () => list({ data: { view } }),
    refetchInterval: 60_000,
  });
  const items = q.data?.items ?? [];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground sm:text-sm">
        Quem paga no PIX da academia manda o comprovante{" "}
        <b className="text-foreground">respondendo o lembrete no WhatsApp</b>, pela página da
        cobrança ou pelo app. O sistema confere valor, recebedor e o ID da transação: o que bate dá
        baixa sozinho, o resto fica aqui para você conferir. A regra fica em Formas de pagamento ›
        Chave PIX da academia.
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant={view === "review" ? "default" : "outline"}
          onClick={() => setView("review")}
        >
          A conferir{q.data && view === "review" ? ` (${q.data.pending})` : ""}
        </Button>
        <Button
          size="sm"
          variant={view === "all" ? "default" : "outline"}
          onClick={() => setView("all")}
        >
          Todos
        </Button>
      </div>
      {q.isLoading ? (
        <div className="flex justify-center p-8">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : q.error ? (
        <Card className="p-6 text-sm text-red-600">{(q.error as Error).message}</Card>
      ) : items.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          {view === "review"
            ? "Nenhum comprovante esperando conferência."
            : "Nenhum comprovante recebido ainda."}
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((p) => (
            <ProofCard key={p.id} proof={p} />
          ))}
        </div>
      )}
    </div>
  );
}

function ProofCard({ proof }: { proof: ProofListItem }) {
  const qc = useQueryClient();
  const review = useServerFn(reviewPaymentProof);
  const pending = proof.status === "pending_review";
  const [picked, setPicked] = useState<string[]>(
    proof.invoice_ids.filter((id) => proof.candidates.some((c) => c.id === id)),
  );
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const st = STATUS[proof.status] ?? STATUS.pending_review;
  const src = SOURCE[proof.source] ?? SOURCE.pay_page;
  const SrcIcon = src.icon;
  const pickedTotal = useMemo(
    () => proof.candidates.filter((c) => picked.includes(c.id)).reduce((s, c) => s + c.amount, 0),
    [picked, proof.candidates],
  );

  async function act(action: "approve" | "reject" | "ignore") {
    setBusy(action);
    try {
      const r = await review({
        data: {
          id: proof.id,
          action,
          invoiceIds: action === "approve" ? picked : undefined,
          reason: reason.trim() || null,
        },
      });
      toast.success(
        action === "approve"
          ? `Baixa feita em ${r.paid} cobrança(s).`
          : action === "reject"
            ? "Comprovante recusado."
            : "Comprovante ignorado.",
      );
      void qc.invalidateQueries({ queryKey: ["dojo", "payment-proofs"] });
      void qc.invalidateQueries({ queryKey: ["dojo"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível salvar");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="overflow-hidden border border-[color:var(--dojo-border)]">
      <div className="flex flex-col gap-4 p-4 md:flex-row">
        <a
          href={proof.file_url ?? undefined}
          target="_blank"
          rel="noopener noreferrer"
          className="group relative block h-44 w-full shrink-0 overflow-hidden rounded-lg border bg-muted/30 md:w-36"
          title="Abrir comprovante"
        >
          {proof.file_url && proof.mime_type?.startsWith("image/") ? (
            <img
              src={proof.file_url}
              alt="Comprovante"
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <div className="grid h-full place-items-center text-muted-foreground">
              <FileText className="h-8 w-8" />
            </div>
          )}
          <span className="absolute bottom-1 right-1 rounded bg-black/60 p-1 text-white opacity-0 transition group-hover:opacity-100">
            <ExternalLink className="h-3.5 w-3.5" />
          </span>
        </a>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={st.cls}>
              {pending ? (
                <Clock className="mr-1 h-3 w-3" />
              ) : (
                <CheckCircle2 className="mr-1 h-3 w-3" />
              )}
              {st.label}
            </Badge>
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <SrcIcon className="h-3.5 w-3.5" /> {src.label} · {brDate(proof.created_at)}
            </span>
          </div>
          <div className="text-sm">
            <b>{proof.student_name ?? "Aluno não identificado"}</b>
            {proof.amount != null && <> · {brl(proof.amount)}</>}
            {proof.paid_at && <> · pago em {brDate(proof.paid_at)}</>}
          </div>
          {proof.reason && <p className="text-xs text-amber-800">{proof.reason}</p>}
          {proof.checks?.ocr ? (
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {CHECKS.map(([k, label]) => (
                <span
                  key={k}
                  className={`inline-flex items-center gap-1 text-[11px] ${proof.checks[k] ? "text-green-700" : "text-neutral-400"}`}
                >
                  {proof.checks[k] ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}{" "}
                  {label}
                </span>
              ))}
            </div>
          ) : null}
          {proof.e2e_id && (
            <p className="break-all font-mono text-[11px] text-muted-foreground">
              ID: {proof.e2e_id}
            </p>
          )}

          {!pending && proof.invoices.length > 0 && (
            <ul className="space-y-0.5 text-xs text-muted-foreground">
              {proof.invoices.map((i) => (
                <li key={i.id}>
                  {[i.student_name?.split(" ")[0], i.description].filter(Boolean).join(" — ")}:{" "}
                  {brl(i.amount)} (venc. {brDate(i.due_date)})
                </li>
              ))}
            </ul>
          )}

          {pending && (
            <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
              {proof.candidates.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Nenhuma cobrança em aberto deste aluno ou da família.
                </p>
              ) : (
                <>
                  <p className="text-xs font-medium">Cobranças pagas com este comprovante</p>
                  {proof.candidates.map((c) => (
                    <label key={c.id} className="flex cursor-pointer items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={picked.includes(c.id)}
                        onChange={(e) =>
                          setPicked((p) =>
                            e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id),
                          )
                        }
                      />
                      <span>
                        {[c.student_name?.split(" ")[0], c.description].filter(Boolean).join(" — ")}
                        : <b>{brl(c.amount)}</b> (venc. {brDate(c.due_date)})
                      </span>
                    </label>
                  ))}
                  {picked.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Total marcado: <b className="text-foreground">{brl(pickedTotal)}</b>
                      {proof.amount != null &&
                        Math.round(pickedTotal * 100) !== Math.round(proof.amount * 100) && (
                          <span className="text-amber-700">
                            {" "}
                            · diferente do comprovante ({brl(proof.amount)})
                          </span>
                        )}
                    </p>
                  )}
                </>
              )}
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Motivo da recusa (opcional, vai para quem mandou pelo WhatsApp)"
                className="h-8 text-xs"
                maxLength={300}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={!!busy || picked.length === 0}
                  onClick={() => act("approve")}
                >
                  {busy === "approve" ? (
                    <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="mr-1 h-3.5 w-3.5" />
                  )}
                  Aprovar e dar baixa
                </Button>
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => act("reject")}>
                  Recusar
                </Button>
                <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => act("ignore")}>
                  Não é comprovante
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
