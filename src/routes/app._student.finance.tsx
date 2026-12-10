import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { CheckCircle2, ChevronRight, QrCode, Receipt, Wallet } from "lucide-react";
import { getMyInvoices } from "@/lib/student/student.functions";
import { brDate } from "@/lib/format";
import { todayISO } from "@/lib/dates";
import { Card, EmptyState, ListSkeleton, PageHeader, Pill, Segmented, brl } from "@/components/student/ui";

export const Route = createFileRoute("/app/_student/finance")({
  head: () => ({ meta: [{ title: "Financeiro — Portal do Aluno" }] }),
  component: FinancePage,
});

type Invoice = Awaited<ReturnType<typeof getMyInvoices>>[number];
type Eff = "overdue" | "due_today" | "upcoming" | "paid" | "canceled";

function effective(inv: Invoice): Eff {
  if (inv.status === "paid") return "paid";
  if (inv.status === "canceled" || inv.status === "cancelled") return "canceled";
  const today = todayISO();
  if (inv.due_date < today || inv.status === "overdue") return "overdue";
  if (inv.due_date === today) return "due_today";
  return "upcoming";
}

const EFF_PILL: Record<Eff, { label: string; tone: "danger" | "warning" | "info" | "success" | "neutral" }> = {
  overdue: { label: "Vencida", tone: "danger" },
  due_today: { label: "Vence hoje", tone: "warning" },
  upcoming: { label: "A vencer", tone: "info" },
  paid: { label: "Paga", tone: "success" },
  canceled: { label: "Cancelada", tone: "neutral" },
};

function FinancePage() {
  const fn = useServerFn(getMyInvoices);
  const { data, isLoading } = useQuery({ queryKey: ["student", "invoices"], queryFn: () => fn({}) });
  const [tab, setTab] = useState<"open" | "paid">("open");

  const { open, paid, overdueTotal, openTotal } = useMemo(() => {
    const list = (data ?? []).map((inv) => ({ inv, eff: effective(inv) }));
    const open = list
      .filter((x) => x.eff === "overdue" || x.eff === "due_today" || x.eff === "upcoming")
      .sort((a, b) => a.inv.due_date.localeCompare(b.inv.due_date));
    const paid = list.filter((x) => x.eff === "paid" || x.eff === "canceled");
    return {
      open,
      paid,
      openTotal: open.reduce((a, x) => a + Number(x.inv.amount ?? 0), 0),
      overdueTotal: open.filter((x) => x.eff !== "upcoming").reduce((a, x) => a + Number(x.inv.amount ?? 0), 0),
    };
  }, [data]);

  const nextDue = open[0]?.inv;
  const late = overdueTotal > 0;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <PageHeader title="Financeiro" icon={Wallet} subtitle="Suas mensalidades e cobranças." />

      {isLoading ? (
        <ListSkeleton rows={3} height={84} />
      ) : (data?.length ?? 0) === 0 ? (
        <EmptyState icon={Receipt} title="Nenhuma cobrança" description="Quando a academia lançar uma cobrança para você, ela aparece aqui." />
      ) : (
        <>
          {/* Resumo */}
          <section
            className={`rounded-[26px] p-5 ${late ? "bg-red-600 text-white" : open.length ? "bg-neutral-900 text-white" : "bg-emerald-600 text-white"}`}
          >
            {open.length === 0 ? (
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-9 w-9 shrink-0" />
                <div>
                  <div className="text-[18px] font-extrabold leading-tight">Tudo em dia</div>
                  <div className="text-[13px] text-white/80">Você não tem cobranças em aberto.</div>
                </div>
              </div>
            ) : (
              <>
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">{late ? "Em atraso" : "Em aberto"}</div>
                <div className="mt-1 text-[32px] font-black leading-none tabular-nums">{brl(late ? overdueTotal : openTotal)}</div>
                <div className="mt-2 text-[13px] text-white/80">
                  {open.length === 1 ? "1 cobrança" : `${open.length} cobranças`}
                  {nextDue ? ` · próximo vencimento ${brDate(nextDue.due_date)}` : ""}
                </div>
                {nextDue && (
                  <Link
                    to="/app/invoice/$id"
                    params={{ id: nextDue.id }}
                    className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[14px] font-bold text-neutral-900 transition active:scale-[0.98]"
                  >
                    <QrCode className="h-4 w-4" /> Pagar {brl(nextDue.amount)} com Pix
                  </Link>
                )}
              </>
            )}
          </section>

          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "open", label: "Em aberto", badge: open.length || undefined },
              { value: "paid", label: "Histórico" },
            ]}
          />

          {(tab === "open" ? open : paid).length === 0 ? (
            <EmptyState
              icon={tab === "open" ? CheckCircle2 : Receipt}
              title={tab === "open" ? "Nada em aberto" : "Sem pagamentos ainda"}
            />
          ) : (
            <Card className="divide-y divide-neutral-100 overflow-hidden">
              {(tab === "open" ? open : paid).map(({ inv, eff }) => {
                const pill = EFF_PILL[eff];
                const payable = tab === "open";
                const body = (
                  <div className="flex items-center gap-3 px-4 py-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-semibold text-neutral-900">{inv.description ?? "Mensalidade"}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-[12px] text-neutral-500">
                        <span>{eff === "paid" && inv.paid_at ? `Paga em ${brDate(inv.paid_at)}` : `Vence ${brDate(inv.due_date)}`}</span>
                        <Pill tone={pill.tone}>{pill.label}</Pill>
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-[15px] font-extrabold tabular-nums text-neutral-900">{brl(inv.amount)}</div>
                    {payable && <ChevronRight className="h-4 w-4 shrink-0 text-neutral-300" />}
                  </div>
                );
                return payable ? (
                  <Link key={inv.id} to="/app/invoice/$id" params={{ id: inv.id }} className="block transition active:bg-neutral-50">
                    {body}
                  </Link>
                ) : (
                  <div key={inv.id}>{body}</div>
                );
              })}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
