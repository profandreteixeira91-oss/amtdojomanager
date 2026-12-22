// Separação de contas entre o AMT Dojo Manager e a loja AMT Fight Wear (22/12/2026).
//
// Os dois sistemas usam o mesmo Supabase Auth. Cada login carrega em `app_metadata.systems` a que sistema pertence
// ("dojo", "loja" ou os dois, só para a equipe AMT). `app_metadata` só muda com a chave de administrador — o
// usuário não altera. O Dojo recusa conta só da loja (middleware do servidor, RLS e telas de login) e nunca
// reaproveita uma conta da loja como aluno, colaborador ou dono: a pessoa usa outro e-mail. Conta antiga sem a
// marca continua valendo (a migration de 22/12/2026 marcou todas as que existiam).
//
// Funções puras, usadas no navegador e no servidor (as que usam a chave admin ficam em account-systems.server.ts).

export type AccountSystem = "dojo" | "loja";

export function systemsOf(appMetadata: unknown): AccountSystem[] | null {
  const raw = (appMetadata as { systems?: unknown } | null | undefined)?.systems;
  return Array.isArray(raw)
    ? (raw.filter((s) => s === "dojo" || s === "loja") as AccountSystem[])
    : null;
}

/** Conta marcada só para o outro sistema (sem marca = conta antiga, aceita). */
export function belongsOnlyElsewhere(appMetadata: unknown, here: AccountSystem): boolean {
  const systems = systemsOf(appMetadata);
  return systems !== null && !systems.includes(here);
}

export const STORE_ACCOUNT_MESSAGE =
  "Este e-mail é de uma conta da loja AMT Fight Wear e não pode ser usado no Dojo Manager. Cadastre outro e-mail.";

/** Aviso das telas de login quando a pessoa entra com a conta da loja. */
export const STORE_ACCOUNT_LOGIN = {
  title: "Esta é uma conta da loja AMT Fight Wear",
  description:
    "As contas da loja e do Dojo Manager são separadas. Use o e-mail cadastrado no Dojo Manager ou fale com sua academia.",
};
