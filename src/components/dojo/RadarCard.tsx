import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Gift,
  Radar,
  Receipt,
  RotateCcw,
  Sparkles,
  UserMinus,
  Wallet,
  FileSignature,
  type LucideIcon,
} from "lucide-react";
import { dojoRadar } from "@/lib/dojo/radar.functions";
import type { RadarAlert, RadarAlertId, RadarTone } from "@/lib/dojo/radar";

/**
 * Radar da Academia: card da página inicial com o que pede atenção hoje (regras em `src/lib/dojo/radar.ts`).
 * Cada alerta mostra os primeiros nomes (abrem a ficha do aluno) e um atalho para a tela que resolve.
 */

const VISIBLE_ALERTS = 4;
const VISIBLE_ITEMS = 3;

const TONE: Record<RadarTone, { label: string; icon: string; dot: string; chip: string }> = {
  critical: {
    label: "urgente",
    icon: "bg-red-500/10 text-red-700",
    dot: "bg-red-500",
    chip: "bg-red-500/10 text-red-700",
  },
  warning: {
    label: "atenção",
    icon: "bg-amber-500/15 text-amber-700",
    dot: "bg-amber-500",
    chip: "bg-amber-500/15 text-amber-800",
  },
  info: {
    label: "acompanhar",
    icon: "bg-sky-500/10 text-sky-700",
    dot: "bg-sky-500",
    chip: "bg-sky-500/10 text-sky-800",
  },
  good: {
    label: "boa notícia",
    icon: "bg-emerald-500/10 text-emerald-700",
    dot: "bg-emerald-500",
    chip: "bg-emerald-500/10 text-emerald-800",
  },
};

const ICON: Record<RadarAlertId, LucideIcon> = {
  overdue_tuition: AlertTriangle,
  payables_overdue: Wallet,
  absent_students: UserMinus,
  proofs_review: Receipt,
  payables_due: CalendarClock,
  tuition_due: Clock,
  trial_students: Sparkles,
  contracts_unsigned: FileSignature,
  back_from_freeze: RotateCcw,
  birthdays: Gift,
};

/** Atalho de cada alerta para a tela que resolve. */
function AlertAction({ id }: { id: RadarAlertId }) {
  const cls =
    "inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-primary hover:underline";
  const label = (
    <>
      Ver <ArrowRight className="h-3 w-3" />
    </>
  );
  switch (id) {
    case "overdue_tuition":
      return (
        <Link
          to="/dojo/app/finance"
          search={{ secao: "receivables", filtro: "vencidas" }}
          className={cls}
        >
          {label}
        </Link>
      );
    case "tuition_due":
      return (
        <Link to="/dojo/app/finance" search={{ secao: "receivables" }} className={cls}>
          {label}
        </Link>
      );
    case "payables_overdue":
    case "payables_due":
      return (
        <Link to="/dojo/app/finance" search={{ secao: "payables" }} className={cls}>
          {label}
        </Link>
      );
    case "proofs_review":
      return (
        <Link to="/dojo/app/finance" search={{ secao: "comprovantes" }} className={cls}>
          Conferir <ArrowRight className="h-3 w-3" />
        </Link>
      );
    case "absent_students":
      return (
        <Link to="/dojo/app/checkin" search={{ aba: "ausencias" }} className={cls}>
          {label}
        </Link>
      );
    case "contracts_unsigned":
      return (
        <Link to="/dojo/app/contracts/issued" className={cls}>
          {label}
        </Link>
      );
    default:
      return (
        <Link to="/dojo/app/students" className={cls}>
          {label}
        </Link>
      );
  }
}

function AlertRow({ alert }: { alert: RadarAlert }) {
  const tone = TONE[alert.tone];
  const Icon = ICON[alert.id];
  const shown = alert.items.slice(0, VISIBLE_ITEMS);
  const rest = alert.items.length - shown.length;
  return (
    <li className="flex gap-3 py-3 first:pt-0 last:pb-0">
      <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg ${tone.icon}`}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-semibold leading-tight text-neutral-950">
              {alert.title}
            </div>
            <div className="mt-0.5 text-[12px] text-neutral-500">{alert.summary}</div>
          </div>
          <AlertAction id={alert.id} />
        </div>
        {shown.length ? (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {shown.map((it, i) => {
              const body = (
                <>
                  <span className="max-w-[11rem] truncate font-medium text-neutral-800">
                    {it.name}
                  </span>
                  <span className="text-neutral-500">· {it.detail}</span>
                </>
              );
              const cls =
                "inline-flex max-w-full items-center gap-1 rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-[11px]";
              return (
                <li key={`${it.studentId ?? it.name}-${i}`} className="min-w-0 max-w-full">
                  {it.studentId ? (
                    <Link
                      to="/dojo/app/students/$id"
                      params={{ id: it.studentId }}
                      className={`${cls} transition hover:border-neutral-300 hover:bg-neutral-50`}
                    >
                      {body}
                    </Link>
                  ) : (
                    <span className={cls}>{body}</span>
                  )}
                </li>
              );
            })}
            {rest > 0 ? (
              <li className="self-center text-[11px] text-neutral-500">+{rest}</li>
            ) : null}
          </ul>
        ) : null}
      </div>
    </li>
  );
}

export function RadarCard({ unitId }: { unitId: string | null }) {
  const radarFn = useServerFn(dojoRadar);
  const q = useQuery({
    queryKey: ["dojo-radar", unitId],
    queryFn: () => radarFn({ data: { unitId } }),
    staleTime: 60_000,
  });
  const [open, setOpen] = useState(false);
  const alerts = q.data?.alerts ?? [];
  const shown = open ? alerts : alerts.slice(0, VISIBLE_ALERTS);
  const counts = (["critical", "warning", "info", "good"] as RadarTone[])
    .map((t) => ({ t, n: alerts.filter((a) => a.tone === t).length }))
    .filter((c) => c.n > 0);

  return (
    <section className="relative overflow-hidden rounded-2xl bg-white p-5 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.35),0_2px_8px_-4px_rgba(0,0,0,0.12)] ring-1 ring-black/5 md:p-6">
      <div className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-red-700/30 to-transparent" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-red-600 to-red-800 text-white shadow-sm">
            <Radar className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold leading-tight">Radar da Academia</h2>
            <p className="text-[12px] text-neutral-500">O que pede a sua atenção hoje</p>
          </div>
        </div>
        {counts.length ? (
          <div className="flex flex-wrap gap-1.5">
            {counts.map(({ t, n }) => (
              <span
                key={t}
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONE[t].chip}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${TONE[t].dot}`} />
                {n} {TONE[t].label}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <div className="mt-4">
        {q.isLoading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-neutral-100" />
            ))}
          </div>
        ) : q.isError ? (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-neutral-50 px-3 py-2.5 text-[12px] text-neutral-600">
            Não foi possível carregar o radar agora.
            <button
              type="button"
              onClick={() => void q.refetch()}
              className="font-semibold text-primary hover:underline"
            >
              Tentar de novo
            </button>
          </div>
        ) : alerts.length === 0 ? (
          <div className="flex items-center gap-3 rounded-lg bg-emerald-50 px-3 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            Tudo em dia: nenhuma mensalidade atrasada, conta vencendo ou aluno sumido.
          </div>
        ) : (
          <>
            <ul className="divide-y divide-neutral-100">
              {shown.map((a) => (
                <AlertRow key={a.id} alert={a} />
              ))}
            </ul>
            {alerts.length > VISIBLE_ALERTS ? (
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="mt-3 text-[12px] font-semibold text-primary hover:underline"
              >
                {open
                  ? "Mostrar menos"
                  : `Ver mais ${alerts.length - VISIBLE_ALERTS} ${alerts.length - VISIBLE_ALERTS === 1 ? "alerta" : "alertas"}`}
              </button>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
