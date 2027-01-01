import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PartnerPortal } from "@/components/dojo/partner-portal/PartnerPortal";
import { getPartnerPortal } from "@/lib/dojo/partner-portal.functions";

// Área do parceiro (Parceiros AMT, fase 2): resumo com link e QR, indicações, extrato e repasses, material de
// divulgação e dados do repasse. Sem sessão (cookie amt_parceiro) vai para /parceiro/entrar.

export const Route = createFileRoute("/parceiro/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Área do parceiro | AMT Dojo Manager" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PartnerHome,
});

function PartnerHome() {
  const navigate = useNavigate();
  const portalFn = useServerFn(getPartnerPortal);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["partner-portal"],
    queryFn: () => portalFn(),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (!isLoading && !isError && data === null) {
      void navigate({ to: "/parceiro/entrar", replace: true });
    }
  }, [data, isLoading, isError, navigate]);

  if (isError) {
    return (
      <div className="dojo-theme flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f6f6f7] p-6 text-center text-[#111111]">
        <p className="font-semibold">Não foi possível carregar a área do parceiro agora.</p>
        <Button
          onClick={() => void refetch()}
          className="rounded-full bg-[#C1121F] text-white hover:bg-[#a50f1a]"
        >
          Tentar de novo
        </Button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="dojo-theme flex min-h-screen items-center justify-center bg-[#f6f6f7]">
        <Loader2 className="h-6 w-6 animate-spin text-[#111111]/40" />
      </div>
    );
  }
  return <PartnerPortal data={data} />;
}
