// Aba "Publicar" do editor do site: assinatura do site (R$ 49,90/mês, separada do plano), endereço, domínio próprio,
// como aparece no Google e tirar do ar.

import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Copy, ExternalLink, Globe, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { amtpagMethodLabel } from "@/lib/dojo/subscription-amtpag";
import {
  SITE_ANNUAL_PRICE,
  SITE_MONTHLY_PRICE,
  siteSubscriptionLabel,
  type SiteBillingPeriod,
} from "@/lib/dojo/site/site-billing";
import type { SiteDoc } from "@/lib/dojo/site/site-doc";
import {
  cancelSiteSubscription,
  refreshSiteDomain,
  setSiteDomain,
  startSiteCheckout,
  unpublishSite,
  type SiteEditorState,
} from "@/lib/dojo/site/site.functions";
import { Field } from "./SectionForm";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 rounded-xl border p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </div>
  );
}

export function PublishPanel({
  state,
  seo,
  onSeo,
}: {
  state: SiteEditorState;
  seo: SiteDoc["seo"];
  onSeo: (s: Partial<SiteDoc["seo"]>) => void;
}) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["dojo", "site"] });
  const checkout = useServerFn(startSiteCheckout);
  const cancel = useServerFn(cancelSiteSubscription);
  const unpublish = useServerFn(unpublishSite);
  const setDomain = useServerFn(setSiteDomain);
  const checkDomain = useServerFn(refreshSiteDomain);
  const [period, setPeriod] = useState<SiteBillingPeriod>("monthly");
  const [busy, setBusy] = useState<string | null>(null);
  const [domain, setDomainText] = useState(state.domain.name ?? "");
  const sub = state.subscription;
  const live = !!sub?.live;

  const run = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.success(ok);
      await refresh();
    } catch (e) {
      toast.error((e as Error).message || "Não foi possível concluir");
    } finally {
      setBusy(null);
    }
  };

  const pay = () =>
    run("pagar", async () => {
      const r = await checkout({ data: { period } });
      window.location.href = r.url;
    });

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copiado");
    } catch {
      toast.error("Não foi possível copiar");
    }
  };

  return (
    <div className="space-y-4">
      <Card title="Assinatura do site">
        {sub && sub.status !== "inactive" ? (
          <div className="space-y-2 text-sm">
            <p
              className={cn(
                "font-medium",
                live
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-amber-700 dark:text-amber-400",
              )}
            >
              {siteSubscriptionLabel({
                status: sub.status,
                current_period_end: sub.currentPeriodEnd,
              })}
            </p>
            <p className="text-xs text-muted-foreground">
              {sub.billingPeriod === "annual"
                ? `${brl(SITE_ANNUAL_PRICE)} por ano`
                : `${brl(SITE_MONTHLY_PRICE)} por mês`}
              {sub.paymentMethod ? ` · ${amtpagMethodLabel(sub.paymentMethod)}` : ""}
            </p>
            {(sub.paymentStatus === "pending" || !live || sub.status === "pending") &&
              sub.status !== "cancelled" && (
                <Button size="sm" className="w-full" onClick={pay} disabled={busy === "pagar"}>
                  {busy === "pagar" && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />} Pagar
                  ou autorizar
                </Button>
              )}
            {sub.status === "cancelled" && (
              <Button size="sm" className="w-full" onClick={pay} disabled={busy === "pagar"}>
                {busy === "pagar" && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />} Assinar
                de novo
              </Button>
            )}
            {sub.status === "active" && (
              <button
                type="button"
                className="text-xs text-muted-foreground underline-offset-2 hover:underline"
                onClick={() => {
                  if (
                    window.confirm(
                      "Cancelar a assinatura do site? Ele fica no ar até o fim do período já pago.",
                    )
                  )
                    void run("cancelar", () => cancel(), "Assinatura do site cancelada");
                }}
              >
                Cancelar a assinatura do site
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <p className="text-xs text-muted-foreground">
              Monte e veja a prévia à vontade. Para colocar no ar, com endereço próprio e domínio da
              academia, ative a assinatura do site. É separada do plano do sistema, no Pix
              Automático ou no cartão.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["monthly", "Mensal", `${brl(SITE_MONTHLY_PRICE)}/mês`],
                  ["annual", "Anual", `${brl(SITE_ANNUAL_PRICE)}/ano`],
                ] as const
              ).map(([id, label, price]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPeriod(id)}
                  className={cn(
                    "rounded-lg border p-2 text-left transition",
                    period === id ? "border-primary bg-primary/10" : "hover:border-primary/50",
                  )}
                >
                  <span className="block text-xs font-semibold">{label}</span>
                  <span className="block text-sm">{price}</span>
                  {id === "annual" && (
                    <span className="block text-[10px] text-emerald-700 dark:text-emerald-400">
                      2 meses grátis
                    </span>
                  )}
                </button>
              ))}
            </div>
            <Button size="sm" className="w-full" onClick={pay} disabled={busy === "pagar"}>
              {busy === "pagar" && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />} Assinar o
              site
            </Button>
          </div>
        )}
      </Card>

      <Card title="Endereço do site">
        {state.subdomainUrl ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-md bg-muted px-2 py-1.5 text-xs">
                {state.url}
              </code>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                onClick={() => copy(state.url!)}
                aria-label="Copiar endereço"
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
              {state.isPublished && (
                <Button asChild size="icon" variant="ghost" className="h-8 w-8">
                  <a href={state.url!} target="_blank" rel="noopener" aria-label="Abrir site">
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {state.isPublished
                ? live
                  ? "No ar. Coloque este endereço no Instagram, no Google Meu Negócio e nos anúncios."
                  : "Publicado, mas fora do ar até a assinatura do site ser paga."
                : "O site ainda não foi publicado."}
            </p>
            {state.isPublished && (
              <button
                type="button"
                className="text-xs text-muted-foreground underline-offset-2 hover:underline"
                onClick={() => {
                  if (
                    window.confirm(
                      "Tirar o site do ar? O rascunho continua salvo para publicar de novo.",
                    )
                  )
                    void run("tirar", () => unpublish(), "Site fora do ar");
                }}
              >
                Tirar o site do ar
              </button>
            )}
          </div>
        ) : null}
      </Card>

      <Card title="Domínio próprio">
        <p className="text-xs text-muted-foreground">
          Já tem um domínio? Ligue aqui e o site abre nele também. Use o endereço com www
          (www.suaacademia.com.br): o domínio sem www não aceita o apontamento na maioria dos
          registros.
        </p>
        <div className="flex gap-2">
          <Input
            value={domain}
            placeholder="www.suaacademia.com.br"
            onChange={(e) => setDomainText(e.target.value)}
            className="text-sm"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={busy === "dominio" || !domain.trim() || domain.trim() === state.domain.name}
            onClick={() =>
              run("dominio", () => setDomain({ data: { domain: domain.trim() } }), "Domínio salvo")
            }
          >
            {busy === "dominio" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Ligar"}
          </Button>
        </div>
        {state.domain.name && (
          <div className="space-y-2 rounded-lg bg-muted/50 p-3 text-xs">
            <p className="flex items-center gap-1.5 font-medium">
              {state.domain.status === "active" ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> {state.domain.name}{" "}
                  ativo
                </>
              ) : state.domain.status === "error" ? (
                <span className="text-destructive">Problema no domínio {state.domain.name}</span>
              ) : (
                <>
                  <Globe className="h-3.5 w-3.5" /> {state.domain.name}: aguardando o apontamento
                </>
              )}
            </p>
            {state.domain.status !== "active" && (
              <>
                <p className="text-muted-foreground">
                  No painel onde o domínio foi registrado (Registro.br, GoDaddy, Hostinger…), crie
                  um registro:
                </p>
                <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono">
                  <span className="text-muted-foreground">Tipo</span>
                  <span>CNAME</span>
                  <span className="text-muted-foreground">Nome</span>
                  <span>
                    {state.domain.name.split(".")[0] === "www" ? "www" : state.domain.name}
                  </span>
                  <span className="text-muted-foreground">Destino</span>
                  <span className="flex items-center gap-1">
                    {state.domain.cname}
                    <button
                      type="button"
                      onClick={() => copy(state.domain.cname)}
                      aria-label="Copiar destino"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  </span>
                </div>
                <p className="text-muted-foreground">
                  A mudança pode levar algumas horas para valer. O certificado de segurança (https)
                  é feito sozinho.
                  {!state.domain.integration &&
                    " A equipe AMT conclui a ligação e avisa quando estiver no ar."}
                </p>
                {state.domain.error && <p className="text-destructive">{state.domain.error}</p>}
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  disabled={busy === "conferir"}
                  onClick={() => run("conferir", () => checkDomain())}
                >
                  {busy === "conferir" ? (
                    <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="mr-1 h-3.5 w-3.5" />
                  )}
                  Conferir agora
                </Button>
              </>
            )}
            <button
              type="button"
              className="text-muted-foreground underline-offset-2 hover:underline"
              onClick={() => {
                if (window.confirm(`Desligar o domínio ${state.domain.name}?`))
                  void run(
                    "desligar",
                    () => setDomain({ data: { domain: null } }).then(() => setDomainText("")),
                    "Domínio desligado",
                  );
              }}
            >
              Desligar o domínio
            </button>
          </div>
        )}
      </Card>

      <Card title="No Google e no WhatsApp">
        <Field label="Título" hint={`${seo.title.length}/70`}>
          <Input
            value={seo.title}
            maxLength={70}
            onChange={(e) => onSeo({ title: e.target.value })}
          />
        </Field>
        <Field label="Descrição" hint={`${seo.description.length}/170`}>
          <Textarea
            value={seo.description}
            maxLength={170}
            rows={3}
            onChange={(e) => onSeo({ description: e.target.value })}
          />
        </Field>
      </Card>
    </div>
  );
}
