import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, ChevronLeft, ChevronRight, Loader2, QrCode, Search, Undo2, UserCheck } from "lucide-react";

import {
  listStaffAttendance,
  listStaffClassOptions,
  lookupStaffStudents,
  staffRegisterCheckin,
  staffRemoveCheckin,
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
  StudentStatusBadge,
} from "@/components/dojo/staff/StaffShell";
import { ScrollList } from "@/components/dojo/ScrollPanel";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { addDaysISO, formatBR, formatBRDateTime, todayISO } from "@/lib/dates";
import { formatBeltFull } from "@/lib/dojo/degree-label";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dojo/staff/_portal/checkin")({
  head: () => ({
    meta: [
      { title: "Frequência — Portal da Equipe" },
      { name: "description", content: "Registro e consulta de presenças pela equipe do dojo." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffCheckin,
});

const METHOD_LABEL: Record<string, string> = {
  manual: "Manual",
  app: "App do aluno",
  qr: "QR Code",
  pin: "PIN",
  self: "App do aluno",
  kiosk: "Totem",
  face: "Reconhecimento facial",
  gympass: "Gympass",
  totalpass: "TotalPass",
};

function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function StaffCheckin() {
  const level = useStaffLevel("checkin");
  const qc = useQueryClient();
  const today = todayISO();
  const [day, setDay] = useState(today);
  const [classFilter, setClassFilter] = useState("all");
  const [listQ, setListQ] = useState("");
  const [q, setQ] = useState("");
  const [classId, setClassId] = useState<string>("none");
  const [undo, setUndo] = useState<{ id: string; name: string } | null>(null);
  const dq = useDebounced(q);
  const isToday = day === today;
  const canWrite = level === "write";

  const attendanceFn = useServerFn(listStaffAttendance);
  const lookupFn = useServerFn(lookupStaffStudents);
  const classesFn = useServerFn(listStaffClassOptions);
  const checkinFn = useServerFn(staffRegisterCheckin);
  const removeFn = useServerFn(staffRemoveCheckin);

  const attendance = useQuery({
    queryKey: ["staff-attendance", day],
    queryFn: () => attendanceFn({ data: { date: day } }),
    enabled: level !== "none",
    refetchInterval: isToday ? 30_000 : false,
  });
  const students = useQuery({
    queryKey: ["staff-lookup", "checkin", dq],
    queryFn: () => lookupFn({ data: { q: dq, purpose: "checkin" } }),
    enabled: canWrite && dq.trim().length >= 2,
  });
  const classes = useQuery({
    queryKey: ["staff-class-options"],
    queryFn: () => classesFn(),
    enabled: level !== "none",
  });

  // Pré-seleciona a turma do professor quando houver só uma.
  useEffect(() => {
    const mine = (classes.data ?? []).filter((c) => c.mine);
    if (classId === "none" && mine.length === 1) setClassId(mine[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classes.data]);

  const presentToday = useMemo(() => {
    const set = new Set<string>();
    if (!isToday) return set;
    for (const a of attendance.data ?? []) {
      if (!a.student_id) continue;
      if (classId === "none" || a.class_id === classId) set.add(a.student_id);
    }
    return set;
  }, [attendance.data, classId, isToday]);

  const register = useMutation({
    mutationFn: (studentId: string) =>
      checkinFn({ data: { student_id: studentId, class_id: classId === "none" ? null : classId } }),
    onSuccess: (_r, studentId) => {
      const name = students.data?.find((s) => s.id === studentId)?.full_name;
      toast.success(name ? `Presença de ${name.split(" ")[0]} registrada` : "Presença registrada");
      qc.invalidateQueries({ queryKey: ["staff-attendance", today] });
      qc.invalidateQueries({ queryKey: ["staff-dashboard"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => removeFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Presença desfeita");
      setUndo(null);
      qc.invalidateQueries({ queryKey: ["staff-attendance", today] });
      qc.invalidateQueries({ queryKey: ["staff-dashboard"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = useMemo(() => {
    const s = listQ.trim().toLowerCase();
    return (attendance.data ?? []).filter(
      (a) =>
        (classFilter === "all" || (classFilter === "none" ? !a.class_id : a.class_id === classFilter)) &&
        (!s || a.student_name.toLowerCase().includes(s)),
    );
  }, [attendance.data, classFilter, listQ]);

  const uniqueStudents = useMemo(() => new Set((attendance.data ?? []).map((a) => a.student_id).filter(Boolean)).size, [attendance.data]);

  if (level === "none") return <StaffNoAccess label="Frequência" />;

  return (
    <div className="space-y-4">
      <StaffPageHeader
        moduleKey="checkin"
        title="Frequência"
        subtitle={canWrite ? "Registre a presença dos alunos e acompanhe quem treinou." : "Acompanhe as presenças registradas no dojo."}
        readOnly={!canWrite}
      />

      {canWrite && (
        <Card className="space-y-3 border-[color:var(--dojo-border)] p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-neutral-950">
            <UserCheck className="h-4 w-4 text-red-600" /> Registrar presença de hoje
          </div>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,240px)_1fr]">
            <div className="space-y-1">
              <Label className="text-xs text-neutral-600">Turma</Label>
              <Select value={classId} onValueChange={setClassId}>
                <SelectTrigger aria-label="Turma do check-in">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem turma específica</SelectItem>
                  {(classes.data ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                      {c.mine ? " · sua turma" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="staff-checkin-q" className="text-xs text-neutral-600">
                Aluno
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="staff-checkin-q"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Digite ao menos 2 letras do nome"
                  className="pl-8"
                  autoComplete="off"
                />
              </div>
            </div>
          </div>

          {dq.trim().length >= 2 && (
            <ScrollList size="compact" aria-label="Alunos encontrados">
              {students.isLoading ? (
                <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Buscando…
                </div>
              ) : (students.data ?? []).length === 0 ? (
                <div className="p-4 text-sm text-muted-foreground">Nenhum aluno encontrado com “{dq}”.</div>
              ) : (
                <ul className="divide-y divide-[color:var(--dojo-border)]">
                  {(students.data ?? []).map((s) => {
                    const present = presentToday.has(s.id);
                    const pending = register.isPending && register.variables === s.id;
                    return (
                      <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
                        <StudentAvatar name={s.full_name} photo={s.photo_url} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-neutral-950">{s.full_name}</div>
                          <div className="flex items-center gap-1.5 truncate text-[11px] text-neutral-500">
                            <BeltDot color={s.belt?.color_hex} />
                            {s.belt ? formatBeltFull(s.belt.name, s.belt.modality, s.current_degree) : "Sem faixa"}
                          </div>
                        </div>
                        {s.status !== "active" && <StudentStatusBadge status={s.status} />}
                        {present ? (
                          <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                            <Check className="h-3.5 w-3.5" /> Presente
                          </span>
                        ) : (
                          <Button size="sm" onClick={() => register.mutate(s.id)} disabled={register.isPending} className="shrink-0">
                            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="mr-1 h-4 w-4" />}
                            {pending ? "" : "Check-in"}
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </ScrollList>
          )}
          <p className="text-[11px] text-neutral-500">
            As regras da academia valem aqui também: limite diário de check-ins, situação do aluno e janela de horário da aula.
          </p>
        </Card>
      )}

      <Card className="overflow-clip border-[color:var(--dojo-border)]">
        <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--dojo-border)] p-3">
          <div className="flex items-center rounded-lg border border-[color:var(--dojo-border)] bg-white">
            <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setDay(addDaysISO(day, -1))} aria-label="Dia anterior">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Input
              type="date"
              value={day}
              max={today}
              onChange={(e) => e.target.value && setDay(e.target.value > today ? today : e.target.value)}
              className="h-9 w-[150px] border-0 px-1 text-center text-sm shadow-none focus-visible:ring-0"
              aria-label="Data"
            />
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={() => setDay(addDaysISO(day, 1))}
              disabled={isToday}
              aria-label="Próximo dia"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          {!isToday && (
            <Button variant="outline" size="sm" className="h-9" onClick={() => setDay(today)}>
              Hoje
            </Button>
          )}
          <Select value={classFilter} onValueChange={setClassFilter}>
            <SelectTrigger className="h-9 w-[190px]" aria-label="Filtrar por turma">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as turmas</SelectItem>
              <SelectItem value="none">Sem turma</SelectItem>
              {(classes.data ?? []).map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="relative min-w-[160px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={listQ} onChange={(e) => setListQ(e.target.value)} placeholder="Filtrar por nome" className="h-9 pl-8" aria-label="Filtrar presenças por nome" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-xs text-neutral-600">
          <span>
            <b className="text-neutral-950">{attendance.data?.length ?? 0}</b> {(attendance.data?.length ?? 0) === 1 ? "presença" : "presenças"}{" "}
            {isToday ? "hoje" : `em ${formatBR(day)}`}
          </span>
          <span>
            <b className="text-neutral-950">{uniqueStudents}</b> alunos diferentes
          </span>
          {rows.length !== (attendance.data?.length ?? 0) && <span>{rows.length} no filtro</span>}
        </div>

        <div className="px-3 pb-3">
          {attendance.isLoading ? (
            <StaffLoading />
          ) : attendance.error ? (
            <StaffError error={attendance.error} onRetry={() => attendance.refetch()} />
          ) : rows.length === 0 ? (
            <StaffEmpty
              icon={QrCode}
              message={(attendance.data?.length ?? 0) === 0 ? `Nenhuma presença registrada ${isToday ? "hoje" : `em ${formatBR(day)}`}.` : "Nenhuma presença neste filtro."}
            />
          ) : (
            <ScrollList aria-label="Presenças do dia">
              <ul className="divide-y divide-[color:var(--dojo-border)]">
                {rows.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
                    <StudentAvatar name={a.student_name} photo={a.photo_url} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-neutral-950">{a.student_name}</div>
                      <div className="truncate text-[11px] text-neutral-500">
                        {a.class_name ?? "Sem turma"} · {METHOD_LABEL[a.method ?? ""] ?? a.method ?? "Manual"}
                        {a.by_me ? " · por você" : a.source === "staff_portal" ? " · pela equipe" : ""}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-neutral-700">{formatBRDateTime(a.checked_in_at).slice(-5)}</span>
                    {canWrite && isToday && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className={cn("h-8 w-8 shrink-0 text-neutral-400 hover:bg-red-50 hover:text-red-600")}
                        onClick={() => setUndo({ id: a.id, name: a.student_name })}
                        aria-label={`Desfazer presença de ${a.student_name}`}
                        title="Desfazer presença"
                      >
                        <Undo2 className="h-4 w-4" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </ScrollList>
          )}
        </div>
      </Card>

      <AlertDialog open={!!undo} onOpenChange={(o) => !o && setUndo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desfazer esta presença?</AlertDialogTitle>
            <AlertDialogDescription>
              A presença de <b>{undo?.name}</b> de hoje será apagada e deixa de contar na frequência e nos critérios de graduação.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Manter</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (undo) remove.mutate(undo.id);
              }}
              disabled={remove.isPending}
              className="bg-red-600 hover:bg-red-700"
            >
              {remove.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Desfazer presença
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
