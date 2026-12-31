import { useState } from "react";
import { ArrowRight, Sparkles, X } from "lucide-react";

// Faixa de aviso no topo da página inicial: a novidade do momento. Troque o texto e o link quando houver outra; o item
// precisa existir em #novidades (NewFeatures.tsx) ou ter página própria.
export function AnnouncementBar() {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div className="relative bg-[#111111] px-10 py-2.5 text-center text-xs font-medium text-white sm:text-sm">
      <a href="#novidades" className="group inline-flex items-center gap-2 hover:text-white/90">
        <Sparkles className="h-4 w-4 shrink-0 text-[#ff4d58]" aria-hidden="true" />
        <span>
          <strong className="font-bold">Novo:</strong> o site da sua academia, pronto em minutos e
          ligado ao sistema.
        </span>
        <span className="hidden items-center gap-1 font-bold text-[#ff4d58] sm:inline-flex">
          Conhecer
          <ArrowRight
            className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </span>
      </a>
      <button
        type="button"
        onClick={() => setOpen(false)}
        aria-label="Fechar aviso"
        className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
