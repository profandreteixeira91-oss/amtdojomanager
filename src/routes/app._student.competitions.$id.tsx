import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Building2, Bus, CalendarDays, ExternalLink, Hourglass, Loader2, MapPin, Ticket, Trophy, UserRound } from "lucide-react";
import { getStudentCompetition, setMyInterest } from "@/lib/student/competitions.functions";
import { scopeLabel } from "@/lib/dojo/competitions/classifier";
import { enumLabel, COMPETITION_ATHLETE_STATUS_LABEL } from "@/lib/dojo/enum-labels";
import { Card, EmptyState, ListSkeleton, Pill, SectionTitle, brand, brl } from "@/components/student/ui";

export const Route = createFileRoute("/app/_student/competitions/$id")({
  head: () => ({ meta: [{ title: "Competição — Portal do Aluno" }] }),
  component: StudentCompetitionDetail,
});

type Status = "interested" | "confirmed" | "cancelled";
type Detail = {
  row: {
    professor_name: string | null;
    competition: {
      name: string;
      scope: string | null;
      modality: string | null;
      organization: string | null;
      city: string | null;
      state: string | null;
      venue: string | null;
      start_at: string | null;
      end_at: string | null;
      registration_deadline: string | null;
      official_url: string | null;
      registration_url: string | null;
      price: number | null;
      currency: string | null;
    } | null;
  };
  athlete: { status: string; category: string | null; weight_class: string | null; belt_name: string | null; registration_number: string | null } | null;
  hotels: Array<{ name: string; address: string | null; check_in: string | null; check_out: string | null; phone: string | null }>;
  transport: Array<{ kind: string | null; departure_at: string | null; return_at: string | null; driver: string | null; seats: number | null }>;
};

const LOCKED = new Set(["registered", "weigh_in", "competing", "finished"]);
const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }) : "");
const fmtDT = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

function StudentCompetitionDetail() {
  const { id } = useParams({ from: "/app/_student/competitions/$id" });
  const getFn = useServerFn(getStudentCompetition);
  const interestFn = useServerFn(setMyInterest);
  const qc = useQueryClient();

  const q = useQuery({ queryKey: ["student-comp", id], queryFn: () => getFn({ data: { id } }) as Promise<Detail> });
  const [category, setCategory] = useState("");
  const [weight, setWeight] = useState("");
  useEffect(() => {
    if (!q.data) return;
    setCategory(q.data.athlete?.category ?? "");
    setWeight(q.data.athlete?.weight_class ?? "");
  }, [q.data]);

  const mut = useMutation({
    mutationFn: (status: Status) =>
      interestFn({ data: { academy_competition_id: id, status, category: category.trim() || null, weight_class: weight.trim() || null } }),
    onSuccess: (_r, status) => {
      toast.success(status === "cancelled" ? "Participação cancelada" : status === "confirmed" ? "Participação confirmada" : "Interesse registrado");
      qc.invalidateQueries({ queryKey: ["student-comp", id] });
      qc.invalidateQueries({ queryKey: ["student-competitions"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const back = (
    <Link to="/app/competitions" className="inline-flex h-9 items-center gap-1.5 rounded-xl pr-3 text-[13px] font-semibold text-neutral-500">
      <ArrowLeft className="h-4 w-4" /> Competições
    </Link>
  );

  if (q.isLoading) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-4">
        {back}
        <ListSkeleton rows={3} height={110} />
      </div>
    );
  }
  const comp = q.data?.row.competition;
  if (q.isError || !q.data || !comp) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-4">
        {back}
        <EmptyState icon={Trophy} title="Competição não encontrada" description="Ela pode ter sido removida do calendário da academia." />
      </div>
    );
  }

  const { athlete, hotels, transport } = q.data;
  const locked = !!athlete && LOCKED.has(athlete.status);
  const deadlinePassed = !!comp.registration_deadline && comp.registration_deadline.slice(0, 10) < new Date().toISOString().slice(0, 10);
  const scope = scopeLabel(comp.scope);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      {back}

      <Card className="overflow-hidden">
        <div className="p-5 text-white" style={{ background: "linear-gradient(135deg, #111 0%, #262626 100%)" }}>
          <div className="flex flex-wrap items-center gap-1.5">
            {scope !== "—" && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">{scope}</span>}
            {comp.modality && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">{comp.modality}</span>}
          </div>
          <h1 className="mt-2 text-[20px] font-extrabold leading-tight">{comp.name}</h1>
          {comp.organization && <p className="mt-0.5 text-[12.5px] text-white/60">{comp.organization}</p>}
        </div>
        <div className="divide-y divide-neutral-100">
          {comp.start_at && (
            <InfoRow icon={CalendarDays} label="Data">
              {fmt(comp.start_at)}
              {comp.end_at && comp.end_at.slice(0, 10) !== comp.start_at.slice(0, 10) && ` a ${fmt(comp.end_at)}`}
            </InfoRow>
          )}
          {(comp.venue || comp.city || comp.state) && (
            <InfoRow icon={MapPin} label="Local">
              {[comp.venue, [comp.city, comp.state].filter(Boolean).join("/")].filter(Boolean).join(" · ")}
            </InfoRow>
          )}
          {comp.registration_deadline && (
            <InfoRow icon={Hourglass} label="Inscrições até">
              <span className={deadlinePassed ? "text-red-600" : ""}>{fmt(comp.registration_deadline)}{deadlinePassed && " (encerrado)"}</span>
            </InfoRow>
          )}
          {typeof comp.price === "number" && (
            <InfoRow icon={Ticket} label="Taxa">
              {!comp.currency || comp.currency === "BRL" ? brl(comp.price) : `${comp.currency} ${comp.price}`}
            </InfoRow>
          )}
          {q.data.row.professor_name && (
            <InfoRow icon={UserRound} label="Professor responsável">
              {q.data.row.professor_name}
            </InfoRow>
          )}
        </div>
        {(comp.official_url || comp.registration_url) && (
          <div className="flex gap-2 border-t border-neutral-100 p-4">
            {comp.registration_url && (
              <a href={comp.registration_url} target="_blank" rel="noreferrer" className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl text-[13.5px] font-bold text-white" style={{ background: "var(--sa-button, var(--sa-primary, #dc2626))" }}>
                Inscrição no evento <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {comp.official_url && (
              <a href={comp.official_url} target="_blank" rel="noreferrer" className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-neutral-100 text-[13.5px] font-semibold text-neutral-800">
                Site oficial <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}
      </Card>

      <section>
        <SectionTitle action={athlete ? <Pill tone={athlete.status === "cancelled" ? "danger" : "brand"}>{enumLabel(COMPETITION_ATHLETE_STATUS_LABEL, athlete.status)}</Pill> : undefined}>
          Minha participação
        </SectionTitle>
        <Card className="space-y-4 p-4">
          {locked ? (
            <div className="space-y-1 text-[13px] text-neutral-600">
              <p>Sua inscrição está com a academia. Para mudar algo, fale com o professor.</p>
              {athlete?.category && <p><span className="text-neutral-400">Categoria:</span> {athlete.category}</p>}
              {athlete?.weight_class && <p><span className="text-neutral-400">Peso:</span> {athlete.weight_class}</p>}
              {athlete?.registration_number && <p><span className="text-neutral-400">Nº de inscrição:</span> {athlete.registration_number}</p>}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <Field label="Categoria" placeholder="Ex.: Adulto faixa roxa" value={category} onChange={setCategory} />
                <Field label="Peso" placeholder="Ex.: Meio-pesado" value={weight} onChange={setWeight} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={mut.isPending} onClick={() => mut.mutate("interested")} className="h-11 rounded-2xl bg-neutral-100 text-[13px] font-semibold text-neutral-800 disabled:opacity-60">
                  Tenho interesse
                </button>
                <button type="button" disabled={mut.isPending} onClick={() => mut.mutate("confirmed")} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl text-[13px] font-bold text-white disabled:opacity-60" style={{ background: "var(--sa-button, var(--sa-primary, #dc2626))" }}>
                  {mut.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Vou competir
                </button>
              </div>
              {athlete && athlete.status !== "cancelled" && (
                <button type="button" disabled={mut.isPending} onClick={() => mut.mutate("cancelled")} className="w-full text-center text-[12.5px] font-semibold text-neutral-400">
                  Desistir desta competição
                </button>
              )}
            </>
          )}
        </Card>
      </section>

      {hotels.length > 0 && (
        <section>
          <SectionTitle>
            <Building2 className="h-3.5 w-3.5" /> Hospedagem
          </SectionTitle>
          <Card className="divide-y divide-neutral-100">
            {hotels.map((h, i) => (
              <div key={i} className="p-4">
                <div className="text-[14px] font-bold text-neutral-900">{h.name}</div>
                {h.address && <div className="mt-0.5 text-[12.5px] text-neutral-500">{h.address}</div>}
                {(h.check_in || h.check_out) && (
                  <div className="mt-1 text-[12px] text-neutral-500">
                    {h.check_in && `Entrada ${fmt(h.check_in)}`}
                    {h.check_in && h.check_out && " · "}
                    {h.check_out && `Saída ${fmt(h.check_out)}`}
                  </div>
                )}
                {h.phone && (
                  <a href={`tel:${h.phone}`} className="mt-1 inline-block text-[12.5px] font-semibold" style={{ color: brand }}>
                    {h.phone}
                  </a>
                )}
              </div>
            ))}
          </Card>
        </section>
      )}

      {transport.length > 0 && (
        <section>
          <SectionTitle>
            <Bus className="h-3.5 w-3.5" /> Transporte
          </SectionTitle>
          <Card className="divide-y divide-neutral-100">
            {transport.map((t, i) => (
              <div key={i} className="p-4">
                <div className="text-[14px] font-bold capitalize text-neutral-900">
                  {t.kind ?? "Transporte"}
                  {t.driver && <span className="font-normal text-neutral-500"> · {t.driver}</span>}
                </div>
                {t.departure_at && <div className="mt-0.5 text-[12.5px] text-neutral-500">Saída {fmtDT(t.departure_at)}</div>}
                {t.return_at && <div className="text-[12.5px] text-neutral-500">Retorno {fmtDT(t.return_at)}</div>}
                {typeof t.seats === "number" && <div className="text-[12px] text-neutral-400">{t.seats} lugares</div>}
              </div>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}

function InfoRow({ icon: Icon, label, children }: { icon: typeof MapPin; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">{label}</div>
        <div className="text-[13.5px] text-neutral-800">{children}</div>
      </div>
    </div>
  );
}

function Field({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11.5px] font-semibold text-neutral-500">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={120}
        className="h-11 w-full rounded-xl border border-neutral-200 bg-white px-3 text-[14px] outline-none focus:border-neutral-400"
      />
    </label>
  );
}
