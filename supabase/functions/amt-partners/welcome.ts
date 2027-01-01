// Boas-vindas do Parceiros AMT no WhatsApp (decisão do dono em 31/12/2026): sai sozinha pelo número do suporte quando a
// AMT aprova o parceiro (ou o cadastra já ativo) no Control Center; o botão "Reenviar boas-vindas" manda de novo.
//
// A support-inbox reconhece esta mensagem pela 1ª frase (PARTNER_WELCOME_RE em support-inbox/partners.ts): ela é
// automática (não pausa o assistente nem conta no ritmo das mensagens) e põe a etiqueta "Parceiro AMT" na conversa, que
// então não recebe o menu nem o teste do Dojo. Mudou a 1ª frase, mude a regra de lá e faça o deploy das duas funções.

export const DOJO_SITE = "https://amtdojomanager.com.br";

export type WelcomePartner = {
  name: string;
  code: string | null;
  pix_key: string | null;
  commission_rate: number | string;
  commission_months: number | string;
};

export const partnerLink = (code: string) => `${DOJO_SITE}/?indicacao=${encodeURIComponent(code)}`;

export function welcomeText(a: WelcomePartner): string {
  const first = a.name.trim().split(/\s+/)[0] || a.name;
  const rate = Math.round(Number(a.commission_rate) * 100);
  return [
    `Olá, ${first}! Seu cadastro no Parceiros AMT foi aprovado. 🥋`,
    "",
    `Seu link: ${a.code ? partnerLink(a.code) : "(sem código)"}`,
    `Seu código: ${a.code ?? "—"}`,
    "",
    `A academia que criar a conta pelo seu link testa o AMT Dojo Manager por 30 dias grátis, com a implantação por nossa conta. Quando ela assinar, você recebe ${rate}% de cada mensalidade paga nos primeiros ${Number(a.commission_months)} meses, por Pix, todo mês, com o extrato.`,
    "",
    a.pix_key ? `Chave Pix cadastrada: ${a.pix_key}` : "Me manda a sua chave Pix para os pagamentos?",
    "",
    `Na área do parceiro, ${DOJO_SITE}/parceiro, você acompanha as indicações, o extrato e os repasses e pega o material de divulgação com o seu link. Para entrar, use este número: o código chega aqui no WhatsApp.`,
    "",
    `As regras estão em ${DOJO_SITE}/dojo/parceiros. Qualquer dúvida, é só responder aqui.`,
    "Sensei André, equipe AMT",
  ].join("\n");
}

/** Celular com DDI 55, só dígitos, ou null. */
export function normalizePhone(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12 && digits.length <= 13) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return null;
}

export type WelcomeResult = { sent: boolean; error?: string };

/** Manda pelo número do suporte (mesmos segredos da support-inbox e da implementation). */
export async function sendWelcome(a: WelcomePartner & { whatsapp: string }): Promise<WelcomeResult> {
  const url = (Deno.env.get("EVOLUTION_API_URL") ?? "").trim().replace(/\/+$/, "");
  const apiKey = (Deno.env.get("EVOLUTION_API_KEY") ?? "").trim();
  const instance = (Deno.env.get("SUPPORT_WHATSAPP_INSTANCE") ?? "").trim() || "amt-suporte";
  const number = normalizePhone(a.whatsapp);
  if (!url || !apiKey) return { sent: false, error: "WhatsApp do suporte não configurado." };
  if (!number) return { sent: false, error: "WhatsApp do parceiro inválido." };
  if (!a.code) return { sent: false, error: "Parceiro sem código." };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(`${url}/message/sendText/${encodeURIComponent(instance)}`, {
      method: "POST",
      headers: { apikey: apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ number, text: welcomeText(a), delay: 0 }),
      signal: ctrl.signal,
    });
    if (!res.ok) return { sent: false, error: `WhatsApp respondeu HTTP ${res.status}.` };
    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error && err.name === "AbortError" ? "WhatsApp não respondeu a tempo." : "Falha ao enviar o WhatsApp.",
    };
  } finally {
    clearTimeout(timer);
  }
}
