// Onde ficam as coisas de cada vídeo e como achar a narração gravada.
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const RAIZ_GERADOR = path.resolve(AQUI, "..");
export const PASTA_VIDEOS = path.resolve(RAIZ_GERADOR, "../videos");
export const EXTENSOES_VOZ = [".webm", ".wav", ".m4a", ".mp3", ".ogg"];

export async function carregar(codigo) {
  if (!/^[A-Z]\d{2}$/.test(codigo ?? "")) throw new Error(`Código de vídeo inválido: "${codigo}". Ex.: T03`);
  const arq = path.join(RAIZ_GERADOR, "videos", `${codigo}.mjs`);
  if (!existsSync(arq)) throw new Error(`Não existe ${path.relative(process.cwd(), arq)}: escreva os passos do vídeo primeiro.`);
  return (await import(pathToFileURL(arq).href)).default;
}

export function pastas(codigo) {
  const base = path.join(PASTA_VIDEOS, codigo);
  return { base, narracao: path.join(base, "narracao"), trabalho: path.join(base, "trabalho"), shorts: path.join(base, "shorts") };
}

/** Narração do bloco: <narracao>/<bloco>.<webm|wav|m4a|mp3|ogg>, se existir. */
export function acharNarracao(pasta, bloco) {
  for (const ext of EXTENSOES_VOZ) {
    const arq = path.join(pasta, bloco + ext);
    if (existsSync(arq)) return arq;
  }
  return null;
}
