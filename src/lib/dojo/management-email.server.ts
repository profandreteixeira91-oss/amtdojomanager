/**
 * E-mails de contas de gestão (dono ou equipe com acesso ao painel) não podem
 * ser usados como e-mail de aluno: o Auth tem uma conta por e-mail, e o login
 * do aluno vincularia a conta do dono à ficha do aluno.
 */
export const MANAGEMENT_EMAIL_MESSAGE =
  "Este e-mail é de uma conta de gestão do Dojo Manager (dono ou equipe). " +
  "Use outro e-mail para o aluno, por exemplo seunome+aluno@gmail.com.";

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function isManagementEmail(email: string | null | undefined): Promise<boolean> {
  const normalized = email?.trim().toLowerCase();
  if (!normalized) return false;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("dojo_users")
    .select("id")
    .ilike("email", escapeLike(normalized))
    .eq("status", "active")
    .limit(1);
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}
