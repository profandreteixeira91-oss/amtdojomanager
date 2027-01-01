import { supabase } from "@/integrations/supabase/client";

/**
 * Imagens que o dono envia nos editores (certificado: fundo, logo, assinatura; contrato: imagem no texto): no
 * bucket público do Dojo `dojo-brand`, na pasta do dono (<id do dono>/<pasta>/). Antes iam para product-images e
 * ig-media, que são da loja AMT Fight Wear; desde 22/12/2026 o Dojo não grava nos buckets da loja (as imagens
 * antigas continuam lá, só leitura). As fotos do Site da academia ficam em <id do dono>/site/ e as imagens do
 * Chatbot, em <id do dono>/chatbot/.
 */
export const CERTIFICATE_BUCKET = "dojo-brand";

async function ownerImagePath(
  folder: "certificates" | "contracts" | "site" | "chatbot",
  fileName: string,
): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Sessão expirada. Faça login novamente.");
  return `${data.user.id}/${folder}/${fileName}`;
}

export const certificateUploadPath = (fileName: string) => ownerImagePath("certificates", fileName);
export const contractImageUploadPath = (fileName: string) => ownerImagePath("contracts", fileName);
/** Fotos do Site da academia (capa, galeria, professores). */
export const siteImageUploadPath = (fileName: string) => ownerImagePath("site", fileName);
/** Imagens das mensagens do Chatbot da academia (Comercial › Chatbot). */
export const chatbotImageUploadPath = (fileName: string) => ownerImagePath("chatbot", fileName);
