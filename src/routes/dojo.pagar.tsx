// Pagamento da assinatura do Dojo Manager: o checkout da AMT Pagamentos (pacote @amtsistemas/checkout) com o tema do
// Dojo. Só Pix Automático e cartão de crédito. O token do link é a única credencial (abre sem login, para pagar de
// qualquer aparelho); o núcleo só aceita a origem do Dojo. Quem libera a conta é o aviso assinado do núcleo
// (/api/public/dojo/amtpag), nunca esta página.
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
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
  const navigate = useNavigate();
  // O checkout ocupa a tela inteira (no computador: resumo à esquerda, pagamento à direita).
  return t ? (
    <div className="dojo-theme">
      <Checkout
        token={t}
        // Só para testar com o núcleo local (modo simulado); sem ela, o núcleo de produção.
        base={import.meta.env.VITE_AMTPAG_URL || undefined}
        tema={TEMA}
        marca={{ nome: "AMT Dojo Manager", logo: "/brand/dojo-manager-logo.webp" }}
        voltar={{
          texto: "Assinatura",
          href: "/dojo/app/subscription",
          aoClicar: () => void navigate({ to: "/dojo/app/subscription" }),
        }}
        rodape={<MadeByAmt source="dojo-pagamento" />}
      />
    </div>
  ) : (
    <div className="dojo-theme flex min-h-dvh flex-col items-center justify-center gap-6 bg-[#f6f6f7] px-4 text-[#111111]">
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 text-sm text-neutral-600">
        Link de pagamento incompleto. Volte para a{" "}
        <Link to="/dojo/app/subscription" className="font-medium text-neutral-900 underline">
          assinatura
        </Link>{" "}
        e toque em pagar de novo.
      </div>
      <MadeByAmt source="dojo-pagamento" />
    </div>
  );
}
