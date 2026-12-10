import { createFileRoute } from "@tanstack/react-router";
import { MyClassesScreen } from "@/components/student/MyClassesScreen";

export const Route = createFileRoute("/app/_student/agenda")({
  head: () => ({ meta: [{ title: "Minhas aulas — Portal do Aluno" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: () => <MyClassesScreen initialTab="upcoming" />,
});
