import { Link, useRouterState } from "@tanstack/react-router";
import { studentAppIcon } from "@/lib/student-app/icons";
import type { NavItem, Features } from "@/lib/student-app/schema";
import { isRouteEnabled } from "@/lib/student-app/route-features";

/** Rotas que pertencem à mesma aba (Agenda e Minhas turmas são a mesma tela, com abas). */
const SAME_TAB: Record<string, string[]> = {
  "/app/agenda": ["/app/schedule"],
  "/app/schedule": ["/app/agenda"],
  "/app/finance": ["/app/invoice"],
};

function isActive(route: string, pathname: string) {
  if (route === "/app/home") return pathname === "/app/home" || pathname === "/app";
  return [route, ...(SAME_TAB[route] ?? [])].some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

export function BottomNav({ items, features }: { items: NavItem[]; features: Features }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const filtered = items.filter((it) => isRouteEnabled(it.route, features));
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 px-3"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 10px)" }}
      aria-label="Navegação principal"
    >
      <ul
        className="mx-auto flex max-w-md items-stretch justify-around rounded-[26px] px-1.5 py-1.5 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.35)] ring-1 ring-black/[0.06] backdrop-blur-xl"
        style={{ background: "color-mix(in oklab, var(--sa-bottom-nav, #ffffff) 94%, transparent)" }}
      >
        {filtered.map((it) => {
          const Icon = studentAppIcon(it.icon);
          const active = isActive(it.route, pathname);
          if (it.primary) {
            return (
              <li key={it.id} className="flex flex-1 justify-center">
                <Link
                  to={it.route}
                  className="-mt-5 grid h-[58px] w-[58px] place-items-center rounded-[20px] text-white ring-[5px] ring-[#f4f4f5] transition active:scale-95"
                  style={{
                    background: "var(--sa-button, var(--sa-primary, #dc2626))",
                    boxShadow: "0 12px 26px -10px color-mix(in oklab, var(--sa-button, var(--sa-primary, #dc2626)) 75%, transparent)",
                  }}
                  aria-label={it.label}
                >
                  <Icon className="h-6 w-6" />
                </Link>
              </li>
            );
          }
          return (
            <li key={it.id} className="flex-1">
              <Link
                to={it.route}
                aria-current={active ? "page" : undefined}
                className={`flex h-[52px] flex-col items-center justify-center gap-0.5 rounded-[20px] text-[10.5px] transition-colors active:scale-95 ${
                  active ? "font-bold" : "font-medium text-neutral-500"
                }`}
                style={active ? { color: "var(--sa-primary, #dc2626)", background: "color-mix(in oklab, var(--sa-primary, #dc2626) 10%, transparent)" } : undefined}
              >
                <Icon className="h-[21px] w-[21px]" strokeWidth={active ? 2.4 : 2} />
                <span className="max-w-full truncate px-1">{it.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
