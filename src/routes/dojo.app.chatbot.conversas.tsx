// Comercial › Chatbot › Conversas: quem escreveu para o WhatsApp da academia com o robô ligado. A academia lê,
// responde (sai pelo número da academia), assume a conversa (o robô para) e devolve ao robô. Servidor em
// chatbot-whatsapp.functions.ts; a conversa assumida pelo celular também aparece aqui (whatsapp.server.ts).
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Bot, Hand, Loader2, Search, Send, User, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  listChatbotConversations,
  openChatbotConversation,
  replyChatbotConversation,
  setChatbotConversationOwner,
  type ConversaItem,
  type MensagemItem,
} from "@/lib/dojo/chatbot/chatbot-whatsapp.functions";

export const Route = createFileRoute("/dojo/app/chatbot/conversas")({
  head: () => ({
    meta: [{ title: "Conversas do chatbot — AMT Dojo Manager" }, { name: "robots", content: "noindex" }],
  }),
  component: ConversasPage,
});

const LISTA_KEY = ["dojo", "chatbot", "conversas"] as const;

function quando(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const hoje = new Date();
  return d.toDateString() === hoje.toDateString()
    ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function telefone(t: string | null): string {
  const d = String(t ?? "").replace(/\D/g, "");
  const br = d.startsWith("55") && (d.length === 12 || d.length === 13) ? d.slice(2) : d;
  if (br.length === 11) return `(${br.slice(0, 2)}) ${br.slice(2, 7)}-${br.slice(7)}`;
  if (br.length === 10) return `(${br.slice(0, 2)}) ${br.slice(2, 6)}-${br.slice(6)}`;
  return d;
}

const TIPO_TEXTO: Record<string, string> = {
  imagem: "📷 Foto",
  video: "🎬 Vídeo",
  audio: "🎤 Áudio",
  documento: "📄 Documento",
  localizacao: "📍 Localização",
  outro: "Mensagem",
};

function resumo(c: ConversaItem): string {
  const m = c.ultima;
  if (!m) return "";
  const txt = m.texto?.trim() || TIPO_TEXTO[m.tipo] || "Mensagem";
  const quem = m.origem === "robo" ? "Robô: " : m.origem === "equipe" ? "Você: " : "";
  return quem + txt.replace(/\s+/g, " ");
}

function pausaTexto(ate: string | null): string {
  if (!ate) return "";
  if (ate >= "2999-01-01") return "até você devolver ao robô";
  return `até ${new Date(ate).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`;
}

function ConversasPage() {
  const listar = useServerFn(listChatbotConversations);
  const [busca, setBusca] = useState("");
  const [termo, setTermo] = useState("");
  const [aberta, setAberta] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setTermo(busca.trim()), 350);
    return () => clearTimeout(t);
  }, [busca]);

  const q = useQuery({
    queryKey: [...LISTA_KEY, termo],
    queryFn: () => listar({ data: { busca: termo || undefined } }),
    refetchInterval: 10_000,
  });
  const conversas = q.data?.conversas ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link to="/dojo/app/chatbot">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Chatbot
          </Link>
        </Button>
        <p className="text-sm text-muted-foreground">
          Quem escreveu para o WhatsApp da academia com o robô ligado. Responder daqui passa a conversa para você.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-[320px_1fr]">
        <div className={cn("rounded-2xl border bg-card", aberta ? "hidden md:block" : "")}>
          <div className="relative border-b p-3">
            <Search className="absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value.slice(0, 60))}
              placeholder="Buscar nome ou telefone"
              className="pl-8"
              aria-label="Buscar conversa"
            />
          </div>
          {q.isLoading ? (
            <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
            </p>
          ) : q.error ? (
            <p className="p-4 text-sm text-destructive">{(q.error as Error).message}</p>
          ) : conversas.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              {termo
                ? "Nenhuma conversa com essa busca."
                : "Nenhuma conversa ainda. Com o robô ligado, quem escrever para o WhatsApp da academia aparece aqui."}
            </p>
          ) : (
            <ul className="max-h-[70dvh] divide-y overflow-y-auto">
              {conversas.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setAberta(c.id)}
                    className={cn(
                      "flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/50",
                      aberta === c.id && "bg-muted",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full",
                        c.situacao === "equipe" ? "bg-amber-500/15 text-amber-700" : "bg-primary/10 text-primary",
                      )}
                      title={c.situacao === "equipe" ? "Com a academia" : "Com o robô"}
                    >
                      {c.situacao === "equipe" ? <Hand className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{c.nome || telefone(c.telefone) || "Contato"}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">{quando(c.ultimaEm)}</span>
                      </span>
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-muted-foreground">{resumo(c)}</span>
                        {c.naoLidas > 0 ? (
                          <span className="shrink-0 rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">
                            {c.naoLidas}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={cn("rounded-2xl border bg-card", aberta ? "" : "hidden md:block")}>
          {aberta ? (
            <Conversa id={aberta} voltar={() => setAberta(null)} />
          ) : (
            <p className="p-6 text-sm text-muted-foreground">Escolha uma conversa.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function Bolha({ m }: { m: MensagemItem }) {
  const minha = m.origem !== "contato";
  const url = m.midia?.url;
  return (
    <div className={cn("flex", minha ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm",
          m.origem === "contato" && "bg-muted",
          m.origem === "robo" && "bg-primary/10",
          m.origem === "equipe" && "bg-emerald-500/15",
        )}
      >
        <p className="mb-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
          {m.origem === "robo" ? <Bot className="h-3 w-3" /> : m.origem === "equipe" ? <User className="h-3 w-3" /> : null}
          {m.origem === "robo" ? "Robô" : m.origem === "equipe" ? "Academia" : "Contato"} ·{" "}
          {new Date(m.em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
        </p>
        {url && m.tipo === "imagem" ? (
          <img src={url} alt={m.midia?.nome ?? "Imagem"} className="mb-1 max-h-60 rounded-lg" loading="lazy" />
        ) : null}
        {m.texto ? m.texto : url ? null : <span className="text-muted-foreground">{TIPO_TEXTO[m.tipo] ?? "Mensagem"}</span>}
      </div>
    </div>
  );
}

function Conversa({ id, voltar }: { id: string; voltar: () => void }) {
  const qc = useQueryClient();
  const abrir = useServerFn(openChatbotConversation);
  const responder = useServerFn(replyChatbotConversation);
  const dono = useServerFn(setChatbotConversationOwner);
  const [texto, setTexto] = useState("");
  const fim = useRef<HTMLDivElement>(null);

  const q = useQuery({
    queryKey: ["dojo", "chatbot", "conversa", id],
    queryFn: () => abrir({ data: { id } }),
    refetchInterval: 8_000,
  });
  const total = q.data?.mensagens.length ?? 0;
  useEffect(() => {
    fim.current?.scrollIntoView({ block: "end" });
  }, [total, id]);

  const atualizar = () => {
    void qc.invalidateQueries({ queryKey: ["dojo", "chatbot", "conversa", id] });
    void qc.invalidateQueries({ queryKey: LISTA_KEY });
  };
  const enviar = useMutation({
    mutationFn: () => responder({ data: { id, texto } }),
    onSuccess: () => {
      setTexto("");
      atualizar();
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível enviar."),
  });
  const trocar = useMutation({
    mutationFn: (com: "equipe" | "robo") => dono({ data: { id, com } }),
    onSuccess: (_r, com) => {
      toast.success(com === "robo" ? "Conversa devolvida ao robô." : "Você assumiu a conversa: o robô parou nela.");
      atualizar();
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível mudar a conversa."),
  });

  if (q.isLoading)
    return (
      <p className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Abrindo…
      </p>
    );
  if (q.error || !q.data)
    return <p className="p-6 text-sm text-destructive">{(q.error as Error | null)?.message || "Conversa não encontrada."}</p>;

  const { conversa, mensagens, alunos } = q.data;
  const comEquipe = conversa.situacao === "equipe";

  return (
    <div className="flex h-[75dvh] flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={voltar} aria-label="Voltar à lista">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{conversa.nome || telefone(conversa.telefone) || "Contato"}</p>
          <p className="truncate text-xs text-muted-foreground">
            {telefone(conversa.telefone)}
            {alunos.length ? (
              <>
                {" · "}
                <Users className="inline h-3 w-3" />{" "}
                {alunos.map((a, i) => (
                  <span key={a.id}>
                    {i ? ", " : ""}
                    <Link to="/dojo/app/students/$id" params={{ id: a.id }} className="underline">
                      {a.nome}
                    </Link>
                  </span>
                ))}
              </>
            ) : (
              " · sem cadastro"
            )}
          </p>
        </div>
        {comEquipe ? (
          <Button size="sm" variant="outline" onClick={() => trocar.mutate("robo")} disabled={trocar.isPending}>
            <Bot className="mr-2 h-4 w-4" />
            Devolver ao robô
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={() => trocar.mutate("equipe")} disabled={trocar.isPending}>
            <Hand className="mr-2 h-4 w-4" />
            Assumir
          </Button>
        )}
      </div>
      <p
        className={cn(
          "border-b px-4 py-1.5 text-xs",
          comEquipe ? "bg-amber-500/10 text-amber-800 dark:text-amber-300" : "text-muted-foreground",
        )}
      >
        {comEquipe
          ? `Com a academia: o robô não responde ${pausaTexto(conversa.pausadaAte)}.`
          : "Com o robô: ele responde a próxima mensagem do contato."}
      </p>

      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {mensagens.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sem mensagens.</p>
        ) : (
          mensagens.map((m) => <Bolha key={m.id} m={m} />)
        )}
        <div ref={fim} />
      </div>

      <form
        className="flex items-end gap-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (texto.trim() && !enviar.isPending) enviar.mutate();
        }}
      >
        <Textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value.slice(0, 4000))}
          placeholder="Escreva a resposta (sai pelo WhatsApp da academia)"
          rows={2}
          className="min-h-[44px] flex-1 resize-none"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (texto.trim() && !enviar.isPending) enviar.mutate();
            }
          }}
          aria-label="Resposta"
        />
        <Button type="submit" size="icon" disabled={!texto.trim() || enviar.isPending} aria-label="Enviar">
          {enviar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </form>
    </div>
  );
}
