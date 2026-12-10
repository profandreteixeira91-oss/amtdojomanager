import { createFileRoute } from "@tanstack/react-router";
import { MyClassesScreen } from "@/components/student/MyClassesScreen";

// Antes era a "Grade de aulas" com todas as turmas da academia; agora o aluno vê só as turmas dele.
// O endereço continua o mesmo: os avisos de mudança de horário apontam para cá.
export const Route = createFileRoute("/app/_student/schedule")({
  head: () => ({ meta: [{ title: "Minhas turmas — Portal do Aluno" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: () => <MyClassesScreen initialTab="classes" />,
});
