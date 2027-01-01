// Comercial › Chatbot: o robô no WhatsApp da academia — ligar/desligar, quanto tempo ele para quando a academia assume,
// a conexão do número e a assinatura à parte (Essencial e Profissional; incluso no Premium). Regras em
// src/lib/dojo/chatbot/chatbot-billing.ts; o servidor confere de novo ao ligar.
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Loader2, MessagesSquare, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  cancelChatbotSubscription,
  getChatbotWhatsapp,
  saveChatbotSettings,
  startChatbotCheckout,
} from "@/lib/dojo/chatbot/chatbot-whatsapp.functions";

const PAUSAS = [
  { v: 2, rotulo: "2 horas" },
  { v: 6, rotulo: "6 horas" },
  { v: 12, rotulo: "12 horas" },
  { v: 24, rotulo: "24 horas" },
  { v: 0, rotulo: "Até eu devolver ao robô" },
];

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const CHATBOT_WHATSAPP_KEY = ["dojo", "chatbot", "whatsapp"] as const;

export function ChatbotWhatsappCard() {
  const qc = useQueryClient();
  const ler = useServerFn(getChatbotWhatsapp);
  const salvar = useServerFn(saveChatbotSettings);
  const assinar = useServerFn(startChatbotCheckout);
  const cancelar = useServerFn(cancelChatbotSubscription);
  const q = useQuery({ queryKey: CHATBOT_WHATSAPP_KEY, queryFn: () => ler(), staleTime: 15_000 });
  const info = q.data;

  const mudar = useMutation({
    mutationFn: (d: { enabled: boolean; pauseHours: number }) => salvar({ data: d }),
    onSuccess: (_r, d) => {
      toast.success(d.enabled ? "Robô ligado no WhatsApp da academia." : "Robô desligado.");
      void qc.invalidateQueries({ queryKey: CHATBOT_WHATSAPP_KEY });
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível salvar."),
  });
  const pagar = useMutation({
    mutationFn: (period: "monthly" | "annual") => assinar({ data: { period } }),
    onSuccess: ({ url }) => window.location.assign(url),
    onError: (e: Error) => toast.error(e.message || "Não foi possível abrir o pagamento."),
  });
  const encerrar = useMutation({
    mutationFn: () => cancelar(),
    onSuccess: () => {
      toast.success("Assinatura do chatbot cancelada. O robô continua até o fim do período pago.");
      void qc.invalidateQueries({ queryKey: CHATBOT_WHATSAPP_KEY });
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível cancelar."),
  });

  if (q.isLoading)
    return (
      <div className="flex items-center gap-2 rounded-2xl border bg-card p-5 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando o WhatsApp…
      </div>
    );
  if (q.error || !info)
    return (
      <p className="rounded-2xl border bg-card p-5 text-sm text-destructive">
        {(q.error as Error | null)?.message || "Não foi possível carregar o WhatsApp do chatbot."}
      </p>
    );

  const conectado = !!info.whatsapp?.conectado;
  const mostrarAssinatura = info.podeAssinar && !info.incluso;
  const assinaturaViva = !!info.assinatura?.ativa && info.assinatura.status !== "cancelled";

  return (
    <div className="space-y-4 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="font-medium">Robô no WhatsApp da academia</p>
          <p className="text-sm text-muted-foreground">
            Ligado, ele responde quem escrever para o número da academia com os fluxos ativos e publicados. Ele nunca
            começa conversa, e as cobranças e os avisos automáticos continuam como são.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Switch
            checked={info.enabled}
            disabled={mudar.isPending || (!info.enabled && !info.liberado)}
            onCheckedChange={(enabled) => mudar.mutate({ enabled, pauseHours: info.pauseHours })}
            aria-label="Robô ligado no WhatsApp"
          />
          {info.enabled ? "Ligado" : "Desligado"}
        </label>
      </div>

      <ul className="space-y-2 text-sm">
        <li className="flex items-start gap-2">
          {conectado ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          )}
          <span>
            {conectado ? (
              <>WhatsApp da academia conectado{info.whatsapp?.numero ? ` (${info.whatsapp.numero})` : ""}.</>
            ) : (
              <>
                O WhatsApp da academia não está conectado. Conecte em{" "}
                <Link to="/dojo/app/whatsapp" className="underline">
                  WhatsApp
                </Link>{" "}
                para o robô responder.
              </>
            )}
          </span>
        </li>
        <li className="flex items-start gap-2">
          {info.fluxosProntos > 0 ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          )}
          <span>
            {info.fluxosProntos > 0
              ? `${info.fluxosProntos} ${info.fluxosProntos === 1 ? "fluxo ativo e publicado" : "fluxos ativos e publicados"}.`
              : "Nenhum fluxo ativo e publicado: publique um fluxo abaixo para o robô ter o que responder."}
          </span>
        </li>
        {info.enabled && !info.liberado && info.motivo ? (
          <li className="flex items-start gap-2 text-amber-700 dark:text-amber-400">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>O robô está parado: {info.motivo}</span>
          </li>
        ) : null}
      </ul>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted-foreground">Quando a academia assume uma conversa, o robô para por</span>
        <Select
          value={String(info.pauseHours)}
          onValueChange={(v) => mudar.mutate({ enabled: info.enabled, pauseHours: Number(v) })}
        >
          <SelectTrigger className="h-9 w-56" aria-label="Tempo que o robô para">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAUSAS.map((p) => (
              <SelectItem key={p.v} value={String(p.v)}>
                {p.rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-xs text-muted-foreground">
        A academia assume quando responde pelo celular do número ou pela caixa de conversas, e quando o robô passa a
        conversa para a equipe. Depois desse tempo, a próxima mensagem do contato volta para o robô, do início.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <Link to="/dojo/app/chatbot/conversas">
            <MessagesSquare className="mr-2 h-4 w-4" />
            Conversas
            {info.paraResponder > 0 ? (
              <span className="ml-2 rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">
                {info.paraResponder}
              </span>
            ) : null}
          </Link>
        </Button>
        {!conectado ? (
          <Button asChild variant="ghost" size="sm">
            <Link to="/dojo/app/whatsapp">
              <Smartphone className="mr-2 h-4 w-4" />
              Conectar o WhatsApp
            </Link>
          </Button>
        ) : null}
      </div>

      <div className="rounded-xl border bg-muted/30 p-4 text-sm">
        {info.incluso ? (
          <p>
            <span className="font-medium">Incluso no seu plano.</span> O chatbot no WhatsApp faz parte do Premium, sem
            custo a mais.
          </p>
        ) : mostrarAssinatura ? (
          <div className="space-y-3">
            <p>
              <span className="font-medium">Assinatura do chatbot:</span>{" "}
              {info.assinatura ? info.assinatura.label : "sem assinatura"}. No seu plano, o robô no WhatsApp custa{" "}
              {reais(info.precos.mensal)} por mês ou {reais(info.precos.anual)} por ano, à parte do plano do sistema
              (no Premium ele já vem incluso). Montar e testar os fluxos é livre.
            </p>
            <div className="flex flex-wrap gap-2">
              {!assinaturaViva || info.assinatura?.pendente ? (
                <>
                  <Button size="sm" onClick={() => pagar.mutate("monthly")} disabled={pagar.isPending}>
                    {pagar.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    {info.assinatura?.pendente && info.assinatura.periodo === "monthly"
                      ? "Pagar a mensal"
                      : `Assinar por ${reais(info.precos.mensal)}/mês`}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => pagar.mutate("annual")} disabled={pagar.isPending}>
                    {info.assinatura?.pendente && info.assinatura.periodo === "annual"
                      ? "Pagar a anual"
                      : `Assinar por ${reais(info.precos.anual)}/ano`}
                  </Button>
                </>
              ) : null}
              {assinaturaViva ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => {
                    if (window.confirm("Cancelar a assinatura do chatbot? O robô continua até o fim do período pago."))
                      encerrar.mutate();
                  }}
                  disabled={encerrar.isPending}
                >
                  Cancelar a assinatura
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              Pix Automático ou cartão, pela AMT Pagamentos. Sem pagamento, o robô para 5 dias depois do vencimento; os
              fluxos ficam guardados.
            </p>
          </div>
        ) : (
          <p>
            O plano Início não tem o WhatsApp da academia. Para ligar o robô, suba de plano em{" "}
            <Link to="/dojo/app/subscription" className="underline">
              Assinatura AMT
            </Link>
            : no Premium o chatbot vem incluso; no Essencial e no Profissional, ele é uma assinatura à parte de{" "}
            {reais(info.precos.mensal)} por mês.
          </p>
        )}
      </div>
    </div>
  );
}
