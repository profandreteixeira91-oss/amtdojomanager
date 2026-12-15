import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileDown, TrendingDown, UserX } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
import { absenceReport, type AbsenceRow } from "@/lib/dojo/attendance-sheet.functions";
import { escapeHtml, openBrandedPrintDocument } from "@/lib/dojo/print-document";
import { formatBR } from "@/lib/dates";

const THRESHOLDS = [7, 14, 21, 30];

/**
 * Ausências (Check-in): quem está sem treinar (mesma regra dos "Alunos sumidos" do Radar, com o prazo escolhido) e
 * quem está treinando bem menos que no mês anterior. Cada nome leva à ficha do aluno.
 */
export function AbsencePanel() {
  const { unitId } = useUnitScope();
  const { data: branding } = useDojoBranding();
  const [minDays, setMinDays] = useState(14);
  const fn = useServerFn(absenceReport);
  const q = useQuery({
    queryKey: ["dojo-absence", unitId ?? null, minDays],
    queryFn: () => fn({ data: { unitId: unitId ?? null, minDays } }),
  });
  const d = q.data;

  function print() {
    if (!d) return;
    const table = (rows: AbsenceRow[], lastCol: string) =>
      rows.length
        ? `<table class="abs"><thead><tr><th>Nº</th><th>Aluno</th><th>Turmas</th><th>Última presença</th><th>${lastCol}</th></tr></thead><tbody>${rows
            .map(
              (r, i) =>
                `<tr><td>${i + 1}</td><td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.classes.join(", ") || "—")}</td><td>${r.last ? formatBR(r.last) : "—"}</td><td>${escapeHtml(lastCol === "Situação" ? r.detail : `${r.last30} / ${r.prev30}`)}</td></tr>`,
            )
            .join("")}</tbody></table>`
        : `<p>Ninguém nesta lista.</p>`;
    openBrandedPrintDocument({
      branding,
      title: "Alunos faltando muito",
      subtitle: `Situação em ${formatBR(d.today)} · sem check-in há ${d.minDays} dias ou mais`,
      bodyHtml: `<style>
          table.abs { width: 100%; border-collapse: collapse; font-size: 10.5px; margin-bottom: 14px; }
          table.abs th, table.abs td { border: 1px solid #444; padding: 3px 6px; text-align: left; }
          table.abs th { background: #f2f2f2; }
          h3 { font-size: 13px; margin: 12px 0 6px; }
        </style>
        <h3>Sem treinar há ${d.minDays} dias ou mais (${d.absent.length})</h3>${table(d.absent, "Situação")}
        <h3>Treinando bem menos que no mês anterior (${d.dropping.length})</h3>${table(d.dropping, "Aulas: últimos 30 dias / 30 anteriores")}`,
      marginMm: 10,
    });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="space-y-1">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <UserX className="h-5 w-5 text-red-600" />
                Alunos faltando muito
              </CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Alunos ativos sem check-in no prazo escolhido (a mesma regra dos “Alunos sumidos” do
                Radar da Academia, que usa 14 dias). Quem entrou há menos tempo que o prazo não
                aparece.
              </p>
            </div>
            <div className="flex items-end gap-2">
              <div>
                <Label className="text-xs">Sem check-in há</Label>
                <Select value={String(minDays)} onValueChange={(v) => setMinDays(Number(v))}>
                  <SelectTrigger className="w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {THRESHOLDS.map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n} dias ou mais
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button variant="outline" className="gap-2" onClick={print} disabled={!d}>
                <FileDown className="h-4 w-4" />
                PDF
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {q.isLoading && <Skeleton className="h-32" />}
          {q.error && <p className="text-sm text-red-600">{(q.error as Error).message}</p>}
          {d && !d.usesCheckin && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhum check-in nos últimos 60 dias: a análise começa assim que a academia usar o
              check-in.
            </p>
          )}
          {d && d.usesCheckin && (
            <AbsenceList
              rows={d.absent}
              empty="Ninguém sumido: todos os alunos ativos treinaram no prazo."
            />
          )}
        </CardContent>
      </Card>

      {d && d.usesCheckin && (
        <Card>
          <CardHeader className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <TrendingDown className="h-5 w-5 text-amber-600" />
              Treinando bem menos
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Ainda aparecem, mas fizeram metade ou menos das aulas do mês anterior (com pelo menos
              4 aulas antes). É a hora de uma conversa antes que parem.
            </p>
          </CardHeader>
          <CardContent>
            <AbsenceList
              rows={d.dropping}
              trend
              empty="Nenhum aluno com queda forte de frequência."
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function AbsenceList({
  rows,
  empty,
  trend,
}: {
  rows: AbsenceRow[];
  empty: string;
  trend?: boolean;
}) {
  if (!rows.length)
    return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="divide-y">
      {rows.map((r) => (
        <div key={r.studentId} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <Link
              to="/dojo/app/students/$id"
              params={{ id: r.studentId }}
              className="font-medium hover:text-red-600 hover:underline"
            >
              {r.name}
            </Link>
            <div className="text-xs text-muted-foreground">
              {r.classes.length ? r.classes.join(" · ") : "Sem turma"}
              {r.last ? ` · última presença ${formatBR(r.last)}` : ""}
            </div>
          </div>
          <div className="text-right text-xs">
            {trend ? (
              <>
                <div className="font-semibold text-amber-700">
                  {r.last30} {r.last30 === 1 ? "aula" : "aulas"} em 30 dias
                </div>
                <div className="text-muted-foreground">antes: {r.prev30}</div>
              </>
            ) : (
              <>
                <div className="font-semibold text-red-600">{r.detail}</div>
                <div className="text-muted-foreground">
                  {r.last30} {r.last30 === 1 ? "aula" : "aulas"} nos últimos 30 dias
                </div>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
