// Domínio próprio do Site da academia pela Cloudflare for SaaS (custom hostnames na zona amtdojomanager.com.br).
// Só no servidor. Sem CF_SAAS_API_TOKEN/CF_SAAS_ZONE_ID o domínio fica "pending" até a AMT ligar a integração.
// O dono aponta um CNAME do domínio dele para SITE_CNAME_TARGET; a Cloudflare emite o certificado e o Worker do Dojo
// recebe a visita com o host do domínio, que o roteador resolve em /site/<domínio> (site-host.ts).

export const SITE_CNAME_TARGET = "sites.amtdojomanager.com.br";

type CfHostname = {
  id: string;
  hostname: string;
  status: string;
  ssl?: { status?: string; validation_errors?: { message?: string }[] };
  verification_errors?: string[];
};

function cfConfig(): { token: string; zone: string } | null {
  const token = process.env.CF_SAAS_API_TOKEN;
  const zone = process.env.CF_SAAS_ZONE_ID;
  return token && zone ? { token, zone } : null;
}

export function domainIntegrationReady(): boolean {
  return cfConfig() !== null;
}

async function cf<T>(method: string, path: string, body?: unknown): Promise<T> {
  const cfg = cfConfig();
  if (!cfg) throw new Error("Integração de domínio ainda não configurada");
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/zones/${cfg.zone}/custom_hostnames${path}`,
    {
      method,
      headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  );
  const json = (await res.json().catch(() => null)) as {
    success?: boolean;
    result?: T;
    errors?: { message?: string }[];
  } | null;
  if (!res.ok || !json?.success) {
    const msg =
      json?.errors
        ?.map((e) => e.message)
        .filter(Boolean)
        .join("; ") || `HTTP ${res.status}`;
    throw new Error(`Cloudflare: ${msg}`);
  }
  return json.result as T;
}

export type DomainState = {
  status: "pending" | "active" | "error";
  cfId: string | null;
  error: string | null;
};

function stateOf(h: CfHostname): DomainState {
  const sslOk = !h.ssl?.status || h.ssl.status === "active";
  if (h.status === "active" && sslOk) return { status: "active", cfId: h.id, error: null };
  const errs = [
    ...(h.verification_errors ?? []),
    ...(h.ssl?.validation_errors ?? []).map((e) => e.message ?? ""),
  ].filter(Boolean);
  const failed = ["blocked", "moved", "deleted"].includes(h.status);
  return {
    status: failed ? "error" : "pending",
    cfId: h.id,
    error: errs.join("; ").slice(0, 300) || null,
  };
}

/** Cadastra o domínio na Cloudflare (ou devolve o já cadastrado). Sem integração: fica pendente. */
export async function registerDomain(hostname: string): Promise<DomainState> {
  if (!cfConfig()) return { status: "pending", cfId: null, error: null };
  const found = await cf<CfHostname[]>("GET", `?hostname=${encodeURIComponent(hostname)}`);
  if (found[0]) return stateOf(found[0]);
  const created = await cf<CfHostname>("POST", "", {
    hostname,
    ssl: { method: "http", type: "dv" },
  });
  return stateOf(created);
}

/** Estado atual do domínio na Cloudflare. */
export async function checkDomain(hostname: string, cfId: string | null): Promise<DomainState> {
  if (!cfConfig()) return { status: "pending", cfId, error: null };
  if (!cfId) return registerDomain(hostname);
  try {
    return stateOf(await cf<CfHostname>("GET", `/${cfId}`));
  } catch {
    return registerDomain(hostname);
  }
}

/** Tira o domínio da Cloudflare. Já removido não é erro. */
export async function removeDomain(cfId: string | null): Promise<void> {
  if (!cfConfig() || !cfId) return;
  try {
    await cf("DELETE", `/${cfId}`);
  } catch (e) {
    console.warn("[site] remover domínio", (e as Error).message);
  }
}
