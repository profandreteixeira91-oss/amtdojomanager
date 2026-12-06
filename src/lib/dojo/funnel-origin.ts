import type { SignupOrigin } from "@/lib/dojo/funnel";

// Primeira origem de quem chegou ao site do Dojo Manager (UTM ou site de onde veio), guardada no navegador por até
// 90 dias e enviada no cadastro do dono (dojo_signup_attribution). Só roda no navegador.

const ORIGIN_KEY = "amt-dojo-origem";
const ORIGIN_TTL_MS = 90 * 24 * 60 * 60 * 1000;

/** Origem guardada no navegador, ou null (sem origem, vencida ou sem armazenamento). */
export function readSignupOrigin(): SignupOrigin {
  try {
    const raw = localStorage.getItem(ORIGIN_KEY);
    if (!raw) return null;
    const origin = JSON.parse(raw) as NonNullable<SignupOrigin>;
    if (
      !origin.first_seen_at ||
      Date.now() - new Date(origin.first_seen_at).getTime() > ORIGIN_TTL_MS
    ) {
      localStorage.removeItem(ORIGIN_KEY);
      return null;
    }
    return origin;
  } catch {
    return null;
  }
}

/** Guarda a origem da primeira visita; troca só se a guardada foi acesso direto e esta veio de algum lugar. */
export function rememberSignupOrigin(origin: NonNullable<SignupOrigin>) {
  try {
    const stored = readSignupOrigin();
    const storedIsDirect = stored && !stored.utm_source && !stored.referrer_host;
    const incomingHasSource = Boolean(origin.utm_source || origin.referrer_host);
    if (!stored || (storedIsDirect && incomingHasSource)) {
      localStorage.setItem(ORIGIN_KEY, JSON.stringify(origin));
    }
  } catch {
    // sem armazenamento: o cadastro vai sem origem
  }
}
