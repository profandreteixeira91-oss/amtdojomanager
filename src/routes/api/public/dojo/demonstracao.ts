import { createFileRoute } from "@tanstack/react-router";

// Entrada da conta de demonstração do painel do dono: devolve uma sessão da conta de demonstração (só leitura).
// Desde 02/01/2027 não é mais aberta ao público (o site oferece só o teste grátis): exige a chave do cabeçalho
// `x-demo-key` (demoEntryKey), que só o gerador de vídeos do YouTube tem. Sem a chave, responde 404.

export const Route = createFileRoute("/api/public/dojo/demonstracao")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const headers = {
          "content-type": "application/json",
          "cache-control": "no-store",
          "x-robots-tag": "noindex",
        };
        try {
          const { isDemoEntryKey, openDemoSession } =
            await import("@/lib/dojo/demo-session.server");
          if (!(await isDemoEntryKey(request.headers.get("x-demo-key")))) {
            return new Response(JSON.stringify({ error: "not_found" }), { status: 404, headers });
          }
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
