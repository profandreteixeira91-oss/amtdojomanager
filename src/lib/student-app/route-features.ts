import type { FeatureKey, Features } from "./schema";

/**
 * Rota do app do aluno → recurso que a academia liga/desliga. Fonte única do menu inferior, do menu
 * desktop e do bloqueio da rota: recurso desligado some do menu e também não abre pelo endereço.
 * Só entram recursos que vêm ligados por padrão; Avaliações (desligado por padrão) é aberta pelo push.
 */
export const ROUTE_FEATURE: Record<string, FeatureKey> = {
  "/app/agenda": "agenda",
  "/app/checkin": "checkin",
  "/app/videos": "videos",
  "/app/graduations": "graduations",
  "/app/certificates": "certificates",
  "/app/finance": "finance",
  "/app/invoice": "finance",
  "/app/competitions": "competitions",
  "/app/profile": "profile",
  "/app/documents": "documents",
  "/app/news": "news",
  "/app/announcements": "announcements",
  "/app/ranking": "ranking",
};

export function featureForPath(pathname: string): FeatureKey | null {
  for (const [route, feature] of Object.entries(ROUTE_FEATURE)) {
    if (pathname === route || pathname.startsWith(`${route}/`)) return feature;
  }
  return null;
}

export function isRouteEnabled(route: string, features: Features): boolean {
  const f = featureForPath(route);
  return f ? features[f] !== false : true;
}
