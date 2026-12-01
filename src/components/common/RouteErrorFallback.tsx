import { useEffect, useState } from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { errorMessage, isStaleBundleError, reloadForNewVersion } from "@/lib/stale-bundle";

/**
 * Tela de erro das rotas. Antes de mostrar o erro ela tenta se recuperar sozinha:
 *  - arquivo de uma versão anterior que não existe mais (publicação nova com a aba aberta): recarrega a página
 *    uma vez, que já busca a versão atual;
 *  - qualquer outro erro: tenta carregar a tela de novo uma vez (falha passageira de rede ou do servidor).
 * Só se o erro voltar ela aparece, com o detalhe técnico para o suporte.
 */

const RETRY_WINDOW_MS = 15_000;
const retried = new Map<string, number>();

/** Tenta de novo sozinha uma vez por tela e erro (dentro de 15 s). */
function claimAutoRetry(key: string): boolean {
  const now = Date.now();
  const last = retried.get(key);
  if (last && now - last < RETRY_WINDOW_MS) return false;
  retried.set(key, now);
  return true;
}

export type RouteErrorHome = { href: string; label: string };

export function RouteErrorFallback({
  error,
  reset,
  variant,
  home,
}: {
  error: unknown;
  reset: () => void;
  /** "screen" ocupa a tela toda (erro na raiz); "page" fica dentro do layout, com o menu visível. */
  variant: "screen" | "page";
  home: (pathname: string) => RouteErrorHome;
}) {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const message = errorMessage(error);
  const [recovering, setRecovering] = useState(true);

  useEffect(() => {
    console.error("[route error]", error);
    if (isStaleBundleError(error) && reloadForNewVersion()) return;
    if (claimAutoRetry(`${pathname}|${message}`)) {
      setRecovering(true);
      const t = setTimeout(() => {
        void router.invalidate();
        reset();
      }, 600);
      return () => clearTimeout(t);
    }
    setRecovering(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma tentativa por erro
  }, [error]);

  const box =
    variant === "screen"
      ? "flex min-h-screen items-center justify-center bg-background px-4"
      : "flex min-h-[50vh] items-center justify-center px-4 py-10";

  if (recovering) {
    return (
      <div className={box} role="status" aria-live="polite">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </div>
      </div>
    );
  }

  const back = home(pathname);
  return (
    <div className={box}>
      <div className="max-w-md text-center">
        <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-destructive/20 bg-destructive/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-destructive">
          <span className="h-1.5 w-1.5 rounded-full bg-destructive" />
          Ops — algo saiu do trilho
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Não conseguimos carregar esta tela
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Tente novamente. Se o problema continuar, recarregue a página ou volte ao início.
        </p>
        <p className="mt-3 break-words rounded-lg bg-muted/60 px-3 py-2 font-mono text-[11px] text-muted-foreground">
          {message}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              void router.invalidate();
              reset();
            }}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 transition-colors hover:bg-primary/90"
          >
            Tentar novamente
          </button>
          <button
            onClick={() => window.location.reload()}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-input bg-background px-5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Recarregar a página
          </button>
          <a
            href={back.href}
            className="inline-flex h-10 items-center justify-center rounded-lg px-5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            {back.label}
          </a>
        </div>
      </div>
    </div>
  );
}
