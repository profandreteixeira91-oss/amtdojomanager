import { Link } from "@tanstack/react-router";
import { Menu, MessageCircle, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DojoLogo } from "@/components/dojo/DojoLogo";
import { dojoWhatsappUrl } from "@/lib/dojo/contact";

// wide: só aparece na barra a partir de lg (no md não cabe); no menu do celular aparece sempre.
const links: Array<{ href: string; label: string; wide?: boolean }> = [
  { href: "#recursos", label: "Recursos" },
  { href: "#modulos", label: "Módulos" },
  { href: "#novidades", label: "Novidades" },
  { href: "#comparativo", label: "Comparativo" },
  { href: "#planos", label: "Planos" },
  { href: "#faq", label: "FAQ" },
  { href: "#parceiros", label: "Parceiros", wide: true },
];

export function LandingNav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-black/5 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 md:px-6 md:py-4">
        <a href="#top" className="flex items-center gap-2" aria-label="AMT Dojo Manager">
          <DojoLogo className="h-11 w-auto md:h-12" />
        </a>
        <nav className="hidden items-center gap-6 md:flex lg:gap-8">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className={`text-sm font-medium text-[#111111]/70 transition-colors hover:text-[#C1121F] ${l.wide ? "hidden lg:inline" : ""}`}
            >
              {l.label}
            </a>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <Button asChild variant="ghost" size="sm" className="text-[#111111] hover:bg-black/5">
            <Link to="/dojo/auth">Entrar</Link>
          </Button>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="rounded-full border-[#111111]/25 px-4 font-semibold text-[#111111] hover:bg-[#111111] hover:text-white"
          >
            <a href={dojoWhatsappUrl()} target="_blank" rel="noreferrer">
              <MessageCircle className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Tirar dúvidas
            </a>
          </Button>
          <Button
            asChild
            size="sm"
            className="rounded-full bg-[#C1121F] px-5 text-white shadow-sm hover:bg-[#a30f1a]"
          >
            <Link to="/dojo/planos">Teste Grátis</Link>
          </Button>
        </div>
        <div className="flex items-center gap-1 md:hidden">
          <Button
            asChild
            size="sm"
            className="h-10 rounded-full bg-[#C1121F] px-4 text-sm font-bold text-white hover:bg-[#a30f1a]"
          >
            <Link to="/dojo/planos">Teste grátis</Link>
          </Button>
          <button
            aria-label="Abrir menu"
            aria-expanded={open}
            className="-mr-2 grid h-11 w-11 place-items-center rounded-lg text-[#111111]"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? (
              <X className="h-6 w-6" aria-hidden="true" />
            ) : (
              <Menu className="h-6 w-6" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-black/5 bg-white md:hidden">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-3">
            {links.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-[#111111]/80 hover:bg-black/5"
              >
                {l.label}
              </a>
            ))}
            <a
              href={dojoWhatsappUrl()}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpen(false)}
              className="mt-2 flex items-center justify-center gap-2 rounded-full border-2 border-[#111111] px-3 py-2.5 text-sm font-bold text-[#111111]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              Tirar dúvidas no WhatsApp
            </a>
            <div className="mt-2 flex gap-2">
              <Button asChild variant="outline" size="sm" className="flex-1">
                <Link to="/dojo/auth">Entrar</Link>
              </Button>
              <Button
                asChild
                size="sm"
                className="flex-1 rounded-full bg-[#C1121F] text-white hover:bg-[#a30f1a]"
              >
                <Link to="/dojo/planos">Teste Grátis</Link>
              </Button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
