import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarRange, FileDown, Loader2 } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUnitScope } from "@/components/dojo/UnitScope";
import { useDojoBranding } from "@/hooks/useDojoBranding";
import { listClassesForPicker } from "@/lib/dojo/lesson-plans.functions";
import { attendanceSheet } from "@/lib/dojo/attendance-sheet.functions";
import {
  chunkDays,
  sheetPeriod,
  SHEET_MAX_DAYS,
  type SheetPeriodKind,
  type SheetTable,
} from "@/lib/dojo/attendance-sheet";
import { escapeHtml, openBrandedPrintDocument } from "@/lib/dojo/print-document";
import { formatBR, todayISO } from "@/lib/dates";

const WEEKDAY = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const weekdayShort = (iso: string) => WEEKDAY[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

const PERIOD_LABEL: Record<SheetPeriodKind, string> = {
  day: "Dia",
  week: "Semana",
  month: "Mês",
  custom: "Período personalizado",
};

function periodTitle(kind: SheetPeriodKind, from: string, to: string): string {
  if (kind === "day") return `${formatBR(from)} (${weekdayShort(from)})`;
  if (kind === "month") {
    const label = new Date(`${from}T12:00:00Z`).toLocaleDateString("pt-BR", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  }
  return `${formatBR(from)} a ${formatBR(to)}`;
}

const CELL_CLS: Record<string, string> = {
  P: "bg-emerald-500/10 font-bold text-emerald-600",
  F: "bg-red-500/10 font-bold text-red-600",
  R: "bg-sky-500/10 font-semibold text-sky-600",
  "-": "text-muted-foreground/50",
  "": "",
};

/**
 * Lista de presença (Check-in): a lista "escolar" de cada turma no dia, semana, mês ou período escolhido,
 * com P/F por dia de aula, totais e frequência. Imprime ou salva em PDF no documento com a marca da academia.
 */
export function AttendanceSheetPanel() {
  const { unitId } = useUnitScope();
  const { data: branding } = useDojoBranding();
  const [kind, setKind] = useState<SheetPeriodKind>("month");
  const [ref, setRef] = useState(todayISO());
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [customTo, setCustomTo] = useState(todayISO());
  const [classId, setClassId] = useState<string>("all");

  const { from, to } = useMemo(
    () =>
      kind === "month" ? sheetPeriod("month", `${month}-01`) : sheetPeriod(kind, ref, customTo),
    [kind, ref, month, customTo],
  );
  const tooLong = (Date.parse(to) - Date.parse(from)) / 86400000 >= SHEET_MAX_DAYS;

  const classesFn = useServerFn(listClassesForPicker);
  const classesQ = useQuery({ queryKey: ["dojo-classes-picker"], queryFn: () => classesFn() });
  const classes = (
    (classesQ.data ?? []) as { id: string; name: string; unit_id: string | null }[]
  ).filter((c) => !unitId || !c.unit_id || c.unit_id === unitId);

  const sheetFn = useServerFn(attendanceSheet);
  const q = useQuery({
    queryKey: ["dojo-attendance-sheet", from, to, classId, unitId ?? null],
    queryFn: () =>
      sheetFn({
        data: { from, to, classId: classId === "all" ? null : classId, unitId: unitId ?? null },
      }),
    enabled: !tooLong,
  });
  const tables = q.data?.tables ?? [];
  const title = periodTitle(kind, from, to);

  function printSheet() {
    if (!tables.length) return;
    const today = q.data?.today ?? todayISO();
    const body = tables
      .map((t, ti) =>
        chunkDays(t.days, kind === "custom" ? 24 : 31)
          .map((chunk, ci) => sheetHtml(t, chunk, ti > 0 || ci > 0))
          .join(""),
      )
      .join("");
    openBrandedPrintDocument({
      branding,
      title: `Lista de presença — ${title}`,
      subtitle: `${PERIOD_LABEL[kind]} · ${tables.length === 1 ? tables[0].className : `${tables.length} turmas`} · emitida em ${formatBR(today)}`,
      bodyHtml: `${SHEET_STYLE}${body}<p class="legend">P = presente · F = falta · R = recesso (não conta como falta) · – = antes da entrada na turma ou aluno avulso · em branco = aula de hoje ou futura, ainda sem presença.</p>`,
      orientation: "landscape",
      marginMm: 8,
      showPageNumbers: true,
    });
  }

  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle className="flex items-center gap-2">
          <CalendarRange className="h-5 w-5 text-red-600" />
          Lista de presença
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Presenças e faltas de cada turma por dia de aula, como uma lista de chamada. Imprima ou
          salve em PDF.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <Label>Período</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as SheetPeriodKind)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PERIOD_LABEL) as SheetPeriodKind[]).map((k) => (
                  <SelectItem key={k} value={k}>
                    {PERIOD_LABEL[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {kind === "month" ? (
            <div>
              <Label>Mês</Label>
              <Input
                type="month"
                value={month}
                onChange={(e) => e.target.value && setMonth(e.target.value)}
              />
            </div>
          ) : (
            <div>
              <Label>
                {kind === "custom" ? "De" : kind === "week" ? "Um dia da semana" : "Dia"}
              </Label>
              <Input
                type="date"
                value={ref}
                onChange={(e) => e.target.value && setRef(e.target.value)}
              />
            </div>
          )}
          {kind === "custom" && (
            <div>
              <Label>Até</Label>
              <Input
                type="date"
                value={customTo}
                min={ref}
                onChange={(e) => e.target.value && setCustomTo(e.target.value)}
              />
            </div>
          )}
          <div className={kind === "custom" ? "" : "lg:col-span-2"}>
            <Label>Turma</Label>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as turmas</SelectItem>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <Button
              onClick={printSheet}
              disabled={!tables.length || q.isFetching}
              className="w-full gap-2 bg-red-600 text-white hover:bg-red-700"
            >
              {q.isFetching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileDown className="h-4 w-4" />
              )}
              Gerar PDF / imprimir
            </Button>
          </div>
        </div>

        <div className="text-sm text-muted-foreground">
          <b className="text-foreground">{title}</b>
          {kind === "month" ? ` · ${formatBR(from)} a ${formatBR(to)}` : ""}
        </div>

        {tooLong && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Escolha um período de até {SHEET_MAX_DAYS} dias (cerca de 3 meses).
          </div>
        )}
        {q.error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {(q.error as Error).message}
          </div>
        )}
        {q.isLoading && <Skeleton className="h-40" />}
        {!q.isLoading && !tooLong && !q.error && tables.length === 0 && (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Nenhuma turma ativa para listar.
          </div>
        )}

        <div className="space-y-6">
          {tables.map((t) => (
            <SheetPreview key={t.classId} table={t} />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function SheetPreview({ table }: { table: SheetTable }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">{table.className}</h3>
        <span className="text-xs text-muted-foreground">
          {table.days.length} {table.days.length === 1 ? "dia de aula" : "dias de aula"} ·{" "}
          {table.rows.length} {table.rows.length === 1 ? "aluno" : "alunos"}
        </span>
      </div>
      {table.days.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sem aula desta turma no período.</p>
      ) : table.rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum aluno na turma.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full border-collapse text-xs">
            <thead className="bg-muted/60">
              <tr>
                <th className="sticky left-0 z-10 min-w-[180px] border-b bg-card px-2 py-1.5 text-left font-semibold">
                  Aluno
                </th>
                {table.days.map((d) => (
                  <th
                    key={d}
                    className="border-b border-l px-1 py-1 text-center font-medium leading-tight"
                  >
                    <div>{dm(d)}</div>
                    <div className="text-[10px] font-normal text-muted-foreground">
                      {weekdayShort(d)}
                    </div>
                  </th>
                ))}
                <th className="border-b border-l px-2 py-1 text-center font-semibold">P</th>
                <th className="border-b border-l px-2 py-1 text-center font-semibold">F</th>
                <th className="border-b border-l px-2 py-1 text-center font-semibold">%</th>
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r) => (
                <tr key={r.studentId} className="even:bg-muted/30">
                  <td className="sticky left-0 z-10 border-b bg-card px-2 py-1">
                    {r.name}
                    {r.guest && (
                      <span className="ml-1 text-[10px] text-muted-foreground">(avulso)</span>
                    )}
                  </td>
                  {r.cells.map((c, i) => (
                    <td
                      key={i}
                      className={`border-b border-l px-1 py-1 text-center ${CELL_CLS[c]}`}
                    >
                      {c === "-" ? "–" : c}
                    </td>
                  ))}
                  <td className="border-b border-l px-2 py-1 text-center font-semibold tabular-nums">
                    {r.present}
                  </td>
                  <td className="border-b border-l px-2 py-1 text-center font-semibold tabular-nums">
                    {r.absent}
                  </td>
                  <td className="border-b border-l px-2 py-1 text-center tabular-nums">
                    {r.rate == null ? "—" : `${r.rate}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const SHEET_STYLE = `<style>
  .sheet { margin: 0 0 14px; }
  .sheet.break { break-before: page; page-break-before: always; }
  .sheet h3 { font-size: 13px; margin: 0 0 6px; }
  .sheet h3 small { font-weight: 400; color: #555; }
  table.att { width: 100%; border-collapse: collapse; font-size: 9.5px; table-layout: fixed; }
  table.att th, table.att td { border: 1px solid #444; padding: 2px 1px; text-align: center; }
  table.att th { background: #f2f2f2; font-weight: 600; line-height: 1.15; }
  table.att th.name, table.att td.name { text-align: left; padding: 2px 5px; width: 170px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  table.att th.n { width: 18px; }
  table.att th.tot { width: 26px; }
  table.att td.F { font-weight: 700; color: #b91c1c; }
  table.att td.P { font-weight: 700; }
  table.att td.dash { color: #aaa; }
  table.att td.R { color: #0369a1; }
  table.att tr:nth-child(even) td { background: #fafafa; }
  .legend { font-size: 9.5px; color: #555; margin-top: 6px; }
  .sign { display: flex; gap: 40px; margin-top: 28px; }
  .sign div { flex: 1; border-top: 1px solid #111; padding-top: 4px; font-size: 10px; text-align: center; }
</style>`;

function sheetHtml(
  t: SheetTable,
  chunk: { start: number; days: string[] },
  pageBreak: boolean,
): string {
  const head = chunk.days
    .map((d) => `<th>${dm(d)}<br/><span style="font-weight:400">${weekdayShort(d)}</span></th>`)
    .join("");
  const rows = t.rows
    .map((r, i) => {
      const cells = r.cells
        .slice(chunk.start, chunk.start + chunk.days.length)
        .map((c) => `<td class="${c === "-" ? "dash" : c}">${c === "-" ? "–" : c}</td>`)
        .join("");
      return `<tr><td>${i + 1}</td><td class="name">${escapeHtml(r.name)}${r.guest ? " <small>(avulso)</small>" : ""}</td>${cells}<td>${r.present}</td><td>${r.absent}</td><td>${r.rate == null ? "—" : `${r.rate}%`}</td></tr>`;
    })
    .join("");
  const range = chunk.days.length
    ? ` <small>· ${dm(chunk.days[0])} a ${dm(chunk.days[chunk.days.length - 1])}</small>`
    : "";
  const content = !t.days.length
    ? `<p class="legend">Sem aula desta turma no período.</p>`
    : !t.rows.length
      ? `<p class="legend">Nenhum aluno na turma.</p>`
      : `<table class="att"><thead><tr><th class="n">Nº</th><th class="name">Aluno</th>${head}<th class="tot">P</th><th class="tot">F</th><th class="tot">%</th></tr></thead><tbody>${rows}</tbody></table>
         <div class="sign"><div>Professor(a) responsável</div><div>Visto da coordenação</div></div>`;
  return `<section class="sheet${pageBreak ? " break" : ""}"><h3>${escapeHtml(t.className)}${range}</h3>${content}</section>`;
}
