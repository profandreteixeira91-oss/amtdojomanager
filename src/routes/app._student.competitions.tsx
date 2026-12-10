import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, MapPin, Trophy } from "lucide-react";
import { listStudentCompetitions } from "@/lib/student/competitions.functions";
import { scopeLabel } from "@/lib/dojo/competitions/classifier";
import { enumLabel, COMPETITION_ATHLETE_STATUS_LABEL } from "@/lib/dojo/enum-labels";
import { Card, EmptyState, ListSkeleton, PageHeader, Pill, SectionTitle, brand, brandTint } from "@/components/student/ui";

export const Route = createFileRoute("/app/_student/competitions")({
  head: () => ({ meta: [{ title: "Competições — Portal do Aluno" }] }),
  component: StudentCompetitionsPage,
});

type Row = Awaited<ReturnType<typeof listStudentCompetitions>>[number];

const STATUS_TONE: Record<string, "success" | "info" | "neutral" | "danger" | "brand"> = {
  interested: "info",
  confirmed: "brand",
  registered: "success",
  weigh_in: "success",
  competing: "success",
  finished: "neutral",
  cancelled: "danger",
};

function StudentCompetitionsPage() {
  const fn = useServerFn(listStudentCompetitions);
  const q = useQuery({ queryKey: ["student-competitions"], queryFn: () => fn() });

  const today = new Date().toISOString().slice(0, 10);
  const rows = q.data ?? [];
  const endOf = (r: Row) => (r.competition.end_at ?? r.competition.start_at ?? "").slice(0, 10);
  const upcoming = rows
    .filter((r) => !endOf(r) || endOf(r) >= today)
    .sort((a, b) => (a.competition.start_at ?? "9999").localeCompare(b.competition.start_at ?? "9999"));
  const past = rows.filter((r) => endOf(r) && endOf(r) < today).sort((a, b) => endOf(b).localeCompare(endOf(a)));

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <PageHeader title="Competições" icon={Trophy} subtitle="Campeonatos que sua academia vai disputar." />

      {q.isLoading ? (
        <ListSkeleton rows={3} height={96} />
      ) : rows.length === 0 ? (
        <EmptyState icon={Trophy} title="Nenhuma competição no calendário" description="Quando sua academia adicionar um campeonato, ele aparece aqui." />
      ) : (
        <>
          {upcoming.length > 0 && (
            <section>
              <SectionTitle>Próximas</SectionTitle>
              <div className="space-y-2.5">
                {upcoming.map((r) => (
                  <CompetitionRow key={r.id} r={r} />
                ))}
              </div>
            </section>
          )}
          {past.length > 0 && (
            <section>
              <SectionTitle>Anteriores</SectionTitle>
              <div className="space-y-2.5 opacity-80">
                {past.map((r) => (
                  <CompetitionRow key={r.id} r={r} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function CompetitionRow({ r }: { r: Row }) {
  const c = r.competition;
  const start = c.start_at ? new Date(c.start_at) : null;
  const scope = scopeLabel(c.scope);
  return (
    <Link to="/app/competitions/$id" params={{ id: r.id }} className="block transition active:scale-[0.99]">
      <Card className="flex items-center gap-3.5 p-3.5">
        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-center" style={{ background: brandTint(10), color: brand }}>
          {start ? (
            <div className="leading-none">
              <div className="text-[20px] font-extrabold">{start.getDate()}</div>
              <div className="mt-0.5 text-[10px] font-bold uppercase">{start.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}</div>
            </div>
          ) : (
            <Trophy className="h-5 w-5" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-[14.5px] font-bold leading-snug text-neutral-900">{c.name}</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-neutral-500">
            {(c.city || c.state) && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                {[c.city, c.state].filter(Boolean).join("/")}
              </span>
            )}
            {scope !== "—" && <span>{scope}</span>}
            {r.my_status && <Pill tone={STATUS_TONE[r.my_status] ?? "neutral"}>{enumLabel(COMPETITION_ATHLETE_STATUS_LABEL, r.my_status)}</Pill>}
          </div>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-neutral-300" />
      </Card>
    </Link>
  );
}
