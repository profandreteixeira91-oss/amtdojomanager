/**
 * Tabelas e encargos da folha: INSS patronal (0% no Simples Nacional), guias automáticas em Contas a pagar e as tabelas
 * do ano (INSS, IRRF, salário-família, salário mínimo). As tabelas vêm preenchidas com os valores oficiais; editar só
 * é preciso se o governo mudar algo no meio do ano.
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getHrSettings, saveHrSettings } from "@/lib/dojo/hr/payroll.functions";
import { TAX_TABLES, taxTableFor, type TaxTable } from "@/lib/dojo/hr/tax-tables";
import { Field } from "@/components/dojo/student-profile/ui";

const toTxt = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));
const toNum = (s: string) => {
  const raw = String(s).trim();
  if (!raw) return NaN;
  // "8475,55" e "1.621,00" (vírgula decimal) ou "8475.55" (ponto decimal, sem vírgula).
  const normalized = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : /^\d+\.\d{1,2}$/.test(raw) ? raw : raw.replace(/\./g, "");
  const v = Number(normalized);
  return Number.isFinite(v) ? v : NaN;
};
// Campo numérico com vírgula: aceita "1.621,00" e "1621,00".
const cleanTyping = (s: string) => s.replace(/[^\d.,]/g, "");

type Form = {
  minWage: string;
  inss: Array<{ upTo: string; rate: string }>;
  irrf: Array<{ upTo: string; rate: string; deduction: string }>;
  irrfDependent: string;
  irrfSimplified: string;
  quota: string;
  incomeLimit: string;
};

function formFrom(t: TaxTable): Form {
  return {
    minWage: toTxt(t.minWage),
    inss: t.inss.map((b) => ({ upTo: toTxt(b.upTo), rate: toTxt(b.rate) })),
    irrf: t.irrf.map((b) => ({ upTo: toTxt(b.upTo), rate: toTxt(b.rate), deduction: toTxt(b.deduction) })),
    irrfDependent: toTxt(t.irrfDependent),
    irrfSimplified: toTxt(t.irrfSimplified),
    quota: toTxt(t.familyAllowance.quota),
    incomeLimit: toTxt(t.familyAllowance.incomeLimit),
  };
}

export function HrSettingsDialog({ open, onOpenChange, year }: { open: boolean; onOpenChange: (v: boolean) => void; year: number }) {
  const qc = useQueryClient();
  const getFn = useServerFn(getHrSettings);
  const saveFn = useServerFn(saveHrSettings);
  const settings = useQuery({ queryKey: ["hr-settings"], queryFn: () => getFn(), enabled: open });
  const official = taxTableFor(year);
  const [rate, setRate] = useState("0");
  const [guides, setGuides] = useState(true);
  const [form, setForm] = useState<Form>(() => formFrom(official));
  const [busy, setBusy] = useState(false);
  const hasOverride = !!(settings.data?.tax_tables as any)?.[String(year)];

  useEffect(() => {
    if (!open || !settings.data) return;
    setRate(toTxt(settings.data.employer_inss_rate));
    setGuides(settings.data.create_tax_guides);
    setForm(formFrom(taxTableFor(year, settings.data.tax_tables as any)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, settings.data, year]);

  const save = async (restore = false) => {
    const r = Number(rate.replace(",", "."));
    if (!(r >= 0 && r <= 30)) return void toast.error("INSS patronal entre 0% e 30%.");
    let table: Record<string, unknown> | null = null;
    if (!restore) {
      const inss = form.inss.map((b) => ({ upTo: toNum(b.upTo), rate: toNum(b.rate) }));
      const irrf = form.irrf.map((b, i) => ({ upTo: i === form.irrf.length - 1 ? null : toNum(b.upTo), rate: toNum(b.rate), deduction: toNum(b.deduction) }));
      const nums = [toNum(form.minWage), toNum(form.irrfDependent), toNum(form.irrfSimplified), toNum(form.quota), toNum(form.incomeLimit),
        ...inss.flatMap((b) => [b.upTo, b.rate]), ...irrf.flatMap((b) => [b.upTo ?? 0, b.rate, b.deduction])];
      if (nums.some((x) => !Number.isFinite(x) || x < 0)) return void toast.error("Confira os valores das tabelas: há campo vazio ou inválido.");
      for (let i = 1; i < inss.length; i++) if (inss[i].upTo <= inss[i - 1].upTo) return void toast.error("As faixas do INSS precisam ser crescentes.");
      table = {
        minWage: toNum(form.minWage), inss, irrf,
        irrfDependent: toNum(form.irrfDependent), irrfSimplified: toNum(form.irrfSimplified),
        familyAllowance: { quota: toNum(form.quota), incomeLimit: toNum(form.incomeLimit) },
      };
      // Igual à oficial: não grava ajuste (continua acompanhando o sistema).
      if (JSON.stringify(formFrom(taxTableFor(year, { [year]: table }))) === JSON.stringify(formFrom(official))) table = null;
    }
    setBusy(true);
    try {
      await saveFn({ data: { employer_inss_rate: r, create_tax_guides: guides, year, table } });
      toast.success(restore ? "Tabelas oficiais restauradas" : "Tabelas e encargos salvos", { description: "Valem para os holerites ainda não fechados." });
      qc.invalidateQueries({ queryKey: ["hr-settings"] });
      qc.invalidateQueries({ queryKey: ["payroll-month"] });
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível salvar");
    } finally {
      setBusy(false);
    }
  };

  const setInss = (i: number, k: "upTo" | "rate", v: string) => setForm((f) => ({ ...f, inss: f.inss.map((b, j) => (j === i ? { ...b, [k]: cleanTyping(v) } : b)) }));
  const setIrrf = (i: number, k: "upTo" | "rate" | "deduction", v: string) => setForm((f) => ({ ...f, irrf: f.irrf.map((b, j) => (j === i ? { ...b, [k]: cleanTyping(v) } : b)) }));
  const known = !!TAX_TABLES[year];

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>Tabelas e encargos</DialogTitle>
          <DialogDescription>
            Tabelas de {year}{known ? " já preenchidas com os valores oficiais" : ` (usando a última tabela oficial disponível)`}. O cálculo é uma ferramenta de apoio: confira com seu contador, que transmite eSocial, FGTS Digital e DCTFWeb.
          </DialogDescription>
        </DialogHeader>

        {settings.isLoading ? (
          <div className="py-10 text-center text-sm text-neutral-500">Carregando…</div>
        ) : (
          <div className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="INSS patronal (%)" hint="0% no Simples Nacional (a contribuição vai no DAS). Regime normal: 20% mais RAT e terceiros.">
                <Input inputMode="decimal" value={rate} onChange={(e) => setRate(cleanTyping(e.target.value))} />
              </Field>
              <label className="flex items-start justify-between gap-3 rounded-xl border border-neutral-200/80 p-3 text-sm">
                <span>
                  <span className="font-medium text-neutral-800">Lançar guias em Contas a pagar</span>
                  <span className="mt-0.5 block text-xs text-neutral-500">FGTS e INSS/IRRF de cada mês fechado, vencendo no dia 20 do mês seguinte.</span>
                </span>
                <Switch checked={guides} onCheckedChange={setGuides} />
              </label>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">INSS do empregado (progressivo)</div>
              <div className="overflow-hidden rounded-xl border border-neutral-200/80">
                <table className="w-full text-sm">
                  <thead className="bg-neutral-50 text-[11px] uppercase tracking-wide text-neutral-500">
                    <tr><th className="px-3 py-2 text-left">Até (R$)</th><th className="px-3 py-2 text-left">Alíquota (%)</th></tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {form.inss.map((b, i) => (
                      <tr key={i}>
                        <td className="px-2 py-1.5"><Input inputMode="decimal" value={b.upTo} onChange={(e) => setInss(i, "upTo", e.target.value)} aria-label={`Faixa ${i + 1} até`} /></td>
                        <td className="px-2 py-1.5"><Input inputMode="decimal" value={b.rate} onChange={(e) => setInss(i, "rate", e.target.value)} aria-label={`Faixa ${i + 1} alíquota`} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-1 text-[11px] text-neutral-500">A última faixa é o teto do INSS.</p>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">IRRF mensal</div>
              <div className="overflow-hidden rounded-xl border border-neutral-200/80">
                <table className="w-full text-sm">
                  <thead className="bg-neutral-50 text-[11px] uppercase tracking-wide text-neutral-500">
                    <tr><th className="px-3 py-2 text-left">Base até (R$)</th><th className="px-3 py-2 text-left">Alíquota (%)</th><th className="px-3 py-2 text-left">Parcela a deduzir (R$)</th></tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {form.irrf.map((b, i) => (
                      <tr key={i}>
                        <td className="px-2 py-1.5">
                          {i === form.irrf.length - 1
                            ? <span className="px-1 text-xs text-neutral-500">acima</span>
                            : <Input inputMode="decimal" value={b.upTo} onChange={(e) => setIrrf(i, "upTo", e.target.value)} aria-label={`IR faixa ${i + 1} até`} />}
                        </td>
                        <td className="px-2 py-1.5"><Input inputMode="decimal" value={b.rate} onChange={(e) => setIrrf(i, "rate", e.target.value)} aria-label={`IR faixa ${i + 1} alíquota`} /></td>
                        <td className="px-2 py-1.5"><Input inputMode="decimal" value={b.deduction} onChange={(e) => setIrrf(i, "deduction", e.target.value)} aria-label={`IR faixa ${i + 1} dedução`} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Dedução por dependente (R$)"><Input inputMode="decimal" value={form.irrfDependent} onChange={(e) => setForm((f) => ({ ...f, irrfDependent: cleanTyping(e.target.value) }))} /></Field>
                <Field label="Desconto simplificado (R$)"><Input inputMode="decimal" value={form.irrfSimplified} onChange={(e) => setForm((f) => ({ ...f, irrfSimplified: cleanTyping(e.target.value) }))} /></Field>
              </div>
              {official.irrfReduction && (
                <p className="mt-2 text-[11px] text-neutral-500">
                  Redução da Lei 15.270/2025 aplicada automaticamente: imposto zerado até R$ 5.000,00 de rendimento e redução decrescente até R$ 7.350,00.
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Salário mínimo (R$)"><Input inputMode="decimal" value={form.minWage} onChange={(e) => setForm((f) => ({ ...f, minWage: cleanTyping(e.target.value) }))} /></Field>
              <Field label="Salário-família por filho (R$)"><Input inputMode="decimal" value={form.quota} onChange={(e) => setForm((f) => ({ ...f, quota: cleanTyping(e.target.value) }))} /></Field>
              <Field label="Salário-família: renda até (R$)"><Input inputMode="decimal" value={form.incomeLimit} onChange={(e) => setForm((f) => ({ ...f, incomeLimit: cleanTyping(e.target.value) }))} /></Field>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-between sm:gap-0">
          <Button variant="ghost" onClick={() => void save(true)} disabled={busy || !hasOverride}>
            <RotateCcw className="mr-1.5 h-4 w-4" /> Restaurar tabelas oficiais
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancelar</Button>
            <Button onClick={() => void save()} disabled={busy || settings.isLoading}>
              {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Salvar
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
