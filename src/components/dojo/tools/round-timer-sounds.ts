import type { RoundTimerCue } from "@/lib/dojo/round-timer-calculator";

// Sons do Cronômetro de Rounds, sintetizados com Web Audio (sem arquivos de áudio). Só roda no navegador.
// O AudioContext nasce no primeiro clique em "Iniciar": navegadores bloqueiam som antes de um gesto do usuário.

let context: AudioContext | null = null;

/** Cria ou retoma o áudio; chamar dentro de um clique. */
export function unlockTimerAudio() {
  try {
    if (!context) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      context = new Ctor();
    }
    if (context.state === "suspended") void context.resume();
  } catch {
    context = null;
  }
}

/** Gongo: parciais inarmônicos com decaimento longo, como um sino de ringue. */
function bell(ctx: AudioContext, at: number, volume = 0.5) {
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, at);
  master.gain.exponentialRampToValueAtTime(volume, at + 0.005);
  master.gain.exponentialRampToValueAtTime(0.0001, at + 1.8);
  master.connect(ctx.destination);
  for (const [ratio, level] of [
    [1, 1],
    [2.76, 0.5],
    [5.4, 0.25],
    [8.93, 0.12],
  ] as const) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 640 * ratio;
    gain.gain.value = level;
    osc.connect(gain).connect(master);
    osc.start(at);
    osc.stop(at + 1.9);
  }
}

/** Bipe curto (contagem e aviso). */
function beep(ctx: AudioContext, at: number, frequency: number, duration = 0.12, volume = 0.35) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "square";
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + duration + 0.02);
}

export function playTimerCue(cue: RoundTimerCue) {
  const ctx = context;
  if (!ctx || ctx.state !== "running") return;
  const now = ctx.currentTime + 0.01;
  switch (cue) {
    case "round-start":
      bell(ctx, now);
      break;
    case "round-end":
      bell(ctx, now);
      bell(ctx, now + 0.45);
      bell(ctx, now + 0.9);
      break;
    case "finish":
      for (let i = 0; i < 5; i += 1) bell(ctx, now + i * 0.4);
      break;
    case "warning":
      for (let i = 0; i < 3; i += 1) beep(ctx, now + i * 0.18, 1320, 0.09);
      break;
    case "tick":
      beep(ctx, now, 880);
      break;
  }
}
