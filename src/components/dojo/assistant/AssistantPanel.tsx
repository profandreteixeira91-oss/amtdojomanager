import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Compass, LifeBuoy, MessageCircleQuestion, RotateCcw, SendHorizontal, X } from "lucide-react";
import { answerById, reply, suggestionsFor, type AssistantReply } from "@/lib/dojo/assistant/engine";
import type { AnswerEntry } from "@/lib/dojo/assistant/answers";
import { cn } from "@/lib/utils";

/**
 * Chat do Assistente virtual. Responde com o banco de respostas (src/lib/dojo/assistant/answers.ts), sem IA e
 * sem servidor: a pergunta nunca sai do navegador. A conversa fica só nesta aba (sessionStorage).
 */

type StoredReply =
  | { kind: "answer"; id: string }
  | { kind: "choose"; ids: string[] }
  | { kind: "none"; ids: string[]; near: boolean }
  | { kind: "smalltalk"; text: string };

type ChatMessage = { role: "user"; content: string } | { role: "assistant"; reply: StoredReply };

const STORAGE_KEY = "dojo-assistant:v2";
const MAX_STORED = 40;
const MAX_INPUT = 500;

function toStored(r: AssistantReply): StoredReply {
  switch (r.kind) {
    case "answer":
      return { kind: "answer", id: r.entry.id };
    case "choose":
      return { kind: "choose", ids: r.options.map((o) => o.id) };
    case "none":
      return { kind: "none", ids: r.suggestions.map((o) => o.id), near: r.near };
    default:
      return { kind: "smalltalk", text: r.text };
  }
}

function loadMessages(): ChatMessage[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as ChatMessage[]) : [];
    return Array.isArray(parsed) ? parsed.slice(-MAX_STORED) : [];
  } catch {
    return [];
  }
}

const entries = (ids: string[]) => ids.map(answerById).filter((e): e is AnswerEntry => !!e);

export default function AssistantPanel({
  open,
  pathname,
  onClose,
  onStartTutorial,
}: {
  open: boolean;
  pathname: string;
  onClose: () => void;
  onStartTutorial: (trackId: string) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(loadMessages);
  const [input, setInput] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const suggestions = useMemo(() => suggestionsFor(pathname), [pathname]);

  // Ao abrir uma tela pelo chat: no celular o chat fecha (cobre a tela toda); no computador fica aberto ao lado.
  const closeOnMobile = () => {
    if (window.matchMedia("(max-width: 639px)").matches) onClose();
  };

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-MAX_STORED)));
    } catch {
      /* armazenamento cheio ou bloqueado: a conversa só não sobrevive ao recarregar */
    }
  }, [messages]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  function ask(text: string) {
    const question = text.trim().slice(0, MAX_INPUT);
    if (!question) return;
    const previous = [...messages].reverse().find((m) => m.role === "user") as { content: string } | undefined;
    const r = reply(question, { route: pathname, previous: previous?.content });
    setMessages((prev) => [...prev, { role: "user", content: question }, { role: "assistant", reply: toStored(r) }]);
    setInput("");
  }

  /** Escolha de um botão (sugestão, "Você quis dizer", relacionada): responde a entrada direto, sem buscar de novo. */
  function pick(entry: AnswerEntry) {
    setMessages((prev) => [
      ...prev,
      { role: "user", content: entry.perguntas[0] },
      { role: "assistant", reply: { kind: "answer", id: entry.id } },
    ]);
  }

  function reset() {
    setMessages([]);
    setInput("");
    inputRef.current?.focus();
  }

  if (!open) return null;

  return (
    <section
      role="dialog"
      aria-label="Assistente virtual"
      className="fixed inset-x-2 bottom-2 top-16 z-40 flex flex-col overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:top-auto sm:h-[min(640px,calc(100dvh-6rem))] sm:w-[400px]"
    >
      <header className="flex items-center gap-3 border-b border-border px-4 py-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
          <MessageCircleQuestion className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold leading-tight">Assistente AMT</div>
          <div className="truncate text-xs text-muted-foreground">Tire dúvidas sobre como usar o sistema</div>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={reset}
            className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Nova conversa"
            aria-label="Nova conversa"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          title="Fechar (Esc)"
          aria-label="Fechar assistente"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
        {messages.length === 0 && (
          <div className="space-y-3">
            <Bubble>
              Olá! Sou o assistente do <b>AMT Dojo Manager</b>. Pergunte como fazer qualquer coisa no sistema — cadastrar
              alunos, cobrar mensalidades, configurar o check-in, graduar, emitir certificados e muito mais.
            </Bubble>
            <div className="text-xs font-medium text-muted-foreground">Sugestões</div>
            <OptionList options={suggestions} onPick={pick} />
          </div>
        )}

        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm text-primary-foreground">
                {m.content}
              </div>
            </div>
          ) : (
            <AssistantMessage
              key={i}
              reply={m.reply}
              pathname={pathname}
              onPick={pick}
              onNavigate={closeOnMobile}
              onStartTutorial={onStartTutorial}
            />
          ),
        )}
      </div>

      <form
        className="border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, MAX_INPUT))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                ask(input);
              }
            }}
            rows={1}
            placeholder="Digite sua dúvida…"
            aria-label="Sua pergunta"
            className="max-h-32 min-h-[40px] flex-1 resize-none rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
          <button
            type="submit"
            disabled={!input.trim()}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground disabled:opacity-40"
            aria-label="Enviar pergunta"
            title="Enviar (Enter)"
          >
            <SendHorizontal className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
          Respostas do banco de ajuda do AMT Dojo Manager. O que você digita não sai do seu navegador.
        </p>
      </form>
    </section>
  );
}

function Bubble({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "warn" }) {
  return (
    <div className="flex justify-start">
      <div
        className={cn(
          "max-w-[92%] space-y-2 rounded-2xl rounded-bl-md px-3.5 py-2.5 text-sm leading-relaxed",
          tone === "warn" ? "bg-amber-500/10" : "bg-muted",
        )}
      >
        {children}
      </div>
    </div>
  );
}

function OptionList({ options, onPick }: { options: AnswerEntry[]; onPick: (e: AnswerEntry) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onPick(o)}
          className="rounded-xl border border-border bg-card px-3 py-2 text-left text-sm hover:border-primary/50 hover:bg-primary/5"
        >
          {o.perguntas[0]}
        </button>
      ))}
    </div>
  );
}

function AssistantMessage({
  reply: r,
  pathname,
  onPick,
  onNavigate,
  onStartTutorial,
}: {
  reply: StoredReply;
  pathname: string;
  onPick: (e: AnswerEntry) => void;
  onNavigate: () => void;
  onStartTutorial: (trackId: string) => void;
}) {
  if (r.kind === "smalltalk") {
    return (
      <Bubble>
        <AssistantMarkdown text={r.text} onNavigate={onNavigate} />
      </Bubble>
    );
  }

  if (r.kind === "choose") {
    return (
      <Bubble>
        <p>Encontrei mais de um assunto parecido. Qual deles?</p>
        <OptionList options={entries(r.ids)} onPick={onPick} />
      </Bubble>
    );
  }

  if (r.kind === "none") {
    const options = entries(r.ids);
    return (
      <Bubble tone="warn">
        <p>
          {r.near
            ? "Não tenho certeza do que você procura. Seria um destes?"
            : "Não encontrei isso no banco de ajuda. Tente com outras palavras — o nome da tela ou do botão costuma ajudar."}
        </p>
        {options.length > 0 && <OptionList options={options} onPick={onPick} />}
        <Link
          to="/dojo/app/support"
          onClick={onNavigate}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary underline underline-offset-2"
        >
          <LifeBuoy className="h-3.5 w-3.5" /> Falar com o suporte da AMT
        </Link>
      </Bubble>
    );
  }

  const entry = answerById(r.id);
  if (!entry) {
    return (
      <Bubble tone="warn">
        <p>Esta resposta foi atualizada. Faça a pergunta de novo.</p>
      </Bubble>
    );
  }
  const related = entries(entry.relacionadas ?? []).slice(0, 3);
  const showScreen = entry.tela && pathname !== entry.tela;
  return (
    <Bubble>
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{entry.tema}</div>
      <AssistantMarkdown text={entry.resposta} onNavigate={onNavigate} />
      {(entry.tutorial || showScreen) && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {entry.tutorial && (
            <button
              type="button"
              onClick={() => onStartTutorial(entry.tutorial!)}
              className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-card px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/10"
              title="Abre o tutorial guiado, que mostra cada passo na própria tela"
            >
              <Compass className="h-3.5 w-3.5" /> Me mostre na tela
            </button>
          )}
          {showScreen && (
            <Link
              to={entry.tela!}
              onClick={onNavigate}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs hover:border-primary/40"
            >
              Abrir a tela <ArrowUpRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      )}
      {related.length > 0 && (
        <div className="space-y-1 border-t border-border pt-2">
          <div className="text-[11px] font-medium text-muted-foreground">Perguntas relacionadas</div>
          {related.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => onPick(o)}
              className="block w-full text-left text-xs text-primary hover:underline"
            >
              {o.perguntas[0]}
            </button>
          ))}
        </div>
      )}
    </Bubble>
  );
}

// ─────────── Markdown mínimo (negrito, listas e links), sem HTML injetado ───────────

function AssistantMarkdown({ text, onNavigate }: { text: string; onNavigate: () => void }) {
  const blocks = text.replace(/\r/g, "").split(/\n{2,}/);
  return (
    <div className="space-y-2 break-words">
      {blocks.map((block, bi) => (
        <div key={bi} className="space-y-1">
          {block
            .split("\n")
            .filter((l) => l.trim())
            .map((l, li) => {
              const item = l.match(/^\s*([-*•]|\d+[.)])\s+(.*)$/);
              if (item) {
                return (
                  <div key={li} className="flex gap-2 pl-1">
                    <span className="shrink-0 text-muted-foreground">{/\d/.test(item[1]) ? item[1] : "•"}</span>
                    <span>{inline(item[2], onNavigate)}</span>
                  </div>
                );
              }
              return <p key={li}>{inline(l, onNavigate)}</p>;
            })}
        </div>
      ))}
    </div>
  );
}

function inline(text: string, onNavigate: () => void): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(<Fragment key={k++}>{text.slice(last, m.index)}</Fragment>);
    if (m[1] != null) {
      out.push(<strong key={k++}>{m[1]}</strong>);
    } else if (/^\/dojo\/app(\/|$|\?)/.test(m[3])) {
      // Link com parâmetros (ex.: /dojo/app/account?tab=recess): o roteador recebe o caminho e o search separados.
      const [path, query] = m[3].split("?");
      const search = query ? Object.fromEntries(new URLSearchParams(query)) : undefined;
      out.push(
        <Link
          key={k++}
          to={path}
          search={search as never}
          onClick={onNavigate}
          className="font-medium text-primary underline underline-offset-2"
        >
          {m[2]}
        </Link>,
      );
    } else {
      out.push(<Fragment key={k++}>{m[2]}</Fragment>);
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(<Fragment key={k++}>{text.slice(last)}</Fragment>);
  return out;
}
