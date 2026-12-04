import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { CalendarClock, ExternalLink, MapPin, Trophy } from "lucide-react";

import { listStaffCompetitions } from "@/lib/dojo/staff-data.functions";
import { useStaffLevel } from "@/components/dojo/staff/staff-context";
import { StaffEmpty, StaffError, StaffLoading, StaffNoAccess, StaffPageHeader } from "@/components/dojo/staff/StaffShell";
import { Card } from "@/components/ui/card";
import { subnavButtonClass } from "@/components/dojo/DojoPageHero";
import { modalityLabel } from "@/lib/dojo/modalities";
import { dayISO, diffDaysISO, formatBR, todayISO } from "@/lib/dates";
import { brl } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dojo/staff/_portal/competitions")({
  head: () => ({
    meta: [
      { title: "Competições — Portal da Equipe" },
      { name: "description", content: "Calendário de competições do dojo para a equipe autorizada." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffCompetitions,
});

function StaffCompetitions() {
  const level = useStaffLevel("competitions");
  const listFn = useServerFn(listStaffCompetitions);
  const [tab, setTab] = useState<"next" | "past">("next");
  const today = todayISO();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["staff-competitions"],
    queryFn: () => listFn(),
    enabled: level !== "none",
  });

  const { next, past } = useMemo(() => {
    const n: any[] = [];
    const p: any[] = [];
    for (const c of data ?? []) {
      const end = dayISO(c.ends_at ?? c.starts_at ?? "");
      if (!c.starts_at || end >= today) n.push(c);
      else p.push(c);
    }
    p.reverse();
    return { next: n, past: p };
  }, [data, today]);
  const rows = tab === "next" ? next : past;

  if (level === "none") return <StaffNoAccess label="Competições" />;

  return (
    <div className="space-y-4">
      <StaffPageHeader moduleKey="competitions" title="Competições" subtitle="Calendário competitivo do dojo." readOnly />

      <div className="flex gap-1.5" role="group" aria-label="Período">
        <button type="button" className={subnavButtonClass(tab === "next")} aria-pressed={tab === "next"} onClick={() => setTab("next")}>
          Próximas · {next.length}
        </button>
        <button type="button" className={subnavButtonClass(tab === "past")} aria-pressed={tab === "past"} onClick={() => setTab("past")}>
          Realizadas · {past.length}
        </button>
      </div>

      {isLoading ? (
        <StaffLoading />
      ) : error ? (
        <StaffError error={error} onRetry={() => refetch()} />
      ) : rows.length === 0 ? (
        <StaffEmpty icon={Trophy} message={tab === "next" ? "Nenhuma competição marcada." : "Nenhuma competição realizada."} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map((c: any) => {
            const start = c.starts_at ? dayISO(c.starts_at) : null;
            const days = start ? diffDaysISO(today, start) : null;
            const deadline = c.registration_deadline ? dayISO(c.registration_deadline) : null;
            const link = c.external_url || c.website;
            return (
              <Card key={c.id} className="flex gap-3 border-[color:var(--dojo-border)] p-4">
                <div className={cn("grid h-14 w-14 shrink-0 place-items-center rounded-xl border text-center", tab === "next" ? "border-red-200 bg-red-50 text-red-700" : "border-neutral-200 bg-neutral-50 text-neutral-500")}>
                  {start ? (
                    <div className="leading-none">
                      <div className="text-lg font-bold">{start.slice(8, 10)}</div>
                      <div className="mt-0.5 text-[10px] font-semibold uppercase">
                        {new Date(`${start}T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", "")}
                      </div>
                    </div>
                  ) : (
                    <Trophy className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-neutral-950">{c.name}</h3>
                    {tab === "next" && days !== null && days >= 0 && (
                      <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-600">
                        {days === 0 ? "Hoje" : days === 1 ? "Amanhã" : `em ${days} dias`}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-xs text-neutral-500">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">{[c.venue_name, c.city, c.state].filter(Boolean).join(" · ") || "Local a definir"}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5 text-[11px]">
                    {c.modality && <span className="rounded-full border border-[color:var(--dojo-border)] px-2 py-0.5 text-neutral-600">{modalityLabel(c.modality)}</span>}
                    {c.ends_at && dayISO(c.ends_at) !== start && <span className="rounded-full border border-[color:var(--dojo-border)] px-2 py-0.5 text-neutral-600">até {formatBR(c.ends_at)}</span>}
                    {c.is_free ? (
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700">Gratuita</span>
                    ) : c.entry_fee ? (
                      <span className="rounded-full border border-[color:var(--dojo-border)] px-2 py-0.5 text-neutral-600">Inscrição {brl(Number(c.entry_fee))}</span>
                    ) : null}
                    {tab === "next" && deadline && (
                      <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5", deadline < today ? "border-neutral-200 text-neutral-400" : "border-amber-200 bg-amber-50 text-amber-800")}>
                        <CalendarClock className="h-3 w-3" /> Inscrições até {formatBR(deadline)}
                      </span>
                    )}
                  </div>
                  {link && (
                    <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-red-600 hover:underline">
                      Página do evento <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
