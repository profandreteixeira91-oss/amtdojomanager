import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { CalendarRange, FileSpreadsheet, FileText, Loader2, Sparkles } from "lucide-react";
import { brl, monthLabel } from "./shared";
import { openBrandedPrintDocument, escapeHtml } from "@/lib/dojo/print-document";
import { useDojoBranding } from "@/hooks/useDojoBranding";
import {
  addMonthsISO,
  brDate,
  diffDaysISO,
  eachDayISO,
  monthEndISO,
  monthStartISO,
  todayISO,
} from "@/lib/dates";
import { cashDayISO, paidDayISO } from "@/lib/dojo/finance-dates";
import { invoiceMethodLabel } from "@/lib/dojo/enum-labels";
import { modalityLabel } from "@/lib/dojo/modalities";
import {
  getFinanceReportData,
  type ReportClassLink,
  type ReportExpense,
  type ReportInvoice,
} from "@/lib/dojo/finance-reports.functions";

// ============ Período ============
type Period = { from: string; to: string };
type PresetId = "this_month" | "last_month" | "last_3" | "this_year" | "last_year" | "custom";

function presetPeriod(id: Exclude<PresetId, "custom">, today = todayISO()): Period {
  const y = today.slice(0, 4);
  switch (id) {
    case "this_month":
      return { from: monthStartISO(today), to: monthEndISO(today) };
    case "last_month": {
      const d = addMonthsISO(monthStartISO(today), -1);
      return { from: d, to: monthEndISO(d) };
    }
    case "last_3":
      return { from: addMonthsISO(monthStartISO(today), -2), to: monthEndISO(today) };
    case "this_year":
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    case "last_year":
      return { from: `${Number(y) - 1}-01-01`, to: `${Number(y) - 1}-12-31` };
  }
}

const PRESETS: { id: PresetId; label: string }[] = [
  { id: "this_month", label: "Este mês" },
  { id: "last_month", label: "Mês passado" },
  { id: "last_3", label: "Últimos 3 meses" },
  { id: "this_year", label: "Este ano" },
  { id: "last_year", label: "Ano passado" },
  { id: "custom", label: "Personalizado" },
];

const periodText = (p: Period) => `${brDate(p.from)} a ${brDate(p.to)}`;
const inRange = (day: string | null | undefined, p: Period) => !!day && day >= p.from && day <= p.to;

// ============ Dados do relatório ============
type ReportData = {
  invoices: ReportInvoice[];
  expenses: ReportExpense[];
  classes: ReportClassLink[];
};

type ReportDataset = {
  title: string;
  subtitle?: string;
  columns: { key: string; label: string; num?: boolean; money?: boolean }[];
  rows: Record<string, any>[];
  summary?: { label: string; value: string }[];
  note?: string;
};

const STATUS_LABEL: Record<string, string> = {
  paid: "Paga",
  pending: "Pendente",
  overdue: "Atrasada",
  cancelled: "Cancelada",
};
const fmt = (d: string | null | undefined) => (d ? brDate(d.slice(0, 10)) : "");
const sum = (rows: { [k: string]: any }[], key: string) => rows.reduce((s, r) => s + Number(r[key] || 0), 0);
const isOpen = (s: string) => s !== "paid" && s !== "cancelled";

/** Cobranças pagas no período (regime de caixa: dia do pagamento, no Brasil). */
function paidInvoices(d: ReportData, p: Period) {
  return d.invoices.filter((i) => i.status === "paid" && inRange(cashDayISO(i), p));
}
/** Contas a pagar do período: pagas pelo dia do pagamento; em aberto pelo vencimento. */
function periodExpenses(d: ReportData, p: Period) {
  return d.expenses.filter((e) =>
    e.status === "paid" ? inRange(cashDayISO(e), p) : inRange(e.due_date, p),
  );
}

/** Rateio igual entre as turmas atuais do aluno (a cobrança não guarda a turma). */
function revenueBy(d: ReportData, p: Period, pick: (c: ReportClassLink) => string) {
  const byStudent = new Map<string, ReportClassLink[]>();
  for (const c of d.classes) byStudent.set(c.student_id, [...(byStudent.get(c.student_id) ?? []), c]);
  const agg = new Map<string, { total: number; students: Set<string> }>();
  const add = (key: string, value: number, student: string | null) => {
    const cur = agg.get(key) ?? { total: 0, students: new Set<string>() };
    cur.total += value;
    if (student) cur.students.add(student);
    agg.set(key, cur);
  };
  for (const inv of paidInvoices(d, p)) {
    const amount = Number(inv.amount || 0);
    const links = inv.student_id ? byStudent.get(inv.student_id) ?? [] : [];
    const keys = [...new Set(links.map(pick).filter(Boolean))];
    if (!keys.length) {
      add("Sem turma", amount, inv.student_id);
      continue;
    }
    for (const k of keys) add(k, amount / keys.length, inv.student_id);
  }
  return [...agg.entries()]
    .map(([nome, v]) => ({ nome, alunos: v.students.size, total: Math.round(v.total * 100) / 100 }))
    .sort((a, b) => b.total - a.total);
}

/** Linhas do fluxo de caixa: por dia até 62 dias; acima disso, por mês. */
function cashflowRows(d: ReportData, p: Period) {
  const daily = diffDaysISO(p.from, p.to) <= 62;
  const keyOf = (day: string) => (daily ? day : day.slice(0, 7));
  const keys = daily
    ? eachDayISO(p.from, p.to)
    : (() => {
        const out: string[] = [];
        for (let m = monthStartISO(p.from); m <= p.to; m = addMonthsISO(m, 1)) out.push(m.slice(0, 7));
        return out;
      })();
  const rec = new Map<string, number>();
  const des = new Map<string, number>();
  for (const i of paidInvoices(d, p)) {
    const k = keyOf(cashDayISO(i));
    rec.set(k, (rec.get(k) ?? 0) + Number(i.amount || 0));
  }
  for (const e of d.expenses.filter((x) => x.status === "paid" && inRange(cashDayISO(x), p))) {
    const k = keyOf(cashDayISO(e));
    des.set(k, (des.get(k) ?? 0) + Number(e.amount || 0));
  }
  let acc = 0;
  const rows = keys.map((k) => {
    const receitas = rec.get(k) ?? 0;
    const despesas = des.get(k) ?? 0;
    acc += receitas - despesas;
    return {
      periodo: daily ? brDate(k) : monthLabel(k),
      receitas,
      despesas,
      saldo: receitas - despesas,
      acumulado: acc,
    };
  });
  // No modo diário, dias sem movimento só poluem o relatório.
  return { daily, rows: daily ? rows.filter((r) => r.receitas || r.despesas) : rows };
}

function overdueRows(d: ReportData, p: Period, today: string) {
  return d.invoices
    .filter((i) => isOpen(i.status) && inRange(i.due_date, p) && (i.due_date as string) < today)
    .map((i) => ({
      aluno: i.student?.full_name ?? "",
      descricao: i.description ?? "",
      valor: Number(i.amount || 0),
      vencimento: fmt(i.due_date),
      dias_atraso: diffDaysISO(i.due_date as string, today),
      student_id: i.student_id,
    }))
    .sort((a, b) => b.dias_atraso - a.dias_atraso);
}

function summaryIndicators(d: ReportData, p: Period, today: string) {
  const paid = paidInvoices(d, p);
  const received = sum(paid, "amount");
  const paidExp = d.expenses.filter((e) => e.status === "paid" && inRange(cashDayISO(e), p));
  const spent = sum(paidExp, "amount");
  const due = d.invoices.filter((i) => i.status !== "cancelled" && inRange(i.due_date, p));
  const overdue = overdueRows(d, p, today);
  const overdueTotal = sum(overdue, "valor");
  const dueTotal = sum(due, "amount");
  const toReceive = sum(
    due.filter((i) => isOpen(i.status) && (i.due_date as string) >= today),
    "amount",
  );
  const payers = new Set(paid.map((i) => i.student_id).filter(Boolean)).size;
  const openExp = sum(
    d.expenses.filter((e) => isOpen(e.status) && inRange(e.due_date, p)),
    "amount",
  );
  const methods = new Map<string, number>();
  for (const i of paid) {
    const k = invoiceMethodLabel(i.method);
    methods.set(k, (methods.get(k) ?? 0) + Number(i.amount || 0));
  }
  return {
    received,
    spent,
    result: received - spent,
    toReceive,
    overdueTotal,
    overdueRate: dueTotal > 0 ? (overdueTotal / dueTotal) * 100 : 0,
    payers,
    avgTicket: payers > 0 ? received / payers : 0,
    openExp,
    paidCount: paid.length,
    methods: [...methods.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
  };
}

const REPORTS = [
  { id: "receitas", name: "Receitas", desc: "Cobranças recebidas no período, com forma de pagamento e plano." },
  { id: "despesas", name: "Contas a pagar", desc: "Contas pagas no período e as em aberto que vencem nele." },
  { id: "fluxo", name: "Fluxo de caixa", desc: "Entradas × saídas por dia (até 2 meses) ou por mês." },
  { id: "inadim", name: "Inadimplência", desc: "Cobranças que venceram no período e seguem em aberto." },
  { id: "plano", name: "Plano", desc: "Receita recebida por plano de mensalidade." },
  { id: "modalidade", name: "Modalidade", desc: "Receita por modalidade das turmas do aluno." },
  { id: "professor", name: "Professor", desc: "Receita por professor das turmas do aluno." },
  { id: "turma", name: "Turma", desc: "Receita por turma do aluno." },
  { id: "categoria", name: "Despesas por categoria", desc: "Contas a pagar do período agrupadas por categoria." },
] as const;
type ReportId = (typeof REPORTS)[number]["id"];

const SPLIT_NOTE =
  "Baseado nas turmas atuais de cada aluno. Aluno em mais de uma turma tem o valor dividido igualmente entre elas.";

function buildReport(id: ReportId, d: ReportData, p: Period, today: string): ReportDataset {
  const subtitle = `Período: ${periodText(p)}`;
  switch (id) {
    case "receitas": {
      const rows = paidInvoices(d, p)
        .map((i) => ({
          pagamento: fmt(paidDayISO(i.paid_at)),
          _day: cashDayISO(i),
          aluno: i.student?.full_name ?? "",
          descricao: i.description ?? "",
          plano: i.enrollment?.plan?.name ?? "",
          metodo: invoiceMethodLabel(i.method),
          vencimento: fmt(i.due_date),
          valor: Number(i.amount || 0),
        }))
        .sort((a, b) => a._day.localeCompare(b._day));
      return {
        title: "Relatório de Receitas",
        subtitle,
        columns: [
          { key: "pagamento", label: "Pagamento" },
          { key: "aluno", label: "Aluno" },
          { key: "descricao", label: "Descrição" },
          { key: "plano", label: "Plano" },
          { key: "metodo", label: "Forma" },
          { key: "vencimento", label: "Vencimento" },
          { key: "valor", label: "Valor", num: true, money: true },
        ],
        rows,
        summary: [
          { label: "Total recebido", value: brl(sum(rows, "valor")) },
          { label: "Cobranças pagas", value: String(rows.length) },
        ],
      };
    }
    case "despesas": {
      const rows = periodExpenses(d, p)
        .map((e) => ({
          _day: e.status === "paid" ? cashDayISO(e) : String(e.due_date ?? ""),
          descricao: e.description ?? "",
          categoria: e.category ?? "",
          unidade: e.unit?.name ?? "",
          vencimento: fmt(e.due_date),
          pagamento: fmt(paidDayISO(e.paid_at)),
          status: STATUS_LABEL[e.status] ?? e.status,
          valor: Number(e.amount || 0),
        }))
        .sort((a, b) => a._day.localeCompare(b._day));
      const hasUnit = rows.some((r) => r.unidade);
      return {
        title: "Relatório de Contas a pagar",
        subtitle,
        columns: [
          { key: "descricao", label: "Descrição" },
          { key: "categoria", label: "Categoria" },
          ...(hasUnit ? [{ key: "unidade", label: "Unidade" }] : []),
          { key: "vencimento", label: "Vencimento" },
          { key: "pagamento", label: "Pagamento" },
          { key: "status", label: "Situação" },
          { key: "valor", label: "Valor", num: true, money: true },
        ],
        rows,
        summary: [
          { label: "Total pago", value: brl(sum(rows.filter((r) => r.status === "Paga"), "valor")) },
          {
            label: "Em aberto",
            value: brl(sum(rows.filter((r) => r.status !== "Paga" && r.status !== "Cancelada"), "valor")),
          },
          { label: "Lançamentos", value: String(rows.length) },
        ],
      };
    }
    case "fluxo": {
      const { daily, rows } = cashflowRows(d, p);
      const rec = sum(rows, "receitas");
      const des = sum(rows, "despesas");
      return {
        title: "Fluxo de Caixa",
        subtitle: `${subtitle} · ${daily ? "por dia" : "por mês"}`,
        columns: [
          { key: "periodo", label: daily ? "Dia" : "Mês" },
          { key: "receitas", label: "Recebido", num: true, money: true },
          { key: "despesas", label: "Contas pagas", num: true, money: true },
          { key: "saldo", label: "Saldo", num: true, money: true },
          { key: "acumulado", label: "Acumulado", num: true, money: true },
        ],
        rows,
        summary: [
          { label: "Recebido", value: brl(rec) },
          { label: "Contas pagas", value: brl(des) },
          { label: "Resultado", value: brl(rec - des) },
        ],
        note: "Regime de caixa: conta o dia em que o dinheiro entrou ou saiu.",
      };
    }
    case "inadim": {
      const rows = overdueRows(d, p, today);
      const s = summaryIndicators(d, p, today);
      return {
        title: "Inadimplência",
        subtitle,
        columns: [
          { key: "aluno", label: "Aluno" },
          { key: "descricao", label: "Descrição" },
          { key: "vencimento", label: "Vencimento" },
          { key: "dias_atraso", label: "Dias em atraso", num: true },
          { key: "valor", label: "Valor", num: true, money: true },
        ],
        rows,
        summary: [
          { label: "Total em atraso", value: brl(sum(rows, "valor")) },
          { label: "Cobranças em atraso", value: String(rows.length) },
          { label: "Alunos", value: String(new Set(rows.map((r) => r.student_id).filter(Boolean)).size) },
          { label: "Índice no período", value: `${s.overdueRate.toFixed(1)}%` },
        ],
        note: `Situação em ${brDate(today)}. Índice = em atraso ÷ tudo que venceu no período.`,
      };
    }
    case "plano": {
      const agg = new Map<string, { total: number; count: number; students: Set<string> }>();
      for (const i of paidInvoices(d, p)) {
        const k = i.enrollment?.plan?.name ?? "Sem plano (avulsa)";
        const cur = agg.get(k) ?? { total: 0, count: 0, students: new Set<string>() };
        cur.total += Number(i.amount || 0);
        cur.count += 1;
        if (i.student_id) cur.students.add(i.student_id);
        agg.set(k, cur);
      }
      const rows = [...agg.entries()]
        .map(([nome, v]) => ({ nome, alunos: v.students.size, cobrancas: v.count, total: v.total }))
        .sort((a, b) => b.total - a.total);
      return {
        title: "Receita por Plano",
        subtitle,
        columns: [
          { key: "nome", label: "Plano" },
          { key: "alunos", label: "Alunos", num: true },
          { key: "cobrancas", label: "Cobranças", num: true },
          { key: "total", label: "Total recebido", num: true, money: true },
        ],
        rows,
        summary: [{ label: "Total recebido", value: brl(sum(rows, "total")) }],
      };
    }
    case "modalidade":
    case "professor":
    case "turma": {
      const label = { modalidade: "Modalidade", professor: "Professor", turma: "Turma" }[id];
      const pick = {
        modalidade: (c: ReportClassLink) => modalityLabel(c.modality) || "Sem modalidade",
        professor: (c: ReportClassLink) => c.teacher?.trim() || "Sem professor",
        turma: (c: ReportClassLink) => c.class_name,
      }[id];
      const rows = revenueBy(d, p, pick);
      return {
        title: `Receita por ${label}`,
        subtitle,
        columns: [
          { key: "nome", label },
          { key: "alunos", label: "Alunos", num: true },
          { key: "total", label: "Total recebido", num: true, money: true },
        ],
        rows,
        summary: [{ label: "Total recebido", value: brl(sum(rows, "total")) }],
        note: SPLIT_NOTE,
      };
    }
    case "categoria": {
      const agg = new Map<string, { count: number; pago: number; aberto: number }>();
      for (const e of periodExpenses(d, p)) {
        if (e.status === "cancelled") continue;
        const k = e.category?.trim() || "Sem categoria";
        const cur = agg.get(k) ?? { count: 0, pago: 0, aberto: 0 };
        cur.count += 1;
        if (e.status === "paid") cur.pago += Number(e.amount || 0);
        else cur.aberto += Number(e.amount || 0);
        agg.set(k, cur);
      }
      const rows = [...agg.entries()]
        .map(([categoria, v]) => ({ categoria, lancamentos: v.count, pago: v.pago, aberto: v.aberto }))
        .sort((a, b) => b.pago + b.aberto - (a.pago + a.aberto));
      return {
        title: "Despesas por Categoria",
        subtitle,
        columns: [
          { key: "categoria", label: "Categoria" },
          { key: "lancamentos", label: "Lançamentos", num: true },
          { key: "pago", label: "Pago", num: true, money: true },
          { key: "aberto", label: "Em aberto", num: true, money: true },
        ],
        rows,
        summary: [
          { label: "Total pago", value: brl(sum(rows, "pago")) },
          { label: "Em aberto", value: brl(sum(rows, "aberto")) },
        ],
      };
    }
  }
}

// ============ Exportação ============
function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(v: any) {
  const s = v == null ? "" : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportCsv(ds: ReportDataset, fileName: string) {
  const header = ds.columns.map((c) => csvCell(c.label)).join(";");
  const lines = ds.rows.map((r) =>
    ds.columns
      .map((c) => {
        const v = r[c.key];
        if (c.money && typeof v === "number") return csvCell(v.toFixed(2).replace(".", ","));
        return csvCell(v);
      })
      .join(";"),
  );
  // BOM: o Excel abre com acentos certos.
  downloadFile(`${fileName}.csv`, "﻿" + [header, ...lines].join("\n"), "text/csv;charset=utf-8");
}

function kpiHtml(items: { label: string; value: string }[]) {
  return `<div class="kpi-grid" style="grid-template-columns:repeat(${Math.min(4, items.length)},minmax(0,1fr))">${items
    .map((s) => `<div class="kpi"><div class="label">${escapeHtml(s.label)}</div><div class="value">${escapeHtml(s.value)}</div></div>`)
    .join("")}</div>`;
}

function tableHtml(ds: Pick<ReportDataset, "columns" | "rows">) {
  const thead = ds.columns.map((c) => `<th${c.num ? ' class="num"' : ""}>${escapeHtml(c.label)}</th>`).join("");
  const tbody = ds.rows.length
    ? ds.rows
        .map(
          (r) =>
            `<tr>${ds.columns
              .map((c) => {
                const v = r[c.key];
                const disp = c.money && typeof v === "number" ? brl(v) : v == null ? "" : String(v);
                return `<td${c.num ? ' class="num"' : ""}>${escapeHtml(disp)}</td>`;
              })
              .join("")}</tr>`,
        )
        .join("")
    : `<tr><td colspan="${ds.columns.length}" style="text-align:center;color:#94a3b8;padding:12px">Sem registros no período.</td></tr>`;
  return `<table class="data"><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table>`;
}

function exportPdf(ds: ReportDataset, branding: any) {
  openBrandedPrintDocument({
    branding,
    title: ds.title,
    subtitle: ds.subtitle,
    sections: [
      ...(ds.summary?.length ? [{ title: "Resumo", html: kpiHtml(ds.summary) }] : []),
      {
        title: "Detalhamento",
        html:
          tableHtml(ds) +
          (ds.note ? `<p style="margin-top:8px;font-size:11px;color:#64748b">${escapeHtml(ds.note)}</p>` : ""),
      },
    ],
    footerLeft: "Relatório financeiro · uso interno",
    footerRight: "AMT Dojo Manager",
  });
}

function executiveDataset(d: ReportData, p: Period, today: string) {
  const s = summaryIndicators(d, p, today);
  const kpis = [
    { label: "Recebido", value: brl(s.received) },
    { label: "Contas pagas", value: brl(s.spent) },
    { label: "Resultado", value: brl(s.result) },
    { label: "A receber (a vencer)", value: brl(s.toReceive) },
    { label: "Em atraso", value: brl(s.overdueTotal) },
    { label: "Inadimplência", value: `${s.overdueRate.toFixed(1)}%` },
    { label: "Alunos pagantes", value: String(s.payers) },
    { label: "Ticket médio", value: brl(s.avgTicket) },
  ];
  return { s, kpis };
}

// ============ Tela ============
export function FinanceReports() {
  const fetchFn = useServerFn(getFinanceReportData);
  const { data: branding } = useDojoBranding();
  const today = todayISO();

  const [preset, setPreset] = useState<PresetId>("this_month");
  const [period, setPeriod] = useState<Period>(() => presetPeriod("this_month"));
  const [draft, setDraft] = useState<Period>(period);

  const pickPreset = (id: PresetId) => {
    setPreset(id);
    if (id === "custom") {
      setDraft(period);
      return;
    }
    const p = presetPeriod(id);
    setPeriod(p);
    setDraft(p);
  };

  const draftError =
    !draft.from || !draft.to
      ? "Informe as duas datas."
      : draft.from > draft.to
        ? "A data inicial precisa ser antes da final."
        : diffDaysISO(draft.from, draft.to) > 1830
          ? "Escolha um período de até 5 anos."
          : null;
  const draftChanged = draft.from !== period.from || draft.to !== period.to;

  const q = useQuery({
    queryKey: ["finance-report-data", period.from, period.to],
    queryFn: () => fetchFn({ data: period }),
    staleTime: 60_000,
  });
  const data = q.data as ReportData | undefined;

  const datasets = useMemo(() => {
    if (!data) return null;
    const out = {} as Record<ReportId, ReportDataset>;
    for (const r of REPORTS) out[r.id] = buildReport(r.id, data, period, today);
    return out;
  }, [data, period, today]);
  const exec = useMemo(() => (data ? executiveDataset(data, period, today) : null), [data, period, today]);

  const fileBase = (id: string) => `${id}_${period.from}_a_${period.to}`;

  const run = (id: ReportId, format: "pdf" | "csv") => {
    const ds = datasets?.[id];
    if (!ds) return;
    if (format === "csv") {
      exportCsv(ds, fileBase(id));
      toast.success(`CSV exportado (${ds.rows.length} ${ds.rows.length === 1 ? "linha" : "linhas"})`);
    } else exportPdf(ds, branding);
  };

  const execPdf = () => {
    if (!data || !exec) return;
    const flow = cashflowRows(data, period);
    const flowDs = buildReport("fluxo", data, period, today);
    openBrandedPrintDocument({
      branding,
      title: "Resumo Financeiro",
      subtitle: `Relatório executivo · ${periodText(period)}`,
      sections: [
        { title: "Indicadores do período", html: kpiHtml(exec.kpis) },
        { title: flow.daily ? "Movimento por dia" : "Evolução por mês", html: tableHtml(flowDs) },
        {
          title: "Formas de pagamento recebidas",
          html: tableHtml({
            columns: [
              { key: "name", label: "Forma" },
              { key: "value", label: "Total", num: true, money: true },
            ],
            rows: exec.s.methods,
          }),
        },
      ],
      footerLeft: "Relatório financeiro · uso interno",
      footerRight: "AMT Dojo Manager",
    });
  };

  const execCsv = () => {
    if (!exec) return;
    exportCsv(
      {
        title: "Resumo executivo",
        columns: [
          { key: "indicador", label: "Indicador" },
          { key: "valor", label: "Valor" },
        ],
        rows: [
          { indicador: "Período", valor: periodText(period) },
          ...exec.kpis.map((k) => ({ indicador: k.label, valor: k.value })),
        ],
      },
      fileBase("resumo-executivo"),
    );
    toast.success("CSV exportado");
  };

  const busy = q.isLoading || q.isFetching;
  const ready = Boolean(datasets) && !q.isError;

  return (
    <div className="space-y-4">
      {/* Período */}
      <Card className="border border-[color:var(--dojo-border)] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarRange className="h-4 w-4 text-primary" />
            <h3 className="font-display text-sm font-bold">Período dos relatórios</h3>
          </div>
          <span className="text-xs text-muted-foreground">
            {busy ? (
              <span className="inline-flex items-center gap-1">
                <Loader2 className="h-3 w-3 animate-spin" /> Carregando…
              </span>
            ) : (
              <>
                <b className="text-foreground">{periodText(period)}</b> · vale para todos os relatórios abaixo
              </>
            )}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => pickPreset(p.id)}
              className={
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors " +
                (preset === p.id ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted")
              }
            >
              {p.label}
            </button>
          ))}
        </div>
        {preset === "custom" && (
          <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-dashed pt-3">
            <div className="grid gap-1">
              <Label className="text-xs">De</Label>
              <Input
                type="date"
                className="h-9 w-40"
                value={draft.from}
                onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-xs">Até</Label>
              <Input
                type="date"
                className="h-9 w-40"
                value={draft.to}
                onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
              />
            </div>
            <Button size="sm" className="h-9" disabled={!!draftError || !draftChanged} onClick={() => setPeriod(draft)}>
              Aplicar período
            </Button>
            {draftError && <span className="pb-2 text-xs text-destructive">{draftError}</span>}
          </div>
        )}
        {q.isError && (
          <p className="mt-3 text-xs text-destructive">
            Não foi possível carregar o período: {(q.error as any)?.message ?? "erro desconhecido"}.{" "}
            <button className="underline" onClick={() => q.refetch()}>
              Tentar de novo
            </button>
          </p>
        )}
      </Card>

      {/* Resumo executivo */}
      <Card className="border border-[color:var(--dojo-border)] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h3 className="font-display text-sm font-bold">Resumo executivo do período</h3>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={!ready || busy} onClick={execPdf}>
              <FileText className="mr-1 h-4 w-4" /> PDF completo
            </Button>
            <Button size="sm" variant="outline" disabled={!ready || busy} onClick={execCsv}>
              <FileSpreadsheet className="mr-1 h-4 w-4" /> CSV
            </Button>
          </div>
        </div>
        <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
          {(exec?.kpis.slice(0, 4) ?? [
            { label: "Recebido", value: "—" },
            { label: "Contas pagas", value: "—" },
            { label: "Resultado", value: "—" },
            { label: "A receber (a vencer)", value: "—" },
          ]).map((k) => (
            <div key={k.label} className="rounded-lg border border-[color:var(--dojo-border)] p-3">
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{k.label}</div>
              <div className={"mt-1 font-display text-lg font-bold " + (busy ? "opacity-40" : "")}>{k.value}</div>
            </div>
          ))}
        </div>
      </Card>

      {/* Relatórios */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {REPORTS.map((r) => {
          const n = datasets?.[r.id]?.rows.length;
          return (
            <Card
              key={r.id}
              className="flex flex-col border border-[color:var(--dojo-border)] p-4 transition-colors hover:border-[color:var(--dojo-border-strong)]"
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">{r.name}</h4>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {busy || n == null ? "…" : `${n} ${n === 1 ? "linha" : "linhas"}`}
                </span>
              </div>
              <p className="mb-3 flex-1 text-xs text-muted-foreground">{r.desc}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-2 text-xs"
                  disabled={!ready || busy}
                  onClick={() => run(r.id, "pdf")}
                >
                  <FileText className="mr-1 h-3.5 w-3.5" /> PDF
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-2 text-xs"
                  disabled={!ready || busy}
                  onClick={() => run(r.id, "csv")}
                >
                  <FileSpreadsheet className="mr-1 h-3.5 w-3.5" /> CSV
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

