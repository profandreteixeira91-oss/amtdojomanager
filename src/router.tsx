import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { PageRouteError } from "@/components/common/route-error";
import { installStaleBundleRecovery } from "@/lib/stale-bundle";

export const getRouter = () => {
  const queryClient = new QueryClient();

  // Depois de uma publicação, abas abertas pedem arquivos que mudaram de nome: recarrega em vez de quebrar.
  installStaleBundleRecovery();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    // Erro numa página fica dentro do layout (menu continua na tela) e tenta se recuperar sozinho.
    defaultErrorComponent: PageRouteError,
  });

  return router;
};
