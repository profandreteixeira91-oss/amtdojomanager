/**
 * Agenda das mensalidades geradas pelo sistema (rotina `generate-dojo-invoices`).
 *
 * O DIA do vencimento vem sempre de `dojo_enrollments.due_day` (o "Dia de
 * vencimento" da matrícula); `next_run_at` só diz de qual CICLO (mês) é a
 * próxima mensalidade. Assim a troca do dia na ficha vale para a próxima
 * mensalidade por qualquer caminho que grave `due_day`, e os dias 29 a 31 não
 * escorregam para 28 depois de fevereiro.
 *
 * Funções puras, sem dependências: usadas pela rotina diária e pela edição da
 * matrícula.
 */

/** Dia de vencimento válido (1–31); sem dia, o padrão do sistema é 5. */
export function normalizeDueDay(dueDay: number | string | null | undefined): number {
  const n = Math.trunc(Number(dueDay));
  if (!Number.isFinite(n) || n < 1) return 5;
  return Math.min(31, n);
}

function build(year: number, month: number, dueDay: number): string {
  const dim = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(dueDay, dim);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Vencimento no dia `dueDay` do mesmo mês de `iso` (dia 31 vira o último dia do mês). */
export function dueDateInMonth(iso: string, dueDay: number | string | null | undefined): string {
  const [y, m] = iso.slice(0, 10).split("-").map(Number);
  return build(y, m, normalizeDueDay(dueDay));
}

/** Vencimento do ciclo seguinte: `intervalMonths` meses depois, no dia `dueDay`. */
export function nextCycleDueDate(
  dueDate: string,
  intervalMonths: number,
  dueDay: number | string | null | undefined,
): string {
  const [y, m] = dueDate.slice(0, 10).split("-").map(Number);
  const idx = y * 12 + (m - 1) + Math.max(1, Math.trunc(intervalMonths) || 1);
  return build(Math.floor(idx / 12), (idx % 12) + 1, normalizeDueDay(dueDay));
}

/**
 * Vencimento da próxima mensalidade a gerar: o mês agendado em `next_run_at`
 * com o dia atual da matrícula. Se o dia novo já passou neste mês mas a data
 * agendada ainda não, este ciclo fica na data agendada (nenhuma mensalidade
 * nasce vencida por causa da troca) e o dia novo vale a partir do próximo.
 */
export function scheduledDueDate(
  nextRunAt: string,
  dueDay: number | string | null | undefined,
  today: string,
): string {
  const scheduled = nextRunAt.slice(0, 10);
  const aligned = dueDateInMonth(scheduled, dueDay);
  if (aligned < today && scheduled >= today) return scheduled;
  return aligned;
}
