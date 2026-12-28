// Pagamento da assinatura do Dojo Manager: o checkout da AMT Pagamentos (pacote @amtsistemas/checkout) com o tema do
// Dojo. Só Pix Automático e cartão de crédito. O token do link é a única credencial (abre sem login, para pagar de
// qualquer aparelho); o núcleo só aceita a origem do Dojo. Quem libera a conta é o aviso assinado do núcleo
// (/api/public/dojo/amtpag), nunca esta página.
import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { z } from "zod";
import { Checkout, type Tema } from "@amtsistemas/checkout/react";
import "@amtsistemas/checkout/estilo.css";
import { MadeByAmt } from "@/components/common/MadeByAmt";

export const Route = createFileRoute("/dojo/pagar")({
  validateSearch: z.object({ t: z.string().max(200).optional() }),
  head: () => ({
    meta: [
      { title: "Pagamento — AMT Dojo Manager" },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: Pagar,
});

// Cores do painel do Dojo (vermelho combate sobre o cinza claro da tela de login).
const TEMA: Tema = {
  modo: "claro",
  primaria: "#dc2626",
  sobrePrimaria: "#ffffff",
  destaque: "#dc2626",
  fundo: "#f6f6f7",
  superficie: "#ffffff",
  texto: "#111111",
  textoSuave: "#5f5f66",
  borda: "#e4e4e7",
  raio: "16px",
};

function Pagar() {
  const { t } = Route.useSearch();
  return (
    <div className="dojo-theme flex min-h-dvh flex-col bg-[#f6f6f7] text-[#111111]">
      <header className="flex items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <Link
          to="/dojo/app/subscription"
          className="inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-900"
        >
          <ChevronLeft className="h-4 w-4" /> Assinatura
        </Link>
      </header>
      <main className="flex flex-1 justify-center px-4 pb-6 sm:px-8">
        <div className="w-full max-w-md">
          {t ? (
            <Checkout
              token={t}
              // Só para testar com o núcleo local (modo simulado); sem ela, o núcleo de produção.
              base={import.meta.env.VITE_AMTPAG_URL || undefined}
              tema={TEMA}
              marca={{ nome: "AMT Dojo Manager", logo: "/brand/dojo-manager-logo.webp" }}
            />
          ) : (
            <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-sm text-neutral-600">
              Link de pagamento incompleto. Volte para a{" "}
              <Link to="/dojo/app/subscription" className="font-medium text-neutral-900 underline">
                assinatura
              </Link>{" "}
              e toque em pagar de novo.
            </div>
          )}
        </div>
      </main>
      <footer className="flex justify-center pb-6">
        <MadeByAmt source="dojo-pagamento" />
      </footer>
    </div>
  );
}
