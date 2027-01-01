/**
 * Consentimento de cookies (LGPD e guia de cookies da ANPD): os cookies essenciais (sessão, preferências) não
 * pedem consentimento; o Pixel da Meta (marketing) só carrega depois do "Aceitar". A escolha fica no navegador
 * (`amt_cookie_consent`) e pode ser mudada pelo link "Preferências de cookies" do rodapé. Subir a versão faz o banner
 * perguntar de novo (por exemplo, ao incluir outra ferramenta de marketing).
 */
export const CONSENT_KEY = "amt_cookie_consent";
export const CONSENT_VERSION = 1;
export const COOKIE_SETTINGS_EVENT = "amt:cookies-open";

export type CookieConsent = { v: number; marketing: boolean; at: string };

export function readConsent(): CookieConsent | null {
  if (typeof window === "undefined") return null;
  try {
    const c = JSON.parse(localStorage.getItem(CONSENT_KEY) || "null") as CookieConsent | null;
    return c && c.v === CONSENT_VERSION && typeof c.marketing === "boolean" ? c : null;
  } catch {
    return null;
  }
}

/** Grava a escolha. Aceitou: carrega o pixel na hora. Recusou depois de ter aceitado: apaga os cookies da Meta e recarrega. */
export function saveConsent(marketing: boolean): void {
  const antes = readConsent();
  try {
    localStorage.setItem(
      CONSENT_KEY,
      JSON.stringify({ v: CONSENT_VERSION, marketing, at: new Date().toISOString() }),
    );
  } catch {
    /* navegador sem armazenamento: vale só nesta página */
  }
  const w = window as unknown as { __amtLoadPixel?: () => void };
  if (marketing) {
    w.__amtLoadPixel?.();
  } else if (antes?.marketing) {
    for (const nome of ["_fbp", "_fbc"]) {
      const partes = location.hostname.split(".");
      for (let i = 0; i < partes.length - 1; i++) {
        const dominio = partes.slice(i).join(".");
        document.cookie = `${nome}=; Max-Age=0; path=/; domain=.${dominio}`;
      }
      document.cookie = `${nome}=; Max-Age=0; path=/`;
    }
    location.reload();
  }
}

export function openCookieSettings(event?: { preventDefault(): void }): void {
  event?.preventDefault();
  window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT));
}

/**
 * Script do <head>: deixa pronta a função que carrega o pixel e só a chama se a pessoa já aceitou. Sem aceite, o
 * `fbq` nem existe, e as chamadas do site (`fbq?.(...)`) não fazem nada.
 */
export function pixelBootScript(pixelId: string): string {
  return (
    "(function(){function load(){if(window.fbq)return;!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init'," +
    JSON.stringify(pixelId) +
    ");fbq('track','PageView');}window.__amtLoadPixel=load;try{var c=JSON.parse(localStorage.getItem(" +
    JSON.stringify(CONSENT_KEY) +
    ")||'null');if(c&&c.v===" +
    CONSENT_VERSION +
    "&&c.marketing===true)load();}catch(e){}})();"
  );
}
