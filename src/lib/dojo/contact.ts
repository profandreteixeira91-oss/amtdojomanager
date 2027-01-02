// Contato com a equipe AMT pelo WhatsApp do suporte, a partir das páginas públicas do Dojo Manager.
// Desde 02/01/2027 (decisão do dono) o site não tem mais a demonstração aberta: quem quer ver o sistema por dentro
// testa grátis ou fala com a equipe, e os botões que abriam a demonstração levam para cá.
// O texto pronto cita "pelo site" para a support-inbox gravar a origem "Site" (originFromText, origin.ts).

export const DOJO_SUPPORT_WHATSAPP = "551151040791";

export const DOJO_CONTACT_TEXT =
  "Olá! Vim pelo site do AMT Dojo Manager e quero tirar uma dúvida sobre o sistema.";

export function dojoWhatsappUrl(text: string = DOJO_CONTACT_TEXT): string {
  return `https://wa.me/${DOJO_SUPPORT_WHATSAPP}?text=${encodeURIComponent(text)}`;
}
