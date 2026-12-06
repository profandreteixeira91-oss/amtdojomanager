/**
 * Funções puras do Gerador de Grade de Horários (ferramenta pública): validação dos horários, agrupamento por dia,
 * divisão em colunas e escala para caber na arte. Sem efeitos colaterais, sem persistência. O desenho fica no canvas
 * do componente (ScheduleImageGenerator).
 */

export const WEEK_DAYS = [
  { short: "Seg", long: "Segunda" },
  { short: "Ter", long: "Terça" },
  { short: "Qua", long: "Quarta" },
  { short: "Qui", long: "Quinta" },
  { short: "Sex", long: "Sexta" },
  { short: "Sáb", long: "Sábado" },
  { short: "Dom", long: "Domingo" },
] as const;

export type ScheduleClass = {
  id: string;
  /** Dias da semana: 0 = segunda … 6 = domingo. */
  days: number[];
  /** "HH:MM". */
  start: string;
  /** "HH:MM" ou "" (sem horário de término). */
  end: string;
  title: string;
  teacher: string;
};

export const SCHEDULE_LIMITS = { maxClasses: 60, titleMax: 40, teacherMax: 30 } as const;

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "7:5", "0730", "7h30" → "07:30"; "" se não der para entender. */
export function normalizeTime(raw: string): string {
  const digits = raw.trim().toLowerCase().replace("h", ":");
  const match = digits.match(/^(\d{1,2})(?::?(\d{1,2}))?$/);
  if (!match) return "";
  const hours = Number(match[1]);
  const minutes = match[2] === undefined ? 0 : Number(match[2]);
  if (hours > 23 || minutes > 59) return "";
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export type ClassDraft = Omit<ScheduleClass, "id">;

/** Erro de preenchimento de uma aula, ou null se está certa. */
export function validateClass(draft: ClassDraft): string | null {
  if (draft.days.length === 0) return "Escolha pelo menos um dia.";
  if (!TIME_RE.test(draft.start)) return "Informe o horário de início.";
  if (draft.end && !TIME_RE.test(draft.end)) return "Horário de término inválido.";
  if (draft.end && minutesOf(draft.end) <= minutesOf(draft.start))
    return "O término precisa ser depois do início.";
  if (!draft.title.trim()) return "Informe o nome da aula.";
  return null;
}

/** Limpa a aula: dias únicos e ordenados, textos cortados no tamanho máximo. */
export function cleanClass(draft: ClassDraft): ClassDraft {
  return {
    days: [...new Set(draft.days.filter((day) => day >= 0 && day <= 6))].sort((a, b) => a - b),
    start: draft.start,
    end: draft.end,
    title: draft.title.trim().slice(0, SCHEDULE_LIMITS.titleMax),
    teacher: draft.teacher.trim().slice(0, SCHEDULE_LIMITS.teacherMax),
  };
}

/** "06:30 – 07:30" ou "06:30". */
export function formatRange(start: string, end: string): string {
  return end ? `${start} – ${end}` : start;
}

export type DayGroup = { day: number; label: string; items: ScheduleClass[] };

/** Aulas por dia da semana, em ordem de horário; dias sem aula ficam de fora. */
export function groupByDay(classes: ScheduleClass[]): DayGroup[] {
  return WEEK_DAYS.map((info, day) => ({
    day,
    label: info.long,
    items: classes
      .filter((item) => item.days.includes(day))
      .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title, "pt-BR")),
  })).filter((group) => group.items.length > 0);
}

/**
 * Alturas, em pixels na escala 1, usadas pelo desenho e pelo cálculo de encaixe. Em uma coluna, horário e aula ficam
 * na mesma linha; em duas (colunas estreitas), o horário vai numa linha acima do nome da aula ("empilhado").
 */
export const ROW_METRICS = {
  dayHeader: 64,
  dayGap: 26,
  inline: { row: 58, withTeacher: 88 },
  stacked: { row: 86, withTeacher: 116 },
} as const;

export function rowHeight(item: ScheduleClass, stacked: boolean): number {
  const metrics = stacked ? ROW_METRICS.stacked : ROW_METRICS.inline;
  return item.teacher ? metrics.withTeacher : metrics.row;
}

export function groupHeight(group: DayGroup, stacked: boolean): number {
  return (
    ROW_METRICS.dayHeader + group.items.reduce((sum, item) => sum + rowHeight(item, stacked), 0)
  );
}

function columnHeight(groups: DayGroup[], stacked: boolean): number {
  if (groups.length === 0) return 0;
  return (
    groups.reduce((sum, group) => sum + groupHeight(group, stacked), 0) +
    ROW_METRICS.dayGap * (groups.length - 1)
  );
}

/**
 * Divide os dias em até `columns` colunas, mantendo a ordem da semana e deixando a coluna mais alta o mais baixa
 * possível. Com mais de uma coluna, as linhas são empilhadas. Devolve as colunas e a altura da mais alta.
 */
export function splitColumns(
  groups: DayGroup[],
  columns: number,
): { columns: DayGroup[][]; height: number; stacked: boolean } {
  const stacked = columns > 1;
  const best = bestSplit(groups, columns, stacked);
  return { ...best, stacked };
}

function bestSplit(
  groups: DayGroup[],
  columns: number,
  stacked: boolean,
): { columns: DayGroup[][]; height: number } {
  let best = { columns: [groups], height: columnHeight(groups, stacked) };
  if (columns <= 1 || groups.length <= 1) return best;
  for (let cut = 1; cut < groups.length; cut += 1) {
    const left = groups.slice(0, cut);
    const rest = bestSplit(groups.slice(cut), columns - 1, stacked);
    const height = Math.max(columnHeight(left, stacked), rest.height);
    if (height < best.height) best = { columns: [left, ...rest.columns], height };
  }
  return best;
}

export type ImageFormat = {
  id: "story" | "feed";
  label: string;
  width: number;
  height: number;
  /** Colunas de dias. */
  columns: number;
  /** Altura reservada ao cabeçalho e ao rodapé (escala 1). */
  headerHeight: number;
  footerHeight: number;
  padding: number;
};

export const IMAGE_FORMATS: ImageFormat[] = [
  {
    id: "story",
    label: "Story (1080 × 1920)",
    width: 1080,
    height: 1920,
    columns: 1,
    headerHeight: 330,
    footerHeight: 150,
    padding: 80,
  },
  {
    id: "feed",
    label: "Feed (1080 × 1350)",
    width: 1080,
    height: 1350,
    columns: 2,
    headerHeight: 270,
    footerHeight: 120,
    padding: 64,
  },
];

/** Menor escala aceitável do texto: abaixo disso a grade fica ilegível no celular. */
export const MIN_SCALE = 0.6;

/**
 * Como a grade cabe no formato: colunas, escala das linhas (≤ 1) e se ficou pequena demais.
 * Se uma coluna a mais no story ajudar a não encolher, usa 2 colunas.
 */
export function fitSchedule(groups: DayGroup[], format: ImageFormat) {
  const available = format.height - format.headerHeight - format.footerHeight;
  const tryColumns = (columns: number) => {
    const split = splitColumns(groups, columns);
    const scale = split.height > 0 ? Math.min(1, available / split.height) : 1;
    return { ...split, count: Math.max(1, split.columns.length), scale };
  };
  let result = tryColumns(format.columns);
  if (result.scale < 0.8 && format.columns === 1 && groups.length > 1) {
    const two = tryColumns(2);
    if (two.scale > result.scale) result = two;
  }
  return { ...result, tooSmall: result.scale < MIN_SCALE, available };
}

/** Nome de arquivo sem acentos nem espaços. */
export function fileSlug(text: string): string {
  return (
    text
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "academia"
  );
}
