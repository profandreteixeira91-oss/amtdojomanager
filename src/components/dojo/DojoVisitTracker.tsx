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
//
// Só conta visita de pessoa: a página vista fica na fila até o primeiro gesto de verdade (toque, clique, tecla ou roda
// do mouse). Movimento do mouse não serve: o Chrome dispara sozinho um mousemove "verdadeiro" quando a página monta
// debaixo do cursor, até sem ninguém na frente (visto no teste com navegador sem tela). Os leitores de link da Meta, do YouTube e afins abrem a página com navegador comum (passam
// pelo filtro de user-agent do servidor), rodam o script e vão embora sem gesto nenhum: em 01/01/2027 eles viraram
// 105 de 116 "visitas" quando os posts da Página foram agendados. Navegador automatizado (`webdriver`) não conta.

const SESSION_KEY = "amt-dojo-sessao";
const HUMAN_KEY = "amt-dojo-pessoa";
const HUMAN_EVENTS = ["pointerdown", "touchstart", "keydown", "wheel"] as const;

let lastPath = "";
let human = false;
let listening = false;
let landing: { fresh: boolean; origin: NonNullable<SignupOrigin> | null } | null = null;
const pending: string[] = [];

function hasLoggedSession(): boolean {
  try {
    return Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key));
  } catch {
    return false;
  }
}

/** A aba ainda não mandou visita nenhuma (olha sem criar a sessão). */
function tabIsFresh(): boolean {
  try {
    return !sessionStorage.getItem(SESSION_KEY);
  } catch {
    return true;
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

/** A aba já teve um gesto de pessoa (vale para as próximas páginas e recarregamentos da mesma aba). */
function knownHuman(): boolean {
  if (human) return true;
  try {
    human = sessionStorage.getItem(HUMAN_KEY) === "1";
  } catch {
    human = false;
  }
  return human;
}

function onGesture(event: Event) {
  if (!event.isTrusted || document.visibilityState !== "visible") return;
  human = true;
  try {
    sessionStorage.setItem(HUMAN_KEY, "1");
  } catch {
    // sem sessionStorage: vale só enquanto a página estiver aberta
  }
  for (const name of HUMAN_EVENTS) window.removeEventListener(name, onGesture, true);
  listening = false;
  while (pending.length) send(pending.shift()!);
}

function waitForGesture() {
  if (listening) return;
  listening = true;
  for (const name of HUMAN_EVENTS)
    window.addEventListener(name, onGesture, { capture: true, passive: true });
}

function send(path: string) {
  const session = tabSession();
  // A entrada é a primeira página da aba, com a origem lida quando ela abriu (a fila pode esperar o gesto).
  const entry = landing ? landing.fresh : session.fresh;
  let origin = entry ? (landing?.origin ?? null) : null;
  if (entry && !origin) {
    origin = originFromUrl(path);
    rememberSignupOrigin(origin);
  }
  landing = null;
  const body = JSON.stringify({
    session_id: session.id,
    path,
    entry,
    // Sem esta marca o servidor recusa: script antigo em cache contava leitor de link como visita.
    gesture: true,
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
    if (navigator.webdriver) return;
    lastPath = path;
    if (landing === null && !knownHuman() && pending.length === 0) {
      // Primeira página desta carga: a sessão e a origem (UTM, site de onde veio) são lidas agora, antes de a
      // navegação trocar o endereço. A origem fica no navegador para o cadastro, como antes.
      const fresh = tabIsFresh();
      const origin = fresh ? originFromUrl(path) : null;
      if (origin) rememberSignupOrigin(origin);
      landing = { fresh, origin };
    }
    if (knownHuman()) {
      send(path);
      return;
    }
    pending.push(path);
    waitForGesture();
  }, [pathname]);

  return null;
}
