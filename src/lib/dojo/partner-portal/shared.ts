// Área do parceiro (Parceiros AMT, fase 2): regras puras usadas pelo servidor e pelas telas de /parceiro.
// As contas de comissão NÃO ficam aqui: saem só de supabase/functions/amt-partners/commission.ts.

export const PARTNER_SITE = "https://amtdojomanager.com.br";
export const PARTNER_PORTAL_PATH = "/parceiro";

/** Link de indicação do parceiro: o mesmo do Indique e ganhe. */
export function partnerLink(code: string | null | undefined): string | null {
  return code ? `${PARTNER_SITE}/?indicacao=${code}` : null;
}

/** Link com UTM, para o material saber de onde veio a visita (o código continua sendo o que vale). */
export function partnerLinkFor(code: string, source: string): string {
  const params = new URLSearchParams({
    indicacao: code,
    utm_source: source,
    utm_medium: "parceiro",
    utm_campaign: "parceiros_amt",
  });
  return `${PARTNER_SITE}/?${params.toString()}`;
}

/** Celular com DDI 55, só dígitos, ou null (mesma regra das boas-vindas em amt-partners/welcome.ts). */
export function normalizePartnerPhone(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (digits.startsWith("55") && digits.length >= 12 && digits.length <= 13) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return null;
}

/**
 * Mesmo celular, com ou sem o 9 da frente (cadastros antigos têm 8 dígitos depois do DDD): compara DDI+DDD e os 8
 * últimos números.
 */
export function samePartnerPhone(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  return a.slice(0, 4) === b.slice(0, 4) && a.slice(-8) === b.slice(-8);
}

export function maskPartnerPhone(d: string): string {
  return `(${d.slice(2, 4)}) •••••-${d.slice(-4)}`;
}

export type ReferralStage = "cadastrada" | "teste" | "assinante" | "aguardando" | "encerrada";

export const REFERRAL_STAGE_LABEL: Record<ReferralStage, string> = {
  cadastrada: "Cadastrada",
  teste: "Em teste",
  assinante: "Assinante",
  aguardando: "Aguardando pagamento",
  encerrada: "Encerrada",
};

/** Situação da academia indicada, pela assinatura dela (sem assinatura = só criou a conta). */
export function referralStage(
  subscriptionStatus: string | null | undefined,
  referralStatus?: string | null,
): ReferralStage {
  if (referralStatus === "cancelado") return "encerrada";
  switch (subscriptionStatus) {
    case "active":
      return "assinante";
    case "trial":
    case "trialing":
      return "teste";
    case "pending":
    case "past_due":
      return "aguardando";
    case "cancelled":
    case "canceled":
    case "expired":
    case "suspended":
      return "encerrada";
    default:
      return "cadastrada";
  }
}

const MONTHS_PT = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** "2026-12" -> "dezembro de 2026". */
export function periodName(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return `${MONTHS_PT[(m || 1) - 1]} de ${y}`;
}

export function brl(v: number): string {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export const PARTNER_EDITABLE_FIELDS = ["email", "city", "state", "pix_key", "document"] as const;

export type MaterialText = { id: string; channel: string; title: string; text: string };

/**
 * Textos prontos do material de divulgação, já com o link do parceiro. Falam só do que existe (teste grátis com o
 * link, implantação gratuita, sem fidelidade) e nunca prometem desconto.
 */
export function materialTexts(input: {
  code: string;
  firstName: string;
  trialDays: number;
}): MaterialText[] {
  const { code, firstName, trialDays } = input;
  const wa = partnerLinkFor(code, "whatsapp");
  const ig = partnerLinkFor(code, "instagram");
  const mail = partnerLinkFor(code, "email");
  return [
    {
      id: "whatsapp-curto",
      channel: "WhatsApp",
      title: "Mensagem curta",
      text: `Oi! Você que tem academia: conhece o AMT Dojo Manager? É um sistema feito para artes marciais, com mensalidades, presença, graduações e o app do aluno. Pelo meu link você testa ${trialDays} dias grátis e a equipe monta o sistema com os seus dados, sem custo:\n${wa}`,
    },
    {
      id: "whatsapp-completo",
      channel: "WhatsApp",
      title: "Mensagem completa",
      text: `Oi, tudo bem? Aqui é ${firstName}.\n\nIndico o AMT Dojo Manager para quem tem academia de artes marciais. Ele organiza tudo num lugar só:\n\n• mensalidades com cobrança automática no WhatsApp e Pix\n• presença por QR Code e lista de chamada\n• graduações, faixas e certificados\n• app do aluno com a marca da academia\n\nPelo meu link você testa ${trialDays} dias grátis, sem cartão, e a equipe AMT faz a implantação de graça (cadastra alunos, planos e turmas para você):\n${wa}\n\nQualquer dúvida, me chama.`,
    },
    {
      id: "instagram-legenda",
      channel: "Instagram",
      title: "Legenda para post",
      text: `Academia de artes marciais não precisa de planilha, caderno e cobrança no braço. 🥋\n\nO AMT Dojo Manager junta mensalidades, presença, graduações e o app do aluno num sistema só, feito por quem vive o tatame.\n\n✅ ${trialDays} dias grátis pelo link\n✅ Implantação gratuita: a equipe monta tudo com os seus dados\n✅ Sem fidelidade\n\nO link está na bio (ou me chama no direct).\n\n#artesmarciais #jiujitsu #judo #muaythai #karate #academia`,
    },
    {
      id: "instagram-bio",
      channel: "Instagram",
      title: "Link para a bio ou os stories",
      text: ig,
    },
    {
      id: "email",
      channel: "E-mail",
      title: "E-mail para donos de academia",
      text: `Assunto: Um sistema feito para academia de artes marciais\n\nOlá,\n\nquero indicar o AMT Dojo Manager, um sistema de gestão pensado para academias de artes marciais: mensalidades com cobrança automática, presença por QR Code, graduações e certificados, financeiro e o app do aluno com a marca da academia.\n\nPelo link abaixo você testa ${trialDays} dias grátis, sem cartão, e a equipe AMT faz a implantação sem custo:\n${mail}\n\nAbraço,\n${firstName}`,
    },
  ];
}
