import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";

import {
  ROUND_TIMER_LIMITS,
  ROUND_TIMER_PRESETS,
  formatClock,
  nextPhaseStartMs,
  roundTimerCues,
  roundTimerStateAt,
  sanitizeRoundTimerConfig,
  totalDurationMs,
  type RoundTimerConfig,
  type RoundTimerState,
} from "@/lib/dojo/round-timer-calculator";
import { playTimerCue, unlockTimerAudio } from "@/components/dojo/tools/round-timer-sounds";

// Cronômetro de Rounds (ferramenta pública): tudo roda no navegador e nada é salvo nem enviado.
// O tempo é medido pelo relógio do aparelho (performance.now), não pela contagem de intervalos: se a aba ficar em
// segundo plano, o cronômetro continua certo.

const DEFAULT_PRESET = ROUND_TIMER_PRESETS[0];
const PREPARE_OPTIONS = [0, 5, 10, 15, 30, 60];
const WARNING_OPTIONS = [0, 10, 15, 30, 60];

type WakeLockLike = { release: () => Promise<void> };

export function RoundTimer() {
  const [config, setConfig] = useState<RoundTimerConfig>(DEFAULT_PRESET.config);
  const [presetId, setPresetId] = useState<string>(DEFAULT_PRESET.id);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [sound, setSound] = useState(true);
  const [tv, setTv] = useState(false);

  const accumulatedRef = useRef(0);
  const startedAtRef = useRef<number | null>(null);
  const prevStateRef = useRef<RoundTimerState>(roundTimerStateAt(config, 0));
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  const state = roundTimerStateAt(config, elapsed);
  const started = running || elapsed > 0;
  const total = totalDurationMs(config);

  const currentElapsed = useCallback(
    () =>
      accumulatedRef.current +
      (startedAtRef.current === null ? 0 : performance.now() - startedAtRef.current),
    [],
  );

  /** Avança o cronômetro até `ms`, tocando os sons das fases que começaram. */
  const advanceTo = useCallback(
    (ms: number) => {
      const next = roundTimerStateAt(config, ms);
      if (soundRef.current)
        for (const cue of roundTimerCues(prevStateRef.current, next)) playTimerCue(cue);
      prevStateRef.current = next;
      setElapsed(ms);
      if (next.phase === "done") {
        accumulatedRef.current = totalDurationMs(config);
        startedAtRef.current = null;
        setRunning(false);
      }
    },
    [config],
  );

  const reset = useCallback(() => {
    accumulatedRef.current = 0;
    startedAtRef.current = null;
    prevStateRef.current = roundTimerStateAt(config, 0);
    setRunning(false);
    setElapsed(0);
  }, [config]);

  const start = useCallback(() => {
    unlockTimerAudio();
    if (state.phase === "done") {
      accumulatedRef.current = 0;
      prevStateRef.current = roundTimerStateAt(config, 0);
      setElapsed(0);
    }
    // Sem preparação, o primeiro round começa no clique: o gongo toca aqui, já que não há troca de fase.
    if (
      accumulatedRef.current === 0 &&
      soundRef.current &&
      roundTimerStateAt(config, 0).phase === "round"
    ) {
      playTimerCue("round-start");
    }
    startedAtRef.current = performance.now();
    setRunning(true);
  }, [config, state.phase]);

  const pause = useCallback(() => {
    accumulatedRef.current = currentElapsed();
    startedAtRef.current = null;
    setRunning(false);
    setElapsed(accumulatedRef.current);
  }, [currentElapsed]);

  const toggle = useCallback(() => (running ? pause() : start()), [running, pause, start]);

  const skip = () => {
    unlockTimerAudio();
    const target = nextPhaseStartMs(config, currentElapsed());
    accumulatedRef.current = target;
    if (startedAtRef.current !== null) startedAtRef.current = performance.now();
    advanceTo(target);
  };

  // Relógio: 10 vezes por segundo enquanto roda.
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => advanceTo(currentElapsed()), 100);
    return () => window.clearInterval(id);
  }, [running, advanceTo, currentElapsed]);

  // Tela sempre acesa enquanto o cronômetro roda (navegadores compatíveis).
  useEffect(() => {
    if (!running) return;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<WakeLockLike> };
    };
    if (!nav.wakeLock) return;
    let lock: WakeLockLike | null = null;
    let active = true;
    const acquire = () => {
      if (document.visibilityState !== "visible") return;
      nav.wakeLock
        ?.request("screen")
        .then((granted) => {
          if (active) lock = granted;
          else void granted.release();
        })
        .catch(() => undefined);
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release().catch(() => undefined);
    };
  }, [running]);

  // Barra de espaço inicia e pausa; Esc sai da tela cheia.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target?.closest(
        "input, select, textarea, button, a, [contenteditable='true']",
      );
      if (event.code === "Space" && !typing) {
        event.preventDefault();
        toggle();
      } else if (event.key === "Escape") {
        setTv(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  // Tela cheia: tenta a do navegador e, onde não existe (iPhone), cobre a página com o relógio.
  useEffect(() => {
    if (!tv) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onChange = () => {
      if (!document.fullscreenElement) setTv(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("fullscreenchange", onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [tv]);

  const toggleTv = () => {
    if (tv) {
      setTv(false);
      return;
    }
    setTv(true);
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  const updateConfig = (patch: Partial<RoundTimerConfig>) => {
    const next = sanitizeRoundTimerConfig({ ...config, ...patch });
    setConfig(next);
    setPresetId(
      ROUND_TIMER_PRESETS.find((p) => JSON.stringify(p.config) === JSON.stringify(next))?.id ??
        "custom",
    );
    prevStateRef.current = roundTimerStateAt(next, 0);
  };

  const clock = (
    <ClockPanel
      state={state}
      config={config}
      started={started}
      running={running}
      tv={tv}
      sound={sound}
      onToggle={toggle}
      onSkip={skip}
      onReset={reset}
      onSound={() => setSound((value) => !value)}
      onTv={toggleTv}
    />
  );

  return (
    <div className="space-y-8">
      {tv ? <div className="fixed inset-0 z-50">{clock}</div> : clock}

      <section
        className="rounded-3xl border border-black/10 bg-[#FAFAFA] p-5 md:p-8"
        aria-labelledby="timer-config"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="timer-config" className="text-xl font-bold tracking-tight md:text-2xl">
              Configuração do treino
            </h2>
            <p className="mt-1 text-sm text-[#111111]/60">
              Escolha um modelo ou ajuste os tempos. Duração total:{" "}
              <strong className="tabular-nums">{formatClock(total)}</strong>
            </p>
          </div>
          {started && (
            <p className="rounded-full bg-[#111111]/5 px-3 py-1 text-xs font-medium text-[#111111]/70">
              Reinicie o cronômetro para mudar a configuração.
            </p>
          )}
        </div>

        <fieldset disabled={started} className="mt-6 space-y-6 disabled:opacity-60">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Modelos prontos">
            {ROUND_TIMER_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => updateConfig(preset.config)}
                aria-pressed={presetId === preset.id}
                title={preset.hint}
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C1121F]/40 ${
                  presetId === preset.id
                    ? "border-[#C1121F] bg-[#C1121F] text-white"
                    : "border-black/15 bg-white text-[#111111] hover:border-[#C1121F]/50"
                }`}
              >
                {preset.label}
              </button>
            ))}
            {presetId === "custom" && (
              <span className="rounded-full border border-dashed border-black/20 px-4 py-2 text-sm font-semibold text-[#111111]/60">
                Personalizado
              </span>
            )}
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Rounds" htmlFor="timer-rounds">
              <IntInput
                id="timer-rounds"
                value={config.rounds}
                min={ROUND_TIMER_LIMITS.rounds.min}
                max={ROUND_TIMER_LIMITS.rounds.max}
                onCommit={(rounds) => updateConfig({ rounds })}
                className="w-24"
              />
            </Field>
            <DurationField
              id="timer-round"
              label="Tempo de cada round"
              seconds={config.roundSeconds}
              onCommit={(roundSeconds) => updateConfig({ roundSeconds })}
            />
            <DurationField
              id="timer-rest"
              label="Descanso entre rounds"
              seconds={config.restSeconds}
              onCommit={(restSeconds) => updateConfig({ restSeconds })}
            />
            <Field label="Preparação antes do 1º round" htmlFor="timer-prepare">
              <SecondsSelect
                id="timer-prepare"
                value={config.prepareSeconds}
                options={PREPARE_OPTIONS}
                zeroLabel="Sem preparação"
                onChange={(prepareSeconds) => updateConfig({ prepareSeconds })}
              />
            </Field>
            <Field label="Aviso antes do fim do round" htmlFor="timer-warning">
              <SecondsSelect
                id="timer-warning"
                value={config.warningSeconds}
                options={WARNING_OPTIONS.filter((option) => option < config.roundSeconds)}
                zeroLabel="Sem aviso"
                onChange={(warningSeconds) => updateConfig({ warningSeconds })}
              />
            </Field>
          </div>
        </fieldset>
      </section>
    </div>
  );
}

const PHASE_STYLES: Record<string, { bg: string; label: string }> = {
  idle: { bg: "bg-[#111111]", label: "Pronto para começar" },
  prepare: { bg: "bg-[#111111]", label: "Prepare-se" },
  round: { bg: "bg-emerald-700", label: "Round" },
  warning: { bg: "bg-amber-600", label: "Round" },
  rest: { bg: "bg-[#C1121F]", label: "Descanso" },
  done: { bg: "bg-[#111111]", label: "Fim do treino" },
};

function ClockPanel({
  state,
  config,
  started,
  running,
  tv,
  sound,
  onToggle,
  onSkip,
  onReset,
  onSound,
  onTv,
}: {
  state: RoundTimerState;
  config: RoundTimerConfig;
  started: boolean;
  running: boolean;
  tv: boolean;
  sound: boolean;
  onToggle: () => void;
  onSkip: () => void;
  onReset: () => void;
  onSound: () => void;
  onTv: () => void;
}) {
  const key = !started
    ? "idle"
    : state.phase === "round" && state.warning
      ? "warning"
      : state.phase;
  const style = PHASE_STYLES[key];
  const showRound = started && (state.phase === "round" || state.phase === "rest");
  const label =
    state.phase === "round" && started
      ? `Round ${state.round} de ${state.totalRounds}`
      : style.label;
  const progress =
    state.phaseMs > 0 ? 1 - state.remainingMs / state.phaseMs : state.phase === "done" ? 1 : 0;
  const completedRounds =
    state.phase === "done"
      ? state.totalRounds
      : state.phase === "rest"
        ? state.round
        : state.round - 1;
  const next = describeNext(state, config);

  return (
    <section
      aria-label="Cronômetro"
      className={`${style.bg} relative flex flex-col overflow-hidden text-white transition-colors duration-300 ${
        tv ? "h-full w-full px-6 py-6 md:px-12 md:py-10" : "rounded-3xl px-5 py-6 md:px-10 md:py-9"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <p
          className={`font-bold uppercase tracking-[0.18em] ${tv ? "text-2xl md:text-4xl" : "text-sm md:text-lg"}`}
          aria-live="polite"
        >
          {label}
          {showRound && state.phase === "rest" && (
            <span className="ml-2 opacity-70">· acabou o round {state.round}</span>
          )}
        </p>
        {state.totalRounds <= 20 && (
          <div
            className="flex flex-wrap justify-end gap-1.5"
            aria-label={`${completedRounds} de ${state.totalRounds} rounds concluídos`}
          >
            {Array.from({ length: state.totalRounds }, (_, index) => (
              <span
                key={index}
                className={`rounded-full ${tv ? "h-3.5 w-3.5 md:h-4 md:w-4" : "h-2.5 w-2.5"} ${
                  index < completedRounds
                    ? "bg-white"
                    : index === completedRounds && state.phase === "round" && started
                      ? "bg-white/60"
                      : "bg-white/20"
                }`}
              />
            ))}
          </div>
        )}
      </div>

      <div className={`flex flex-1 items-center justify-center ${tv ? "" : "py-4 md:py-6"}`}>
        <p
          className={`font-black leading-none tabular-nums tracking-tight ${tv ? "" : "text-[26vw] sm:text-[9rem] md:text-[11rem]"}`}
          style={tv ? { fontSize: "min(30vw, 58vh)" } : undefined}
          role="timer"
          aria-label={`${label}: faltam ${formatClock(started ? state.remainingMs : firstPhaseMs(config))}`}
        >
          {formatClock(started ? state.remainingMs : firstPhaseMs(config))}
        </p>
      </div>

      <div className={`h-1.5 overflow-hidden rounded-full bg-white/20 ${tv ? "md:h-2.5" : ""}`}>
        <div
          className="h-full rounded-full bg-white transition-[width] duration-100"
          style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }}
        />
      </div>

      <div
        className={`mt-3 flex flex-wrap items-center justify-between gap-2 text-white/75 ${tv ? "text-lg md:text-2xl" : "text-sm"}`}
      >
        <span>{next}</span>
        <span className="tabular-nums">
          Total restante {formatClock(started ? state.totalRemainingMs : totalDurationMs(config))}
        </span>
      </div>

      <div className={`mt-5 flex flex-wrap items-center gap-2 ${tv ? "md:mt-8" : ""}`}>
        <button
          type="button"
          onClick={onToggle}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-6 text-base font-bold text-[#111111] transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
        >
          {running ? (
            <Pause className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Play className="h-5 w-5" aria-hidden="true" />
          )}
          {running
            ? "Pausar"
            : state.phase === "done"
              ? "Começar de novo"
              : started
                ? "Continuar"
                : "Iniciar"}
        </button>
        <IconButton
          label="Pular para a próxima fase"
          onClick={onSkip}
          disabled={state.phase === "done"}
        >
          <SkipForward className="h-5 w-5" />
        </IconButton>
        <IconButton label="Reiniciar" onClick={onReset} disabled={!started}>
          <RotateCcw className="h-5 w-5" />
        </IconButton>
        <IconButton label={sound ? "Desligar o som" : "Ligar o som"} onClick={onSound}>
          {sound ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
        </IconButton>
        <IconButton label={tv ? "Sair da tela cheia" : "Tela cheia (modo TV)"} onClick={onTv}>
          {tv ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
        </IconButton>
        <span
          className={`ml-auto text-right font-semibold text-white/60 ${tv ? "text-base md:text-xl" : "text-xs"}`}
        >
          AMT Dojo Manager
          <span className="block font-normal text-white/45">amtdojomanager.com.br</span>
        </span>
      </div>
    </section>
  );
}

function firstPhaseMs(config: RoundTimerConfig) {
  return (config.prepareSeconds > 0 ? config.prepareSeconds : config.roundSeconds) * 1000;
}

function describeNext(state: RoundTimerState, config: RoundTimerConfig): string {
  if (state.phase === "done") return "Bom treino!";
  if (state.phase === "prepare")
    return `A seguir: round 1 de ${formatClock(config.roundSeconds * 1000)}`;
  if (state.phase === "rest") return `A seguir: round ${state.round + 1} de ${state.totalRounds}`;
  if (state.round >= state.totalRounds) return "Último round";
  return config.restSeconds > 0
    ? `A seguir: descanso de ${formatClock(config.restSeconds * 1000)}`
    : `A seguir: round ${state.round + 1}`;
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid h-12 w-12 place-items-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40 disabled:opacity-40"
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}

const inputClass =
  "h-11 rounded-xl border border-black/15 bg-white px-3 text-base tabular-nums outline-none focus:ring-2 focus:ring-[#C1121F]/40";

/** Número inteiro que só vale ao sair do campo (ou Enter), para dar para apagar e digitar outro. */
function IntInput({
  id,
  value,
  min,
  max,
  onCommit,
  className = "",
  ariaLabel,
}: {
  id?: string;
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
  className?: string;
  ariaLabel?: string;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const parsed = Number.parseInt(draft, 10);
    if (Number.isFinite(parsed)) onCommit(Math.min(max, Math.max(min, parsed)));
    else setDraft(String(value));
  };
  return (
    <input
      id={id}
      inputMode="numeric"
      value={draft}
      aria-label={ariaLabel}
      onChange={(event) => setDraft(event.target.value.replace(/\D/g, "").slice(0, 3))}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
      }}
      className={`${inputClass} ${className}`}
    />
  );
}

function DurationField({
  id,
  label,
  seconds,
  onCommit,
}: {
  id: string;
  label: string;
  seconds: number;
  onCommit: (seconds: number) => void;
}) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-min`} className="text-sm font-medium">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <IntInput
          id={`${id}-min`}
          value={minutes}
          min={0}
          max={60}
          onCommit={(value) => onCommit(value * 60 + rest)}
          className="w-20"
          ariaLabel={`${label}: minutos`}
        />
        <span className="text-sm text-[#111111]/55">min</span>
        <IntInput
          value={rest}
          min={0}
          max={59}
          onCommit={(value) => onCommit(minutes * 60 + value)}
          className="w-20"
          ariaLabel={`${label}: segundos`}
        />
        <span className="text-sm text-[#111111]/55">s</span>
      </div>
    </div>
  );
}

function SecondsSelect({
  id,
  value,
  options,
  zeroLabel,
  onChange,
}: {
  id: string;
  value: number;
  options: number[];
  zeroLabel: string;
  onChange: (value: number) => void;
}) {
  const all = options.includes(value) ? options : [...options, value].sort((a, b) => a - b);
  return (
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      className={`${inputClass} w-full max-w-[16rem]`}
    >
      {all.map((option) => (
        <option key={option} value={option}>
          {option === 0
            ? zeroLabel
            : option < 60
              ? `${option} segundos`
              : `${option / 60} minuto${option === 60 ? "" : "s"}`}
        </option>
      ))}
    </select>
  );
}
