// Robô de navegador: abre a página, desenha cursor e destaques, executa os passos com ritmo ajustável e grava a
// tela em JPEG pelo screencast do Chromium (melhor que o vídeo nativo do Playwright para texto pequeno).
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

// 1536×864 com escala 1,25 = quadros de 1920×1080 com o texto em 125% (legível no celular).
export const VIEWPORT = { width: 1536, height: 864 };
export const ESCALA = 1.25;
/** Pausa mínima por unidade (s). O que a narração pedir a mais é somado a cada unidade. */
export const PAUSA_MIN = 0.35;

// Roda dentro da página: cursor visível, clique, destaque com holofote e bloqueio do contador de visitas do funil.
const SOBREPOSICAO = `(() => {
  try { navigator.sendBeacon = () => true; } catch {}
  const Z = 2147483647;
  let caixa = null, cursor = null;
  function garantir() {
    if (!document.body) return false;
    if (!caixa || !caixa.isConnected) {
      caixa = document.createElement("div");
      caixa.id = "__yt";
      caixa.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:" + Z;
      cursor = document.createElement("div");
      cursor.style.cssText = "position:fixed;left:-100px;top:-100px;width:30px;height:30px;transform:translate(-3px,-2px);z-index:" + Z;
      cursor.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 11-6.5 1.2L16.6 22l-3 1.3-3.6-7.6L4 20z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
      caixa.appendChild(cursor);
      document.body.appendChild(caixa);
    }
    return true;
  }
  let ux = -100, uy = -100;
  addEventListener("mousemove", (e) => { ux = e.clientX; uy = e.clientY; if (garantir()) { cursor.style.left = ux + "px"; cursor.style.top = uy + "px"; } }, true);
  addEventListener("mousedown", (e) => {
    if (!garantir()) return;
    const o = document.createElement("div");
    o.style.cssText = "position:fixed;left:" + (e.clientX - 22) + "px;top:" + (e.clientY - 22) + "px;width:44px;height:44px;border-radius:50%;border:3px solid #C1121F;opacity:.9;transform:scale(.3);transition:transform .45s ease-out,opacity .45s ease-out";
    caixa.insertBefore(o, cursor);
    requestAnimationFrame(() => { o.style.transform = "scale(1.4)"; o.style.opacity = "0"; });
    setTimeout(() => o.remove(), 600);
  }, true);
  window.__yt = {
    destacar(el, rotulo) {
      if (!garantir()) return;
      const r = el.getBoundingClientRect();
      const m = 8;
      const d = document.createElement("div");
      d.className = "__yt-dest";
      d.style.cssText = "position:fixed;left:" + (r.left - m) + "px;top:" + (r.top - m) + "px;width:" + (r.width + 2 * m) + "px;height:" + (r.height + 2 * m) + "px;border:4px solid #C1121F;border-radius:14px;box-shadow:0 0 0 9999px rgba(17,17,17,.38);opacity:0;transition:opacity .35s ease";
      if (rotulo) {
        const t = document.createElement("div");
        t.textContent = rotulo;
        const cima = r.top > 60;
        t.style.cssText = "position:absolute;left:-4px;" + (cima ? "top:-44px" : "bottom:-44px") + ";background:#C1121F;color:#fff;font:600 17px/1 'Segoe UI',Arial,sans-serif;padding:9px 14px;border-radius:999px;white-space:nowrap";
        d.appendChild(t);
      }
      caixa.insertBefore(d, cursor);
      requestAnimationFrame(() => (d.style.opacity = "1"));
    },
    limpar() {
      document.querySelectorAll(".__yt-dest").forEach((d) => { d.style.opacity = "0"; setTimeout(() => d.remove(), 350); });
    },
  };
})();`;

/** Abre o Chromium sem janela, com a sobreposição e sem contar visitas no funil. */
/** Tela do celular para os Shorts: 540×720 com escala 2 = quadros de 1080×1440. */
export const CELULAR = { viewport: { width: 540, height: 720 }, escala: 2, celular: true };
export const COMPUTADOR = { viewport: VIEWPORT, escala: ESCALA, celular: false };

export async function abrirNavegador(tela = COMPUTADOR) {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: tela.viewport, deviceScaleFactor: tela.escala, isMobile: tela.celular, hasTouch: tela.celular,
    locale: "pt-BR", timezoneId: "America/Sao_Paulo", colorScheme: "light",
  });
  await context.addInitScript(SOBREPOSICAO);
  await context.route(/\/api\/public\/dojo\/visita/, (r) => r.fulfill({ status: 204, body: "" }));
  const page = await context.newPage();
  page.__escala = tela.escala;
  return { browser, context, page };
}

/** Grava os quadros que o Chromium manda quando a tela muda, com a hora de chegada. */
export class Gravacao {
  constructor(page, pasta) {
    this.page = page;
    const v = page.viewportSize();
    this.tamanho = { maxWidth: Math.round(v.width * (page.__escala ?? ESCALA)), maxHeight: Math.round(v.height * (page.__escala ?? ESCALA)) };
    this.pasta = pasta;
    this.quadros = [];
    this.escritas = [];
  }
  agora() { return performance.now() / 1000; }
  async iniciar() {
    await mkdir(this.pasta, { recursive: true });
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on("Page.screencastFrame", ({ data, sessionId }) => {
      const t = this.agora();
      const arq = path.join(this.pasta, `${String(this.quadros.length).padStart(6, "0")}.jpg`);
      this.quadros.push({ t, arq });
      this.escritas.push(writeFile(arq, Buffer.from(data, "base64")));
      this.cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    });
    await this.cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, ...this.tamanho, everyNthFrame: 1 });
    // força um quadro inicial mesmo com a tela parada
    const v = this.page.viewportSize();
    await this.page.mouse.move(v.width / 2, v.height / 2 + 1);
    await this.page.waitForTimeout(300);
  }
  async parar() {
    await this.cdp.send("Page.stopScreencast").catch(() => {});
    await Promise.all(this.escritas);
  }
}

/** O que cada passo do roteiro usa: ritmo, cursor, digitação, destaque e capturas para a thumbnail. */
export class Cena {
  constructor(page, { extra = 0, capturas = null } = {}) {
    this.page = page;
    this.extra = extra;
    this.unidades = 0;
    this.capturas = capturas;
    const v = page.viewportSize();
    this.x = v.width / 2;
    this.y = v.height / 2;
  }
  /** Pausa de n unidades: mínimo fixo + o que a narração do bloco pedir. */
  async pausa(n = 1) {
    this.unidades += n;
    await this.page.waitForTimeout(n * (PAUSA_MIN + this.extra) * 1000);
  }
  campo(rotulo) { return this.page.getByLabel(rotulo, { exact: true }); }
  texto(t) { return this.page.getByText(t, { exact: true }).first(); }
  async ir(url) {
    await this.page.goto(url, { waitUntil: "networkidle" });
    await this.page.waitForTimeout(800);
  }
  async limpar() {
    await this.page.evaluate(() => window.__yt?.limpar());
    await this.page.waitForTimeout(350);
  }
  async rolarAte(loc, bloco = "center") {
    await this.limpar();
    await loc.evaluate((el, b) => el.scrollIntoView({ behavior: "smooth", block: b }), bloco);
    await this.page.waitForTimeout(900);
  }
  async rolarTopo() {
    await this.limpar();
    await this.page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    await this.page.waitForTimeout(1000);
  }
  /** Leva o cursor até o elemento num movimento suave (~0,6 s). */
  async moverPara(loc, { rolar = true, canto = false } = {}) {
    if (rolar) await this.rolarAte(loc);
    const b = await loc.boundingBox();
    if (!b) throw new Error(`elemento sem posição na tela: ${loc}`);
    // canto: aponta para a borda de baixo, à direita, sem cobrir o texto destacado
    const alvoX = canto ? b.x + b.width - Math.min(28, b.width / 4) : b.x + Math.min(b.width / 2, 60);
    const alvoY = canto ? b.y + b.height + 6 : b.y + b.height / 2;
    const passos = 28;
    for (let i = 1; i <= passos; i++) {
      const k = i / passos;
      const s = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; // suaviza início e fim
      await this.page.mouse.move(this.x + (alvoX - this.x) * s, this.y + (alvoY - this.y) * s);
      await this.page.waitForTimeout(18);
    }
    this.x = alvoX;
    this.y = alvoY;
    await this.page.waitForTimeout(150);
  }
  async clicar(loc) {
    await this.moverPara(loc);
    await this.page.mouse.down();
    await this.page.waitForTimeout(90);
    await this.page.mouse.up();
    await this.page.waitForTimeout(250);
  }
  /** Clica no campo e digita como gente (um caractere por vez). */
  async digitar(loc, texto) {
    await this.clicar(loc);
    await loc.pressSequentially(texto, { delay: 115 });
    await this.page.waitForTimeout(300);
    await loc.evaluate((el) => el.blur()); // tira a borda de foco do campo
  }
  /** Está inteiro na tela, com folga para o rótulo do destaque? */
  async visivel(loc, folga = 70) {
    const b = await loc.boundingBox();
    const v = this.page.viewportSize();
    return !!b && b.y >= folga && b.y + b.height <= v.height - folga;
  }
  /** rolar: "auto" (padrão) só rola se o elemento não estiver inteiro na tela; true sempre centraliza. */
  async destacar(loc, rotulo = "", { rolar = "auto" } = {}) {
    if (rolar === true || (rolar === "auto" && !(await this.visivel(loc)))) await this.rolarAte(loc);
    await this.moverPara(loc, { rolar: false, canto: true });
    await loc.evaluate((el, r) => window.__yt?.destacar(el, r), rotulo);
    await this.page.waitForTimeout(400);
  }
  /** Salva uma imagem do elemento (só na gravação) para usar na thumbnail. */
  async capturar(nome, loc) {
    if (!this.capturas) return;
    await mkdir(this.capturas, { recursive: true });
    await this.page.evaluate(() => document.getElementById("__yt")?.style.setProperty("visibility", "hidden"));
    await loc.screenshot({ path: path.join(this.capturas, `${nome}.png`) });
    await this.page.evaluate(() => document.getElementById("__yt")?.style.removeProperty("visibility"));
  }
}
