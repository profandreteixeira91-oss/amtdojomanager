import { CalendarClock, CheckCircle2, CircleDashed, Clock, PlayCircle, XCircle, AlertTriangle, Info } from "lucide-react";
import { RESULT_INFO, STATUS_INFO, type CategoryResult, type EvalResult } from "@/lib/dojo/evaluation-scoring";
import { cn } from "@/lib/utils";

const TONE = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
  gray: "bg-neutral-100 text-neutral-600 ring-neutral-200",
} as const;

export function Chip({ tone, icon: Icon, children, className }: { tone: keyof typeof TONE; icon?: React.ComponentType<{ className?: string }>; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", TONE[tone], className)}>
      {Icon && <Icon className="h-3 w-3" />}
      {children}
    </span>
  );
}

export function StatusChip({ status }: { status: string }) {
  const map: Record<string, { tone: keyof typeof TONE; icon: React.ComponentType<{ className?: string }> }> = {
    draft: { tone: "gray", icon: CircleDashed },
    scheduled: { tone: "blue", icon: CalendarClock },
    in_progress: { tone: "amber", icon: PlayCircle },
    done: { tone: "green", icon: CheckCircle2 },
  };
  const m = map[status] ?? { tone: "gray" as const, icon: Clock };
  return <Chip tone={m.tone} icon={m.icon}>{STATUS_INFO[status] ?? status}</Chip>;
}

export function ResultChip({ result, className }: { result: string | null | undefined; className?: string }) {
  if (!result) return null;
  const info = RESULT_INFO[result as EvalResult];
  if (!info) return null;
  const icon = result === "failed" ? XCircle : result === "review" ? AlertTriangle : CheckCircle2;
  return <Chip tone={info.tone} icon={icon} className={className}>{info.label}</Chip>;
}

/** Anel de percentual (0..100) com a nota mínima marcada. */
export function ScoreRing({ value, passing, size = 88, label }: { value: number; passing?: number | null; size?: number; label?: string }) {
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value || 0));
  const ok = passing == null ? null : v >= passing;
  const color = ok == null ? "#dc2626" : ok ? "#059669" : "#dc2626";
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={8} className="text-neutral-100" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={8} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} style={{ transition: "stroke-dashoffset .4s ease" }} />
        {passing != null && passing > 0 && passing < 100 && (
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#0a0a0a" strokeWidth={10}
            strokeDasharray={`2 ${c}`} strokeDashoffset={-c * (passing / 100) + 1} />
        )}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="text-xl font-black leading-none tracking-tight text-neutral-900">{Math.round(v)}%</div>
          {label && <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-500">{label}</div>}
        </div>
      </div>
    </div>
  );
}

export function CategoryBars({ categories, passing }: { categories: CategoryResult[]; passing?: number | null }) {
  if (!categories.length) return null;
  return (
    <div className="space-y-2.5">
      {categories.map((c) => (
        <div key={c.id}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
            <span className="truncate font-semibold text-neutral-800">{c.name}</span>
            <span className="shrink-0 tabular-nums text-neutral-500">
              {c.answered < c.count ? `${c.answered}/${c.count} · ` : ""}
              <b className="text-neutral-900">{Math.round(c.percentage)}%</b>
            </span>
          </div>
          <div className="relative h-2 overflow-hidden rounded-full bg-neutral-100">
            <div
              className={cn("h-full rounded-full transition-all", passing != null && c.percentage < passing ? "bg-red-500" : "bg-emerald-500")}
              style={{ width: `${Math.min(100, c.percentage)}%` }}
            />
            {passing != null && <div className="absolute inset-y-0 w-0.5 bg-neutral-900/60" style={{ left: `${passing}%` }} />}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Avatar({ name, url, size = 40 }: { name?: string | null; url?: string | null; size?: number }) {
  const initials = (name ?? "?").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return url ? (
    <img src={url} alt="" className="shrink-0 rounded-full border border-neutral-200 object-cover" style={{ width: size, height: size }} />
  ) : (
    <div className="grid shrink-0 place-items-center rounded-full bg-neutral-900 font-bold text-white" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {initials}
    </div>
  );
}

export function Hint({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warn" }) {
  return (
    <div className={cn("flex items-start gap-2 rounded-xl px-3 py-2 text-xs leading-relaxed",
      tone === "warn" ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200" : "bg-neutral-50 text-neutral-600 ring-1 ring-neutral-200")}>
      {tone === "warn" ? <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
      <div>{children}</div>
    </div>
  );
}

export function fmtDate(v?: string | null, withTime = false) {
  if (!v) return "—";
  return new Date(v).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit", month: "2-digit", year: withTime ? undefined : "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}
