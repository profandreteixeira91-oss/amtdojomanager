import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Info, Loader2, Megaphone, Pin, Send, Trash2 } from "lucide-react";

import { listStaffAnnouncements, staffCreateAnnouncement, staffDeleteAnnouncement } from "@/lib/dojo/staff-data.functions";
import { useStaffLevel } from "@/components/dojo/staff/staff-context";
import { StaffEmpty, StaffError, StaffLoading, StaffNoAccess, StaffPageHeader } from "@/components/dojo/staff/StaffShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { formatBR } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dojo/staff/_portal/announcements")({
  head: () => ({
    meta: [
      { title: "Avisos — Portal da Equipe" },
      { name: "description", content: "Quadro de avisos do dojo no Portal da Equipe." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffAnnouncements,
});

const PRIORITY: Record<string, { label: string; cls: string }> = {
  low: { label: "Baixa", cls: "border-neutral-200 bg-neutral-50 text-neutral-600" },
  normal: { label: "Normal", cls: "border-neutral-200 bg-white text-neutral-600" },
  high: { label: "Importante", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  urgent: { label: "Urgente", cls: "border-red-200 bg-red-50 text-red-700" },
};

function StaffAnnouncements() {
  const level = useStaffLevel("announcements");
  const canWrite = level === "write";
  const qc = useQueryClient();
  const listFn = useServerFn(listStaffAnnouncements);
  const createFn = useServerFn(staffCreateAnnouncement);
  const deleteFn = useServerFn(staffDeleteAnnouncement);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "urgent">("normal");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<{ id: string; title: string } | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["staff-announcements"],
    queryFn: () => listFn(),
    enabled: level !== "none",
  });

  const create = useMutation({
    mutationFn: () => createFn({ data: { title, content, priority } }),
    onSuccess: () => {
      toast.success("Aviso publicado", { description: "Já aparece no app dos alunos." });
      setTitle("");
      setContent("");
      setPriority("normal");
      qc.invalidateQueries({ queryKey: ["staff-announcements"] });
      qc.invalidateQueries({ queryKey: ["staff-dashboard"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Aviso apagado");
      setToDelete(null);
      qc.invalidateQueries({ queryKey: ["staff-announcements"] });
      qc.invalidateQueries({ queryKey: ["staff-dashboard"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (level === "none") return <StaffNoAccess label="Avisos" />;

  const valid = title.trim().length >= 3 && content.trim().length >= 3;

  return (
    <div className="space-y-4">
      <StaffPageHeader
        moduleKey="announcements"
        title="Quadro de avisos"
        subtitle="Avisos publicados para os alunos do dojo."
        readOnly={!canWrite}
      />

      {canWrite && (
        <Card className="space-y-3 border-[color:var(--dojo-border)] p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-neutral-950">
            <Send className="h-4 w-4 text-red-600" /> Novo aviso
          </div>
          <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            O aviso é publicado na hora para todos os alunos, no app do aluno, com o seu nome como autor.
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
            <div className="space-y-1.5">
              <Label htmlFor="ann-title" className="text-xs text-neutral-600">
                Título
              </Label>
              <Input id="ann-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="Ex.: Treino de sábado mudou de horário" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-600">Prioridade</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as typeof priority)}>
                <SelectTrigger aria-label="Prioridade">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PRIORITY).map(([k, p]) => (
                    <SelectItem key={k} value={k}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ann-content" className="text-xs text-neutral-600">
              Mensagem
            </Label>
            <Textarea id="ann-content" value={content} onChange={(e) => setContent(e.target.value)} rows={4} maxLength={8000} />
            <div className="text-right text-[11px] text-neutral-400">{content.length}/8000</div>
          </div>
          <div className="flex justify-end">
            <Button onClick={() => create.mutate()} disabled={!valid || create.isPending}>
              {create.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Send className="mr-1.5 h-4 w-4" />}
              Publicar aviso
            </Button>
          </div>
        </Card>
      )}

      {isLoading ? (
        <StaffLoading />
      ) : error ? (
        <StaffError error={error} onRetry={() => refetch()} />
      ) : !data || data.length === 0 ? (
        <StaffEmpty icon={Megaphone} message="Nenhum aviso publicado." />
      ) : (
        <ul className="space-y-2">
          {data.map((a) => {
            const p = PRIORITY[a.priority ?? "normal"] ?? PRIORITY.normal;
            const open = expanded === a.id;
            const long = (a.content ?? "").length > 220;
            return (
              <li key={a.id}>
                <Card className={cn("space-y-2 border-[color:var(--dojo-border)] p-4", a.expired && "opacity-70")}>
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {a.pinned && <Pin className="h-3.5 w-3.5 text-red-600" aria-label="Fixado" />}
                        <h3 className="text-sm font-bold text-neutral-950">{a.title}</h3>
                        {a.priority && a.priority !== "normal" && (
                          <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-semibold", p.cls)}>{p.label}</span>
                        )}
                        {a.expired && <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-500">Expirado</span>}
                      </div>
                      <div className="mt-0.5 text-[11px] text-neutral-500">
                        {a.author_name ?? "Dojo"} · {formatBR(a.publish_at)}
                        {a.mine ? " · publicado por você" : ""}
                      </div>
                    </div>
                    {canWrite && a.mine && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0 text-neutral-400 hover:bg-red-50 hover:text-red-600"
                        onClick={() => setToDelete({ id: a.id, title: a.title })}
                        aria-label={`Apagar aviso ${a.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                  <p className={cn("whitespace-pre-line text-sm text-neutral-700", !open && "line-clamp-4")}>{a.content ?? a.summary}</p>
                  {long && (
                    <button type="button" className="text-xs font-semibold text-red-600 hover:underline" onClick={() => setExpanded(open ? null : a.id)}>
                      {open ? "Mostrar menos" : "Ler tudo"}
                    </button>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar este aviso?</AlertDialogTitle>
            <AlertDialogDescription>
              “{toDelete?.title}” sai do quadro de avisos e do app dos alunos. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Manter</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (toDelete) remove.mutate(toDelete.id);
              }}
              disabled={remove.isPending}
              className="bg-red-600 hover:bg-red-700"
            >
              {remove.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Apagar aviso
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
