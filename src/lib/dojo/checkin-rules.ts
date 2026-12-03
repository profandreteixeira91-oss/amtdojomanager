// Regras de check-in lidas das configurações da academia (dojo_checkin_settings). Funções puras: valem no
// painel (tela de Configurações) e no servidor (quem grava presença).

/**
 * Limite diário de check-ins por aluno (o dia vira à meia-noite, fuso do Brasil). `null` = sem limite.
 *
 * Guardado em `extras.daily_checkin_limit` (inteiro >= 1). Compatível com a opção antiga
 * "Permitir múltiplos check-ins no mesmo dia" (`allow_multiple_daily`): desligada e sem limite definido = 1 por dia.
 * Ao salvar, as duas ficam sincronizadas (ver saveCheckinSettings).
 */
export function dailyCheckinLimitOf(
  settings: { extras?: unknown; allow_multiple_daily?: boolean | null } | null | undefined,
): number | null {
  const extras = (settings?.extras ?? null) as { daily_checkin_limit?: unknown } | null;
  const raw = extras && typeof extras === "object" ? extras.daily_checkin_limit : null;
  const n = Number(raw);
  if (raw != null && Number.isInteger(n) && n >= 1) return n;
  if (settings?.allow_multiple_daily === false) return 1;
  return null;
}

/** Texto do limite para mensagens ("um check-in por dia", "até 2 check-ins por dia"). */
export function dailyLimitLabel(limit: number) {
  return limit === 1 ? "um check-in por dia" : `até ${limit} check-ins por dia`;
}
