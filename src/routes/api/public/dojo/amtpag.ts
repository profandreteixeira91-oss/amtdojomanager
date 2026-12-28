import { createFileRoute } from "@tanstack/react-router";

// Avisos assinados da AMT Pagamentos (núcleo de cobrança) sobre a assinatura do Dojo Manager. A assinatura do aviso
// (HMAC com o AMTPAG_SEGREDO, janela de 5 min) é conferida antes de tudo; resposta fora de 2xx faz o núcleo tentar
// de novo. Regras em src/lib/dojo/subscription-amtpag.server.ts.

const MAX_BODY = 100_000;

export const Route = createFileRoute("/api/public/dojo/amtpag")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await request.text();
        if (body.length > MAX_BODY) return new Response(null, { status: 413 });
        const { processAmtpagNotice } = await import("@/lib/dojo/subscription-amtpag.server");
        const r = await processAmtpagNotice(
          request.headers.get("x-amt-data"),
          request.headers.get("x-amt-assinatura"),
          body,
        );
        return Response.json(r.body, {
          status: r.status,
          headers: { "cache-control": "no-store", "x-robots-tag": "noindex" },
        });
      },
    },
  },
});
