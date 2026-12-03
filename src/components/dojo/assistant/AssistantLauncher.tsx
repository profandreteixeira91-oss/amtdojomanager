import { lazy, Suspense, useEffect, useState } from "react";
import { Loader2, MessageCircleQuestion, X } from "lucide-react";
import { useTutorial } from "@/components/dojo/tutorial/TutorialProvider";
import { cn } from "@/lib/utils";

// O painel (e a base de conhecimento) só é baixado quando o dono abre o assistente.
const AssistantPanel = lazy(() => import("./AssistantPanel"));

/**
 * Botão flutuante do Assistente virtual (canto inferior direito do painel do dono).
 * Some enquanto um tutorial guiado está aberto, para não cobrir os passos nem o botão "Tutorial · n/m".
 */
export function AssistantLauncher({ pathname }: { pathname: string }) {
  const { track, start } = useTutorial();
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (open) setLoaded(true);
  }, [open]);

  useEffect(() => {
    if (track) setOpen(false);
  }, [track]);

  if (track) return null;

  return (
    <>
      {loaded && (
        <Suspense fallback={null}>
          <AssistantPanel
            open={open}
            pathname={pathname}
            onClose={() => setOpen(false)}
            onStartTutorial={(id) => {
              setOpen(false);
              start(id);
            }}
          />
        </Suspense>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Fechar assistente virtual" : "Abrir assistente virtual"}
        aria-expanded={open}
        title={open ? "Fechar assistente" : "Assistente virtual — tire dúvidas sobre o sistema"}
        className={cn(
          "fixed bottom-4 right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg transition hover:scale-105 hover:shadow-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30 sm:bottom-6 sm:right-6",
          open && "max-sm:hidden",
        )}
      >
        {open && !loaded ? (
          <Loader2 className="h-6 w-6 animate-spin" />
        ) : open ? (
          <X className="h-6 w-6" />
        ) : (
          <MessageCircleQuestion className="h-6 w-6" />
        )}
      </button>
    </>
  );
}
