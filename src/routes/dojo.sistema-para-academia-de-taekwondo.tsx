import { createFileRoute } from "@tanstack/react-router";

import { ModalityLanding, modalityHead } from "@/components/dojo/landing/ModalityLanding";

// Página de busca "sistema para academia de taekwondo": texto em src/lib/dojo/modality-pages.ts.

export const Route = createFileRoute("/dojo/sistema-para-academia-de-taekwondo")({
  head: () => modalityHead("taekwondo"),
  component: () => <ModalityLanding slug="taekwondo" />,
});
