import { lazy, Suspense, useEffect, useState } from "react";
import { useTutorial } from "@/components/dojo/tutorial/TutorialProvider";

// O painel (e a base de conhecimento) só é baixado quando o dono abre o assistente.
const AssistantPanel = lazy(() => import("./AssistantPanel"));

/** Evento que abre/fecha o Assistente virtual (disparado pelo item "Assistente virtual" da sidebar). */
export const OPEN_ASSISTANT_EVENT = "dojo:toggle-assistant";

/** Abre (ou fecha, se já estiver aberto) o Assistente virtual. */
export function toggleAssistant() {
  window.dispatchEvent(new Event(OPEN_ASSISTANT_EVENT));
}

/**
 * Assistente virtual do painel do dono. Abre pelo item "Assistente virtual" da sidebar (abaixo de
 * "Tutorial guiado"); não há mais botão flutuante. Fecha enquanto um tutorial guiado está aberto.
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

  useEffect(() => {
    const onToggle = () => setOpen((v) => !v);
    window.addEventListener(OPEN_ASSISTANT_EVENT, onToggle);
    return () => window.removeEventListener(OPEN_ASSISTANT_EVENT, onToggle);
  }, []);

  if (track || !loaded) return null;

  return (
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
  );
}
