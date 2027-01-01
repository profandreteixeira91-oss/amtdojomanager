import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DojoLogo } from "@/components/dojo/DojoLogo";

// Cabeçalho das páginas de conteúdo (guias e páginas por modalidade): logo, volta ao site e teste grátis.

export function ContentHeader({
  back = { label: "Voltar ao site", href: "/dojo" },
}: {
  back?: { label: string; href: string };
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-black/5 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 md:px-6">
        <Link to="/dojo" aria-label="AMT Dojo Manager" className="flex items-center gap-2">
          <DojoLogo className="h-10 w-auto md:h-11" />
        </Link>
        <div className="flex items-center gap-2">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="hidden text-[#111111] hover:bg-black/5 sm:inline-flex"
          >
            <a href={back.href}>
              <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" /> {back.label}
            </a>
          </Button>
          <Button
            asChild
            size="sm"
            className="rounded-full bg-[#C1121F] font-bold text-white hover:bg-[#a30f1a]"
          >
            <a href="/dojo/planos">Teste grátis</a>
          </Button>
        </div>
      </div>
    </header>
  );
}
