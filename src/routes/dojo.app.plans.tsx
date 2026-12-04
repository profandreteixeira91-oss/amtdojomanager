import { createFileRoute } from "@tanstack/react-router";
import { PixKeyCheck } from "@/components/dojo/finance/PixKeyCheck";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  listDojoPlans,
  saveDojoPlan,
  deleteDojoPlan,
  reorderDojoPlans,
  listDojoUnits,
} from "@/lib/dojo/dojo.functions";
import {
  getNativeBillingConfig,
  saveNativeBillingConfig,
  DEFAULT_NATIVE_BILLING,
  type NativeBillingConfig,
} from "@/lib/dojo/native-billing.functions";
import {
  PAYMENT_METHODS,
  defaultPlanPaymentMethods,
  defaultPlanRules,
  normalizePlanPaymentMethods,
  type PlanPaymentMethod,
  type PlanRules,
  type PlanFrequency,
  FREQUENCY_LABELS,
  DEFAULT_BILLING_ADVANCE_DAYS,
  planCycleMonths,
  planInstallments,
  planChargeIntervalMonths,
  planChargeAmount,
} from "@/lib/dojo/payment-methods";
import { DojoPageShell } from "@/components/dojo/DojoPageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import {
  Plus,
  Trash2,
  Save,
  Copy,
  QrCode,
  Link as LinkIcon,
  ScrollText,
  ArrowUp,
  ArrowDown,
  Users,
  Wallet,
  CalendarClock,
  ShieldAlert,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Undo2,
  Search,
} from "lucide-react";
import { CurrencyInput, currencyText } from "@/components/ui/currency-input";

export const Route = createFileRoute("/dojo/app/plans")({
  head: () => ({ meta: [{ title: "Planos — AMT Dojo Manager" }] }),
  component: PlansPage,
});

const brl = (n: number) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const months = (n: number) => `${n} ${n === 1 ? "mês" : "meses"}`;

/** Como cada forma aparece para o dono (o que ela faz de fato no sistema). */
const METHOD_HINT: Record<string, string> = {
  cash: "Pago na academia. Você dá a baixa em Financeiro.",
  pix: "Pelo AMT Pay, se estiver ativo, ou pela chave PIX da academia.",
  card_machine: "Débito ou crédito na maquininha da academia.",
  payment_link: "Cartão e boleto pelo AMT Pay, ou pelo link fixo da academia.",
};

/** Divisores do ciclo: parcelas que fecham o ciclo certinho (ex.: anual em 1, 2, 3, 4, 6 ou 12). */
function installmentOptions(cycle: number, current: number): number[] {
  const opts = Array.from({ length: cycle }, (_, i) => i + 1).filter((n) => cycle % n === 0);
  if (current >= 1 && current <= cycle && !opts.includes(current)) opts.push(current);
  return opts.sort((a, b) => a - b);
}

type PlanForm = {
  id?: string;
  name: string;
  description: string;
  amount: number | string;
  enrollment_fee: number | string;
  frequency: PlanFrequency;
  custom_months: number | string;
  installments: number | string;
  unit_id: string | null;
  active: boolean;
  sort_order: number;
  payment_methods: PlanPaymentMethod[];
  rules: PlanRules;
};

function emptyForm(sortOrder = 0): PlanForm {
  const methods = defaultPlanPaymentMethods().map((m) =>
    m.code === "pix" || m.code === "cash" ? { ...m, enabled: true } : m,
  );
  return {
    name: "",
    description: "",
    amount: "",
    enrollment_fee: "",
    frequency: "monthly",
    custom_months: 1,
    installments: 1,
    unit_id: null,
    active: true,
    sort_order: sortOrder,
    payment_methods: methods,
    rules: defaultPlanRules(),
  };
}

function planToForm(p: any): PlanForm {
  return {
    id: p.id,
    name: p.name ?? "",
    description: p.description ?? "",
    amount: p.amount ?? 0,
    enrollment_fee: p.enrollment_fee ?? 0,
    frequency: (p.frequency ?? "monthly") as PlanFrequency,
    custom_months: p.custom_months ?? 1,
    installments: p.installments ?? 1,
    unit_id: p.unit_id ?? null,
    active: p.active ?? true,
    sort_order: p.sort_order ?? 0,
    payment_methods: normalizePlanPaymentMethods(p.payment_methods),
    rules: { ...defaultPlanRules(), ...(p.rules ?? {}) },
  };
}

/** Resumo curto do preço para a lista: "R$ 150,00/mês" ou "R$ 400,00 · Trimestral". */
function priceLine(p: any): string {
  const amount = Number(p.amount ?? 0);
  if (amount <= 0) return "Gratuito (bolsista)";
  const cycle = planCycleMonths(p.frequency, p.custom_months);
  if (cycle === 1) return `${brl(amount)}/mês`;
  const label = p.frequency === "custom" ? `a cada ${months(cycle)}` : FREQUENCY_LABELS[p.frequency as PlanFrequency];
  return `${brl(amount)} · ${label}`;
}

function PlansPage() {
  const listFn = useServerFn(listDojoPlans);
  const saveFn = useServerFn(saveDojoPlan);
  const delFn = useServerFn(deleteDojoPlan);
  const reorderFn = useServerFn(reorderDojoPlans);
  const unitsFn = useServerFn(listDojoUnits);
  const qc = useQueryClient();

  const plans = useQuery({ queryKey: ["dojo-plans"], queryFn: () => listFn() });
  const units = useQuery({ queryKey: ["dojo-units"], queryFn: () => unitsFn() });
  const planList = (plans.data ?? []) as any[];
  const unitList = (units.data ?? []) as any[];

  const [tab, setTab] = useState<"plans" | "receive">("plans");

  // ---- Cobrança nativa (PIX / link fixo): vale para a academia toda ----
  const getNbFn = useServerFn(getNativeBillingConfig);
  const saveNbFn = useServerFn(saveNativeBillingConfig);
  const nativeCfg = useQuery({ queryKey: ["dojo", "native-billing"], queryFn: () => getNbFn() });
  const [nb, setNb] = useState<NativeBillingConfig>(DEFAULT_NATIVE_BILLING);
  const [nbDirty, setNbDirty] = useState(false);
  const [nbSaving, setNbSaving] = useState(false);
  // Só recarrega do servidor quando não há edição em andamento (ex.: ao voltar para a aba).
  useEffect(() => {
    if (nativeCfg.data && !nbDirty) setNb(nativeCfg.data as NativeBillingConfig);
  }, [nativeCfg.data, nbDirty]);
  const patchNb = (partial: Partial<NativeBillingConfig>) => {
    setNb((s) => ({ ...s, ...partial }));
    setNbDirty(true);
  };
  const saveNb = async () => {
    if (nb.pix_enabled && (!nb.pix_key.trim() || !nb.pix_holder_name.trim()))
      return toast.error("Informe a chave PIX e o nome do titular.");
    if (nb.payment_link_enabled && !/^https:\/\/\S+$/i.test(nb.payment_link_url.trim()))
      return toast.error("Informe o endereço completo do link, começando com https://");
    try {
      setNbSaving(true);
      await saveNbFn({ data: { ...nb, payment_link_url: nb.payment_link_url.trim() } });
      // Recarrega antes de limpar o "não salvo", para a tela não piscar com o valor antigo.
      await qc.invalidateQueries({ queryKey: ["dojo", "native-billing"] });
      setNbDirty(false);
      toast.success("PIX e link de pagamento salvos");
    } catch (e: any) {
      toast.error(e?.message ?? "Erro ao salvar");
    } finally {
      setNbSaving(false);
    }
  };
  const nbSaved = (nativeCfg.data ?? DEFAULT_NATIVE_BILLING) as NativeBillingConfig;
  const pixReady = Boolean(nbSaved.pix_enabled && nbSaved.pix_key);
  const linkReady = Boolean(nbSaved.payment_link_enabled && nbSaved.payment_link_url);

  // ---- Plano em edição ----
  const [selectedId, setSelectedId] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<PlanForm>(() => emptyForm());
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(true);

  // Carrega o plano escolhido. Com edição pendente nada é sobrescrito (antes, voltar para
  // a aba do navegador recarregava a lista e apagava o que estava sendo digitado).
  useEffect(() => {
    if (!plans.data) return;
    if (selectedId === null) {
      if (planList.length > 0) setSelectedId(planList[0].id);
      return;
    }
    if (selectedId === "new" || dirty) return;
    const found = planList.find((p) => p.id === selectedId);
    if (found) setForm(planToForm(found));
    else setSelectedId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plans.data, selectedId, dirty]);

  // Aviso do navegador ao sair com alterações não salvas.
  useEffect(() => {
    if (!dirty && !nbDirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty, nbDirty]);

  const canLeave = () =>
    !dirty || confirm("Há alterações não salvas neste plano. Descartar e continuar?");

  const selectPlan = (id: string) => {
    if (id === selectedId) return;
    if (!canLeave()) return;
    setDirty(false);
    setSelectedId(id);
    const found = planList.find((p) => p.id === id);
    if (found) setForm(planToForm(found));
  };

  const newPlan = () => {
    if (!canLeave()) return;
    const maxOrder = planList.reduce((m, p) => Math.max(m, Number(p.sort_order ?? 0)), 0);
    setForm(emptyForm(maxOrder + 10));
    setSelectedId("new");
    setDirty(false);
    setTab("plans");
  };

  const discard = () => {
    if (!confirm("Descartar as alterações deste plano?")) return;
    setDirty(false);
    if (selectedId === "new") {
      setSelectedId(null);
      setForm(emptyForm());
    } else {
      const found = planList.find((p) => p.id === selectedId);
      if (found) setForm(planToForm(found));
    }
  };

  const patch = (partial: Partial<PlanForm>) => {
    setForm((f) => ({ ...f, ...partial }));
    setDirty(true);
  };
  const toggleMethod = (code: string, enabled: boolean) => {
    setForm((f) => ({
      ...f,
      payment_methods: f.payment_methods.map((m) => (m.code === code ? { ...m, enabled } : m)),
    }));
    setDirty(true);
  };
  const patchRule = (partial: Partial<PlanRules>) => {
    setForm((f) => ({ ...f, rules: { ...f.rules, ...partial } }));
    setDirty(true);
  };

  const current = selectedId && selectedId !== "new" ? planList.find((p) => p.id === selectedId) : null;
  const studentsCount = Number(current?.students_count ?? 0);
  const enabledCount = form.payment_methods.filter((m) => m.enabled).length;
  const methodOn = (code: string) => Boolean(form.payment_methods.find((m) => m.code === code)?.enabled);

  const cycleMonths = planCycleMonths(form.frequency, Number(form.custom_months) || 1);
  const installments = planInstallments(Number(form.installments) || 1, cycleMonths);
  const intervalMonths = planChargeIntervalMonths(cycleMonths, installments);
  const amountNum = form.amount === "" ? NaN : Number(form.amount);
  const chargeValue = planChargeAmount(Number.isFinite(amountNum) ? amountNum : 0, installments);
  const feeNum = Number(form.enrollment_fee) || 0;
  const advanceDays = Number(form.rules.billing_advance_days) || DEFAULT_BILLING_ADVANCE_DAYS;
  const instOptions = installmentOptions(cycleMonths, installments);

  const amountLabel =
    cycleMonths === 1
      ? "Valor da mensalidade"
      : `Valor do ciclo (${form.frequency === "custom" ? months(cycleMonths) : FREQUENCY_LABELS[form.frequency].toLowerCase()})`;

  const setFrequency = (freq: PlanFrequency) => {
    const cycle = planCycleMonths(freq, Number(form.custom_months) || 1);
    // Parcelas que não fecham o novo ciclo voltam para 1.
    const inst = Number(form.installments) || 1;
    patch({ frequency: freq, installments: inst <= cycle && cycle % inst === 0 ? inst : 1 });
  };

  const onSave = async () => {
    if (!form.name.trim()) return toast.error("Informe o nome do plano.");
    if (!Number.isFinite(amountNum) || amountNum < 0) return toast.error("Informe o valor do plano (use 0 para bolsista).");
    if (form.frequency === "custom" && !(Number(form.custom_months) >= 1 && Number(form.custom_months) <= 60))
      return toast.error("No ciclo personalizado, informe de 1 a 60 meses.");
    if (enabledCount === 0) return toast.error("Ative ao menos uma forma de pagamento.");
    if (form.rules.suspend_checkin && !(Number(form.rules.suspend_checkin_days) >= 0))
      return toast.error("Informe a partir de quantos dias de atraso o check-in é suspenso.");

    try {
      setSaving(true);
      const payload = {
        id: form.id,
        name: form.name.trim(),
        description: form.description.trim() || null,
        amount: amountNum,
        enrollment_fee: feeNum,
        frequency: form.frequency,
        custom_months: form.frequency === "custom" ? Number(form.custom_months) || 1 : null,
        installments,
        duration_days: cycleMonths * 30,
        unit_id: form.unit_id,
        active: form.active,
        sort_order: form.sort_order,
        payment_methods: form.payment_methods,
        rules: form.rules,
      };
      const res = await saveFn({ data: payload as any });
      const newId = (res as any)?.id ?? form.id;
      // Recarrega a lista antes de sair do modo "editando": assim o plano novo já está nela.
      await qc.invalidateQueries({ queryKey: ["dojo-plans"] });
      setForm((f) => ({ ...f, id: newId }));
      setSelectedId(newId ?? null);
      setDirty(false);
      toast.success(form.id ? "Plano atualizado" : "Plano criado");
    } catch (e: any) {
      toast.error(e?.message ?? "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!form.id) return;
    if (studentsCount > 0) {
      if (
        confirm(
          `“${form.name}” tem ${studentsCount} aluno(s) matriculado(s) e não pode ser excluído.\n\nDesativar o plano? Ele some das novas matrículas e os alunos atuais continuam sendo cobrados.`,
        )
      )
        await setActive(false);
      return;
    }
    if (!confirm(`Excluir o plano “${form.name}”? Esta ação não pode ser desfeita.`)) return;
    try {
      await delFn({ data: { id: form.id } });
      await qc.invalidateQueries({ queryKey: ["dojo-plans"] });
      setDirty(false);
      setSelectedId(null);
      toast.success("Plano excluído");
    } catch (e: any) {
      toast.error(e?.message ?? "Erro ao excluir");
    }
  };

  /** Liga/desliga o plano e salva na hora (sem misturar com outras edições pendentes). */
  const setActive = async (active: boolean) => {
    if (!current) return patch({ active });
    if (dirty) return patch({ active });
    try {
      await saveFn({ data: { ...payloadFromRow(current), active } as any });
      toast.success(active ? "Plano ativado" : "Plano desativado: não aparece mais em novas matrículas");
      await qc.invalidateQueries({ queryKey: ["dojo-plans"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Erro ao salvar");
    }
  };

  const onDuplicate = () => {
    if (!canLeave()) return;
    const { id: _id, ...rest } = form;
    const maxOrder = planList.reduce((m, p) => Math.max(m, Number(p.sort_order ?? 0)), 0);
    setForm({ ...rest, name: `${form.name} (cópia)`, sort_order: maxOrder + 10 });
    setSelectedId("new");
    setDirty(true);
    toast.info("Cópia pronta. Ajuste o que precisar e clique em Salvar.");
  };

  const move = async (id: string, dir: -1 | 1) => {
    const ids = planList.map((p) => p.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    qc.setQueryData(["dojo-plans"], (old: any[] | undefined) =>
      ids
        .map((pid, k) => {
          const p = (old ?? []).find((x) => x.id === pid);
          return p ? { ...p, sort_order: (k + 1) * 10 } : null;
        })
        .filter(Boolean),
    );
    try {
      await reorderFn({ data: { ids } });
    } catch (e: any) {
      toast.error(e?.message ?? "Erro ao reordenar");
    } finally {
      qc.invalidateQueries({ queryKey: ["dojo-plans"] });
    }
  };

  const inactiveCount = planList.filter((p) => !p.active).length;
  const filtered = planList.filter((p) => {
    if (!showInactive && !p.active) return false;
    const q = search.trim().toLowerCase();
    return !q || String(p.name ?? "").toLowerCase().includes(q);
  });
  const canReorder = !search.trim() && showInactive;

  return (
    <DojoPageShell
      icon={ScrollText}
      eyebrow="Financeiro"
      title="Planos"
      description="Os planos são os modelos de mensalidade escolhidos na matrícula do aluno: valor, ciclo, formas de pagamento e regras de atraso."
      actions={
        <Button size="sm" onClick={newPlan} className="gap-1.5 rounded-full">
          <Plus className="h-4 w-4" /> Novo plano
        </Button>
      }
    >
      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as any)}
        className="w-full"
      >
        <TabsList className="mb-4 flex w-full flex-wrap gap-0.5 rounded-lg border bg-card p-1 sm:w-max">
          <TabsTrigger value="plans" className="gap-1.5">
            <ScrollText className="h-3.5 w-3.5" /> Planos
            <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[10px]">{planList.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="receive" className="gap-1.5">
            <QrCode className="h-3.5 w-3.5" /> PIX e link de pagamento
            {nbDirty && <span className="ml-1 h-1.5 w-1.5 rounded-full bg-amber-500" />}
          </TabsTrigger>
        </TabsList>

        {/* ================= PLANOS ================= */}
        <TabsContent value="plans" className="mt-0">
          <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
            {/* Lista */}
            <aside className="space-y-2 lg:sticky lg:top-20 lg:self-start">
              <Card className="dojo-card overflow-hidden">
                <CardContent className="space-y-2 p-2">
                  {planList.length > 6 && (
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar plano"
                        className="h-8 pl-8 text-sm"
                      />
                    </div>
                  )}
                  <div className="max-h-[62vh] space-y-1 overflow-y-auto pr-0.5">
                    {plans.isLoading && (
                      <div className="px-3 py-6 text-center text-xs text-muted-foreground">Carregando…</div>
                    )}
                    {selectedId === "new" && (
                      <div className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 text-sm">
                        <Plus className="h-3.5 w-3.5 text-primary" />
                        <span className="truncate font-medium">{form.name.trim() || "Novo plano"}</span>
                        <Badge variant="outline" className="ml-auto h-4 px-1 text-[10px]">Não salvo</Badge>
                      </div>
                    )}
                    {filtered.map((p) => {
                      const active = selectedId === p.id;
                      const idx = planList.findIndex((x) => x.id === p.id);
                      const count = Number(p.students_count ?? 0);
                      return (
                        <div
                          key={p.id}
                          className={
                            "group flex items-stretch gap-1 rounded-lg border transition-all " +
                            (active
                              ? "border-primary/40 bg-primary/5 shadow-sm"
                              : "border-transparent hover:border-border hover:bg-muted/50")
                          }
                        >
                          <button
                            type="button"
                            onClick={() => selectPlan(p.id)}
                            className="min-w-0 flex-1 px-3 py-2 text-left"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className={"truncate text-sm font-medium " + (p.active ? "" : "text-muted-foreground")}>
                                {p.name}
                              </span>
                              {!p.active && (
                                <Badge variant="outline" className="h-4 shrink-0 px-1 text-[10px]">Inativo</Badge>
                              )}
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                              <span className="truncate">{priceLine(p)}</span>
                              <span className="inline-flex shrink-0 items-center gap-0.5" title="Alunos com matrícula em andamento">
                                <Users className="h-3 w-3" /> {count}
                              </span>
                            </div>
                          </button>
                          {canReorder && planList.length > 1 && (
                            <div className="flex flex-col justify-center pr-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                              <button
                                type="button"
                                aria-label="Subir"
                                disabled={idx === 0}
                                onClick={() => move(p.id, -1)}
                                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                aria-label="Descer"
                                disabled={idx === planList.length - 1}
                                onClick={() => move(p.id, 1)}
                                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {!plans.isLoading && filtered.length === 0 && selectedId !== "new" && (
                      <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                        {planList.length === 0 ? "Nenhum plano cadastrado." : "Nenhum plano encontrado."}
                      </div>
                    )}
                  </div>
                  {inactiveCount > 0 && (
                    <label className="flex cursor-pointer items-center justify-between gap-2 border-t px-2 pt-2 text-[11px] text-muted-foreground">
                      Mostrar inativos ({inactiveCount})
                      <Switch checked={showInactive} onCheckedChange={setShowInactive} className="scale-75" />
                    </label>
                  )}
                  {planList.length > 1 && canReorder && (
                    <p className="px-2 text-[10px] leading-snug text-muted-foreground">
                      Use as setas (ao passar o mouse) para mudar a ordem em que os planos aparecem na matrícula.
                    </p>
                  )}
                </CardContent>
              </Card>
            </aside>

            {/* Editor */}
            <main className="min-w-0 space-y-4">
              {selectedId === null ? (
                <EmptyState onCreate={newPlan} hasPlans={planList.length > 0} loading={plans.isLoading} />
              ) : (
                <>
                  {/* Cabeçalho do plano */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h2 className="truncate text-xl font-bold tracking-tight">
                        {form.name.trim() || (form.id ? "Sem nome" : "Novo plano")}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                        {form.id ? (
                          <>
                            <Badge variant="outline" className={form.active ? "border-emerald-300 bg-emerald-50 text-emerald-700" : ""}>
                              {form.active ? "Ativo" : "Inativo"}
                            </Badge>
                            <Badge variant="outline" className="gap-1">
                              <Users className="h-3 w-3" /> {studentsCount} {studentsCount === 1 ? "aluno" : "alunos"}
                            </Badge>
                          </>
                        ) : (
                          <Badge variant="outline">Ainda não salvo</Badge>
                        )}
                        {dirty && (
                          <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-700">
                            Alterações não salvas
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {form.id && (
                        <>
                          <Button size="sm" variant="outline" onClick={onDuplicate} className="h-9 gap-1.5 rounded-full">
                            <Copy className="h-3.5 w-3.5" /> Duplicar
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={onDelete}
                            className="h-9 gap-1.5 rounded-full text-destructive hover:bg-destructive/5 hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Excluir
                          </Button>
                        </>
                      )}
                      <Button size="sm" onClick={onSave} disabled={saving || !dirty} className="h-9 gap-1.5 rounded-full px-4">
                        <Save className="h-3.5 w-3.5" />
                        {saving ? "Salvando…" : "Salvar"}
                      </Button>
                    </div>
                  </div>

                  {/* 1. Identificação */}
                  <SectionCard title="Plano" icon={FileText}>
                    <div className="grid gap-4 md:grid-cols-2">
                      <Field label="Nome do plano" required className={unitList.length ? "" : "md:col-span-2"}>
                        <Input
                          value={form.name}
                          onChange={(e) => patch({ name: e.target.value })}
                          placeholder="Ex.: Jiu-Jitsu Mensal, Kids 2x semana, Anual"
                          maxLength={120}
                        />
                      </Field>
                      {unitList.length > 0 && (
                        <Field label="Unidade" hint="Deixe em “Todas” para oferecer em qualquer unidade.">
                          <Select value={form.unit_id ?? "none"} onValueChange={(v) => patch({ unit_id: v === "none" ? null : v })}>
                            <SelectTrigger>
                              <SelectValue placeholder="Todas as unidades" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Todas as unidades</SelectItem>
                              {unitList.map((u) => (
                                <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </Field>
                      )}
                      <Field label="Descrição" hint="Aparece para o aluno na página de matrícula online." className="md:col-span-2">
                        <Textarea
                          value={form.description}
                          onChange={(e) => patch({ description: e.target.value })}
                          placeholder="Ex.: Acesso livre a todas as turmas adultas, 3x por semana."
                          rows={2}
                          maxLength={500}
                        />
                      </Field>
                      <div className="flex items-center justify-between gap-3 rounded-xl border p-3 md:col-span-2">
                        <div className="min-w-0">
                          <Label htmlFor="plan-active" className="text-sm font-medium">Plano ativo</Label>
                          <p className="text-[11px] text-muted-foreground">
                            Inativo, ele some das novas matrículas e da matrícula online. Quem já está no plano continua sendo cobrado.
                          </p>
                        </div>
                        <Switch id="plan-active" checked={form.active} onCheckedChange={(v) => patch({ active: v })} />
                      </div>
                    </div>
                  </SectionCard>

                  {/* 2. Valor e cobrança */}
                  <SectionCard title="Valor e cobrança" icon={Wallet}>
                    <div className="space-y-4">
                      <Field label="Ciclo do plano">
                        <div className="flex flex-wrap gap-1.5">
                          {(Object.keys(FREQUENCY_LABELS) as PlanFrequency[]).map((k) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => setFrequency(k)}
                              className={
                                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors " +
                                (form.frequency === k
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "bg-background hover:bg-muted")
                              }
                            >
                              {FREQUENCY_LABELS[k]}
                            </button>
                          ))}
                        </div>
                      </Field>

                      <div className="grid gap-4 md:grid-cols-2">
                        {form.frequency === "custom" && (
                          <Field label="Duração do ciclo (meses)" required>
                            <Input
                              type="number"
                              min={1}
                              max={60}
                              value={form.custom_months}
                              onChange={(e) => patch({ custom_months: e.target.value, installments: 1 })}
                            />
                          </Field>
                        )}
                        <Field
                          label={amountLabel}
                          required
                          hint={cycleMonths > 1 ? `Valor total dos ${months(cycleMonths)}. Use 0 para plano de bolsista.` : "Use 0 para plano de bolsista."}
                        >
                          <CurrencyInput value={form.amount} onValueChange={(v) => patch({ amount: currencyText(v) })} />
                        </Field>
                        {cycleMonths > 1 && (
                          <Field label="Dividir em" hint="Quantas cobranças são geradas dentro de cada ciclo.">
                            <Select value={String(installments)} onValueChange={(v) => patch({ installments: Number(v) })}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {instOptions.map((n) => (
                                  <SelectItem key={n} value={String(n)}>
                                    {n === 1 ? "1 cobrança (à vista)" : `${n} cobranças`}
                                    {Number.isFinite(amountNum) && amountNum > 0
                                      ? ` de ${brl(planChargeAmount(amountNum, n))}`
                                      : ""}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </Field>
                        )}
                        <Field label="Taxa de matrícula" hint="Opcional. Cobrada uma vez, ao matricular; dá para dispensar na hora da matrícula.">
                          <CurrencyInput
                            value={form.enrollment_fee}
                            onValueChange={(v) => patch({ enrollment_fee: currencyText(v) })}
                          />
                        </Field>
                        <Field label="Gerar a cobrança com antecedência de" hint="Dias antes do vencimento (1 a 60). O dia de vencimento é escolhido na matrícula de cada aluno.">
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              min={1}
                              max={60}
                              className="w-24"
                              value={form.rules.billing_advance_days ?? ""}
                              placeholder={String(DEFAULT_BILLING_ADVANCE_DAYS)}
                              onChange={(e) =>
                                patchRule({
                                  billing_advance_days:
                                    e.target.value === "" ? null : Math.max(1, Math.min(60, Number(e.target.value))),
                                })
                              }
                            />
                            <span className="text-sm text-muted-foreground">dias</span>
                          </div>
                        </Field>
                      </div>

                      {/* Resumo */}
                      <div className="rounded-xl border border-primary/20 bg-primary/[0.04] p-3 text-sm">
                        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                          <CalendarClock className="h-3.5 w-3.5" /> Como o aluno é cobrado
                        </div>
                        <ul className="space-y-1 text-[13px] leading-snug text-muted-foreground">
                          {!Number.isFinite(amountNum) ? (
                            <li>Informe o valor para ver o resumo.</li>
                          ) : amountNum === 0 ? (
                            <li>
                              <b className="text-foreground">Plano gratuito (bolsista):</b> nenhuma mensalidade é gerada.
                            </li>
                          ) : cycleMonths === 1 ? (
                            <li>
                              <b className="text-foreground">{brl(amountNum)} por mês</b>, em uma cobrança mensal.
                            </li>
                          ) : installments === 1 ? (
                            <li>
                              <b className="text-foreground">{brl(amountNum)} a cada {months(cycleMonths)}</b>, em uma única cobrança.
                            </li>
                          ) : (
                            <li>
                              <b className="text-foreground">
                                {installments} cobranças de {brl(chargeValue)}
                              </b>
                              , uma a cada {months(intervalMonths)}, somando {brl(amountNum)} a cada {months(cycleMonths)}.
                            </li>
                          )}
                          {feeNum > 0 && <li>Mais a taxa de matrícula de {brl(feeNum)}, cobrada uma vez.</li>}
                          {Number.isFinite(amountNum) && amountNum > 0 && (
                            <li>
                              Cada cobrança é gerada {advanceDays} {advanceDays === 1 ? "dia" : "dias"} antes do vencimento, e o plano
                              renova sozinho até a matrícula ser cancelada.
                            </li>
                          )}
                        </ul>
                      </div>
                    </div>
                  </SectionCard>

                  {/* 3. Formas de pagamento */}
                  <SectionCard
                    title="Formas de pagamento aceitas"
                    icon={Wallet}
                    right={
                      enabledCount === 0 ? (
                        <Badge variant="destructive">Nenhuma ativa</Badge>
                      ) : (
                        <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-700">
                          {enabledCount} {enabledCount === 1 ? "ativa" : "ativas"}
                        </Badge>
                      )
                    }
                  >
                    <p className="mb-3 text-xs text-muted-foreground">
                      São as opções oferecidas na matrícula dos alunos deste plano e na página de pagamento da cobrança.
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {PAYMENT_METHODS.map((def) => {
                        const on = methodOn(def.code);
                        const Icon = def.icon;
                        return (
                          <label
                            key={def.code}
                            className={
                              "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors " +
                              (on ? "border-primary/40 bg-primary/[0.04]" : "hover:bg-muted/40")
                            }
                          >
                            <div
                              className={
                                "grid h-8 w-8 shrink-0 place-items-center rounded-md " +
                                (on ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")
                              }
                            >
                              <Icon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-semibold">{def.label}</div>
                              <p className="text-[11px] leading-snug text-muted-foreground">{METHOD_HINT[def.code]}</p>
                            </div>
                            <Switch checked={on} onCheckedChange={(v) => toggleMethod(def.code, v)} />
                          </label>
                        );
                      })}
                    </div>
                    {(methodOn("pix") && !pixReady) || (methodOn("payment_link") && !linkReady) ? (
                      <div className="mt-3 flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                        <span className="flex items-start gap-1.5">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          {methodOn("pix") && !pixReady
                            ? "Sem AMT Pay, o aluno só vê o PIX na cobrança se a chave PIX da academia estiver cadastrada."
                            : "Sem AMT Pay, o aluno só vê o link se o link fixo da academia estiver cadastrado."}
                        </span>
                        <Button size="sm" variant="outline" className="h-8 shrink-0 bg-white" onClick={() => setTab("receive")}>
                          Configurar PIX e link
                        </Button>
                      </div>
                    ) : null}
                  </SectionCard>

                  {/* 4. Atraso */}
                  <SectionCard title="Atraso e bloqueio" icon={ShieldAlert}>
                    <div className="space-y-2">
                      <RuleRow
                        title="Suspender o check-in de quem está atrasado"
                        text="O aluno não consegue registrar presença enquanto tiver mensalidade vencida."
                        checked={!!form.rules.suspend_checkin}
                        onChange={(v) =>
                          patchRule(v ? { suspend_checkin: true, suspend_checkin_days: form.rules.suspend_checkin_days ?? 0 } : { suspend_checkin: false })
                        }
                        days={form.rules.suspend_checkin_days}
                        daysLabel="a partir de quantos dias de atraso (0 = no dia seguinte ao vencimento)"
                        onDays={(n) => patchRule({ suspend_checkin_days: n })}
                      />
                      <RuleRow
                        title="Bloquear o app do aluno"
                        text="O aluno não entra no app enquanto estiver atrasado além do prazo."
                        checked={form.rules.block_after_days != null}
                        onChange={(v) => patchRule({ block_after_days: v ? 15 : null })}
                        days={form.rules.block_after_days}
                        daysLabel="após quantos dias de atraso"
                        onDays={(n) => patchRule({ block_after_days: n ?? 0 })}
                      />
                      <RuleRow
                        title="Permitir pagamento antecipado"
                        text="O aluno pode pagar as próximas mensalidades adiantado."
                        checked={form.rules.allow_prepay !== false}
                        onChange={(v) => patchRule({ allow_prepay: v })}
                      />
                    </div>
                  </SectionCard>
                  {/* Barra de salvar: acompanha a rolagem enquanto há alterações */}
                  {dirty && (
                    <div className="sticky bottom-3 z-30 flex items-center justify-between gap-3 rounded-xl border bg-background/95 px-4 py-3 shadow-lg backdrop-blur">
                      <p className="min-w-0 truncate text-xs text-muted-foreground sm:text-sm">
                        <b className="text-foreground">Alterações não salvas</b>
                        <span className="hidden sm:inline"> em “{form.name.trim() || "Novo plano"}”.</span>
                      </p>
                      <div className="flex shrink-0 gap-2">
                        <Button size="sm" variant="ghost" onClick={discard} className="gap-1.5">
                          <Undo2 className="h-3.5 w-3.5" /> Descartar
                        </Button>
                        <Button size="sm" onClick={onSave} disabled={saving} className="gap-1.5 rounded-full px-5">
                          <Save className="h-3.5 w-3.5" /> {saving ? "Salvando…" : "Salvar plano"}
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </main>
          </div>

        </TabsContent>

        {/* ================= PIX E LINK ================= */}
        <TabsContent value="receive" className="mt-0">
          <div className="max-w-3xl space-y-4">
            <div className="rounded-xl border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              Vale para <b className="text-foreground">todas as cobranças da academia</b>, de qualquer plano. Na cobrança, o aluno vê a
              chave PIX (com QR Code) e/ou o link abaixo, paga por fora, e você marca como recebido em Financeiro. Com o AMT Pay ativo, o
              pagamento online dá baixa sozinho.
            </div>

            <SectionCard
              title="Chave PIX da academia"
              icon={QrCode}
              right={<Switch checked={nb.pix_enabled} onCheckedChange={(v) => patchNb({ pix_enabled: v })} />}
            >
              {nb.pix_enabled ? (
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Tipo da chave">
                    <Select value={nb.pix_key_type} onValueChange={(v) => patchNb({ pix_key_type: v as any })}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cpf">CPF</SelectItem>
                        <SelectItem value="cnpj">CNPJ</SelectItem>
                        <SelectItem value="email">E-mail</SelectItem>
                        <SelectItem value="phone">Telefone</SelectItem>
                        <SelectItem value="random">Aleatória</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Chave PIX" required>
                    <Input
                      value={nb.pix_key}
                      onChange={(e) => patchNb({ pix_key: e.target.value })}
                      placeholder="Ex.: 123.456.789-00 ou financeiro@academia.com"
                    />
                  </Field>
                  <Field label="Nome do titular" className="md:col-span-2" required>
                    <Input
                      value={nb.pix_holder_name}
                      onChange={(e) => patchNb({ pix_holder_name: e.target.value })}
                      placeholder="Nome que aparece no comprovante"
                    />
                  </Field>
                  <div className="md:col-span-2">
                    <PixKeyCheck pixKey={nb.pix_key} keyType={nb.pix_key_type} holder={nb.pix_holder_name} />
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">Desligado: o aluno não vê chave PIX da academia nas cobranças.</p>
              )}
            </SectionCard>

            <SectionCard
              title="Link fixo de pagamento"
              icon={LinkIcon}
              right={<Switch checked={nb.payment_link_enabled} onCheckedChange={(v) => patchNb({ payment_link_enabled: v })} />}
            >
              {nb.payment_link_enabled ? (
                <div className="grid gap-3">
                  <Field label="Endereço do link" required>
                    <Input
                      type="url"
                      value={nb.payment_link_url}
                      onChange={(e) => patchNb({ payment_link_url: e.target.value })}
                      placeholder="https://link.mercadopago.com.br/... ou https://pag.ae/..."
                    />
                  </Field>
                  <Field label="Texto do botão" hint="O que o aluno lê no botão. Ex.: Pagar com cartão">
                    <Input
                      value={nb.payment_link_label}
                      onChange={(e) => patchNb({ payment_link_label: e.target.value })}
                      placeholder="Pagar agora"
                      maxLength={120}
                    />
                  </Field>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Desligado. Use para um link de cobrança fixo da sua maquininha ou banco (Mercado Pago, PagSeguro, InfinitePay…).
                </p>
              )}
            </SectionCard>

            <SectionCard title="Instruções para o aluno" icon={FileText}>
              <Textarea
                value={nb.instructions}
                onChange={(e) => patchNb({ instructions: e.target.value })}
                placeholder="Ex.: Depois de pagar, envie o comprovante pelo WhatsApp da academia."
                rows={3}
                maxLength={1000}
              />
              <p className="mt-1.5 text-[11px] text-muted-foreground">Opcional. Aparece na cobrança, junto da chave e do link.</p>
            </SectionCard>

            <div className="flex items-center justify-between gap-3 rounded-xl border bg-muted/30 p-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {nbDirty ? (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> Alterações não salvas
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Tudo salvo
                  </>
                )}
              </p>
              <div className="flex gap-2">
                {nbDirty && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setNb(nbSaved);
                      setNbDirty(false);
                    }}
                  >
                    Descartar
                  </Button>
                )}
                <Button size="sm" onClick={saveNb} disabled={nbSaving || !nbDirty} className="gap-1.5 rounded-full px-5">
                  <Save className="h-3.5 w-3.5" /> {nbSaving ? "Salvando…" : "Salvar"}
                </Button>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </DojoPageShell>
  );
}

/** Payload de salvamento a partir da linha do banco (usado para ativar/desativar direto). */
function payloadFromRow(p: any) {
  const f = planToForm(p);
  const cycle = planCycleMonths(f.frequency, Number(f.custom_months) || 1);
  return {
    id: f.id,
    name: f.name,
    description: f.description || null,
    amount: Number(f.amount) || 0,
    enrollment_fee: Number(f.enrollment_fee) || 0,
    frequency: f.frequency,
    custom_months: f.frequency === "custom" ? Number(f.custom_months) || 1 : null,
    installments: planInstallments(Number(f.installments) || 1, cycle),
    duration_days: cycle * 30,
    unit_id: f.unit_id,
    active: f.active,
    sort_order: f.sort_order,
    payment_methods: f.payment_methods,
    rules: f.rules,
  };
}

// ============ COMPONENTES AUXILIARES ============
function SectionCard({
  title,
  icon: Icon,
  right,
  children,
}: {
  title: string;
  icon: any;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="dojo-card overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 p-4 pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-bold">
          <Icon className="h-4 w-4 text-primary" />
          {title}
        </CardTitle>
        {right}
      </CardHeader>
      <CardContent className="p-4 pt-0">{children}</CardContent>
    </Card>
  );
}

function Field({
  label,
  hint,
  required,
  className = "",
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={"space-y-1.5 " + className}>
      <Label className="text-xs font-medium">
        {label}
        {required && <span className="ml-0.5 text-destructive">*</span>}
      </Label>
      {children}
      {hint && <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}

function RuleRow({
  title,
  text,
  checked,
  onChange,
  days,
  daysLabel,
  onDays,
}: {
  title: string;
  text: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  days?: number | null;
  daysLabel?: string;
  onDays?: (n: number | null) => void;
}) {
  return (
    <div className={"rounded-xl border p-3 transition-colors " + (checked ? "border-primary/30 bg-primary/[0.03]" : "")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium">{title}</div>
          <p className="text-[11px] text-muted-foreground">{text}</p>
        </div>
        <Switch checked={checked} onCheckedChange={onChange} />
      </div>
      {checked && onDays && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-dashed pt-2.5">
          <Input
            type="number"
            min={0}
            max={365}
            className="h-8 w-20"
            value={days ?? ""}
            placeholder="0"
            onChange={(e) =>
              onDays(e.target.value === "" ? null : Math.max(0, Math.min(365, Math.round(Number(e.target.value)))))
            }
          />
          <span className="text-xs text-muted-foreground">{daysLabel}</span>
        </div>
      )}
    </div>
  );
}

function EmptyState({ onCreate, hasPlans, loading }: { onCreate: () => void; hasPlans: boolean; loading: boolean }) {
  if (loading) return <Card className="dojo-card h-64 animate-pulse" />;
  return (
    <Card className="dojo-card">
      <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
        <div className="grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary">
          <ScrollText className="h-6 w-6" />
        </div>
        <h3 className="text-lg font-semibold">{hasPlans ? "Escolha um plano na lista" : "Crie o primeiro plano"}</h3>
        <p className="max-w-sm text-sm text-muted-foreground">
          O plano define o valor, o ciclo de cobrança, as formas de pagamento e as regras de atraso. Você escolhe o plano ao
          matricular cada aluno.
        </p>
        <Button onClick={onCreate} className="mt-1 gap-1.5 rounded-full">
          <Plus className="h-4 w-4" /> Novo plano
        </Button>
      </CardContent>
    </Card>
  );
}
