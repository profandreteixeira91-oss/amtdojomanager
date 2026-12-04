import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy, Download, ExternalLink, FileBadge, Search } from "lucide-react";

import { listStaffCertificates } from "@/lib/dojo/staff-data.functions";
import { useStaffLevel } from "@/components/dojo/staff/staff-context";
import {
  StaffEmpty,
  StaffError,
  StaffLoading,
  StaffNoAccess,
  StaffPageHeader,
  StudentAvatar,
} from "@/components/dojo/staff/StaffShell";
import { ScrollList } from "@/components/dojo/ScrollPanel";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatBR } from "@/lib/dates";

export const Route = createFileRoute("/dojo/staff/_portal/certificates")({
  head: () => ({
    meta: [
      { title: "Certificados — Portal da Equipe" },
      { name: "description", content: "Certificados emitidos pelo dojo, com link de validação." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffCertificates,
});

function StaffCertificates() {
  const level = useStaffLevel("certificates");
  const listFn = useServerFn(listStaffCertificates);
  const [q, setQ] = useState("");
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["staff-certificates"],
    queryFn: () => listFn(),
    enabled: level !== "none",
  });

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return data ?? [];
    return (data ?? []).filter((c) => [c.student_name, c.template_name, c.public_hash].filter(Boolean).join(" ").toLowerCase().includes(s));
  }, [data, q]);

  if (level === "none") return <StaffNoAccess label="Certificados" />;

  const url = (hash: string) => `${window.location.origin}/certificate/${hash}`;
  const copy = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(url(hash));
      toast.success("Link de validação copiado");
    } catch {
      toast.error("Não foi possível copiar");
    }
  };

  return (
    <div className="space-y-4">
      <StaffPageHeader
        moduleKey="certificates"
        title="Certificados"
        subtitle="Certificados emitidos pelo dojo. A emissão e os modelos ficam com o dono."
        readOnly
      />

      <Card className="overflow-clip border-[color:var(--dojo-border)]">
        <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--dojo-border)] p-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por aluno, modelo ou código" className="h-9 pl-8" aria-label="Buscar certificado" />
          </div>
          {data && <span className="text-xs text-neutral-500">{rows.length} certificado(s)</span>}
        </div>
        <div className="p-3">
          {isLoading ? (
            <StaffLoading />
          ) : error ? (
            <StaffError error={error} onRetry={() => refetch()} />
          ) : rows.length === 0 ? (
            <StaffEmpty icon={FileBadge} message={q ? "Nenhum certificado neste filtro." : "Nenhum certificado emitido ainda."} />
          ) : (
            <ScrollList aria-label="Certificados emitidos">
              <ul className="divide-y divide-[color:var(--dojo-border)]">
                {rows.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 px-3 py-2.5">
                    <StudentAvatar name={c.student_name} photo={c.photo_url} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-neutral-950">{c.student_name}</div>
                      <div className="truncate text-[11px] text-neutral-500">
                        {c.template_name ?? "Modelo removido"} · {formatBR(c.issued_at)} ·{" "}
                        <code className="font-mono">{c.public_hash.slice(0, 10)}</code>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => copy(c.public_hash)} aria-label="Copiar link de validação" title="Copiar link de validação">
                        <Copy className="h-4 w-4" />
                      </Button>
                      <Button asChild variant="ghost" size="icon" className="h-8 w-8" title="Abrir validação">
                        <a href={url(c.public_hash)} target="_blank" rel="noreferrer" aria-label="Abrir página de validação">
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </Button>
                      {c.pdf_url ? (
                        <Button asChild variant="ghost" size="icon" className="h-8 w-8" title="Baixar PDF">
                          <a href={c.pdf_url} target="_blank" rel="noreferrer" aria-label="Baixar PDF">
                            <Download className="h-4 w-4" />
                          </a>
                        </Button>
                      ) : (
                        <span className="grid h-8 w-8 place-items-center text-neutral-300" title="PDF não disponível">
                          <Download className="h-4 w-4" />
                        </span>
                      )}
                    </div>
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
