import { Eye, LogOut, Sparkles } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";

/**
 * Barra flutuante no rodapé do painel na demonstração aberta (/dojo/demonstracao): lembra que nada é salvo e leva ao
 * cadastro. Sair encerra só a sessão deste navegador (a conta é compartilhada pelos visitantes).
 */
export function DemoBanner() {
  async function leave(to: string) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    window.location.href = to;
  }

  return (
    // Flutuante (fixed) para não entrar no layout do painel, que é uma linha flex com a sidebar.
    <div
      role="status"
      className="fixed inset-x-2 bottom-2 z-[60] mx-auto max-w-3xl rounded-2xl bg-neutral-900/95 px-3 py-2 text-xs text-white shadow-2xl ring-1 ring-white/10 backdrop-blur sm:bottom-4"
    >
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        <span className="flex items-center gap-1.5 font-medium">
          <Eye className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          Demonstração com uma academia de exemplo: navegue à vontade, nada do que você fizer é
          salvo.
        </span>
        <span className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void leave("/dojo/planos")}
            className="flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 font-semibold text-white shadow-sm transition-colors hover:bg-red-500"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Criar minha conta grátis
          </button>
          <button
            type="button"
            onClick={() => void leave("/dojo")}
            className="flex items-center gap-1 rounded-full px-2.5 py-1 text-white/80 ring-1 ring-white/25 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sair
          </button>
        </span>
      </div>
    </div>
  );
}
