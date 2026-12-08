// Gera um tutorial: node gerar.mjs T03 [--rascunho] [--manter]
//
//  1. Trata a narração de cada bloco (corta silêncio das pontas, nivela o volume) e mede a duração.
//  2. Passagem de ensaio: roda os passos sem gravar e mede quanto tempo cada bloco leva.
//  3. Passagem gravada: estica as pausas para cada bloco durar o mesmo que a narração e grava a tela.
//  4. Monta abertura + blocos com a voz + tela final, legenda .srt, capítulos, Shorts e thumbnail.
//
// --rascunho: sem narração, usa a duração-alvo de cada bloco e áudio mudo (para revisar o ritmo da tela).
// --manter:   não apaga a pasta trabalho/ (quadros e trechos) no fim.
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { abrirNavegador, Gravacao, Cena, COMPUTADOR, CELULAR } from "./lib/navegador.mjs";
import { ffmpeg, duracao, caminhoLista, SAIDA } from "./lib/ffmpeg.mjs";
import * as cartoes from "./lib/cartoes.mjs";
import { carregar, pastas, acharNarracao } from "./lib/projeto.mjs";

const ATRASO_VOZ = 0.4; // a voz começa 0,4 s depois do bloco
const FOLGA_VOZ = 0.7; // e o bloco continua 0,7 s depois dela
const ABERTURA_S = 3;
const ENCERRAMENTO_S = 12;
const EXTRA_MAX = 12; // s por unidade de pausa
const FILTRO_VOZ = [
  "highpass=f=80",
  "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.15",
  "areverse",
  "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.15",
  "areverse",
  "loudnorm=I=-16:TP=-1.5:LRA=11",
].join(",");

const args = process.argv.slice(2);
const codigo = args.find((a) => !a.startsWith("--"));
const RASCUNHO = args.includes("--rascunho");
const MANTER = args.includes("--manter");

const log = (m) => console.log(`[${new Date().toLocaleTimeString("pt-BR")}] ${m}`);
const seg = (s) => `${s.toFixed(1)} s`;

async function tratarVozes(def, p) {
  const faltando = [];
  const vozes = [];
  await mkdir(path.join(p.trabalho, "voz"), { recursive: true });
  for (const b of def.blocos) {
    const arq = acharNarracao(p.narracao, b.id);
    if (!arq) {
      faltando.push(b.id);
      vozes.push(null);
      continue;
    }
    const wav = path.join(p.trabalho, "voz", `${b.id}.wav`);
    await ffmpeg(["-i", arq, "-af", FILTRO_VOZ, "-ar", "48000", "-ac", "2", wav]);
    vozes.push({ wav, dur: await duracao(wav) });
  }
  if (faltando.length && !RASCUNHO) {
    throw new Error(`Falta a narração destes blocos: ${faltando.join(", ")}.\n` +
      `Grave no estúdio (npm run estudio) ou gere sem voz para revisar: npm run gerar -- ${def.codigo} --rascunho`);
  }
  return vozes;
}

/**
 * Roda o vídeo numa página nova. Com `gravar`, grava a tela e salva as capturas.
 * Com `apenas` (índice), os blocos anteriores correm sem pausa e só aquele bloco é gravado (Shorts).
 */
async function executar(def, p, { extras = [], gravar = false, tela = COMPUTADOR, apenas = null, pasta = "quadros" } = {}) {
  const { browser, page } = await abrirNavegador(tela);
  try {
    const inicial = new Cena(page);
    await def.preparar.call(def, inicial);
    let grav = null;
    const comecarGravacao = async () => {
      grav = new Gravacao(page, path.join(p.trabalho, pasta));
      await grav.iniciar();
    };
    if (gravar && apenas === null) await comecarGravacao();
    const marcas = [];
    let x = inicial.x;
    let y = inicial.y;
    for (const [i, b] of def.blocos.entries()) {
      if (apenas !== null && i > apenas) break;
      const vale = apenas === null || i === apenas;
      if (gravar && apenas === i) await comecarGravacao();
      const h = new Cena(page, {
        extra: vale ? extras[i] ?? 0 : 0,
        capturas: gravar && apenas === null ? path.join(p.trabalho, "capturas") : null,
      });
      h.x = x;
      h.y = y;
      const t0 = performance.now() / 1000;
      try {
        await b.passos.call(def, h);
      } catch (e) {
        throw new Error(`O bloco "${b.id}" falhou: ${e.message.split("\n")[0]}\n` +
          "Se a tela mudou, ajuste os passos em gerador/videos/" + def.codigo + ".mjs (e o roteiro).");
      }
      const t1 = performance.now() / 1000;
      marcas.push({ id: b.id, t0, t1, unidades: h.unidades });
      x = h.x;
      y = h.y;
    }
    if (grav) await grav.parar();
    return { marcas, quadros: grav?.quadros ?? [] };
  } finally {
    await browser.close();
  }
}

/** Lista do ffmpeg com os quadros entre t0 e t1 (o quadro na tela em t0 abre o trecho). */
function listaDeQuadros(quadros, t0, t1) {
  let abre = quadros[0];
  for (const q of quadros) if (q.t <= t0) abre = q;
  const itens = [{ arq: abre.arq, t: t0 }, ...quadros.filter((q) => q.t > t0 && q.t < t1)];
  let txt = "ffconcat version 1.0\n";
  itens.forEach((q, i) => {
    const fim = i + 1 < itens.length ? itens[i + 1].t : t1;
    txt += `file '${caminhoLista(q.arq)}'\nduration ${Math.max(fim - q.t, 1 / 30).toFixed(4)}\n`;
  });
  txt += `file '${caminhoLista(itens.at(-1).arq)}'\n`;
  return txt;
}

async function montarBloco(quadros, marca, voz, saida, { largura = 1920, altura = 1080 } = {}) {
  const lista = saida.replace(/\.mp4$/, ".txt");
  await writeFile(lista, listaDeQuadros(quadros, marca.t0, marca.t1));
  const tela = marca.t1 - marca.t0;
  const total = Math.max(tela, voz ? ATRASO_VOZ + voz.dur + FOLGA_VOZ : 0);
  const audio = voz ? ["-i", voz.wav] : ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"];
  const filtroAudio = voz ? `[1:a]adelay=${ATRASO_VOZ * 1000}:all=1,apad[a]` : "[1:a]apad[a]";
  await ffmpeg([
    "-f", "concat", "-safe", "0", "-i", lista, ...audio,
    "-filter_complex",
    `[0:v]fps=30,scale=${largura}:${altura}:force_original_aspect_ratio=decrease,pad=${largura}:${altura}:(ow-iw)/2:(oh-ih)/2:color=white,setsar=1,` +
      `tpad=stop_mode=clone:stop_duration=${(total - tela + 1).toFixed(2)}[v];${filtroAudio}`,
    "-map", "[v]", "-map", "[a]", "-t", total.toFixed(3), ...SAIDA, saida,
  ]);
  return duracao(saida);
}

async function cartaoEmVideo(png, segundos, fade, saida) {
  await ffmpeg([
    "-loop", "1", "-framerate", "30", "-i", png, "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
    "-vf", `${fade},format=yuv420p`, "-t", String(segundos), ...SAIDA, saida,
  ]);
}

const tempoSrt = (s) => {
  const ms = Math.round(s * 1000);
  const p = (n, l = 2) => String(n).padStart(l, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
const tempoCapitulo = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Frases curtas para legenda (até ~84 caracteres, quebrando em vírgula quando der). */
function frases(texto) {
  const out = [];
  for (const f of texto.split(/(?<=[.!?…:])\s+/)) {
    let resto = f.trim();
    while (resto.length > 84) {
      const corte = resto.lastIndexOf(", ", 84);
      const pos = corte > 30 ? corte + 1 : resto.lastIndexOf(" ", 84);
      out.push(resto.slice(0, pos).trim());
      resto = resto.slice(pos).trim();
    }
    if (resto) out.push(resto);
  }
  return out;
}

async function main() {
  const def = await carregar(codigo);
  const p = pastas(codigo);
  await rm(p.trabalho, { recursive: true, force: true });
  await mkdir(p.trabalho, { recursive: true });

  log(`${def.codigo} · ${def.titulo}${RASCUNHO ? " (rascunho)" : ""}`);
  const vozes = await tratarVozes(def, p);
  const alvos = def.blocos.map((b, i) => (vozes[i] ? ATRASO_VOZ + vozes[i].dur + FOLGA_VOZ : b.alvo));

  log("ensaio: medindo o tempo de cada bloco…");
  const ensaio = await executar(def, p);
  const extras = ensaio.marcas.map((m, i) => {
    const base = m.t1 - m.t0;
    return m.unidades > 0 ? Math.min(EXTRA_MAX, Math.max(0, (alvos[i] - base) / m.unidades)) : 0;
  });
  ensaio.marcas.forEach((m, i) => log(`  ${m.id}: tela ${seg(m.t1 - m.t0)} · alvo ${seg(alvos[i])}`));

  log("gravando a tela…");
  const gravado = await executar(def, p, { extras, gravar: true });
  log(`  ${gravado.quadros.length} quadros`);

  log("montando os blocos…");
  await mkdir(path.join(p.trabalho, "trechos"), { recursive: true });
  const trechos = [];
  for (const [i, m] of gravado.marcas.entries()) {
    const arq = path.join(p.trabalho, "trechos", `${String(i + 1).padStart(2, "0")}-${m.id}.mp4`);
    trechos.push({ arq, dur: await montarBloco(gravado.quadros, m, vozes[i], arq) });
  }

  const { browser } = await abrirNavegador();
  try {
    log("abertura, tela final, thumbnail e Shorts…");
    const pngAbertura = path.join(p.trabalho, "abertura.png");
    const pngFinal = path.join(p.trabalho, "encerramento.png");
    await cartoes.abertura(browser, { titulo: def.titulo, serie: def.serie }, pngAbertura);
    await cartoes.encerramento(browser, pngFinal);
    const mp4Abertura = path.join(p.trabalho, "abertura.mp4");
    const mp4Final = path.join(p.trabalho, "encerramento.mp4");
    await cartaoEmVideo(pngAbertura, ABERTURA_S, `fade=t=out:st=${ABERTURA_S - 0.5}:d=0.5:color=white`, mp4Abertura);
    await cartaoEmVideo(pngFinal, ENCERRAMENTO_S, "fade=t=in:st=0:d=0.5:color=white", mp4Final);

    const captura = def.thumbnail?.captura ? path.join(p.trabalho, "capturas", `${def.thumbnail.captura}.png`) : null;
    if (def.thumbnail) await cartoes.thumbnail(browser, { linhas: def.thumbnail.linhas, captura }, path.join(p.base, "thumb.png"));

    for (const s of def.shorts ?? []) {
      const i = def.blocos.findIndex((b) => b.id === s.bloco);
      if (i < 0) throw new Error(`Short ${s.id}: bloco "${s.bloco}" não existe`);
      await mkdir(p.shorts, { recursive: true });
      // O Short é gravado de novo, na tela do celular, para o texto ficar legível na vertical.
      const pasta = `quadros-${s.id}`;
      const cel = await executar(def, p, { extras, gravar: true, tela: CELULAR, apenas: i, pasta });
      const { y, largura, altura } = cartoes.SHORT_VIDEO;
      const trecho = path.join(p.trabalho, "trechos", `short-${s.id}.mp4`);
      await montarBloco(cel.quadros, cel.marcas[i], vozes[i], trecho, { largura, altura });
      const fundo = path.join(p.trabalho, `short-${s.id}.png`);
      await cartoes.fundoShort(browser, s, fundo);
      const saida = path.join(p.shorts, `${s.id}${RASCUNHO ? "-rascunho" : ""}.mp4`);
      await ffmpeg([
        "-loop", "1", "-framerate", "30", "-i", fundo, "-i", trecho,
        "-filter_complex", `[0:v][1:v]overlay=0:${y}:shortest=1,format=yuv420p[o]`,
        "-map", "[o]", "-map", "1:a", ...SAIDA, saida,
      ]);
      const d = await duracao(saida);
      log(`  Short ${s.id}: ${seg(d)}${d > 60 ? " (passa de 60 s: encurte o bloco)" : ""}`);
    }
  } finally {
    await browser.close();
  }

  log("juntando o vídeo…");
  const partes = [path.join(p.trabalho, "abertura.mp4"), ...trechos.map((t) => t.arq), path.join(p.trabalho, "encerramento.mp4")];
  const lista = path.join(p.trabalho, "partes.txt");
  await writeFile(lista, partes.map((a) => `file '${caminhoLista(a)}'`).join("\n") + "\n");
  const nome = RASCUNHO ? "rascunho" : "final";
  const video = path.join(p.base, `${nome}.mp4`);
  await ffmpeg(["-f", "concat", "-safe", "0", "-i", lista, "-c", "copy", "-movflags", "+faststart", video]);

  // Legenda e capítulos, na linha do tempo do vídeo final.
  let t = ABERTURA_S;
  let srt = "";
  let n = 1;
  const capitulos = [];
  def.blocos.forEach((b, i) => {
    capitulos.push(`${tempoCapitulo(i === 0 ? 0 : t)} ${b.capitulo}`);
    const falado = vozes[i]?.dur ?? Math.max(1, b.alvo - ATRASO_VOZ - FOLGA_VOZ);
    const partes = frases(b.fala);
    const total = partes.reduce((s, f) => s + f.length, 0);
    let c = t + ATRASO_VOZ;
    for (const f of partes) {
      const d = (falado * f.length) / total;
      srt += `${n++}\n${tempoSrt(c)} --> ${tempoSrt(c + d - 0.05)}\n${f}\n\n`;
      c += d;
    }
    t += trechos[i].dur;
  });
  await writeFile(path.join(p.base, `${nome}.srt`), srt);
  await writeFile(path.join(p.base, "capitulos.txt"), capitulos.join("\n") + "\n");

  if (!MANTER) await rm(p.trabalho, { recursive: true, force: true });
  const dur = await duracao(video);
  log(`pronto: ${path.relative(process.cwd(), video)} (${tempoCapitulo(dur)})`);
  log(`        legenda ${nome}.srt, capitulos.txt, thumb.png${def.shorts?.length ? " e shorts/" : ""}`);
}

main().catch((e) => {
  console.error(`\nErro: ${e.message}`);
  process.exit(1);
});
