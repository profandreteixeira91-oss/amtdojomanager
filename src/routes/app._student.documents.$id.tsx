import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Download, FileText, ExternalLink } from "lucide-react";
import { getMyContract } from "@/lib/student/student.functions";
import { CONTRACT_STATUS_LABELS } from "@/lib/dojo/contracts.functions";
import { Card, EmptyState, ListSkeleton, Pill, brand, brandTint } from "@/components/student/ui";

export const Route = createFileRoute("/app/_student/documents/$id")({
  head: () => ({ meta: [{ title: "Contrato — Portal do Aluno" }] }),
  component: ContractDetailPage,
});

function fmtDate(v?: string | null) {
  if (!v) return "—";
  try {
    return new Date(v).toLocaleDateString("pt-BR");
  } catch {
    return "—";
  }
}

function fmtMoney(v?: number | null) {
  if (v == null) return "—";
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function ContractDetailPage() {
  const { id } = useParams({ from: "/app/_student/documents/$id" });
  const fn = useServerFn(getMyContract);
  const { data, isLoading, error } = useQuery({
    queryKey: ["student", "contract", id],
    queryFn: () => fn({ data: { id } }),
  });

  const html = data
    ? `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><style>
      html,body{margin:0;padding:0;background:#fff;color:#111;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;font-size:14px;line-height:1.55}
      .doc{padding:20px 18px;max-width:780px;margin:0 auto}
      .doc h1,.doc h2,.doc h3{color:#111}
      .doc img{max-width:100%;height:auto}
      .doc table{width:100%;border-collapse:collapse}
      .doc hr{border:0;border-top:1px solid #e5e7eb;margin:16px 0}
      header,footer{color:#6b7280;font-size:12px}
    </style></head><body><div class="doc">
      ${data.header_html || ""}
      ${data.content || ""}
      ${data.footer_html || ""}
    </div></body></html>`
    : "";

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link to="/app/documents" className="inline-flex h-9 items-center gap-1.5 rounded-xl pr-3 text-[13px] font-semibold text-neutral-500">
          <ArrowLeft className="h-4 w-4" /> Contratos
        </Link>
        {data?.pdf_url ? (
          <a href={data.pdf_url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-neutral-900 px-3 text-[12.5px] font-semibold text-white">
            <Download className="h-4 w-4" /> Baixar PDF
          </a>
        ) : null}
      </div>

      {isLoading ? (
        <ListSkeleton rows={2} height={140} />
      ) : error || !data ? (
        <EmptyState icon={FileText} title="Contrato indisponível" description="Ele pode ter sido cancelado ou removido pela academia." />
      ) : (
        <>
          <Card className="p-4">
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: brandTint(12), color: brand }}>
                <FileText className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="text-[16px] font-extrabold leading-snug text-neutral-900">{data.title}</h1>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-neutral-500">
                  <Pill tone={data.status === "signed" || data.status === "active" ? "success" : "neutral"}>{CONTRACT_STATUS_LABELS[data.status] ?? data.status}</Pill>
                  {data.contract_number && <span>Nº {data.contract_number}</span>}
                </div>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-neutral-100 pt-3 text-[12px]">
              <Info label="Plano" value={data.plan_name || "—"} />
              <Info label="Mensalidade" value={fmtMoney(data.monthly_value)} />
              <Info label="Início" value={fmtDate(data.start_date)} />
              <Info label="Assinado em" value={fmtDate(data.signed_at)} />
            </dl>
          </Card>

          <Card className="overflow-hidden">
            <iframe title={data.title} srcDoc={html} sandbox="" className="h-[70vh] w-full" />
          </Card>

          {data.pdf_url ? (
            <a href={data.pdf_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-1 text-[13px] font-semibold text-neutral-600">
              Abrir PDF em nova aba <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : null}
        </>
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-neutral-400">{label}</dt>
      <dd className="truncate font-semibold text-neutral-900">{value}</dd>
    </div>
  );
}
