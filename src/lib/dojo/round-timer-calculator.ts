/**
 * Funções puras do Cronômetro de Rounds (ferramenta pública).
 * Sem efeitos colaterais, sem persistência. Tempos de configuração em segundos; tempo decorrido em milissegundos.
 */

export type RoundTimerConfig = {
  /** Quantidade de rounds (1 a 99). */
  rounds: number;
  /** Duração de cada round, em segundos. */
  roundSeconds: number;
  /** Descanso entre os rounds, em segundos (0 = sem descanso). Não há descanso depois do último round. */
  restSeconds: number;
  /** Contagem antes do primeiro round, em segundos (0 = começa direto). */
  prepareSeconds: number;
  /** Aviso de fim de round, em segundos antes do fim (0 = sem aviso). */
  warningSeconds: number;
};

export type RoundTimerPreset = {
  id: string;
  label: string;
  hint: string;
  config: RoundTimerConfig;
};

/** Modelos prontos. São pontos de partida comuns em treino, não regras oficiais de federação. */
export const ROUND_TIMER_PRESETS: RoundTimerPreset[] = [
  {
    id: "jiu-jitsu",
    label: "Jiu-jitsu",
    hint: "6 rounds de 5 min, 1 min de descanso",
    config: {
      rounds: 6,
      roundSeconds: 300,
      restSeconds: 60,
      prepareSeconds: 10,
      warningSeconds: 30,
    },
  },
  {
    id: "muay-thai",
    label: "Muay thai e boxe",
    hint: "5 rounds de 3 min, 1 min de descanso",
    config: {
      rounds: 5,
      roundSeconds: 180,
      restSeconds: 60,
      prepareSeconds: 10,
      warningSeconds: 10,
    },
  },
  {
    id: "mma",
    label: "MMA",
    hint: "3 rounds de 5 min, 1 min de descanso",
    config: {
      rounds: 3,
      roundSeconds: 300,
      restSeconds: 60,
      prepareSeconds: 10,
      warningSeconds: 10,
    },
  },
  {
    id: "judo",
    label: "Judô (randori)",
    hint: "8 rounds de 4 min, 30 s de descanso",
    config: {
      rounds: 8,
      roundSeconds: 240,
      restSeconds: 30,
      prepareSeconds: 10,
      warningSeconds: 30,
    },
  },
  {
    id: "tabata",
    label: "Tabata",
    hint: "8 rounds de 20 s, 10 s de descanso",
    config: { rounds: 8, roundSeconds: 20, restSeconds: 10, prepareSeconds: 10, warningSeconds: 0 },
  },
];

export const ROUND_TIMER_LIMITS = {
  rounds: { min: 1, max: 99 },
  roundSeconds: { min: 5, max: 60 * 60 },
  restSeconds: { min: 0, max: 30 * 60 },
  prepareSeconds: { min: 0, max: 60 },
  warningSeconds: { min: 0, max: 5 * 60 },
} as const;

const clampInt = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Math.round(Number.isFinite(value) ? value : min)));

/** Mantém cada campo dentro dos limites; o aviso fica sempre menor que o round. */
export function sanitizeRoundTimerConfig(config: RoundTimerConfig): RoundTimerConfig {
  const L = ROUND_TIMER_LIMITS;
  const roundSeconds = clampInt(config.roundSeconds, L.roundSeconds.min, L.roundSeconds.max);
  return {
    rounds: clampInt(config.rounds, L.rounds.min, L.rounds.max),
    roundSeconds,
    restSeconds: clampInt(config.restSeconds, L.restSeconds.min, L.restSeconds.max),
    prepareSeconds: clampInt(config.prepareSeconds, L.prepareSeconds.min, L.prepareSeconds.max),
    warningSeconds: Math.min(
      clampInt(config.warningSeconds, L.warningSeconds.min, L.warningSeconds.max),
      roundSeconds - 1,
    ),
  };
}

/** Duração total do treino (preparação + rounds + descansos entre eles), em milissegundos. */
export function totalDurationMs(config: RoundTimerConfig): number {
  const c = sanitizeRoundTimerConfig(config);
  return (c.prepareSeconds + c.rounds * c.roundSeconds + (c.rounds - 1) * c.restSeconds) * 1000;
}

export type RoundTimerPhase = "prepare" | "round" | "rest" | "done";

export type RoundTimerState = {
  phase: RoundTimerPhase;
  /** Round atual (1..rounds). Na preparação é 1; no descanso é o round que acabou de terminar; no fim, o último. */
  round: number;
  totalRounds: number;
  /** Quanto falta da fase atual, em milissegundos. */
  remainingMs: number;
  /** Duração da fase atual, em milissegundos (0 no fim). */
  phaseMs: number;
  /** Quanto falta do treino inteiro, em milissegundos. */
  totalRemainingMs: number;
  /** Round nos últimos `warningSeconds`. */
  warning: boolean;
};

/** Em que ponto do treino o cronômetro está depois de `elapsedMs` milissegundos rodando. */
export function roundTimerStateAt(config: RoundTimerConfig, elapsedMs: number): RoundTimerState {
  const c = sanitizeRoundTimerConfig(config);
  const total = totalDurationMs(c);
  const elapsed = Math.max(0, elapsedMs);
  const base = { totalRounds: c.rounds, totalRemainingMs: Math.max(0, total - elapsed) };

  if (elapsed >= total) {
    return { ...base, phase: "done", round: c.rounds, remainingMs: 0, phaseMs: 0, warning: false };
  }

  const prepareMs = c.prepareSeconds * 1000;
  if (elapsed < prepareMs) {
    return {
      ...base,
      phase: "prepare",
      round: 1,
      remainingMs: prepareMs - elapsed,
      phaseMs: prepareMs,
      warning: false,
    };
  }

  const roundMs = c.roundSeconds * 1000;
  const restMs = c.restSeconds * 1000;
  const cycleMs = roundMs + restMs;
  const inWork = elapsed - prepareMs;
  const index = Math.min(c.rounds - 1, Math.floor(inWork / cycleMs));
  const inCycle = inWork - index * cycleMs;

  if (inCycle < roundMs) {
    const remainingMs = roundMs - inCycle;
    return {
      ...base,
      phase: "round",
      round: index + 1,
      remainingMs,
      phaseMs: roundMs,
      warning: c.warningSeconds > 0 && remainingMs <= c.warningSeconds * 1000,
    };
  }
  return {
    ...base,
    phase: "rest",
    round: index + 1,
    remainingMs: cycleMs - inCycle,
    phaseMs: restMs,
    warning: false,
  };
}

/** Momento (ms decorridos) em que começa a próxima fase depois de `elapsedMs`; o total do treino se já está na última. */
export function nextPhaseStartMs(config: RoundTimerConfig, elapsedMs: number): number {
  const c = sanitizeRoundTimerConfig(config);
  let boundary = c.prepareSeconds * 1000;
  if (boundary > elapsedMs) return boundary;
  for (let round = 1; round <= c.rounds; round += 1) {
    boundary += c.roundSeconds * 1000;
    if (boundary > elapsedMs) return boundary;
    if (round < c.rounds && c.restSeconds > 0) {
      boundary += c.restSeconds * 1000;
      if (boundary > elapsedMs) return boundary;
    }
  }
  return totalDurationMs(c);
}

export type RoundTimerCue = "round-start" | "round-end" | "warning" | "tick" | "finish";

/** Segundos cheios que faltam (arredondados para cima), como o relógio mostra. */
const shownSeconds = (ms: number): number => Math.ceil(ms / 1000);

/**
 * Sons a tocar ao passar de `prev` para `next`.
 * - round-start: começou um round (gongo);
 * - round-end: acabou um round e vem descanso (gongo);
 * - finish: acabou o último round;
 * - warning: entrou no aviso de fim de round;
 * - tick: últimos 3 segundos da preparação ou do descanso.
 */
export function roundTimerCues(prev: RoundTimerState, next: RoundTimerState): RoundTimerCue[] {
  const cues: RoundTimerCue[] = [];
  const phaseChanged = prev.phase !== next.phase || prev.round !== next.round;

  if (phaseChanged) {
    if (next.phase === "round") cues.push("round-start");
    else if (next.phase === "rest") cues.push("round-end");
    else if (next.phase === "done") cues.push("finish");
    return cues;
  }

  if (next.phase === "round" && next.warning && !prev.warning) cues.push("warning");
  if (
    (next.phase === "prepare" || next.phase === "rest") &&
    shownSeconds(next.remainingMs) !== shownSeconds(prev.remainingMs)
  ) {
    const seconds = shownSeconds(next.remainingMs);
    if (seconds >= 1 && seconds <= 3) cues.push("tick");
  }
  return cues;
}

/** Tempo no formato do relógio: "4:59", "0:09" ou "1:00:00" (arredonda para cima). */
export function formatClock(ms: number): string {
  const totalSeconds = shownSeconds(Math.max(0, ms));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${ss}` : `${minutes}:${ss}`;
}
