import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type ReactNode } from "react";
import { AlertTriangle, CalendarDays, ChevronRight, Loader2, Mail, MessageCircle, Phone, Search, Users } from "lucide-react";

import { getStaffStudent, listStaffStudents } from "@/lib/dojo/staff-data.functions";
import { useStaffLevel } from "@/components/dojo/staff/staff-context";
import {
  BeltDot,
  StaffEmpty,
  StaffError,
  StaffLoading,
  StaffNoAccess,
  StaffPageHeader,
  StudentAvatar,
  StudentStatusBadge,
} from "@/components/dojo/staff/StaffShell";
import { ScrollList } from "@/components/dojo/ScrollPanel";
import { BeltAuto } from "@/components/dojo/BeltSpecVisual";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { subnavButtonClass } from "@/components/dojo/DojoPageHero";
import { formatBeltFull } from "@/lib/dojo/degree-label";
import { modalityLabel } from "@/lib/dojo/modalities";
import { formatBR, formatBRDateTime, todayISO } from "@/lib/dates";

export const Route = createFileRoute("/dojo/staff/_portal/students")({
  head: () => ({
    meta: [
      { title: "Alunos — Portal da Equipe" },
      { name: "description", content: "Consulta dos alunos do dojo pela equipe autorizada." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffStudents,
});

const STATUS_FILTERS = [
  { value: "active", label: "Ativos" },
  { value: "frozen", label: "Congelados" },
  { value: "inactive", label: "Inativos" },
  { value: "all", label: "Todos" },
] as const;

function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function waLink(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits.length <= 11 ? `55${digits}` : digits}`;
}

function age(birth: string | null) {
  if (!birth) return null;
  const t = todayISO();
  const [y, m, d] = birth.slice(0, 10).split("-").map(Number);
  const [ty, tm, td] = t.split("-").map(Number);
  let a = ty - y;
  if (tm < m || (tm === m && td < d)) a--;
  return a >= 0 && a < 120 ? a : null;
}

function StaffStudents() {
  const level = useStaffLevel("students");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]["value"]>("active");
  const [openId, setOpenId] = useState<string | null>(null);
  const dq = useDebounced(q);
  const listFn = useServerFn(listStaffStudents);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["staff-students", dq, status],
    queryFn: () => listFn({ data: { q: dq, status } }),
    enabled: level !== "none",
    placeholderData: keepPreviousData,
  });

  if (level === "none") return <StaffNoAccess label="Alunos" />;

  const rows = data?.rows ?? [];

  return (
    <div className="space-y-4">
      <StaffPageHeader moduleKey="students" title="Alunos" subtitle="Consulte a ficha dos alunos do dojo." readOnly />

      <Card className="overflow-clip border-[color:var(--dojo-border)]">
        <div className="space-y-3 border-b border-[color:var(--dojo-border)] p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar aluno pelo nome" className="pl-8" aria-label="Buscar aluno" />
            {isFetching && !isLoading && <Loader2 className="absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Situação">
            {STATUS_FILTERS.map((f) => (
              <button key={f.value} type="button" className={subnavButtonClass(status === f.value)} aria-pressed={status === f.value} onClick={() => setStatus(f.value)}>
                {f.label}
              </button>
            ))}
            {data && (
              <span className="ml-auto text-xs text-neutral-500">
                {rows.length < data.total ? `Mostrando ${rows.length} de ${data.total} — refine a busca` : `${data.total} aluno(s)`}
              </span>
            )}
          </div>
        </div>

        <div className="p-3">
          {isLoading ? (
            <StaffLoading />
          ) : error ? (
            <StaffError error={error} onRetry={() => refetch()} />
          ) : rows.length === 0 ? (
            <StaffEmpty icon={Users} message={dq ? `Nenhum aluno encontrado com “${dq}”.` : "Nenhum aluno nesta situação."} />
          ) : (
            <ScrollList aria-label="Lista de alunos">
              <ul className="divide-y divide-[color:var(--dojo-border)]">
                {rows.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(s.id)}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-neutral-50 focus-visible:bg-neutral-50 focus-visible:outline-none"
                    >
                      <StudentAvatar name={s.full_name} photo={s.photo_url} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-neutral-950">{s.full_name}</div>
                        <div className="flex items-center gap-1.5 truncate text-[11px] text-neutral-500">
                          <BeltDot color={s.belt?.color_hex} />
                          {s.belt ? formatBeltFull(s.belt.name, s.belt.modality, s.current_degree) : "Sem faixa"}
                        </div>
                      </div>
                      <StudentStatusBadge status={s.status} />
                      <ChevronRight className="h-4 w-4 shrink-0 text-neutral-300" />
                    </button>
                  </li>
                ))}
              </ul>
            </ScrollList>
          )}
        </div>
      </Card>

      <StudentSheet id={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

function StudentSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const getFn = useServerFn(getStaffStudent);
  const { data, isLoading, error } = useQuery({
    queryKey: ["staff-student", id],
    queryFn: () => getFn({ data: { id: id! } }),
    enabled: !!id,
  });
  const years = age(data?.birth_date ?? null);
  const minor = years !== null && years < 18;

  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="dojo-theme w-full overflow-y-auto sm:max-w-md">
        {isLoading || !data ? (
          <div className="pt-10">{error ? <StaffError error={error} /> : <StaffLoading label="Abrindo a ficha…" />}</div>
        ) : (
          <div className="space-y-5">
            <SheetHeader className="text-left">
              <div className="flex items-center gap-3">
                <StudentAvatar name={data.full_name} photo={data.photo_url} className="h-14 w-14 text-sm" />
                <div className="min-w-0">
                  <SheetTitle className="truncate text-lg">{data.full_name}</SheetTitle>
                  <SheetDescription className="flex flex-wrap items-center gap-1.5">
                    <StudentStatusBadge status={data.status} />
                    {years !== null && <span>{years} anos</span>}
                    <span>· aluno desde {formatBR(data.created_at)}</span>
                  </SheetDescription>
                </div>
              </div>
            </SheetHeader>

            <Section title="Faixa atual">
              {data.belt ? (
                <div className="space-y-2">
                  <div className="overflow-hidden">
                    <BeltAuto belt={data.belt as any} degree={data.current_degree ?? 0} />
                  </div>
                  <div className="text-sm font-semibold text-neutral-900">{formatBeltFull(data.belt.name, data.belt.modality, data.current_degree)}</div>
                  {data.belt.modality && <div className="text-xs text-neutral-500">{modalityLabel(data.belt.modality)}</div>}
                </div>
              ) : (
                <p className="text-sm text-neutral-500">Nenhuma graduação registrada.</p>
              )}
            </Section>

            <Section title="Turmas">
              {data.classes.length === 0 ? (
                <p className="text-sm text-neutral-500">Não está em nenhuma turma.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {data.classes.map((c) => (
                    <span key={c.id} className="rounded-full border border-[color:var(--dojo-border)] bg-white px-2.5 py-1 text-xs font-medium text-neutral-700">
                      {c.name}
                    </span>
                  ))}
                </div>
              )}
            </Section>

            <Section title="Contato">
              <div className="space-y-1.5 text-sm">
                {data.phone ? (
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-neutral-400" />
                    <a href={`tel:${data.phone}`} className="font-medium text-neutral-900 hover:underline">
                      {data.phone}
                    </a>
                    <a href={waLink(data.phone)} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50">
                      <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                    </a>
                  </div>
                ) : (
                  <div className="text-neutral-500">Sem telefone cadastrado.</div>
                )}
                {data.email && (
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 text-neutral-400" />
                    <a href={`mailto:${data.email}`} className="truncate text-neutral-700 hover:underline">
                      {data.email}
                    </a>
                  </div>
                )}
              </div>
            </Section>

            {(data.emergency_contact_name || data.emergency_contact_phone || (minor && (data.guardian_name || data.guardian_phone)) || !data.has_medical_clearance) && (
              <Section title="Em caso de emergência">
                <div className="space-y-2 text-sm">
                  {(data.emergency_contact_name || data.emergency_contact_phone) && (
                    <ContactLine
                      label={`Contato${data.emergency_contact_relationship ? ` (${data.emergency_contact_relationship})` : ""}`}
                      name={data.emergency_contact_name}
                      phone={data.emergency_contact_phone}
                    />
                  )}
                  {minor && (data.guardian_name || data.guardian_phone) && (
                    <ContactLine label="Responsável" name={data.guardian_name} phone={data.guardian_phone} />
                  )}
                  {!data.has_medical_clearance && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      Atestado médico não registrado na ficha.
                    </div>
                  )}
                </div>
              </Section>
            )}

            {data.attendance && (
              <Section title="Presenças" aside={<span className="text-xs text-neutral-500"><b className="text-neutral-900">{data.attendance.total30}</b> nos últimos 30 dias</span>}>
                {data.attendance.last.length === 0 ? (
                  <p className="text-sm text-neutral-500">Nenhuma presença registrada.</p>
                ) : (
                  <ul className="divide-y divide-[color:var(--dojo-border)] rounded-lg border border-[color:var(--dojo-border)]">
                    {data.attendance.last.map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                        <span className="flex items-center gap-1.5 text-neutral-700">
                          <CalendarDays className="h-3.5 w-3.5 text-neutral-400" /> {a.class_name ?? "Sem turma"}
                        </span>
                        <span className="font-mono text-neutral-500">{formatBRDateTime(a.checked_in_at)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            )}

            {data.graduations && (
              <Section title="Graduações">
                {data.graduations.length === 0 ? (
                  <p className="text-sm text-neutral-500">Nenhuma graduação registrada.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {data.graduations.map((g) => (
                      <li key={g.id} className="flex items-center gap-2 text-xs">
                        <BeltDot color={g.belt?.color_hex} />
                        <span className="flex-1 truncate font-medium text-neutral-800">
                          {g.belt ? formatBeltFull(g.belt.name, g.belt.modality, g.degree) : "Faixa removida"}
                        </span>
                        {g.scheduled && <span className="rounded-full bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">Agendada</span>}
                        <span className="text-neutral-500">{formatBR(g.graduation_date)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-500">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function ContactLine({ label, name, phone }: { label: string; name: string | null; phone: string | null }) {
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <div className="text-[11px] text-neutral-500">{label}</div>
        <div className="truncate font-medium text-neutral-900">{name ?? "—"}</div>
      </div>
      {phone && (
        <a href={`tel:${phone}`} className="inline-flex items-center gap-1 rounded-md border border-[color:var(--dojo-border)] px-2 py-1 text-xs font-semibold text-neutral-700 hover:bg-neutral-50">
          <Phone className="h-3.5 w-3.5" /> {phone}
        </a>
      )}
    </div>
  );
}
