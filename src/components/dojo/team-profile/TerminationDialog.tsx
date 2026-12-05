/**
 * Rescisão de colaborador CLT: tipo de desligamento, aviso prévio, último dia e saldo do FGTS, com o termo recalculado
 * no servidor a cada mudança. Ao fechar: líquido em Contas a pagar (prazo de 10 dias), guia do FGTS rescisório com a
 * multa, colaborador Desligado e acesso ao portal revogado. Dá para desfazer enquanto não houver pagamento.
 */
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, Loader2, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { closeTermination, previewTermination } from "@/lib/dojo/hr/labor.functions";
import { NOTICE_LABEL, TERMINATION_TYPES, type NoticeMode, type TerminationType } from "@/lib/dojo/hr/labor-calc";
import type { CalcResult } from "@/lib/dojo/hr/payroll-calc";
import { todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Field } from "@/components/dojo/student-profile/ui";
import { PayslipBreakdown } from "./PayslipBreakdown";

const br = (d?: string | null) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—");
const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function TerminationDialog({
  open, onOpenChange, memberId, memberName, onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  memberId: string;
  memberName: string;
  onDone: () => void;
}) {
  const previewFn = useServerFn(previewTermination);
  const closeFn = useServerFn(closeTermination);
  const [type, setType] = useState<TerminationType>("without_cause");
  const [notice, setNotice] = useState<NoticeMode>("indemnified");
  const [lastDay, setLastDay] = useState(todayISO());
  const [fgts, setFgts] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [calc, setCalc] = useState<CalcResult | null>(null);
  const [meta, setMeta] = useState<{ pay_date: string; notice_days: number; projected_end: string; fgts_estimated: number; monthly_closed: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const def = TERMINATION_TYPES.find((t) => t.key === type)!;

  useEffect(() => {
    if (!open) return;
    setType("without_cause");
    setNotice("indemnified");
    setLastDay(todayISO());
    setFgts(null);
    setNotes("");
    setCalc(null);
    setError(null);
  }, [open]);

  const pickType = (t: TerminationType) => {
    setType(t);
    setNotice(TERMINATION_TYPES.find((x) => x.key === t)!.notices[0]);
  };

  useEffect(() => {
    if (!open || !lastDay) return;
    const my = ++seq.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r: any = await previewFn({ data: { member_id: memberId, type, notice, last_day: lastDay, fgts_balance: fgts } });
        if (my !== seq.current) return;
        setCalc(r.calc);
        setMeta(r);
        setError(null);
      } catch (e: any) {
        if (my === seq.current) setError(e?.message ?? "Não foi possível calcular");
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, type, notice, lastDay, fgts]);

  const submit = async () => {
    setConfirm(false);
    setBusy(true);
    try {
      const r: any = await closeFn({ data: { member_id: memberId, type, notice, last_day: lastDay, fgts_balance: fgts, notes: notes.trim() || undefined } });
      toast.success("Rescisão fechada", {
        description: `Líquido ${brl(r.net)} em Contas a pagar até ${br(r.pay_date)}.${r.fgts_guide ? ` Guia do FGTS rescisório: ${brl(r.fgts_guide)}.` : ""}`,
        duration: 9000,
      });
      onDone();
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível fechar a rescisão");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Scale className="h-5 w-5 text-neutral-500" /> Rescisão do contrato</DialogTitle>
            <DialogDescription>{memberName}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] [&>*]:min-w-0">
            <div className="space-y-3">
              <div>
                <div className="mb-1.5 text-xs font-semibold text-neutral-700">Tipo de desligamento</div>
                <div className="space-y-1.5">
                  {TERMINATION_TYPES.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => pickType(t.key)}
                      className={cn(
                        "w-full rounded-xl border px-3 py-2 text-left transition",
                        type === t.key ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 bg-white hover:bg-neutral-50",
                      )}
                    >
                      <div className="text-sm font-medium">{t.label}</div>
                      <div className={cn("text-[11px]", type === t.key ? "text-neutral-300" : "text-neutral-500")}>{t.hint}</div>
                    </button>
                  ))}
                </div>
              </div>
              {def.notices[0] !== "none" && (
                <Field label="Aviso prévio">
                  <div className="flex flex-wrap gap-1.5">
                    {def.notices.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setNotice(n)}
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-medium ring-1 transition",
                          notice === n ? "bg-neutral-900 text-white ring-neutral-900" : "bg-white text-neutral-700 ring-neutral-200 hover:bg-neutral-50",
                        )}
                      >
                        {NOTICE_LABEL[n]}
                      </button>
                    ))}
                  </div>
                </Field>
              )}
              <Field label="Último dia trabalhado" hint={notice === "worked" ? "Com aviso trabalhado, é o último dia do aviso." : undefined}>
                <Input type="date" value={lastDay} onChange={(e) => setLastDay(e.target.value)} />
              </Field>
              {(type === "without_cause" || type === "agreement") && (
                <Field
                  label="Saldo do FGTS para a multa"
                  hint={meta ? `Deixe em branco para usar a estimativa pelos documentos fechados (${brl(meta.fgts_estimated)}). O valor oficial está no extrato do FGTS Digital.` : undefined}
                >
                  <CurrencyInput
                    value={fgts}
                    onValueChange={setFgts}
                    placeholder={meta ? `${meta.fgts_estimated.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} (estimativa)` : undefined}
                  />
                </Field>
              )}
              <Field label="Observações (opcional)">
                <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
              </Field>
            </div>
            <div className="space-y-2">
              {meta && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-neutral-50 px-3 py-2 text-[12px] text-neutral-700">
                  <span>Pagamento até <b>{br(meta.pay_date)}</b></span>
                  {meta.notice_days > 0 && notice !== "none" && <span>Aviso <b>{meta.notice_days} dias</b></span>}
                  {notice === "indemnified" && <span>Projeção <b>{br(meta.projected_end)}</b></span>}
                  {loading && <Loader2 className="ml-auto h-3.5 w-3.5 animate-spin text-neutral-400" />}
                </div>
              )}
              {meta?.monthly_closed && (
                <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> O holerite do mês já foi fechado: reabra-o na Folha antes de fechar a rescisão (o saldo de salário entra aqui).
                </p>
              )}
              {error ? (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-200">{error}</p>
              ) : calc ? (
                <PayslipBreakdown calc={calc} />
              ) : (
                <div className="flex items-center justify-center py-10 text-sm text-neutral-400"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Calculando…</div>
              )}
              <p className="text-[11px] leading-relaxed text-neutral-500">
                Seguro-desemprego, chave do FGTS e o envio ao eSocial (S-2299) ficam com o contador. A homologação no sindicato não é mais obrigatória.
              </p>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancelar</Button>
            <Button className="bg-red-600 hover:bg-red-700" onClick={() => setConfirm(true)} disabled={busy || !calc || !!error || loading || meta?.monthly_closed}>
              {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Fechar rescisão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Fechar a rescisão de {memberName}?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>Líquido de <b>{brl(calc?.net ?? 0)}</b> em Contas a pagar, vencendo em {br(meta?.pay_date)}.</p>
                {Number(calc?.fgts || 0) + Number(calc?.employer.fine || 0) > 0 && (
                  <p>Guia do FGTS rescisório{calc?.employer.fine ? " com a multa" : ""}: <b>{brl(Number(calc?.fgts || 0) + Number(calc?.employer.fine || 0))}</b>.</p>
                )}
                <p>O colaborador passa a Desligado e perde o acesso ao Portal da Equipe. Dá para desfazer enquanto nada for pago.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={() => void submit()}>Fechar rescisão</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
