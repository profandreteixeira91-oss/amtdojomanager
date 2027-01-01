// Comercial › Chatbot: o robô de atendimento da academia — ligar no WhatsApp (ChatbotWhatsappCard), a caixa de
// conversas e os fluxos (modelo pronto + editor de fluxograma). Montar e testar no simulador é livre em todos os planos.
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Bot, Loader2, Plus, Sparkles, Trash2, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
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
import { ChatbotWhatsappCard, CHATBOT_WHATSAPP_KEY } from "@/components/dojo/chatbot/ChatbotWhatsappCard";
import {
  createChatbotFlow,
  deleteChatbotFlow,
  listChatbotFlows,
  setChatbotFlowActive,
  type FluxoResumo,
} from "@/lib/dojo/chatbot/chatbot.functions";

export const Route = createFileRoute("/dojo/app/chatbot/")({
  head: () => ({
    meta: [{ title: "Chatbot — AMT Dojo Manager" }, { name: "robots", content: "noindex" }],
  }),
  component: ChatbotPage,
});

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function ChatbotPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const listar = useServerFn(listChatbotFlows);
  const criar = useServerFn(createChatbotFlow);
  const ativar = useServerFn(setChatbotFlowActive);
  const excluir = useServerFn(deleteChatbotFlow);
  const [nome, setNome] = useState("");
  const [apagar, setApagar] = useState<FluxoResumo | null>(null);

  const q = useQuery({ queryKey: ["dojo", "chatbot", "fluxos"], queryFn: () => listar(), staleTime: 15_000 });
  const fluxos = q.data?.fluxos ?? [];

  const novo = useMutation({
    mutationFn: (modelo: "academia" | "branco") =>
      criar({
        data: {
          nome: nome.trim() || (modelo === "academia" ? "Atendimento da academia" : "Novo fluxo"),
          modelo,
        },
      }),
    onSuccess: ({ id }) => {
      void qc.invalidateQueries({ queryKey: ["dojo", "chatbot", "fluxos"] });
      void navigate({ to: "/dojo/app/chatbot/$id", params: { id } });
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível criar o fluxo."),
  });

  const alternar = useMutation({
    mutationFn: (f: { id: string; ativo: boolean }) => ativar({ data: f }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["dojo", "chatbot", "fluxos"] });
      void qc.invalidateQueries({ queryKey: CHATBOT_WHATSAPP_KEY });
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível mudar o fluxo."),
  });

  const remover = useMutation({
    mutationFn: (id: string) => excluir({ data: { id } }),
    onSuccess: () => {
      setApagar(null);
      toast.success("Fluxo excluído.");
      void qc.invalidateQueries({ queryKey: ["dojo", "chatbot", "fluxos"] });
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível excluir."),
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl border bg-card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Bot className="h-5 w-5" />
          </span>
          <div className="min-w-0 space-y-1.5">
            <h1 className="text-lg font-semibold tracking-tight">Chatbot da academia</h1>
            <p className="text-sm text-muted-foreground">
              Um robô que atende no WhatsApp da academia: responde quem escreve com o menu que você monta e consulta o
              sistema na hora (mensalidade e PIX, horários, graduação, planos e o pedido de aula experimental). Não usa
              IA: responde só o que está no fluxo e nos seus dados.
            </p>
            <p className="text-sm text-muted-foreground">
              Monte e teste à vontade no simulador, com os dados de verdade dos seus alunos (nada é enviado nem
              gravado). Quando estiver pronto, publique o fluxo e ligue o robô no WhatsApp da academia.
            </p>
          </div>
        </div>
      </div>

      <ChatbotWhatsappCard />

      <div className="rounded-2xl border bg-card p-5 sm:p-6">
        <p className="mb-3 font-medium">Criar um fluxo</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={nome}
            onChange={(e) => setNome(e.target.value.slice(0, 80))}
            placeholder="Nome do fluxo (opcional)"
            className="sm:max-w-xs"
          />
          <Button onClick={() => novo.mutate("academia")} disabled={novo.isPending}>
            {novo.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
            Usar o modelo pronto
          </Button>
          <Button variant="outline" onClick={() => novo.mutate("branco")} disabled={novo.isPending}>
            <Plus className="mr-2 h-4 w-4" />
            Começar em branco
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          O modelo pronto já vem com o menu das consultas, a aula experimental e “Falar com a equipe”. Depois é só
          ajustar os textos.
        </p>
      </div>

      <div className="rounded-2xl border bg-card">
        <p className="border-b px-5 py-3 font-medium">Seus fluxos</p>
        {q.isLoading ? (
          <p className="flex items-center gap-2 px-5 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
          </p>
        ) : q.error ? (
          <p className="px-5 py-6 text-sm text-destructive">{(q.error as Error).message}</p>
        ) : fluxos.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">Nenhum fluxo ainda. Comece pelo modelo pronto.</p>
        ) : (
          <ul className="divide-y">
            {fluxos.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <Workflow className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <Link
                    to="/dojo/app/chatbot/$id"
                    params={{ id: f.id }}
                    className="block truncate font-medium hover:underline"
                  >
                    {f.nome}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {f.publicadoEm ? `Publicado em ${dataHora(f.publicadoEm)}` : "Ainda não publicado"}
                    {f.publicadoEm && f.pendente ? " · tem mudanças no rascunho" : ""}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Switch
                    checked={f.ativo}
                    onCheckedChange={(ativo) => alternar.mutate({ id: f.id, ativo })}
                    aria-label={`Fluxo ${f.nome} ativo`}
                  />
                  {f.ativo ? "Ativo" : "Desligado"}
                </label>
                <Button asChild size="sm" variant="outline">
                  <Link to="/dojo/app/chatbot/$id" params={{ id: f.id }}>
                    Editar
                  </Link>
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  aria-label={`Excluir ${f.nome}`}
                  onClick={() => setApagar(f)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <AlertDialog open={!!apagar} onOpenChange={(o) => !o && setApagar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir o fluxo “{apagar?.nome}”?</AlertDialogTitle>
            <AlertDialogDescription>
              O rascunho e a versão publicada somem. Um “Ir para” de outro fluxo que abria este deixa de funcionar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                if (apagar) remover.mutate(apagar.id);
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
