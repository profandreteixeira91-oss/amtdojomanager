import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Sparkles, Clock, ShieldCheck, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { getMySubscription } from "@/lib/dojo/subscription.functions";
import { todayISO } from "@/lib/dates";

function useTrial() {
  const fn = useServerFn(getMySubscription);
  const { data } = useQuery({
    queryKey: ["dojo", "my-subscription"],
    queryFn: () => fn({}),
    staleTime: 5 * 60 * 1000,
  });
  if (!data) return null;
  const status = (data as any).status as string;
  const trialEnd = (data as any).trial_ends_at as string | null;
  if (status !== "trialing" || !trialEnd) return null;
  const ms = new Date(trialEnd).getTime() - Date.now();
  const days = Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
  return { days, trialEnd, urgent: days <= 3 };
}

/** Toast automático quando faltam 3, 2 ou 1 dia — dispara uma vez por dia. */
function useTrialReminder(days: number | undefined) {
  useEffect(() => {
    if (days == null) return;
    if (days > 3 || days < 1) return;
    if (typeof window === "undefined") return;
    const key = `dojo-trial-reminder-${todayISO()}-${days}`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
    toast.warning(
      `Faltam ${days} ${days === 1 ? "dia" : "dias"} para o término do seu período de teste`,
      {
        description:
          "Após o término, seus dados ficarão armazenados por 30 dias no sistema. Assine agora para continuar sem interrupções.",
        duration: 12000,
        action: {
          label: "Assinar",
          onClick: () => {
            window.location.href = "/dojo/app/subscription";
          },
        },
      },
    );
  }, [days]);
}

export function TrialBadge() {
  const trial = useTrial();
  useTrialReminder(trial?.days);
  if (!trial) return null;
  const { days, urgent } = trial;
  return (
    <Link
      to="/dojo/app/subscription"
      title="Seu período de teste — clique para assinar"
      className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
        urgent
          ? "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15"
          : "border-primary/30 bg-primary/10 text-primary hover:bg-primary/15"
      }`}
    >
      {urgent ? <Clock className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
      <span>
        Trial · {days} {days === 1 ? "dia restante" : "dias restantes"}
      </span>
    </Link>
  );
}

export function AccountTrialInline() {
  const trial = useTrial();
  if (!trial) return null;
  const { days, urgent } = trial;
  return (
    <span
      className={`ml-auto inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
        urgent
          ? "border-destructive/40 bg-destructive/10 text-destructive"
          : "border-primary/30 bg-primary/10 text-primary"
      }`}
    >
      <Clock className="h-2.5 w-2.5" />
      {days}d
    </span>
  );
}

/** Bloco exibido dentro do dropdown do cabeçalho (logo + nome do dojo). */
export function TrialDropdownCard() {
  const trial = useTrial();
  if (!trial) return null;
  const { days, urgent } = trial;
  return (
    <Link
      to="/dojo/app/subscription"
      className={`mx-1 mb-1 mt-1 flex flex-col gap-1.5 rounded-md border p-2.5 text-left transition-colors ${
        urgent
          ? "border-destructive/40 bg-destructive/5 hover:bg-destructive/10"
          : "border-primary/30 bg-primary/5 hover:bg-primary/10"
      }`}
    >
      <div className="flex items-center gap-1.5">
        {urgent ? (
          <Clock className="h-3.5 w-3.5 text-destructive" />
        ) : (
          <Sparkles className="h-3.5 w-3.5 text-primary" />
        )}
        <span className={`text-[11px] font-bold uppercase tracking-wider ${urgent ? "text-destructive" : "text-primary"}`}>
          Teste grátis
        </span>
      </div>
      <div className="text-sm font-semibold text-foreground">
        {days > 0
          ? `${days} ${days === 1 ? "dia restante" : "dias restantes"}`
          : "Encerrado hoje"}
      </div>
      {urgent && (
        <div className="flex items-start gap-1 text-[10px] leading-snug text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
          <span>
            Seus dados ficarão armazenados por 30 dias após o término do trial.
          </span>
        </div>
      )}
      <div className={`inline-flex items-center gap-1 text-[11px] font-semibold ${urgent ? "text-destructive" : "text-primary"}`}>
        Assinar agora <ArrowRight className="h-3 w-3" />
      </div>
    </Link>
  );
}

export function TrialBanner() {
  const trial = useTrial();
  if (!trial) return null;
  const { days, urgent } = trial;
  
  // Só mostramos o banner fixo no topo se estiver nos últimos 3 dias
  if (!urgent) return null;

  return (
    <div className="bg-destructive text-destructive-foreground px-4 py-2 text-center text-xs font-semibold shadow-sm animate-in fade-in slide-in-from-top duration-500 sticky top-0 z-[60]">
      <div className="flex items-center justify-center gap-2 sm:gap-4 flex-wrap">
        <div className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" />
          <span>
            Seu período de testes termina em {days} {days === 1 ? "dia" : "dias"}.
          </span>
        </div>
        <Link 
          to="/dojo/app/subscription"
          className="bg-white text-destructive px-3 py-1 rounded-full hover:bg-white/90 transition-colors shadow-sm"
        >
          Assinar Agora
        </Link>
      </div>
    </div>
  );
}

/**
 * Mensalidade que precisa do dono, no topo do painel: na AMT Pagamentos (autorizar o valor novo no Pix Automático,
 * Pix Automático cancelado no banco, cartão recusado, atraso) ou na passagem do Mercado Pago para o novo pagamento;
 * e o PIX avulso do Mercado Pago que ainda estava em aberto. Leva à tela Assinatura.
 */
export function PixDueBanner({ pathname }: { pathname: string }) {
  const fn = useServerFn(getMySubscription);
  const { data } = useQuery({
    queryKey: ["dojo", "my-subscription"],
    queryFn: () => fn({}),
    staleTime: 5 * 60 * 1000,
  });
  const sub = data as any;
  if (!sub || pathname.startsWith("/dojo/app/subscription")) return null;
  const legacyPix =
    sub.subscription_type === "pix" &&
    sub.current_payment_status === "pending" &&
    !!sub.last_copy_paste &&
    (sub.status === "active" || sub.status === "suspended");
  const amtpag =
    sub.current_payment_status === "pending" &&
    !!sub.amtpag_assinatura_id &&
    (sub.status === "active" || sub.status === "suspended");
  // Cobrança à parte em aberto (só ela, com a mensalidade em dia): lembra até 3 dias antes do vencimento.
  const extra = (sub.extra_charges ?? [])[0] as { due_date: string; status: string } | undefined;
  const extraDue = extra ? new Date(`${extra.due_date}T12:00:00`) : null;
  const extraSoon = !!extraDue && (extra!.status === "vencida" || extraDue.getTime() - Date.now() < 3 * 24 * 60 * 60 * 1000);
  if (!legacyPix && !amtpag && !extraSoon) return null;
  const onlyExtra = !legacyPix && !amtpag;
  const due = onlyExtra ? extraDue : sub.next_due_date ? new Date(`${sub.next_due_date}T12:00:00`) : null;
  const overdue = due ? due.getTime() < Date.now() - 24 * 60 * 60 * 1000 : false;
  return (
    <div
      className={
        "sticky top-0 z-[60] px-4 py-2 text-center text-xs font-semibold shadow-sm " +
        (overdue ? "bg-destructive text-destructive-foreground" : "bg-emerald-600 text-white")
      }
    >
      <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-4">
        <span>
          {onlyExtra
            ? overdue
              ? "A cobrança à parte do Dojo Manager está atrasada"
              : "Há uma cobrança à parte do Dojo Manager para pagar"
            : overdue
            ? "A mensalidade do Dojo Manager está atrasada"
            : legacyPix
              ? "O PIX da mensalidade do Dojo Manager está disponível"
              : sub.subscription_type === "amtpag"
                ? "A mensalidade do Dojo Manager precisa de você"
                : "Renove o Dojo Manager pelo Pix Automático ou cartão"}
          {due ? ` (vencimento ${due.toLocaleDateString("pt-BR")})` : ""}.
        </span>
        <Link
          to="/dojo/app/subscription"
          className={
            "rounded-full bg-white px-3 py-1 shadow-sm transition-colors hover:bg-white/90 " +
            (overdue ? "text-destructive" : "text-emerald-700")
          }
        >
          {legacyPix ? "Pagar com PIX" : "Ver mensalidade"}
        </Link>
      </div>
    </div>
  );
}

/**
 * Janela exibida quando o período de testes terminou (ou não há assinatura vigente).
 * O sistema permanece visível ao fundo, borrado e não interativo.
 * Não aparece na própria tela de assinatura, para permitir o pagamento.
 */
export function TrialExpiredOverlay({ pathname, onLogout }: { pathname: string; onLogout: () => void }) {
  const fn = useServerFn(getMySubscription);
  const { data } = useQuery({
    queryKey: ["dojo", "my-subscription"],
    queryFn: () => fn({}),
    staleTime: 60 * 1000,
  });
  if (!data) return null;
  if (pathname.startsWith("/dojo/app/subscription")) return null;
  const sub = data as { status?: string; trial_ends_at?: string | null };
  const trialEnd = sub.trial_ends_at ? new Date(sub.trial_ends_at).getTime() : null;
  const expired =
    sub.status === "expired" ||
    (sub.status === "trialing" && trialEnd !== null && trialEnd <= Date.now());
  if (!expired) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="trial-expired-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center text-card-foreground shadow-2xl">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Clock className="h-6 w-6" />
        </div>
        <h2 id="trial-expired-title" className="text-xl font-bold">
          Seu período de testes terminou
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Para continuar usando o Dojo Manager, assine agora. Seus dados ficam armazenados por 30 dias após o término do teste.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
          <Link
            to="/dojo/app/subscription"
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Assinar agora <ArrowRight className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex flex-1 items-center justify-center rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Sair
          </button>
        </div>
      </div>
    </div>
  );
}
