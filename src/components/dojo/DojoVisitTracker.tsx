import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";

import { DOJO_HOSTS } from "@/lib/dojo-hosts";
import { cleanPath, isFunnelPath, referrerHostOf, type SignupOrigin } from "@/lib/dojo/funnel";
import { rememberSignupOrigin } from "@/lib/dojo/funnel-origin";
import { rememberReferralFromUrl } from "@/lib/dojo/referral-client";

// Conta as visitas das páginas públicas do Dojo Manager (relatório no Control Center da AMT Sistemas) e guarda no
// navegador a primeira origem (UTM ou site de onde veio), que vai junto no cadastro do dono. Sem cookie e sem
// dados pessoais: a sessão é um número aleatório que some ao fechar a aba. Navegadores com sessão aberta no
// sistema (donos, equipe, alunos e a própria AMT) não contam.

const SESSION_KEY = "amt-dojo-sessao";

let lastPath = "";

function hasLoggedSession(): boolean {
  try {
    return Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key));
  } catch {
    return false;
  }
}

/** Sessão da aba; `fresh` indica a primeira página vista nela. */
function tabSession(): { id: string; fresh: boolean } {
  try {
    const current = sessionStorage.getItem(SESSION_KEY);
    if (current) return { id: current, fresh: false };
    const id = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, id);
    return { id, fresh: true };
  } catch {
    return { id: crypto.randomUUID(), fresh: true };
  }
}

function originFromUrl(path: string): NonNullable<SignupOrigin> {
  const params = new URLSearchParams(window.location.search);
  const referrerHost = referrerHostOf(document.referrer);
  const gclid = params.has("gclid");
  return {
    utm_source:
      params.get("utm_source") ||
      (gclid ? "google" : !referrerHost && params.has("fbclid") ? "facebook" : null),
    utm_medium: params.get("utm_medium") || (gclid ? "cpc" : null),
    utm_campaign: params.get("utm_campaign") || null,
    referrer_host: referrerHost || null,
    landing_path: path,
    first_seen_at: new Date().toISOString(),
  };
}

function send(path: string) {
  const session = tabSession();
  const entry = session.fresh;
  const origin = entry ? originFromUrl(path) : null;
  if (origin) rememberSignupOrigin(origin);
  const body = JSON.stringify({
    session_id: session.id,
    path,
    entry,
    referrer: entry ? document.referrer : "",
    utm_source: origin?.utm_source ?? "",
    utm_medium: origin?.utm_medium ?? "",
    utm_campaign: origin?.utm_campaign ?? "",
  });
  const blob = new Blob([body], { type: "text/plain" });
  if (navigator.sendBeacon?.("/api/public/dojo/visita", blob)) return;
  void fetch("/api/public/dojo/visita", {
    method: "POST",
    body,
    keepalive: true,
    headers: { "content-type": "text/plain" },
  }).catch(() => undefined);
}

export function DojoVisitTracker() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => {
    if (!DOJO_HOSTS.includes(window.location.hostname)) return;
    // Link do Indique e ganhe (?indicacao=CODIGO): guardado mesmo com sessão aberta (o cadastro confere quem é).
    rememberReferralFromUrl();
    const path = cleanPath(pathname);
    if (!isFunnelPath(path) || path === lastPath || hasLoggedSession()) return;
    lastPath = path;
    send(path);
  }, [pathname]);

  return null;
}
