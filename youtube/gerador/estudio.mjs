// Estúdio de narração: npm run estudio [-- T03]
// Abre uma página local (só neste computador) com o texto de cada bloco em letra grande. O André grava pelo
// microfone, ouve, regrava o que quiser; cada bloco vira videos/<código>/narracao/<bloco>.webm.
import http from "node:http";
import { createReadStream } from "node:fs";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { exec } from "node:child_process";
import { carregar, pastas, acharNarracao, EXTENSOES_VOZ, RAIZ_GERADOR } from "./lib/projeto.mjs";
import { duracao } from "./lib/ffmpeg.mjs";

const PORTA = Number(process.env.PORTA ?? 4321);
const inicial = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "";

async function listarVideos() {
  return (await readdir(path.join(RAIZ_GERADOR, "videos"))).filter((f) => /^[A-Z]\d{2}\.mjs$/.test(f)).map((f) => f.slice(0, 3)).sort();
}

async function infoVideo(codigo) {
  const def = await carregar(codigo);
  const p = pastas(codigo);
  const blocos = [];
  for (const b of def.blocos) {
    const arq = acharNarracao(p.narracao, b.id);
    blocos.push({ id: b.id, capitulo: b.capitulo, fala: b.fala, alvo: b.alvo, gravado: !!arq, dur: arq ? await duracao(arq).catch(() => null) : null });
  }
  return { codigo: def.codigo, titulo: def.titulo, blocos };
}

function ler(req, limite = 60 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const partes = [];
    let total = 0;
    req.on("data", (d) => {
      total += d.length;
      if (total > limite) reject(new Error("áudio grande demais"));
      else partes.push(d);
    });
    req.on("end", () => resolve(Buffer.concat(partes)));
    req.on("error", reject);
  });
}

const json = (res, status, obj) => {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
};

const servidor = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const [, api, recurso, codigo, bloco] = url.pathname.split("/");
    if (url.pathname === "/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(PAGINA);
    }
    if (api !== "api") return json(res, 404, { erro: "não encontrado" });
    if (recurso === "videos") return json(res, 200, { videos: await listarVideos(), inicial });
    if (recurso === "video") return json(res, 200, await infoVideo(codigo));
    if (recurso === "narracao") {
      const def = await carregar(codigo);
      if (!def.blocos.some((b) => b.id === bloco)) return json(res, 404, { erro: "bloco não existe" });
      const p = pastas(codigo);
      if (req.method === "PUT") {
        const audio = await ler(req);
        if (audio.length < 1000) return json(res, 400, { erro: "gravação vazia" });
        await mkdir(p.narracao, { recursive: true });
        for (const ext of EXTENSOES_VOZ) await rm(path.join(p.narracao, bloco + ext), { force: true });
        const arq = path.join(p.narracao, `${bloco}.webm`);
        await writeFile(arq, audio);
        return json(res, 200, { ok: true, dur: await duracao(arq).catch(() => null) });
      }
      const arq = acharNarracao(p.narracao, bloco);
      if (!arq) return json(res, 404, { erro: "sem gravação" });
      res.writeHead(200, { "content-type": "audio/webm", "content-length": (await stat(arq)).size, "cache-control": "no-store" });
      return createReadStream(arq).pipe(res);
    }
    json(res, 404, { erro: "não encontrado" });
  } catch (e) {
    json(res, 500, { erro: e.message });
  }
});

servidor.listen(PORTA, "127.0.0.1", () => {
  const endereco = `http://localhost:${PORTA}/`;
  console.log(`Estúdio de narração aberto em ${endereco}  (Ctrl+C para fechar)`);
  if (!process.argv.includes("--sem-abrir")) exec(`start "" "${endereco}"`);
});

const PAGINA = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Estúdio de narração · AMT Dojo Manager</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  :root{--v:#C1121F;--p:#111;--c:#f4f4f4}
  *{box-sizing:border-box} body{margin:0;font-family:'Segoe UI',Arial,sans-serif;color:var(--p);background:#fff}
  header{display:flex;gap:16px;align-items:center;padding:14px 24px;border-bottom:1px solid #e6e6e6;position:sticky;top:0;background:#fff;z-index:2}
  header h1{font-size:18px;margin:0 auto 0 0} select,button{font:inherit}
  select{padding:8px 10px;border-radius:10px;border:1px solid #ccc;background:#fff;max-width:280px}
  #nivel{width:140px;height:10px;border-radius:99px;background:#eee;overflow:hidden} #nivel i{display:block;height:100%;width:0;background:#2a9d4b;transition:width .08s}
  main{display:grid;grid-template-columns:300px 1fr;min-height:calc(100vh - 62px)}
  nav{border-right:1px solid #e6e6e6;padding:12px;overflow:auto}
  nav button{display:flex;width:100%;text-align:left;gap:10px;align-items:center;padding:10px 12px;margin-bottom:6px;border-radius:12px;border:1px solid transparent;background:none;cursor:pointer}
  nav button.ativo{border-color:var(--v);background:#fff5f5} nav .st{width:22px;text-align:center}
  nav small{display:block;color:#777}
  section{padding:32px 48px;max-width:1100px}
  #cap{color:var(--v);font-weight:700;text-transform:uppercase;letter-spacing:.06em;font-size:14px}
  #fala{font-size:38px;line-height:1.45;margin:14px 0 28px;font-weight:500}
  .barra{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
  .b{padding:14px 22px;border-radius:999px;border:0;cursor:pointer;font-weight:700;font-size:17px}
  .grav{background:var(--v);color:#fff} .grav.on{background:var(--p)} .sec{background:var(--c)}
  #msg{margin-left:8px;color:#555} #dica{margin-top:34px;color:#666;font-size:15px;line-height:1.5;border-top:1px solid #eee;padding-top:16px}
  kbd{border:1px solid #ccc;border-bottom-width:2px;border-radius:6px;padding:1px 6px;font-size:13px}
</style></head><body>
<header><h1>Estúdio de narração</h1>
  <select id="video" title="Vídeo"></select><select id="mic" title="Microfone"></select><div id="nivel" title="Volume do microfone"><i></i></div></header>
<main><nav id="lista"></nav>
<section>
  <div id="cap"></div><div id="fala">Escolha um vídeo.</div>
  <div class="barra">
    <button class="b grav" id="bGrav">● Gravar</button>
    <button class="b sec" id="bOuvir" disabled>▶ Ouvir</button>
    <button class="b sec" id="bProx">Próximo bloco →</button>
    <span id="msg"></span>
  </div>
  <div id="dica"><b>Como gravar:</b> leia como quem conversa com um aluno, sem pressa. Pode pausar entre as frases: o vídeo se ajusta ao
  tempo da sua fala, e os silêncios do começo e do fim são cortados. Errou? Grave o bloco de novo, só ele.
  Use fone de ouvido e um lugar sem eco (quarto com cortina, roupa no armário ajuda).
  <br><kbd>Espaço</kbd> grava e para · <kbd>Enter</kbd> ouve · <kbd>→</kbd> próximo bloco.
  <br>Quando todos os blocos estiverem ✅, rode <code>npm run gerar -- <span id="cod">T03</span></code> no terminal.</div>
</section></main>
<script>
const $ = (s) => document.querySelector(s);
let info = null, atual = 0, gravador = null, pedacos = [], fluxo = null, audio = new Audio(), contexto = null;
const fmt = (s) => s == null ? "" : (s >= 60 ? Math.floor(s/60) + "min" + String(Math.round(s%60)).padStart(2,"0") : Math.round(s) + " s");

async function iniciar() {
  const { videos, inicial } = await (await fetch("/api/videos")).json();
  $("#video").innerHTML = videos.map((v) => '<option>' + v + '</option>').join("");
  if (inicial && videos.includes(inicial)) $("#video").value = inicial;
  $("#video").onchange = () => carregar($("#video").value);
  await carregar($("#video").value);
  await prepararMic();
}

async function carregar(codigo) {
  info = await (await fetch("/api/video/" + codigo)).json();
  $("#cod").textContent = info.codigo;
  atual = Math.max(0, info.blocos.findIndex((b) => !b.gravado));
  desenhar();
}

function desenhar() {
  $("#lista").innerHTML = info.blocos.map((b, i) =>
    '<button class="' + (i === atual ? "ativo" : "") + '" data-i="' + i + '"><span class="st">' + (b.gravado ? "✅" : "○") + '</span><span>' +
    (i + 1) + '. ' + b.capitulo + '<small>' + (b.gravado ? "gravado · " + fmt(b.dur) : "cerca de " + fmt(b.alvo)) + '</small></span></button>').join("");
  $("#lista").querySelectorAll("button").forEach((el) => (el.onclick = () => { atual = +el.dataset.i; desenhar(); }));
  const b = info.blocos[atual];
  $("#cap").textContent = (atual + 1) + " de " + info.blocos.length + " · " + b.capitulo;
  $("#fala").textContent = b.fala;
  $("#bOuvir").disabled = !b.gravado;
  $("#msg").textContent = b.gravado ? "Gravado (" + fmt(b.dur) + "). Pode ouvir ou gravar de novo." : "";
}

async function prepararMic(id) {
  if (fluxo) fluxo.getTracks().forEach((t) => t.stop());
  fluxo = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: id ? { exact: id } : undefined,
    echoCancellation: false, noiseSuppression: true, autoGainControl: false, channelCount: 1, sampleRate: 48000 } });
  const mics = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput");
  const usado = fluxo.getAudioTracks()[0].getSettings().deviceId;
  $("#mic").innerHTML = mics.map((m) => '<option value="' + m.deviceId + '"' + (m.deviceId === usado ? " selected" : "") + '>' + (m.label || "Microfone") + '</option>').join("");
  $("#mic").onchange = () => prepararMic($("#mic").value);
  contexto ??= new AudioContext();
  const an = contexto.createAnalyser(); an.fftSize = 512;
  contexto.createMediaStreamSource(fluxo).connect(an);
  const dados = new Uint8Array(an.fftSize);
  (function medir() { an.getByteTimeDomainData(dados); let pico = 0; for (const v of dados) pico = Math.max(pico, Math.abs(v - 128));
    $("#nivel i").style.width = Math.min(100, pico / 1.1) + "%"; $("#nivel i").style.background = pico > 115 ? "#C1121F" : "#2a9d4b"; requestAnimationFrame(medir); })();
}

async function alternar() {
  if (gravador?.state === "recording") return gravador.stop();
  audio.pause();
  $("#bGrav").disabled = true;
  for (const n of [3, 2, 1]) { $("#msg").textContent = "Gravando em " + n + "…"; await new Promise((r) => setTimeout(r, 700)); }
  pedacos = [];
  gravador = new MediaRecorder(fluxo, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 128000 });
  gravador.ondataavailable = (e) => e.data.size && pedacos.push(e.data);
  gravador.onstop = salvar;
  gravador.start();
  const inicio = Date.now();
  const relogio = setInterval(() => gravador?.state === "recording" ? ($("#msg").textContent = "● Gravando " + fmt((Date.now() - inicio) / 1000) + " · Espaço para parar") : clearInterval(relogio), 250);
  $("#bGrav").disabled = false; $("#bGrav").textContent = "■ Parar"; $("#bGrav").classList.add("on");
}

async function salvar() {
  $("#bGrav").textContent = "● Gravar"; $("#bGrav").classList.remove("on");
  $("#msg").textContent = "Salvando…";
  const b = info.blocos[atual];
  const r = await fetch("/api/narracao/" + info.codigo + "/" + b.id, { method: "PUT", body: new Blob(pedacos, { type: "audio/webm" }) });
  const j = await r.json();
  if (!r.ok) { $("#msg").textContent = "Não salvou: " + j.erro; return; }
  b.gravado = true; b.dur = j.dur; desenhar();
}

function ouvir() {
  const b = info.blocos[atual];
  if (!b.gravado) return;
  audio.src = "/api/narracao/" + info.codigo + "/" + b.id + "?t=" + Date.now();
  audio.play();
}

function proximo() { if (atual < info.blocos.length - 1) { atual++; desenhar(); } }

$("#bGrav").onclick = alternar; $("#bOuvir").onclick = ouvir; $("#bProx").onclick = proximo;
addEventListener("keydown", (e) => {
  if (e.target.tagName === "SELECT") return;
  if (e.code === "Space") { e.preventDefault(); alternar(); }
  else if (e.code === "Enter") { e.preventDefault(); ouvir(); }
  else if (e.code === "ArrowRight" && gravador?.state !== "recording") proximo();
});
iniciar().catch((e) => ($("#fala").textContent = "Erro: " + e.message + " (permita o microfone e recarregue a página)"));
</script></body></html>`;
