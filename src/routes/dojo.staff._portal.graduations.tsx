import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Award, Loader2, Search, X } from "lucide-react";

import {
  listStaffBelts,
  listStaffGraduations,
  lookupStaffStudents,
  staffRegisterGraduation,
  type StaffStudent,
} from "@/lib/dojo/staff-data.functions";
import { useStaffLevel } from "@/components/dojo/staff/staff-context";
import {
  BeltDot,
  StaffEmpty,
  StaffError,
  StaffLoading,
  StaffNoAccess,
  StaffPageHeader,
  StudentAvatar,
} from "@/components/dojo/staff/StaffShell";
import { ScrollList } from "@/components/dojo/ScrollPanel";
import { BeltAuto } from "@/components/dojo/BeltSpecVisual";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatBeltFull, formatBeltName, formatDegree } from "@/lib/dojo/degree-label";
import { modalityLabel, normalizeModality, sameModality } from "@/lib/dojo/modalities";
import { formatBR, todayISO } from "@/lib/dates";

export const Route = createFileRoute("/dojo/staff/_portal/graduations")({
  head: () => ({
    meta: [
      { title: "Graduações — Portal da Equipe" },
      { name: "description", content: "Histórico e registro de graduações pela equipe autorizada do dojo." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffGraduations,
});

function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function StaffGraduations() {
  const level = useStaffLevel("graduations");
  const canWrite = level === "write";
  const listFn = useServerFn(listStaffGraduations);
  const [q, setQ] = useState("");

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["staff-graduations"],
    queryFn: () => listFn(),
    enabled: level !== "none",
  });

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return data ?? [];
    return (data ?? []).filter((g) =>
      [g.student_name, g.belt?.name, g.evaluator].filter(Boolean).join(" ").toLowerCase().includes(s),
    );
  }, [data, q]);

  if (level === "none") return <StaffNoAccess label="Graduações" />;

  return (
    <div className="space-y-4">
      <StaffPageHeader
        moduleKey="graduations"
        title="Graduações"
        subtitle={canWrite ? "Registre faixas e graus e consulte o histórico do dojo." : "Histórico de faixas e graus do dojo."}
        readOnly={!canWrite}
      />

      {canWrite && <RegisterGraduation />}

      <Card className="overflow-clip border-[color:var(--dojo-border)]">
        <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--dojo-border)] p-3">
          <h2 className="mr-auto text-sm font-bold text-neutral-950">Histórico</h2>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Aluno, faixa ou avaliador" className="h-9 pl-8" aria-label="Filtrar histórico" />
          </div>
        </div>
        <div className="p-3">
          {isLoading ? (
            <StaffLoading />
          ) : error ? (
            <StaffError error={error} onRetry={() => refetch()} />
          ) : rows.length === 0 ? (
            <StaffEmpty icon={Award} message={q ? "Nenhuma graduação neste filtro." : "Nenhuma graduação registrada."} />
          ) : (
            <ScrollList aria-label="Histórico de graduações">
              <ul className="divide-y divide-[color:var(--dojo-border)]">
                {rows.map((g) => (
                  <li key={g.id} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-neutral-950">{g.student_name}</div>
                      <div className="flex items-center gap-1.5 truncate text-[11px] text-neutral-500">
                        <BeltDot color={g.belt?.color_hex} />
                        {g.belt ? formatBeltFull(g.belt.name, g.belt.modality, g.degree) : "Faixa removida"}
                        {g.evaluator ? ` · ${g.evaluator}` : ""}
                      </div>
                    </div>
                    {g.scheduled && <span className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">Agendada</span>}
                    <span className="shrink-0 text-xs font-medium text-neutral-600">{formatBR(g.graduation_date)}</span>
                  </li>
                ))}
              </ul>
            </ScrollList>
          )}
        </div>
      </Card>
    </div>
  );
}

function RegisterGraduation() {
  const qc = useQueryClient();
  const beltsFn = useServerFn(listStaffBelts);
  const lookupFn = useServerFn(lookupStaffStudents);
  const registerFn = useServerFn(staffRegisterGraduation);

  const [student, setStudent] = useState<StaffStudent | null>(null);
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [modality, setModality] = useState("");
  const [beltId, setBeltId] = useState("");
  const [degree, setDegree] = useState("0");
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState("");

  const belts = useQuery({ queryKey: ["staff-belts"], queryFn: () => beltsFn() });
  const found = useQuery({
    queryKey: ["staff-lookup", "graduations", dq],
    queryFn: () => lookupFn({ data: { q: dq, purpose: "graduations" } }),
    enabled: !student && dq.trim().length >= 2,
  });

  const modalities = useMemo(() => {
    const all = [...new Set((belts.data?.belts ?? []).map((b) => normalizeModality(b.modality)).filter(Boolean))];
    const used = new Set((belts.data?.modalities ?? []).map(normalizeModality));
    return all.sort((a, b) => Number(used.has(b)) - Number(used.has(a)) || modalityLabel(a).localeCompare(modalityLabel(b)));
  }, [belts.data]);
  const usedModalities = new Set((belts.data?.modalities ?? []).map(normalizeModality));

  const modalityBelts = useMemo(
    () => (belts.data?.belts ?? []).filter((b) => sameModality(b.modality, modality)).sort((a, b) => a.sort_order - b.sort_order),
    [belts.data, modality],
  );
  const belt = modalityBelts.find((b) => b.id === beltId) ?? null;
  const maxDeg = belt?.max_degrees ?? 0;

  const pick = (s: StaffStudent) => {
    setStudent(s);
    setQ("");
    if (s.belt?.modality) setModality(normalizeModality(s.belt.modality));
    if (s.belt) {
      setBeltId(s.belt.id);
      const next = (s.current_degree ?? 0) + 1;
      setDegree(String(next <= (s.belt.max_degrees ?? 0) ? next : s.current_degree ?? 0));
    }
  };

  const reset = () => {
    setStudent(null);
    setBeltId("");
    setDegree("0");
    setNotes("");
    setDate(todayISO());
  };

  const register = useMutation({
    mutationFn: () =>
      registerFn({
        data: { student_id: student!.id, belt_id: beltId, degree: Number(degree), graduation_date: date, notes: notes.trim() || undefined },
      }),
    onSuccess: (r) => {
      toast.success(r.scheduled ? `Graduação agendada para ${formatBR(date)}` : "Graduação registrada", {
        description: r.scheduled ? "A faixa do aluno muda no dia marcado." : "A faixa atual do aluno já foi atualizada.",
      });
      reset();
      qc.invalidateQueries({ queryKey: ["staff-graduations"] });
      qc.invalidateQueries({ queryKey: ["staff-dashboard"] });
      qc.invalidateQueries({ queryKey: ["staff-student"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const sameAsCurrent = !!student && student.belt?.id === beltId && Number(degree) === (student.current_degree ?? 0);
  const canSubmit = !!student && !!beltId && !!date && Number(degree) <= maxDeg && !sameAsCurrent && !register.isPending;

  return (
    <Card className="space-y-4 border-[color:var(--dojo-border)] p-4">
      <div className="flex items-center gap-2 text-sm font-bold text-neutral-950">
        <Award className="h-4 w-4 text-red-600" /> Registrar graduação
      </div>

      {/* 1. Aluno */}
      <div className="space-y-1.5">
        <Label className="text-xs text-neutral-600">1. Aluno</Label>
        {student ? (
          <div className="flex items-center gap-3 rounded-lg border border-[color:var(--dojo-border)] bg-neutral-50 p-2.5">
            <StudentAvatar name={student.full_name} photo={student.photo_url} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-neutral-950">{student.full_name}</div>
              <div className="flex items-center gap-1.5 truncate text-[11px] text-neutral-500">
                <BeltDot color={student.belt?.color_hex} />
                Atual: {student.belt ? formatBeltFull(student.belt.name, student.belt.modality, student.current_degree) : "sem faixa"}
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={reset} aria-label="Trocar aluno">
              <X className="h-4 w-4 sm:mr-1" /> <span className="hidden sm:inline">Trocar</span>
            </Button>
          </div>
        ) : (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Digite ao menos 2 letras do nome" className="pl-8" aria-label="Buscar aluno" autoComplete="off" />
            </div>
            {dq.trim().length >= 2 && (
              <ScrollList size="compact" aria-label="Alunos encontrados">
                {found.isLoading ? (
                  <div className="flex items-center gap-2 p-3 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Buscando…
                  </div>
                ) : (found.data ?? []).length === 0 ? (
                  <div className="p-3 text-sm text-muted-foreground">Nenhum aluno encontrado.</div>
                ) : (
                  <ul className="divide-y divide-[color:var(--dojo-border)]">
                    {(found.data ?? []).map((s) => (
                      <li key={s.id}>
                        <button type="button" onClick={() => pick(s)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-neutral-50 focus-visible:bg-neutral-50 focus-visible:outline-none">
                          <StudentAvatar name={s.full_name} photo={s.photo_url} />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium text-neutral-950">{s.full_name}</div>
                            <div className="flex items-center gap-1.5 truncate text-[11px] text-neutral-500">
                              <BeltDot color={s.belt?.color_hex} />
                              {s.belt ? formatBeltFull(s.belt.name, s.belt.modality, s.current_degree) : "Sem faixa"}
                            </div>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </ScrollList>
            )}
          </>
        )}
      </div>

      {student && (
        <>
          {/* 2. Nova faixa */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-600">2. Modalidade</Label>
              <Select
                value={modality}
                onValueChange={(v) => {
                  setModality(v);
                  setBeltId("");
                  setDegree("0");
                }}
              >
                <SelectTrigger aria-label="Modalidade">
                  <SelectValue placeholder="Escolha" />
                </SelectTrigger>
                <SelectContent>
                  {modalities.map((m) => (
                    <SelectItem key={m} value={m}>
                      {modalityLabel(m)}
                      {usedModalities.has(m) ? "" : " (catálogo)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-600">Faixa</Label>
              <Select
                value={beltId}
                onValueChange={(v) => {
                  setBeltId(v);
                  setDegree("0");
                }}
                disabled={!modality}
              >
                <SelectTrigger aria-label="Faixa">
                  <SelectValue placeholder={modality ? "Escolha" : "Escolha a modalidade"} />
                </SelectTrigger>
                <SelectContent>
                  {modalityBelts.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      <span className="flex items-center gap-2">
                        <BeltDot color={b.color_hex} /> {formatBeltName(b.name, b.modality)}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-600">Grau</Label>
              <Select value={degree} onValueChange={setDegree} disabled={!belt}>
                <SelectTrigger aria-label="Grau">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: maxDeg + 1 }, (_, d) => (
                    <SelectItem key={d} value={String(d)}>
                      {formatDegree(d, belt?.modality, belt?.name)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
            <div className="space-y-1.5">
              <Label htmlFor="grad-date" className="text-xs text-neutral-600">
                3. Data
              </Label>
              <Input id="grad-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="grad-notes" className="text-xs text-neutral-600">
                Observação (opcional)
              </Label>
              <Textarea id="grad-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={1} maxLength={500} className="min-h-9" />
            </div>
          </div>

          {belt && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[color:var(--dojo-border)] bg-neutral-50 p-3">
              <div className="w-full overflow-hidden sm:w-[230px] sm:shrink-0">
                <BeltAuto belt={belt as any} degree={Number(degree)} />
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <div className="font-semibold text-neutral-950">{formatBeltFull(belt.name, belt.modality, Number(degree))}</div>
                <div className="text-xs text-neutral-500">
                  {date > todayISO()
                    ? `Agendada: a faixa do aluno muda em ${formatBR(date)}.`
                    : "Vale a partir de hoje: a faixa atual do aluno é atualizada."}
                  {sameAsCurrent && " O aluno já está nesta faixa e grau."}
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={reset} disabled={register.isPending}>
              Cancelar
            </Button>
            <Button onClick={() => register.mutate()} disabled={!canSubmit}>
              {register.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Registrar graduação
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
