import { normalizeReferralCode, REFERRAL_PARAM } from "@/lib/dojo/referral";

// Código de indicação de quem chegou pelo link de outro dono (?indicacao=CODIGO), guardado no navegador por 90 dias
// e enviado no cadastro. A última indicação vale (quem recebeu dois links usa o que abriu por último). Só no navegador.

const KEY = "amt-dojo-indicacao";
const TTL_MS = 90 * 24 * 60 * 60 * 1000;

export function rememberReferralFromUrl(search: string = window.location.search): string | null {
  try {
    const code = normalizeReferralCode(new URLSearchParams(search).get(REFERRAL_PARAM));
    if (code) localStorage.setItem(KEY, JSON.stringify({ code, at: new Date().toISOString() }));
    return code;
  } catch {
    return null;
  }
}

export function readReferralCode(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { code?: string; at?: string };
    if (!saved.at || Date.now() - new Date(saved.at).getTime() > TTL_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return normalizeReferralCode(saved.code);
  } catch {
    return null;
  }
}
