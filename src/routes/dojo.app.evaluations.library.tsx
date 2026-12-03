import { createFileRoute, redirect } from "@tanstack/react-router";

// Tela antiga do módulo Avaliações: o conteúdo foi unificado. Mantida só para links salvos não quebrarem.
export const Route = createFileRoute("/dojo/app/evaluations/library")({
  beforeLoad: () => {
    throw redirect({ to: "/dojo/app/evaluations/templates", search: { ver: "amt" }, replace: true } as never);
  },
});
