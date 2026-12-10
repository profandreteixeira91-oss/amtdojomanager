import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { FileBadge, Download, Eye, Loader2, X } from "lucide-react";
import { getMyCertificate, getMyCertificates } from "@/lib/student/student.functions";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  CertificateCanvas,
  downloadCertificatePdf,
  type CertificateTemplate,
} from "@/components/dojo/CertificatePreview";
import { dojoCanonical } from "@/lib/dojo-hosts";
import { Card, EmptyState, ListSkeleton, PageHeader } from "@/components/student/ui";

export const Route = createFileRoute("/app/_student/certificates")({
  head: () => ({ meta: [{ title: "Certificados — Portal do Aluno" }] }),
  component: CertificatesPage,
});

type CertDetail = Awaited<ReturnType<typeof getMyCertificate>>;
type ListItem = { id: string; label: string; issuedAt: string; color: string };

const detailKey = (id: string) => ["student", "certificate", id] as const;

/** Valores do certificado com o código e o link de validação reais (a emissão às vezes grava um código provisório). */
function certValues(c: CertDetail): Record<string, string> {
  const url = dojoCanonical(`/certificate/${c.public_hash}`);
  return { ...c.values, certificado_codigo: c.public_hash, certificado_validacao: url, certificado_qrcode: url };
}

function fileName(item: ListItem): string {
  const slug = item.label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `certificado-${slug || "aluno"}-${item.issuedAt.slice(0, 10)}`;
}

async function saveFromUrl(url: string, name: string) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const blobUrl = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = `${name}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  } catch {
    // Sem permissão de download direto (CORS): abre o PDF para o aluno salvar pelo navegador.
    window.open(url, "_blank", "noopener");
  }
}

function CertificatesPage() {
  const listFn = useServerFn(getMyCertificates);
  const detailFn = useServerFn(getMyCertificate);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["student", "certificates"], queryFn: () => listFn({}) });
  const [viewing, setViewing] = useState<ListItem | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const items: ListItem[] = useMemo(
    () =>
      (data ?? []).map((c) => {
        const g = (c as { dojo_graduations?: { dojo_belts?: { name?: string; color_hex?: string } } }).dojo_graduations;
        return {
          id: c.id,
          label: g?.dojo_belts?.name ?? "Certificado",
          issuedAt: c.issued_at,
          color: g?.dojo_belts?.color_hex ?? "#000",
        };
      }),
    [data],
  );

  const loadDetail = (id: string) =>
    qc.fetchQuery({ queryKey: detailKey(id), queryFn: () => detailFn({ data: { id } }), staleTime: 5 * 60_000 });

  // Os dados de cada certificado já vêm junto com a lista: "Visualizar" e "Baixar PDF" começam sem esperar o servidor.
  useEffect(() => {
    for (const it of items.slice(0, 8)) {
      void qc.prefetchQuery({ queryKey: detailKey(it.id), queryFn: () => detailFn({ data: { id: it.id } }), staleTime: 5 * 60_000 });
    }
  }, [items, qc, detailFn]);

  const download = async (item: ListItem) => {
    if (downloading) return;
    setDownloading(item.id);
    try {
      const c = await loadDetail(item.id);
      if (c.pdf_url) await saveFromUrl(c.pdf_url, fileName(item));
      else if (c.template) await downloadCertificatePdf(c.template as unknown as CertificateTemplate, certValues(c), fileName(item));
      else toast.error("Este certificado ainda não está disponível para download. Fale com a sua academia.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível baixar o certificado");
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <PageHeader title="Certificados" icon={FileBadge} subtitle="Veja e baixe os certificados das suas graduações." />
      {isLoading ? (
        <ListSkeleton rows={2} height={124} />
      ) : items.length === 0 ? (
        <EmptyState icon={FileBadge} title="Nenhum certificado ainda" description="Quando sua academia emitir o certificado de uma graduação, ele aparece aqui." />
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <Card key={item.id} className="p-4">
              <div className="flex items-center gap-3.5">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl ring-1 ring-black/10" style={{ background: item.color }}>
                  <FileBadge className="h-5 w-5 text-white mix-blend-difference" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-bold text-neutral-900">{item.label}</div>
                  <div className="text-[12.5px] text-neutral-500">
                    Emitido em {new Date(item.issuedAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}
                  </div>
                </div>
              </div>
              <div className="mt-3.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setViewing(item)}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-neutral-100 text-[13px] font-semibold text-neutral-800 active:scale-[0.98]"
                >
                  <Eye className="h-4 w-4" /> Visualizar
                </button>
                <button
                  type="button"
                  onClick={() => download(item)}
                  disabled={downloading === item.id}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl text-[13px] font-bold text-white active:scale-[0.98] disabled:opacity-60"
                  style={{ background: "var(--sa-button, var(--sa-primary, #dc2626))" }}
                >
                  {downloading === item.id ? (
                    <><Loader2 className="h-4 w-4 animate-spin" /> Gerando…</>
                  ) : (
                    <><Download className="h-4 w-4" /> Baixar PDF</>
                  )}
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <CertificateViewer
        item={viewing}
        onClose={() => setViewing(null)}
        loadDetail={loadDetail}
        onDownload={download}
        downloading={!!viewing && downloading === viewing.id}
      />
    </div>
  );
}

function CertificateViewer({
  item, onClose, loadDetail, onDownload, downloading,
}: {
  item: ListItem | null;
  onClose: () => void;
  loadDetail: (id: string) => Promise<CertDetail>;
  onDownload: (item: ListItem) => void;
  downloading: boolean;
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: detailKey(item?.id ?? ""),
    queryFn: () => loadDetail(item!.id),
    enabled: !!item,
    staleTime: 5 * 60_000,
  });

  return (
    <Dialog open={!!item} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-3xl gap-0 overflow-hidden bg-white p-0 text-neutral-900 [&>button]:hidden">
        <div className="flex items-center justify-between gap-2 border-b border-neutral-100 px-4 py-3">
          <DialogTitle className="truncate text-sm font-semibold">{item?.label ?? "Certificado"}</DialogTitle>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-md p-1 text-neutral-500 hover:bg-neutral-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-auto bg-neutral-100 p-3">
          {isLoading && (
            <div className="flex h-48 items-center justify-center text-sm text-neutral-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Carregando certificado…
            </div>
          )}
          {error && (
            <p className="p-6 text-center text-sm text-red-600">
              {error instanceof Error ? error.message : "Não foi possível abrir o certificado"}
            </p>
          )}
          {data && data.template && (
            <FitCertificate template={data.template as unknown as CertificateTemplate} values={certValues(data)} />
          )}
          {data && !data.template && (
            <p className="p-6 text-center text-sm text-neutral-600">
              {data.pdf_url
                ? "Toque em “Baixar PDF” para abrir o seu certificado."
                : "Este certificado ainda não está disponível para visualização. Fale com a sua academia."}
            </p>
          )}
        </div>
        <div className="flex gap-2 border-t border-neutral-100 p-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-2xl bg-neutral-100 text-[13px] font-semibold text-neutral-800"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={() => item && onDownload(item)}
            disabled={downloading || !data || (!data.template && !data.pdf_url)}
            className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-neutral-900 text-[13px] font-bold text-white disabled:opacity-60"
          >
            {downloading ? (
              <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Gerando…</>
            ) : (
              <><Download className="h-3.5 w-3.5" /> Baixar PDF</>
            )}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Desenha o certificado no tamanho do modelo, reduzido para caber na largura da tela. */
function FitCertificate({ template, values }: { template: CertificateTemplate; values: Record<string, string> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = width > 0 ? Math.min(width / template.width, 1) : 0;
  return (
    <div ref={ref} className="flex w-full justify-center">
      {scale > 0 && (
        <div className="shadow-md">
          <CertificateCanvas template={template} values={values} scale={scale} />
        </div>
      )}
    </div>
  );
}
