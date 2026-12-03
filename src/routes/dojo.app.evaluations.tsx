import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { ClipboardCheck, ListChecks, FileText, Dumbbell } from "lucide-react";
import { DojoPageHero, SUBNAV_CLS, SUBNAV_ROW_CLS, subnavItemClass } from "@/components/dojo/DojoPageHero";

export const Route = createFileRoute("/dojo/app/evaluations")({
  head: () => ({
    meta: [
      { title: "Avaliações — AMT Dojo Manager" },
      { name: "description", content: "Avaliações técnicas dos alunos: aplicar, acompanhar resultados e montar modelos." },
      { property: "og:title", content: "Avaliações — AMT Dojo Manager" },
      { property: "og:description", content: "Aplique avaliações técnicas, acompanhe resultados e monte seus modelos." },
    ],
  }),
  component: EvaluationsLayout,
});

// Três áreas: aplicar/acompanhar, modelos (seus + biblioteca AMT) e banco de técnicas (categorias + técnicas).
// Os endereços antigos (sessions, history, library, categories, settings) redirecionam para estes.
const NAV = [
  { to: "/dojo/app/evaluations", label: "Avaliações", icon: ListChecks, match: (p: string) => p === "/dojo/app/evaluations" || p.startsWith("/dojo/app/evaluations/sessions") },
  { to: "/dojo/app/evaluations/templates", label: "Modelos", icon: FileText, match: (p: string) => p.startsWith("/dojo/app/evaluations/templates") },
  { to: "/dojo/app/evaluations/techniques", label: "Técnicas", icon: Dumbbell, match: (p: string) => p.startsWith("/dojo/app/evaluations/techniques") },
];

function EvaluationsLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname }).replace(/\/$/, "");
  // A tela de aplicar avaliação e o editor de modelo usam a largura toda, sem o cabeçalho grande.
  const focused = /\/evaluations\/(sessions|templates)\/[^/]+$/.test(pathname);
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 md:gap-7">
      {!focused && (
        <DojoPageHero
          icon={ClipboardCheck}
          eyebrow="Ensino"
          title="Avaliações"
          description="Aplique avaliações técnicas, acompanhe a evolução dos alunos e monte seus modelos."
          footer={
            <nav aria-label="Seções de avaliações" className={SUBNAV_CLS}>
              <div className={SUBNAV_ROW_CLS}>
                {NAV.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link key={item.to} to={item.to} className={subnavItemClass(item.match(pathname))}>
                      <Icon />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </nav>
          }
        />
      )}
      <Outlet />
    </div>
  );
}
