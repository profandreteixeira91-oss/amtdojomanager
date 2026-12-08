// ffmpeg e ffprobe: usa o instalado pelo winget (Gyan.FFmpeg) ou o do PATH. FFMPEG/FFPROBE no ambiente têm prioridade.
import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

function acharBinario(nome) {
  const pacotes = path.join(process.env.LOCALAPPDATA ?? "", "Microsoft", "WinGet", "Packages");
  if (existsSync(pacotes)) {
    for (const pasta of readdirSync(pacotes).filter((d) => d.startsWith("Gyan.FFmpeg"))) {
      const base = path.join(pacotes, pasta);
      for (const sub of readdirSync(base)) {
        const exe = path.join(base, sub, "bin", `${nome}.exe`);
        if (existsSync(exe)) return exe;
      }
    }
  }
  return nome;
}

export const FFMPEG = process.env.FFMPEG ?? acharBinario("ffmpeg");
export const FFPROBE = process.env.FFPROBE ?? acharBinario("ffprobe");

export function rodar(bin, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", (e) => reject(new Error(`${bin}: ${e.message} (o ffmpeg está instalado?)`)));
    p.on("close", (c) => (c === 0 ? resolve(out) : reject(new Error(`${path.basename(bin)} saiu com ${c}:\n${err.slice(-3000)}`))));
  });
}

export const ffmpeg = (args) => rodar(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...args]);

export async function duracao(arquivo) {
  const out = await rodar(FFPROBE, ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", arquivo]);
  return Number(out.trim());
}

/** Caminho para listas do ffmpeg (concat): barras normais e aspas simples escapadas. */
export const caminhoLista = (p) => p.replace(/\\/g, "/").replace(/'/g, "'\\''");

/** Parâmetros comuns de saída: todos os trechos precisam ser iguais para juntar sem recodificar. */
export const SAIDA = ["-c:v", "libx264", "-preset", "fast", "-crf", "18", "-r", "30", "-pix_fmt", "yuv420p",
  "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart"];
