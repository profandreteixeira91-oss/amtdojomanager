import { createFileRoute } from "@tanstack/react-router";

// Recebe cada página pública vista no Dojo Manager (DojoVisitTracker, via sendBeacon) e grava sem IP nem cookie.
// Responde sempre 204 para não gerar erro no navegador; o motivo de uma visita ignorada vai no cabeçalho x-visita.

export const Route = createFileRoute("/api/public/dojo/visita")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let result = "payload-invalido";
        try {
          let payload: unknown = null;
          try {
            payload = JSON.parse((await request.text()).slice(0, 4000));
          } catch {
            // corpo que não é JSON: ignora sem registrar erro
          }
          if (payload && typeof payload === "object") {
            const { recordFunnelVisit } = await import("@/lib/dojo/funnel-visits.server");
            result = await recordFunnelVisit(request, payload as Record<string, unknown>);
          }
        } catch (error) {
          console.error("[dojo-funil]", error instanceof Error ? error.message : "erro");
          result = "erro";
        }
        return new Response(null, {
          status: 204,
          headers: { "cache-control": "no-store", "x-visita": result, "x-robots-tag": "noindex" },
        });
      },
    },
  },
});
