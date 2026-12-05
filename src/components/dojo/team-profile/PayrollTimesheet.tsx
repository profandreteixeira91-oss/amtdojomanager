/**
 * Folha de Pagamento › Ponto: espelho de ponto do mês por colaborador. A academia lança só as exceções (faltas,
 * atrasos, horas a mais, trabalho em domingo/feriado); dia útil sem marcação conta como jornada cumprida. O resumo vai
 * para as variáveis do holerite com um clique, e o espelho sai para impressão e assinatura.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, ArrowRightLeft, CalendarClock, Clock, Info, Loader2, Printer, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { applyTimesheetToPayslip, getTimesheet, saveAttendanceDay, saveWorkSchedule } from "@/lib/dojo/hr/timesheet.functions";
import {
  ATTENDANCE_STATUS, computeTimesheet, defaultSchedule, fmtMinutes, scheduleWeeklyMinutes, timesheetToInputs, weekdayShort,
  type DayRow, type WorkSchedule,
} from "@/lib/dojo/hr/timesheet-calc";
import { escapeHtml, openBrandedPrintDocument } from "@/lib/dojo/print-document";
import { useDojoBranding } from "@/hooks/useDojoBranding";
import { cn } from "@/lib/utils";
import { EmptyState, Field, MiniStat, Panel, SELECT_CLS } from "@/components/dojo/student-profile/ui";

const br = (d?: string | null) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—");
const monthLabel = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const KIND_LABEL: Record<string, string> = { rest: "Descanso/feriado", off: "Folga", vacation: "Férias", out: "Fora do contrato" };

export function PayrollTimesheet({ month, members }: { month: string; members: Array<{ member_id: string; full_name: string }> }) {
  const qc = useQueryClient();
  const sheetFn = useServerFn(getTimesheet);
  const applyFn = useServerFn(applyTimesheetToPayslip);
  const { data: branding } = useDojoBranding();
  const [memberId, setMemberId] = useState("");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (!memberId && members[0]) setMemberId(members[0].member_id);
  }, [members, memberId]);

  const q = useQuery({
    queryKey: ["team-timesheet", memberId, month],
    queryFn: () => sheetFn({ data: { member_id: memberId, month } }),
    enabled: !!memberId,
  });
  const t: any = q.data;
  const result = useMemo(() => {
    if (!t) return null;
    return computeTimesheet({
      month, schedule: t.schedule as WorkSchedule, entries: t.entries, vacationDays: new Set(t.vacation_days),
      admission: t.member.admission_date, termination: t.member.termination_date,
    });
  }, [t, month]);
  const closed = t?.payslip?.status === "closed";
  const refresh = () => qc.invalidateQueries({ queryKey: ["team-timesheet", memberId, month] });

  const apply = async () => {
    setApplying(true);
    try {
      await applyFn({ data: { member_id: memberId, month } });
      toast.success("Ponto levado para o holerite", { description: "Faltas, atrasos, horas extras e noturnas atualizadas nas variáveis do mês." });
      qc.invalidateQueries({ queryKey: ["payroll-month"] });
      refresh();
    } catch (e: any) { toast.error(e?.message); }
    finally { setApplying(false); }
  };

  const printMirror = () => {
    if (!t || !result) return;
    const s = result.summary;
    const rows = result.days.map((d) => {
      const e = d.entry;
      const status = d.kind !== "work" && !e ? KIND_LABEL[d.kind] ?? "" : d.absence ? "Falta" : e ? ATTENDANCE_STATUS.find((x) => x.key === e.status)?.label ?? "" : "";
      const bal = d.extra50 || d.extra100 ? `+${fmtMinutes(d.extra50 + d.extra100)}` : d.late ? `−${fmtMinutes(d.late)}` : "";
      return `<tr><td>${br(d.date).slice(0, 5)} ${weekdayShort(d.weekday)}</td><td>${e?.entry_1 ?? ""}</td><td>${e?.exit_1 ?? ""}</td><td>${e?.entry_2 ?? ""}</td><td>${e?.exit_2 ?? ""}</td><td>${d.worked && d.kind !== "vacation" ? fmtMinutes(d.worked) : ""}</td><td>${bal}</td><td>${escapeHtml(status)}${e?.justification ? ` · ${escapeHtml(e.justification)}` : ""}${d.assumed ? "Jornada normal" : ""}</td></tr>`;
    }).join("");
    openBrandedPrintDocument({
      branding,
      title: `Espelho de ponto — ${t.member.full_name}`,
      subtitle: `Espelho de ponto · ${monthLabel(month)}`,
      bodyHtml: `
        <style>
          table.ts { width: 100%; border-collapse: collapse; font-size: 10.5px; }
          table.ts th, table.ts td { border: 1px solid #333; padding: 2px 5px; }
          table.ts th { background: #f2f2f2; text-transform: uppercase; font-size: 9px; }
          .sum { display: flex; flex-wrap: wrap; gap: 6px 18px; margin: 10px 0; font-size: 11px; }
          .sign { display: flex; gap: 24px; margin-top: 36px; }
          .sign div { flex: 1; border-top: 1px solid #111; padding-top: 4px; font-size: 10px; text-align: center; }
        </style>
        <p><b>${escapeHtml(t.member.full_name)}</b> · Jornada semanal ${String(Math.round(scheduleWeeklyMinutes(t.schedule) / 6) / 10).replace(".", ",")} h</p>
        <table class="ts"><thead><tr><th>Dia</th><th>Entrada</th><th>Saída</th><th>Entrada</th><th>Saída</th><th>Trabalhado</th><th>Saldo</th><th>Observação</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="sum">
          <span>Previsto: <b>${fmtMinutes(s.expected)}</b></span><span>Trabalhado: <b>${fmtMinutes(s.worked)}</b></span>
          <span>Extras 50%: <b>${fmtMinutes(s.extra50)}</b></span><span>Extras 100%: <b>${fmtMinutes(s.extra100)}</b></span>
          <span>Noturnas: <b>${fmtMinutes(s.night)}</b></span><span>Atrasos: <b>${fmtMinutes(s.late)}</b></span>
          <span>Faltas: <b>${s.absences}</b></span><span>DSR perdidos: <b>${s.dsrLost}</b></span>
        </div>
        <p style="font-size:10px">Registro por exceção (art. 74, §4º, da CLT): dias úteis sem marcação seguem a jornada contratual.</p>
        <div class="sign"><div>Empregador</div><div>${escapeHtml(t.member.full_name)}<br/>Assinatura do colaborador</div></div>`,
      marginMm: 10,
      showPageNumbers: false,
    });
  };

  if (members.length === 0) {
    return <Panel title="Ponto" icon={Clock}><EmptyState icon={Clock} title="Nenhum colaborador ativo no mês" /></Panel>;
  }

  return (
    <Panel
      title={`Ponto de ${monthLabel(month)}`}
      icon={Clock}
      description="Lance só as exceções: dia útil sem marcação conta como jornada cumprida. Depois leve o resumo para o holerite."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <select className={cn(SELECT_CLS, "h-9 w-[220px]")} value={memberId} onChange={(e) => setMemberId(e.target.value)} aria-label="Colaborador">
            {members.map((m) => <option key={m.member_id} value={m.member_id}>{m.full_name}</option>)}
          </select>
          <Button variant="outline" size="sm" onClick={() => setScheduleOpen(true)} disabled={!t}><Settings2 className="mr-1 h-4 w-4" /> Jornada</Button>
          <Button variant="outline" size="sm" onClick={printMirror} disabled={!result}><Printer className="mr-1 h-4 w-4" /> Espelho</Button>
          <Button size="sm" onClick={() => void apply()} disabled={!result || closed || applying}>
            {applying ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <ArrowRightLeft className="mr-1 h-4 w-4" />} Levar para o holerite
          </Button>
        </div>
      }
      bodyClassName="px-0 sm:px-0"
    >
      {q.isLoading || !result ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-neutral-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 px-4 sm:grid-cols-4 sm:px-5 lg:grid-cols-8">
            <MiniStat label="Previsto" value={fmtMinutes(result.summary.expected)} />
            <MiniStat label="Trabalhado" value={fmtMinutes(result.summary.worked)} />
            <MiniStat label="Extras 50%" value={fmtMinutes(result.summary.extra50)} tone={result.summary.extra50 ? "warn" : undefined} />
            <MiniStat label="Extras 100%" value={fmtMinutes(result.summary.extra100)} tone={result.summary.extra100 ? "warn" : undefined} />
            <MiniStat label="Noturnas" value={fmtMinutes(result.summary.night)} />
            <MiniStat label="Atrasos" value={fmtMinutes(result.summary.late)} tone={result.summary.late ? "danger" : undefined} />
            <MiniStat label="Faltas" value={result.summary.absences} tone={result.summary.absences ? "danger" : undefined} />
            <MiniStat label="DSR perdidos" value={result.summary.dsrLost} tone={result.summary.dsrLost ? "danger" : undefined} />
          </div>
          {closed && (
            <p className="mx-4 mt-3 flex items-start gap-2 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-800 ring-1 ring-sky-200 sm:mx-5">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> O holerite deste mês já foi fechado: o ponto fica só para consulta. Reabra o holerite para mudar.
            </p>
          )}
          {!closed && t.payslip && JSON.stringify(pick(t.payslip.inputs)) !== JSON.stringify(timesheetToInputs(result.summary)) && result.summary.recorded > 0 && (
            <p className="mx-4 mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200 sm:mx-5">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> As variáveis do holerite estão diferentes do ponto. Use “Levar para o holerite” para atualizar.
            </p>
          )}
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="border-y border-neutral-100 bg-neutral-50/80 text-[11px] uppercase tracking-wide text-neutral-500">
                <tr>
                  <th className="px-4 py-2 text-left">Dia</th>
                  <th className="px-2 py-2 text-left">Situação</th>
                  <th className="px-2 py-2 text-left">Entrada</th>
                  <th className="px-2 py-2 text-left">Saída</th>
                  <th className="px-2 py-2 text-left">Entrada</th>
                  <th className="px-2 py-2 text-left">Saída</th>
                  <th className="px-2 py-2 text-right">Trabalhado</th>
                  <th className="px-2 py-2 text-right">Saldo</th>
                  <th className="px-4 py-2 text-left">Observação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {result.days.map((d) => (
                  <DayLine key={d.date} day={d} memberId={memberId} disabled={closed} onSaved={refresh} />
                ))}
              </tbody>
            </table>
          </div>
          <div className="mx-4 mt-4 flex items-start gap-2 rounded-xl bg-neutral-50 px-3 py-2.5 text-[11px] leading-relaxed text-neutral-600 sm:mx-5">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Tolerância de 10 minutos por dia (art. 58, §1º). Hora a mais em dia útil ou folga: 50%; em domingo ou feriado: 100%. Hora noturna das 22h às 5h (52min30s).
              Falta injustificada tira o descanso remunerado da semana. A marcação pelo próprio colaborador exige relógio de ponto homologado (Portaria 671/2021) e não é feita aqui.
            </span>
          </div>
        </>
      )}
      {t && (
        <ScheduleDialog
          open={scheduleOpen}
          onOpenChange={setScheduleOpen}
          memberId={memberId}
          name={t.member.full_name}
          schedule={t.schedule}
          custom={t.custom_schedule}
          weeklyHours={t.weekly_hours}
          onSaved={() => { refresh(); qc.invalidateQueries({ queryKey: ["payroll-month"] }); }}
        />
      )}
    </Panel>
  );
}

const pick = (i: any) => ({
  absences_days: Number(i?.absences_days || 0), dsr_lost: Number(i?.dsr_lost || 0), late_hours: Number(i?.late_hours || 0),
  overtime50_hours: Number(i?.overtime50_hours || 0), overtime100_hours: Number(i?.overtime100_hours || 0), night_hours: Number(i?.night_hours || 0),
});

function DayLine({ day, memberId, disabled, onSaved }: { day: DayRow; memberId: string; disabled: boolean; onSaved: () => void }) {
  const saveFn = useServerFn(saveAttendanceDay);
  const e = day.entry;
  const initial = useMemo(() => ({
    status: e?.status ?? "present", entry_1: e?.entry_1 ?? "", exit_1: e?.exit_1 ?? "", entry_2: e?.entry_2 ?? "", exit_2: e?.exit_2 ?? "",
    justification: e?.justification ?? "",
  }), [e]);
  const [f, setF] = useState(initial);
  const [saving, setSaving] = useState(false);
  const rowRef = useRef<HTMLTableRowElement>(null);
  useEffect(() => setF(initial), [initial]);
  const dirty = JSON.stringify(f) !== JSON.stringify(initial);
  const locked = disabled || day.kind === "vacation" || day.kind === "out";
  const timesOff = f.status === "absent" || f.status === "justified" || f.status === "leave";

  const save = async () => {
    if (!dirty || locked) return;
    setSaving(true);
    try {
      await saveFn({
        data: {
          member_id: memberId, work_date: day.date, status: f.status as any,
          entry_1: f.entry_1 || null, exit_1: f.exit_1 || null, entry_2: f.entry_2 || null, exit_2: f.exit_2 || null,
          justification: f.justification || null,
        },
      });
      onSaved();
    } catch (err: any) {
      toast.error(err?.message ?? "Não foi possível salvar o dia");
      setF(initial);
    } finally {
      setSaving(false);
    }
  };
  const onBlur = (ev: React.FocusEvent) => {
    if (rowRef.current && ev.relatedTarget && rowRef.current.contains(ev.relatedTarget as Node)) return;
    void save();
  };
  const weekend = day.kind === "rest";
  const bal = day.extra50 + day.extra100 > 0 ? `+${fmtMinutes(day.extra50 + day.extra100)}` : day.late ? `−${fmtMinutes(day.late)}` : "";
  const time = (k: "entry_1" | "exit_1" | "entry_2" | "exit_2") => (
    <Input
      type="time"
      value={f[k]}
      disabled={locked || timesOff}
      onChange={(ev) => setF({ ...f, [k]: ev.target.value })}
      onKeyDown={(ev) => ev.key === "Enter" && void save()}
      className="h-8 w-[104px] px-2 text-[13px]"
      aria-label={`${k.startsWith("entry") ? "Entrada" : "Saída"} de ${br(day.date)}`}
    />
  );

  return (
    <tr ref={rowRef} onBlur={onBlur} className={cn(weekend && "bg-neutral-50/70", day.kind === "vacation" && "bg-sky-50/50", day.absence && "bg-rose-50/40")}>
      <td className="whitespace-nowrap px-4 py-1.5">
        <span className="font-medium tabular-nums text-neutral-900">{br(day.date).slice(0, 5)}</span>
        <span className="ml-1.5 text-[11px] text-neutral-500">{weekdayShort(day.weekday)}</span>
      </td>
      <td className="px-2 py-1.5">
        {locked && !e ? (
          <span className="text-[12px] text-neutral-500">{day.kind === "vacation" ? "Férias" : day.kind === "out" ? "—" : "Fechado"}</span>
        ) : (
          <select
            className={cn(SELECT_CLS, "h-8 w-[150px] text-[13px]")}
            value={f.status}
            disabled={locked}
            onChange={(ev) => setF({ ...f, status: ev.target.value })}
            aria-label={`Situação de ${br(day.date)}`}
          >
            <option value="present">{day.kind === "work" ? (e ? "Trabalhou" : "Jornada normal") : day.kind === "rest" ? "Descanso" : "Folga"}</option>
            {ATTENDANCE_STATUS.filter((s) => s.key !== "present").map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        )}
      </td>
      <td className="px-2 py-1.5">{time("entry_1")}</td>
      <td className="px-2 py-1.5">{time("exit_1")}</td>
      <td className="px-2 py-1.5">{time("entry_2")}</td>
      <td className="px-2 py-1.5">{time("exit_2")}</td>
      <td className="px-2 py-1.5 text-right tabular-nums text-neutral-700">
        {day.kind === "vacation" || day.kind === "out" ? "" : day.worked ? fmtMinutes(day.worked) : day.absence ? "falta" : ""}
        {day.assumed && <span className="block text-[10px] text-neutral-400">previsto</span>}
      </td>
      <td className={cn("px-2 py-1.5 text-right font-medium tabular-nums", bal.startsWith("+") ? "text-amber-700" : "text-rose-600")}>{bal}</td>
      <td className="px-4 py-1.5">
        <div className="flex items-center gap-1.5">
          <Input
            value={f.justification}
            disabled={locked}
            onChange={(ev) => setF({ ...f, justification: ev.target.value })}
            onKeyDown={(ev) => ev.key === "Enter" && void save()}
            placeholder={day.kind !== "work" && !e ? KIND_LABEL[day.kind] ?? "" : ""}
            className="h-8 min-w-[140px] text-[13px]"
            maxLength={300}
            aria-label={`Observação de ${br(day.date)}`}
          />
          {saving && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-neutral-400" />}
          {day.warnings.length > 0 && <span title={day.warnings.join(" ")}><AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" /></span>}
        </div>
      </td>
    </tr>
  );
}

const DAYS = [1, 2, 3, 4, 5, 6, 0];

function ScheduleDialog({
  open, onOpenChange, memberId, name, schedule, custom, weeklyHours, onSaved,
}: {
  open: boolean; onOpenChange: (v: boolean) => void; memberId: string; name: string; schedule: WorkSchedule; custom: boolean;
  weeklyHours: number; onSaved: () => void;
}) {
  const saveFn = useServerFn(saveWorkSchedule);
  const [rows, setRows] = useState<Record<string, { start: string; hours: string }>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    const out: Record<string, { start: string; hours: string }> = {};
    for (const d of DAYS) {
      const s = schedule[String(d)];
      out[String(d)] = { start: s?.start ?? "", hours: s ? String(Math.round((s.minutes / 60) * 100) / 100).replace(".", ",") : "" };
    }
    setRows(out);
  }, [open, schedule]);
  const minutesOf = (h: string) => Math.round((Number(String(h).replace(",", ".")) || 0) * 60);
  const total = DAYS.reduce((s, d) => s + minutesOf(rows[String(d)]?.hours ?? ""), 0);

  const save = async (reset = false) => {
    setBusy(true);
    try {
      const sched = reset ? null : Object.fromEntries(DAYS.map((d) => [String(d), { start: rows[String(d)]?.start || null, minutes: minutesOf(rows[String(d)]?.hours ?? "") }]));
      await saveFn({ data: { member_id: memberId, schedule: sched } });
      toast.success(reset ? "Jornada padrão restaurada" : "Jornada salva");
      onSaved();
      onOpenChange(false);
    } catch (e: any) { toast.error(e?.message); }
    finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CalendarClock className="h-5 w-5 text-neutral-500" /> Jornada contratual</DialogTitle>
          <DialogDescription>
            {name} · {custom ? "jornada personalizada" : `padrão para ${String(weeklyHours).replace(".", ",")} h semanais`}. Horas previstas por dia da semana (0 = folga).
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          {DAYS.map((d) => (
            <div key={d} className="grid grid-cols-[48px_1fr_1fr] items-center gap-2">
              <span className="text-sm font-medium text-neutral-700">{weekdayShort(d)}</span>
              <Input type="time" value={rows[String(d)]?.start ?? ""} onChange={(e) => setRows({ ...rows, [String(d)]: { ...rows[String(d)], start: e.target.value } })} aria-label={`Início ${weekdayShort(d)}`} className="h-9" />
              <Input inputMode="decimal" placeholder="horas" value={rows[String(d)]?.hours ?? ""} onChange={(e) => setRows({ ...rows, [String(d)]: { ...rows[String(d)], hours: e.target.value.replace(/[^\d,.]/g, "").slice(0, 5) } })} aria-label={`Horas ${weekdayShort(d)}`} className="h-9" />
            </div>
          ))}
        </div>
        <Field label="Total semanal">
          <div className={cn("text-sm font-semibold", total > 44 * 60 ? "text-rose-600" : "text-neutral-900")}>{fmtMinutes(total)} {total > 44 * 60 && "· acima de 44 h"}</div>
        </Field>
        <DialogFooter className="gap-2 sm:justify-between sm:gap-0">
          <Button variant="ghost" onClick={() => void save(true)} disabled={busy}>Usar padrão ({fmtMinutes(scheduleWeeklyMinutes(defaultSchedule(weeklyHours)))})</Button>
          <Button onClick={() => void save()} disabled={busy || total === 0 || total > 44 * 60}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
