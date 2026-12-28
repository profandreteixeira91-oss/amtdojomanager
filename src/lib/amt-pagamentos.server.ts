// AMT Pagamentos — cliente do núcleo de cobrança (pagamentos.amtsistemas.com.br, repositório amt-pagamentos;
// contrato em docs/contrato.md de lá). Só no servidor. Segredos do Worker:
//   AMTPAG_SEGREDO   o segredo do sistema no núcleo (lá, SEGREDO_<SISTEMA>): assina as chamadas e confere os avisos
//   AMTPAG_SISTEMA   id do sistema no núcleo (padrão "dojo")
//   AMTPAG_URL       endereço do núcleo (padrão https://pagamentos.amtsistemas.com.br)
// Toda chamada leva x-amt-sistema, x-amt-data e x-amt-assinatura = HMAC-SHA256(segredo, data\nMÉTODO\ncaminho\ncorpo).
// Todo aviso chega com x-amt-assinatura = HMAC-SHA256(segredo, data\nAVISO\ncorpo) e vale por 5 minutos.

const TEMPO_MS = 20_000;
const JANELA_S = 300;

export class ErroAmtPagamentos extends Error {
  constructor(
    public status: number,
    public codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = "ErroAmtPagamentos";
  }
}

function segredo(): string | undefined {
  return process.env.AMTPAG_SEGREDO?.trim() || undefined;
}

export function amtPagamentosConfigurado(): boolean {
  return Boolean(segredo());
}

function base(): string {
  return (process.env.AMTPAG_URL?.trim() || "https://pagamentos.amtsistemas.com.br").replace(
    /\/+$/,
    "",
  );
}

function sistema(): string {
  return process.env.AMTPAG_SISTEMA?.trim() || "dojo";
}

async function hmacHex(chave: string, mensagem: string): Promise<string> {
  const k = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(chave),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const assinatura = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(mensagem));
  return [...new Uint8Array(assinatura)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Chamada assinada ao núcleo. Erro do núcleo vira ErroAmtPagamentos com o código dele. */
export async function amtPagamentos<T = unknown>(
  metodo: "GET" | "POST" | "PATCH",
  caminho: string,
  corpo?: unknown,
): Promise<T> {
  const chave = segredo();
  if (!chave)
    throw new ErroAmtPagamentos(503, "nao_configurado", "A cobrança ainda não está configurada.");
  const texto = corpo === undefined ? "" : JSON.stringify(corpo);
  const data = String(Math.floor(Date.now() / 1000));
  const assinatura = await hmacHex(chave, `${data}\n${metodo}\n${caminho}\n${texto}`);
  const res = await fetch(`${base()}${caminho}`, {
    method: metodo,
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "x-amt-sistema": sistema(),
      "x-amt-data": data,
      "x-amt-assinatura": assinatura,
    },
    body: texto || undefined,
    signal: AbortSignal.timeout(TEMPO_MS),
  });
  const r = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const e = (r ?? {}) as { erro?: unknown; mensagem?: unknown };
    throw new ErroAmtPagamentos(
      res.status,
      typeof e.erro === "string" ? e.erro : "erro",
      typeof e.mensagem === "string"
        ? e.mensagem
        : `O serviço de pagamentos respondeu ${res.status}.`,
    );
  }
  return r as T;
}

/** Confere a assinatura e o horário de um aviso do núcleo. */
export async function avisoValido(
  data: string | null,
  assinatura: string | null,
  corpo: string,
  agora: Date = new Date(),
): Promise<boolean> {
  const chave = segredo();
  if (!chave || !data || !assinatura || !/^\d{1,12}$/.test(data)) return false;
  if (Math.abs(Math.floor(agora.getTime() / 1000) - Number(data)) > JANELA_S) return false;
  return iguais(await hmacHex(chave, `${data}\nAVISO\n${corpo}`), assinatura.toLowerCase());
}

// ---------- formato das respostas (docs/contrato.md do amt-pagamentos) ----------

export type MetodoAmtPag = "pix" | "pix_automatico" | "cartao" | "boleto";

export type CobrancaAmtPag = {
  id: string;
  ref_externa: string | null;
  assinatura_id: string | null;
  ciclo: string | null;
  descricao: string;
  valor_centavos: number;
  vencimento: string;
  status: "pendente" | "vencida" | "paga" | "cancelada" | "estornada";
  /** "credito": ciclo grátis (mês do Indique e ganhe), valor pago 0. */
  metodo_pago: MetodoAmtPag | "credito" | null;
  valor_pago_centavos: number | null;
  pago_em: string | null;
  metadados: Record<string, unknown>;
};

export type AssinaturaAmtPag = {
  id: string;
  ref_externa: string;
  descricao: string;
  valor_centavos: number;
  periodicidade: "mensal" | "anual";
  proximo_vencimento: string;
  metodo: MetodoAmtPag | null;
  status: "aguardando" | "ativa" | "inadimplente" | "cancelada";
  pix_automatico: { status: string | null; valor_autorizado_centavos: number | null } | null;
  /** Pix Automático aprovado em outro valor: os ciclos saem pelo link até o dono autorizar o novo. */
  reautorizacao_necessaria: boolean;
  cartao: { final: string; bandeira: string | null } | null;
  metadados: Record<string, unknown>;
};

export type CheckoutAmtPag = { token: string; expira_em: string };

export type AvisoAmtPag = {
  id: string;
  tipo: string;
  sistema: string;
  cobranca: CobrancaAmtPag | null;
  assinatura: AssinaturaAmtPag | null;
  checkout: CheckoutAmtPag | null;
};
