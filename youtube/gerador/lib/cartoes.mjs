// Artes geradas em HTML e fotografadas pelo Chromium: abertura, encerramento, fundo do Short e thumbnail.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const LOGO = path.resolve(AQUI, "../../../public/brand/dojo-manager-logo.webp");
const VERMELHO = "#C1121F";
const PRETO = "#111111";
const FONTE = "'Segoe UI', Arial, sans-serif";

async function dataUri(arquivo, tipo) {
  return `data:${tipo};base64,${(await readFile(arquivo)).toString("base64")}`;
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function doc(largura, altura, corpo) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{width:${largura}px;height:${altura}px;overflow:hidden;font-family:${FONTE};color:${PRETO};background:#fff}
  </style></head><body>${corpo}</body></html>`;
}

async function fotografar(browser, largura, altura, html, saida) {
  const page = await browser.newPage({ viewport: { width: largura, height: altura }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: "load" });
  await page.screenshot({ path: saida });
  await page.close();
}

const faixa = `<div style="position:absolute;left:0;right:0;bottom:0;height:14px;background:${VERMELHO}"></div>`;

export async function abertura(browser, { titulo, serie }, saida) {
  const logo = await dataUri(LOGO, "image/webp");
  await fotografar(browser, 1920, 1080, doc(1920, 1080, `
    <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:56px;padding:0 160px;text-align:center">
      <img src="${logo}" style="width:560px">
      <div style="display:inline-block;background:${VERMELHO};color:#fff;font-weight:700;font-size:30px;letter-spacing:.08em;text-transform:uppercase;padding:12px 28px;border-radius:999px">${esc(serie)}</div>
      <h1 style="font-size:84px;line-height:1.08;font-weight:800;letter-spacing:-.02em">${esc(titulo)}</h1>
    </div>${faixa}`), saida);
}

/** Tela final de 12 s: texto à esquerda; à direita fica o espaço dos elementos finais do YouTube. */
export async function encerramento(browser, saida) {
  const logo = await dataUri(LOGO, "image/webp");
  await fotografar(browser, 1920, 1080, doc(1920, 1080, `
    <div style="position:absolute;left:140px;top:170px;width:820px">
      <img src="${logo}" style="width:380px">
      <h1 style="margin-top:70px;font-size:92px;line-height:1.02;font-weight:800;letter-spacing:-.02em">Teste grátis por <span style="color:${VERMELHO}">14 dias</span></h1>
      <p style="margin-top:34px;font-size:40px;color:#444">Acesso total, sem cartão de crédito.</p>
      <p style="margin-top:60px;font-size:44px;font-weight:700;color:${VERMELHO}">amtdojomanager.com.br</p>
    </div>
    ${faixa}`), saida);
}

/** Fundo vertical do Short: título em cima, a tela do celular (1080×1440) no meio, chamada embaixo. */
export const SHORT_VIDEO = { y: 300, largura: 1080, altura: 1440 };
export async function fundoShort(browser, { titulo, rodape }, saida) {
  const logo = await dataUri(LOGO, "image/webp");
  await fotografar(browser, 1080, 1920, doc(1080, 1920, `
    <div style="position:absolute;left:60px;right:60px;top:40px;height:240px;display:flex;align-items:center">
      <h1 style="font-size:76px;line-height:1.04;font-weight:800;letter-spacing:-.02em">${esc(titulo)}</h1>
    </div>
    <div style="position:absolute;left:0;right:0;top:${SHORT_VIDEO.y}px;height:${SHORT_VIDEO.altura}px;background:#f2f2f2"></div>
    <div style="position:absolute;left:60px;right:300px;top:${SHORT_VIDEO.y + SHORT_VIDEO.altura}px;bottom:18px;display:flex;align-items:center">
      <p style="font-size:40px;line-height:1.15;font-weight:700;color:${VERMELHO}">${esc(rodape)}</p>
    </div>
    <img src="${logo}" style="position:absolute;right:50px;bottom:62px;width:230px">
    <div style="position:absolute;left:0;right:0;bottom:0;height:18px;background:${VERMELHO}"></div>`), saida);
}

/** Thumbnail 1280×720: texto grande à esquerda e um recorte da tela à direita. */
export async function thumbnail(browser, { linhas, captura }, saida) {
  const logo = await dataUri(LOGO, "image/webp");
  const img = captura ? await dataUri(captura, "image/png") : null;
  const [l1, ...resto] = linhas;
  await fotografar(browser, 1280, 720, doc(1280, 720, `
    <div style="position:absolute;inset:0;background:linear-gradient(115deg,#fff 0 52%,${VERMELHO} 52% 100%)"></div>
    <div style="position:absolute;left:56px;top:70px;width:640px">
      <h1 style="font-size:118px;line-height:.95;font-weight:900;letter-spacing:-.03em;text-transform:uppercase">${esc(l1)}${resto.map((l) => `<br><span style="color:${VERMELHO}">${esc(l)}</span>`).join("")}</h1>
    </div>
    <img src="${logo}" style="position:absolute;left:56px;bottom:46px;width:330px">
    ${img ? `<img src="${img}" style="position:absolute;right:40px;top:50%;width:560px;transform:translateY(-50%) rotate(-3deg);border-radius:18px;border:6px solid #fff;box-shadow:0 24px 60px rgba(0,0,0,.35)">` : ""}`), saida);
}
