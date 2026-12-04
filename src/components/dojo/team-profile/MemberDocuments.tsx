/**
 * Documentos do colaborador (RG, CPF, contrato, certificados…). Arquivos enviados ficam no bucket privado, na pasta
 * do dono, e abrem por link assinado; também aceita o link de um arquivo que já está em outro lugar.
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Archive, ExternalLink, FileText, Loader2, Lock, Plus, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { addTeamDocument, archiveTeamDocument } from "@/lib/dojo/team.functions";
import { supabase } from "@/integrations/supabase/client";
import { brDate } from "@/lib/dates";
import { EmptyState, Field, Panel, SELECT_CLS } from "@/components/dojo/student-profile/ui";
import { DOC_KINDS, docKindLabel } from "./labels";

export function MemberDocuments({
  memberId, docs, loading, onChanged,
}: {
  memberId: string;
  docs: any[];
  loading: boolean;
  onChanged: () => void;
}) {
  const archiveFn = useServerFn(archiveTeamDocument);
  const [addOpen, setAddOpen] = useState(false);
  const [toArchive, setToArchive] = useState<any | null>(null);

  const archive = async () => {
    const d = toArchive;
    setToArchive(null);
    if (!d) return;
    try {
      await archiveFn({ data: { id: d.id } });
      toast.success("Documento arquivado");
      onChanged();
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <Panel
      title="Documentos"
      icon={FileText}
      description="RG, CPF, comprovantes, certificados e diplomas. Os arquivos enviados ficam privados: só você abre."
      action={<Button size="sm" onClick={() => setAddOpen(true)}><Plus className="mr-1 h-4 w-4" /> Anexar</Button>}
    >
      {loading ? (
        <div className="py-8 text-center text-sm text-neutral-500">Carregando documentos…</div>
      ) : docs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Nenhum documento anexado"
          action={<Button size="sm" variant="outline" onClick={() => setAddOpen(true)}><Upload className="mr-1 h-4 w-4" /> Anexar documento</Button>}
        />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-3 rounded-xl border border-neutral-200/80 bg-white px-3 py-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-red-50 text-red-600 ring-1 ring-red-100">
                <FileText className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-neutral-900">{d.title}</div>
                <div className="flex items-center gap-1 text-[11px] text-neutral-500">
                  {docKindLabel(d.kind)} · {brDate(d.created_at)}
                  {d.is_private && <Lock className="h-3 w-3" aria-label="Arquivo privado" />}
                </div>
              </div>
              {d.open_url && (
                <Button size="icon" variant="ghost" className="h-8 w-8" asChild title="Abrir">
                  <a href={d.open_url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${d.title}`}><ExternalLink className="h-4 w-4" /></a>
                </Button>
              )}
              <Button size="icon" variant="ghost" className="h-8 w-8" title="Arquivar" aria-label={`Arquivar ${d.title}`} onClick={() => setToArchive(d)}>
                <Archive className="h-4 w-4 text-neutral-500" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <AddDocumentDialog open={addOpen} onOpenChange={setAddOpen} memberId={memberId} onSaved={onChanged} />

      <AlertDialog open={!!toArchive} onOpenChange={(v) => !v && setToArchive(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Arquivar “{toArchive?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>O documento sai da lista. O arquivo não é apagado.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void archive()}>Arquivar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Panel>
  );
}

function AddDocumentDialog({
  open, onOpenChange, memberId, onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  memberId: string;
  onSaved: () => void;
}) {
  const addFn = useServerFn(addTeamDocument);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("other");
  const [url, setUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) { setTitle(""); setKind("other"); setUrl(""); setFileName(""); }
  }, [open]);

  const handleFile = async (file: File | null) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) return void toast.error("Arquivo maior que 15 MB");
    setUploading(true);
    try {
      // Bucket PRIVADO, na pasta do dono (a policy do bucket exige isso).
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Sessão expirada. Entre de novo.");
      const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
      const path = `${u.user.id}/team/${memberId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from("dojo-documents").upload(path, file, { upsert: false, contentType: file.type || undefined });
      if (error) throw error;
      setUrl(`storage:dojo-documents/${path}`);
      setFileName(file.name);
      if (!title) setTitle(file.name.replace(/\.[^.]+$/, ""));
    } catch (e: any) {
      toast.error(e?.message ?? "Falha no envio do arquivo");
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (!title.trim()) return void toast.error("Dê um título ao documento.");
    if (!url.trim()) return void toast.error("Envie um arquivo ou cole o link.");
    setBusy(true);
    try {
      await addFn({ data: { member_id: memberId, title: title.trim(), kind: kind as any, file_url: url.trim() } });
      toast.success("Documento anexado");
      onSaved();
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message?.includes("Invalid url") ? "Link inválido: use um endereço que comece com https://" : e.message);
    } finally {
      setBusy(false);
    }
  };

  const isUpload = url.startsWith("storage:");

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && !uploading && onOpenChange(v)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Anexar documento</DialogTitle>
          <DialogDescription>Imagem, PDF, Word ou Excel de até 15 MB.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-neutral-200 bg-neutral-50/60 px-4 py-6 text-center transition hover:border-red-200 hover:bg-red-50/40">
            {uploading ? <Loader2 className="h-6 w-6 animate-spin text-red-600" /> : <Upload className="h-6 w-6 text-red-600" />}
            <span className="text-sm font-medium text-neutral-800">
              {uploading ? "Enviando…" : isUpload ? fileName || "Arquivo enviado" : "Escolher arquivo"}
            </span>
            <span className="text-[11px] text-neutral-500">{isUpload ? "Clique para trocar" : "Fica guardado de forma privada"}</span>
            <input
              type="file"
              className="hidden"
              accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"
              disabled={uploading}
              onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
            />
          </label>
          {!isUpload && (
            <Field label="Ou cole o link de um arquivo">
              <Input placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
            </Field>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Título"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
            <Field label="Tipo">
              <select className={SELECT_CLS} value={kind} onChange={(e) => setKind(e.target.value)}>
                {DOC_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </Field>
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy || uploading}>Cancelar</Button>
          <Button onClick={() => void submit()} disabled={busy || uploading}>
            {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Anexar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
