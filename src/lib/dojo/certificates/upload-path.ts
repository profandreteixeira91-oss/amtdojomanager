import { supabase } from "@/integrations/supabase/client";

/**
 * Caminho de imagem do editor de certificados nos buckets product-images/ig-media: sempre na pasta do dono
 * (certificates/<id do dono>/), a única em que a política do Storage deixa o dono gravar, trocar e apagar.
 */
export async function certificateUploadPath(fileName: string): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Sessão expirada. Faça login novamente.");
  return `certificates/${data.user.id}/${fileName}`;
}
