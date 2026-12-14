// Financeiro › Formas de pagamento: o que cada tipo de cobrança aceita + PIX e link fixo da academia.
// Antes ficava em Planos (formas por plano e aba "PIX e link de pagamento").
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, FileText, Link as LinkIcon, QrCode, Save, Wallet } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PixKeyCheck } from "@/components/dojo/finance/PixKeyCheck";
import { PAYMENT_METHODS, type PaymentMethodCode } from "@/lib/dojo/payment-methods";
import { CHARGE_KINDS, type ChargeKind, type ChargeMethodsConfig } from "@/lib/dojo/charge-methods";
import { getChargeMethodsConfig, saveChargeMethodsConfig } from "@/lib/dojo/charge-methods.functions";
import {
  DEFAULT_NATIVE_BILLING,
  getNativeBillingConfig,
  saveNativeBillingConfig,
  type NativeBillingConfig,
} from "@/lib/dojo/native-billing.functions";
import { getMyAsaasConfig } from "@/lib/asaas/asaas.functions";
import { isAsaasReady } from "@/lib/dojo/amt-pay-status";

/** Como cada forma aparece para o dono (o que ela faz de fato no sistema). */
const METHOD_HINT: Record<PaymentMethodCode, string> = {
  cash: "Pago na academia. Você dá a baixa em Financeiro.",
  pix: "Pelo AMT Pay, se estiver ativo, ou pela chave PIX da academia.",
  card_machine: "Débito ou crédito na maquininha da academia.",
  payment_link: "Cartão e boleto pelo AMT Pay, ou pelo link fixo da academia.",
};
const METHOD_SHORT: Record<PaymentMethodCode, string> = {
  cash: "Dinheiro",
  pix: "PIX",
  card_machine: "Maquininha",
  payment_link: "Link (cartão e boleto)",
};

function SectionCard({ title, icon: Icon, right, children }: { title: string; icon: any; right?: React.ReactNode; children: React.ReactNode }) {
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

function Field({ label, hint, required, className = "", children }: { label: string; hint?: string; required?: boolean; className?: string; children: React.ReactNode }) {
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

function SaveBar({ dirty, saving, onSave, onDiscard }: { dirty: boolean; saving: boolean; onSave: () => void; onDiscard: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border bg-muted/30 p-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {dirty ? (
          <><AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> Alterações não salvas</>
        ) : (
          <><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Tudo salvo</>
        )}
      </p>
      <div className="flex gap-2">
        {dirty && (
          <Button size="sm" variant="ghost" onClick={onDiscard}>
            Descartar
          </Button>
        )}
        <Button size="sm" onClick={onSave} disabled={saving || !dirty} className="gap-1.5 rounded-full px-5">
          <Save className="h-3.5 w-3.5" /> {saving ? "Salvando…" : "Salvar"}
        </Button>
      </div>
    </div>
  );
}

export function FinancePaymentMethods() {
  const qc = useQueryClient();

  // ---- Formas por tipo de cobrança ----
  const getCfgFn = useServerFn(getChargeMethodsConfig);
  const saveCfgFn = useServerFn(saveChargeMethodsConfig);
  const cfgQ = useQuery({ queryKey: ["dojo", "charge-methods"], queryFn: () => getCfgFn() });
  const [cfg, setCfg] = useState<ChargeMethodsConfig | null>(null);
  const [cfgDirty, setCfgDirty] = useState(false);
  const [cfgSaving, setCfgSaving] = useState(false);
  useEffect(() => {
    if (cfgQ.data && !cfgDirty) setCfg(cfgQ.data);
  }, [cfgQ.data, cfgDirty]);

  const toggle = (kind: ChargeKind, code: PaymentMethodCode, on: boolean) => {
    setCfg((c) => {
      if (!c) return c;
      const set = new Set(c[kind]);
      if (on) set.add(code);
      else set.delete(code);
      return { ...c, [kind]: PAYMENT_METHODS.map((m) => m.code).filter((m) => set.has(m)) };
    });
    setCfgDirty(true);
  };
  const saveCfg = async () => {
    if (!cfg) return;
    const empty = CHARGE_KINDS.find((k) => cfg[k.kind].length === 0);
    if (empty) return toast.error(`Deixe ao menos uma forma ligada em “${empty.label}”.`);
    try {
      setCfgSaving(true);
      const { tuition, enrollment_fee, graduation_fee, sale, other } = cfg;
      await saveCfgFn({ data: { tuition, enrollment_fee, graduation_fee, sale, other } });
      await qc.invalidateQueries({ queryKey: ["dojo", "charge-methods"] });
      setCfgDirty(false);
      toast.success("Formas de pagamento salvas");
    } catch (e: any) {
      toast.error(e?.message ?? "Erro ao salvar");
    } finally {
      setCfgSaving(false);
    }
  };

  // ---- PIX e link fixo (cobrança nativa): vale para a academia toda ----
  const getNbFn = useServerFn(getNativeBillingConfig);
  const saveNbFn = useServerFn(saveNativeBillingConfig);
  const nativeCfg = useQuery({ queryKey: ["dojo", "native-billing"], queryFn: () => getNbFn() });
  const [nb, setNb] = useState<NativeBillingConfig>(DEFAULT_NATIVE_BILLING);
  const [nbDirty, setNbDirty] = useState(false);
  const [nbSaving, setNbSaving] = useState(false);
  useEffect(() => {
    if (nativeCfg.data && !nbDirty) setNb(nativeCfg.data as NativeBillingConfig);
  }, [nativeCfg.data, nbDirty]);
  const patchNb = (partial: Partial<NativeBillingConfig>) => {
    setNb((s) => ({ ...s, ...partial }));
    setNbDirty(true);
  };
  const saveNb = async () => {
    if (nb.pix_enabled && (!nb.pix_key.trim() || !nb.pix_holder_name.trim())) return toast.error("Informe a chave PIX e o nome do titular.");
    if (nb.payment_link_enabled && !/^https:\/\/\S+$/i.test(nb.payment_link_url.trim()))
      return toast.error("Informe o endereço completo do link, começando com https://");
    try {
      setNbSaving(true);
      await saveNbFn({ data: { ...nb, payment_link_url: nb.payment_link_url.trim() } });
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

  // ---- Avisos: forma ligada sem meio de receber ----
  const asaasFn = useServerFn(getMyAsaasConfig);
  const asaas = useQuery({ queryKey: ["dojo-amtpay-status"], queryFn: () => asaasFn(), staleTime: 60_000 });
  const amtPay = isAsaasReady((asaas.data as any)?.onboardingStatus);
  const pixReady = amtPay || Boolean(nbSaved.pix_enabled && nbSaved.pix_key);
  const linkReady = amtPay || Boolean(nbSaved.payment_link_enabled && nbSaved.payment_link_url);
  const anyOn = (code: PaymentMethodCode) => !!cfg && CHARGE_KINDS.some((k) => cfg[k.kind].includes(code));

  useEffect(() => {
    if (!cfgDirty && !nbDirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [cfgDirty, nbDirty]);

  return (
    <div className="max-w-4xl space-y-4">
      <SectionCard title="Formas aceitas por tipo de cobrança" icon={Wallet}>
        <p className="mb-3 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          Escolha como o aluno ou cliente pode pagar cada tipo de cobrança. Vale para a página da cobrança, o app do aluno, a matrícula
          (mensalidades) e a tela de Vendas. Dar baixa manual em Financeiro continua aceitando qualquer forma.
        </p>
        {!cfg ? (
          <div className="h-40 animate-pulse rounded-xl bg-muted/50" />
        ) : (
          <>
            {/* Celular: um cartão por tipo */}
            <div className="space-y-2 md:hidden">
              {CHARGE_KINDS.map((k) => (
                <div key={k.kind} className="rounded-xl border p-3">
                  <div className="text-sm font-semibold">{k.label}</div>
                  <p className="mb-2 text-[11px] leading-snug text-muted-foreground">{k.hint}</p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {PAYMENT_METHODS.map((m) => (
                      <label key={m.code} className="flex items-center justify-between gap-2 rounded-lg bg-muted/30 px-2.5 py-2 text-[13px]">
                        <span>{METHOD_SHORT[m.code]}</span>
                        <Switch checked={cfg[k.kind].includes(m.code)} onCheckedChange={(v) => toggle(k.kind, m.code, v)} />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Computador: tabela tipo × forma */}
            <div className="hidden overflow-hidden rounded-xl border md:block">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-semibold">Tipo de cobrança</th>
                    {PAYMENT_METHODS.map((m) => {
                      const Icon = m.icon;
                      return (
                        <th key={m.code} className="px-2 py-2.5 text-center font-semibold" title={METHOD_HINT[m.code]}>
                          <span className="inline-flex flex-col items-center gap-1">
                            <Icon className="h-4 w-4" />
                            {METHOD_SHORT[m.code]}
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {CHARGE_KINDS.map((k) => (
                    <tr key={k.kind} className="border-t">
                      <td className="px-3 py-3 align-top">
                        <div className="font-semibold">{k.label}</div>
                        <p className="max-w-xs text-[11px] leading-snug text-muted-foreground">{k.hint}</p>
                      </td>
                      {PAYMENT_METHODS.map((m) => (
                        <td key={m.code} className="px-2 py-3 text-center align-middle">
                          <Switch
                            checked={cfg[k.kind].includes(m.code)}
                            onCheckedChange={(v) => toggle(k.kind, m.code, v)}
                            aria-label={`${METHOD_SHORT[m.code]} em ${k.label}`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="mt-3 grid gap-1 text-[11px] leading-snug text-muted-foreground sm:grid-cols-2">
              {PAYMENT_METHODS.map((m) => (
                <li key={m.code}>
                  <b className="text-foreground">{METHOD_SHORT[m.code]}:</b> {METHOD_HINT[m.code]}
                </li>
              ))}
            </ul>

            {(anyOn("pix") && !pixReady) || (anyOn("payment_link") && !linkReady) ? (
              <div className="mt-3 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {anyOn("pix") && !pixReady
                    ? "Sem AMT Pay, o aluno só vê o PIX na cobrança se a chave PIX da academia estiver cadastrada abaixo."
                    : "Sem AMT Pay, o aluno só vê o link se o link fixo da academia estiver cadastrado abaixo."}{" "}
                  <Link to="/dojo/app/integrations" className="font-medium underline">
                    Ativar o AMT Pay
                  </Link>
                </span>
              </div>
            ) : null}
          </>
        )}
        <div className="mt-4">
          <SaveBar
            dirty={cfgDirty}
            saving={cfgSaving}
            onSave={saveCfg}
            onDiscard={() => {
              setCfg(cfgQ.data ?? null);
              setCfgDirty(false);
            }}
          />
        </div>
      </SectionCard>

      <div className="rounded-xl border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground sm:text-sm">
        <b className="text-foreground">PIX e link da academia</b>: valem para todas as cobranças que aceitam PIX ou link. Na cobrança, o aluno vê
        o PIX da academia (QR Code e copia e cola com o valor) e/ou o link abaixo e paga no app do banco. Com o comprovante do PIX enviado
        pelo WhatsApp, pela página da cobrança ou pelo app, a baixa sai sozinha (veja abaixo); no link e no presencial, você marca como recebido
        em Financeiro.
      </div>

      <SectionCard title="Chave PIX da academia" icon={QrCode} right={<Switch checked={nb.pix_enabled} onCheckedChange={(v) => patchNb({ pix_enabled: v })} />}>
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
              <Input value={nb.pix_key} onChange={(e) => patchNb({ pix_key: e.target.value })} placeholder="Ex.: 123.456.789-00 ou financeiro@academia.com" />
            </Field>
            <Field label="Nome do titular" className="md:col-span-2" required>
              <Input value={nb.pix_holder_name} onChange={(e) => patchNb({ pix_holder_name: e.target.value })} placeholder="Nome que aparece no comprovante" />
            </Field>
            <div className="md:col-span-2">
              <PixKeyCheck pixKey={nb.pix_key} keyType={nb.pix_key_type} holder={nb.pix_holder_name} />
            </div>
            <div className="flex items-start justify-between gap-3 rounded-lg border bg-muted/20 p-3 md:col-span-2">
              <div className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                <b className="text-foreground">Baixa automática pelo comprovante</b>
                <br />
                O lembrete no WhatsApp leva o PIX copia e cola, e quem paga responde com o comprovante (ou envia pela página da
                cobrança ou pelo app). Se o valor, o recebedor (esta chave ou o titular) e o ID da transação conferem, a cobrança é
                paga sozinha. Desligado, todo comprovante espera você em Financeiro › Comprovantes.
              </div>
              <Switch checked={nb.proof_auto_approve} onCheckedChange={(v) => patchNb({ proof_auto_approve: v })} />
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
              <Input value={nb.payment_link_label} onChange={(e) => patchNb({ payment_link_label: e.target.value })} placeholder="Pagar agora" maxLength={120} />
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

      <SaveBar
        dirty={nbDirty}
        saving={nbSaving}
        onSave={saveNb}
        onDiscard={() => {
          setNb(nbSaved);
          setNbDirty(false);
        }}
      />
    </div>
  );
}
