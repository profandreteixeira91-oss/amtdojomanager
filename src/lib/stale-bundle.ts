/**
 * Arquivos de uma versão anterior do sistema: depois de uma publicação, abas abertas pedem pedaços (chunks) que
 * mudaram de nome e não existem mais. Recarregar a página busca a versão atual.
 */

const RELOAD_KEY = "amt:stale-bundle-reload-at";
const RELOAD_WINDOW_MS = 60_000;

const STALE_BUNDLE =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|ChunkLoadError|Loading chunk [\w-]+ failed|Outdated Optimize Dep/i;

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

/** Erro de carregar um pedaço do sistema que mudou de nome numa publicação nova. */
export function isStaleBundleError(error: unknown): boolean {
  return STALE_BUNDLE.test(errorMessage(error));
}

/** Recarrega a página, no máximo uma vez por minuto (evita ficar recarregando se o erro for outro). */
export function reloadForNewVersion(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < RELOAD_WINDOW_MS) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    /* sessionStorage indisponível: recarrega mesmo assim */
  }
  window.location.reload();
  return true;
}

let recoveryInstalled = false;
/** Arquivos pré-carregados pelo Vite que sumiram numa publicação nova: recarrega em vez de quebrar a tela. */
export function installStaleBundleRecovery() {
  if (recoveryInstalled || typeof window === "undefined") return;
  recoveryInstalled = true;
  window.addEventListener("vite:preloadError", (event) => {
    if (reloadForNewVersion()) event.preventDefault();
  });
}
