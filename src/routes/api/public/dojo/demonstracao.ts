import { createFileRoute } from "@tanstack/react-router";

// Entrada da demonstração aberta do painel do dono: devolve uma sessão da conta de demonstração (só leitura).
// Quem usa: a página /dojo/demonstracao, que guarda a sessão no navegador e abre o painel.

export const Route = createFileRoute("/api/public/dojo/demonstracao")({
  server: {
    handlers: {
      POST: async () => {
        const headers = {
          "content-type": "application/json",
          "cache-control": "no-store",
          "x-robots-tag": "noindex",
        };
        try {
          const { openDemoSession } = await import("@/lib/dojo/demo-session.server");
          const session = await openDemoSession();
          return new Response(JSON.stringify(session), { status: 200, headers });
        } catch (error) {
          console.error("[dojo-demo]", error instanceof Error ? error.message : "erro");
          return new Response(
            JSON.stringify({
              error: "A demonstração está indisponível agora. Tente de novo em instantes.",
            }),
            {
              status: 503,
              headers,
            },
          );
        }
      },
    },
  },
});
