import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarOff, Loader2, Megaphone, Pencil, Trash2, CheckCircle2, Info } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
import { recessDaysBetween, recessReturnDay, validateRecess } from "@/lib/dojo/recess";
import {
  announceRecess,
  deleteRecessPeriod,
  listRecessPeriods,
  recessAnnouncementText,
  saveRecessPeriod,
  type RecessRow,
} from "@/lib/dojo/recess.functions";

/**
 * Minha conta › Recesso: períodos em que a academia para (regras em `src/lib/dojo/recess.ts`). No recesso, os avisos
 * automáticos de aula não saem para os alunos, os de financeiro saem normalmente e as faltas não contam.
 */

type Form = { id?: string; title: string; start_date: string; end_date: string };
const EMPTY: Form = { title: "Recesso de fim de ano", start_date: "", end_date: "" };

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Não foi possível salvar.");

function statusOf(p: RecessRow, today: string): { label: string; tone: string } {
  if (p.end_date < today) return { label: "Encerrado", tone: "bg-neutral-100 text-neutral-600" };
  if (p.start_date <= today) return { label: "Em andamento", tone: "bg-sky-100 text-sky-800" };
  return { label: "Agendado", tone: "bg-amber-100 text-amber-900" };
}

export function RecessTab() {
  const qc = useQueryClient();
  const list = useServerFn(listRecessPeriods);
  const save = useServerFn(saveRecessPeriod);
  const remove = useServerFn(deleteRecessPeriod);
  const announce = useServerFn(announceRecess);
  const [form, setForm] = useState<Form>(EMPTY);
  const [toDelete, setToDelete] = useState<RecessRow | null>(null);
  const [toAnnounce, setToAnnounce] = useState<RecessRow | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ["dojo", "recess"], queryFn: () => list() });
  const today = data?.today ?? "";
  const periods = data?.periods ?? [];
  const current = periods
    .filter((p) => !today || p.end_date >= today)
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  const past = periods.filter((p) => today && p.end_date < today);
  const refresh = () => qc.invalidateQueries({ queryKey: ["dojo", "recess"] });

  const saveMut = useMutation({
    mutationFn: (f: Form) => save({ data: f }),
    onSuccess: async () => {
      toast.success(form.id ? "Recesso atualizado." : "Recesso cadastrado.");
      setForm(EMPTY);
      await refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const deleteMut = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: async () => {
      toast.success("Recesso excluído.");
      setToDelete(null);
      await refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const announceMut = useMutation({
    mutationFn: (id: string) => announce({ data: { id } }),
    onSuccess: async () => {
      toast.success("Aviso publicado no quadro de avisos e enviado aos alunos.");
      setToAnnounce(null);
      await refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const problem = form.start_date && form.end_date ? validateRecess(form) : null;
  const days =
    form.start_date && form.end_date && !problem
      ? recessDaysBetween(form.start_date, form.end_date, [form])
      : 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const err = validateRecess(form);
    if (err) return void toast.error(err);
    saveMut.mutate({ ...form, title: form.title.trim() });
  }

  const row = (p: RecessRow) => {
    const st = statusOf(p, today);
    const ended = p.end_date < today;
    const len = recessDaysBetween(p.start_date, p.end_date, [p]);
    return (
      <li
        key={p.id}
        className="flex flex-col gap-3 rounded-xl border border-neutral-200 p-3 sm:flex-row sm:items-center"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-neutral-900">{p.title}</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${st.tone}`}>
              {st.label}
            </span>
            {p.announcement_id ? (
              <Badge variant="outline" className="gap-1 text-[11px]">
                <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Alunos avisados
              </Badge>
            ) : null}
          </div>
          <p className="mt-0.5 text-sm text-neutral-600">
            {formatBR(p.start_date)} a {formatBR(p.end_date)} · {len} {len === 1 ? "dia" : "dias"} ·
            volta em {formatBR(recessReturnDay(p))}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!ended && !p.announcement_id ? (
            <Button size="sm" variant="outline" onClick={() => setToAnnounce(p)}>
              <Megaphone className="mr-1.5 h-4 w-4" /> Avisar os alunos
            </Button>
          ) : null}
          {!ended ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                setForm({
                  id: p.id,
                  title: p.title,
                  start_date: p.start_date,
                  end_date: p.end_date,
                })
              }
            >
              <Pencil className="mr-1.5 h-4 w-4" /> Editar
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            className="text-red-600 hover:text-red-700"
            onClick={() => setToDelete(p)}
          >
            <Trash2 className="mr-1.5 h-4 w-4" /> Excluir
          </Button>
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarOff className="h-5 w-5 text-red-600" /> Recesso da academia
          </CardTitle>
          <p className="text-sm text-neutral-600">
            Cadastre os períodos em que a academia para, como as férias de fim de ano. Vale para a
            academia toda.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <ul className="list-disc space-y-0.5 pl-4">
              <li>
                Os alunos <b>não recebem</b> os avisos automáticos de aula: lembrete de aula,
                mudança de grade e confirmação de presença.
              </li>
              <li>
                Os avisos de <b>financeiro continuam</b>: vencimento, atraso e pagamento recebido.
                As mensalidades não param (para isso, use o trancamento na ficha do aluno).
              </li>
              <li>
                <b>Faltas não contam</b>: na lista de presença o dia aparece como “R”, e o Radar e
                as Ausências não contam esses dias. Quem treinar no recesso ganha a presença
                normalmente.
              </li>
            </ul>
          </div>

          <form
            onSubmit={submit}
            className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end"
          >
            <div className="space-y-1.5">
              <Label htmlFor="recess-title">Nome</Label>
              <Input
                id="recess-title"
                value={form.title}
                maxLength={80}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex.: Recesso de fim de ano"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="recess-start">De</Label>
              <Input
                id="recess-start"
                type="date"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="recess-end">Até</Label>
              <Input
                id="recess-end"
                type="date"
                value={form.end_date}
                min={form.start_date || undefined}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
              />
            </div>
            <div className="flex gap-2">
              {form.id ? (
                <Button type="button" variant="ghost" onClick={() => setForm(EMPTY)}>
                  Cancelar
                </Button>
              ) : null}
              <Button
                type="submit"
                disabled={saveMut.isPending || !form.start_date || !form.end_date || !!problem}
              >
                {saveMut.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                {form.id ? "Salvar alterações" : "Cadastrar recesso"}
              </Button>
            </div>
          </form>
          {problem ? (
            <p className="text-sm text-red-600">{problem}</p>
          ) : days ? (
            <p className="text-sm text-neutral-600">
              {days} {days === 1 ? "dia" : "dias"} de recesso; as aulas voltam em{" "}
              {formatBR(recessReturnDay(form))}.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recessos agendados</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="flex items-center gap-2 text-sm text-neutral-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
            </p>
          ) : current.length ? (
            <ul className="space-y-2">{current.map(row)}</ul>
          ) : (
            <p className="text-sm text-neutral-500">Nenhum recesso agendado.</p>
          )}
          {past.length ? (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-medium text-neutral-600">
                Recessos anteriores ({past.length})
              </summary>
              <ul className="mt-2 space-y-2">{past.map(row)}</ul>
            </details>
          ) : null}
        </CardContent>
      </Card>

      <AlertDialog open={!!toAnnounce} onOpenChange={(o) => !o && setToAnnounce(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Avisar os alunos do recesso?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>
                  Publica um aviso fixado no Quadro de Avisos e envia a notificação aos alunos
                  ativos (app e WhatsApp, se conectado). O aviso sai do quadro no dia da volta.
                </p>
                {toAnnounce ? (
                  <p className="rounded-lg bg-neutral-50 p-3 text-neutral-800">
                    <b>{toAnnounce.title}</b>
                    <br />
                    {recessAnnouncementText(toAnnounce).summary}
                  </p>
                ) : null}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={announceMut.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (toAnnounce) announceMut.mutate(toAnnounce.id);
              }}
            >
              {announceMut.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Publicar e avisar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir o recesso?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete
                ? `${toDelete.title} (${formatBR(toDelete.start_date)} a ${formatBR(toDelete.end_date)}). `
                : ""}
              Os dias voltam a contar falta e os avisos de aula voltam a sair. O aviso já publicado
              no Quadro de Avisos, se houver, continua lá.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              disabled={deleteMut.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (toDelete) deleteMut.mutate(toDelete.id);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
