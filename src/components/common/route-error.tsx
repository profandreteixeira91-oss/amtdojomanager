import { RouteErrorFallback, type RouteErrorHome } from "@/components/common/RouteErrorFallback";

/** Para onde o botão de voltar leva, conforme a área do sistema em que o erro aconteceu. */
function dojoHome(pathname: string): RouteErrorHome {
  if (pathname.startsWith("/app")) return { href: "/app", label: "Voltar ao app" };
  if (pathname.startsWith("/dojo/staff")) return { href: "/dojo/staff", label: "Voltar ao portal" };
  if (pathname.startsWith("/dojo/app")) return { href: "/dojo/app", label: "Voltar ao painel" };
  return { href: "/dojo", label: "Ir para o início" };
}

type ErrorProps = { error: unknown; reset: () => void };

/** Erro na raiz: ocupa a tela toda. */
export function ScreenRouteError(props: ErrorProps) {
  return <RouteErrorFallback {...props} variant="screen" home={dojoHome} />;
}

/** Erro numa página: aparece dentro do layout, com o menu lateral ainda disponível. */
export function PageRouteError(props: ErrorProps) {
  return <RouteErrorFallback {...props} variant="page" home={dojoHome} />;
}
