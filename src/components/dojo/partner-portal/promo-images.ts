import { qrToCanvas } from "@/lib/qrcode-lazy";
import { DOJO_LOGO_DARK_SRC } from "@/components/dojo/DojoLogo";

// Imagens de divulgação do parceiro, desenhadas no navegador (canvas) com o QR e o código dele: nada sai do aparelho.
// Story 1080x1920 e post 1080x1350, fundo escuro com o vermelho da marca. Falam só do que existe (teste grátis pelo
// link, implantação gratuita, sem fidelidade), como os textos de partner-portal/shared.ts.

export type PromoFormat = "story" | "post";

export const PROMO_SIZES: Record<PromoFormat, { w: number; h: number; label: string }> = {
  story: { w: 1080, h: 1920, label: "Story (1080 × 1920)" },
  post: { w: 1080, h: 1350, label: "Post (1080 × 1350)" },
};

const RED = "#C1121F";
const FONT = "'Inter', 'Segoe UI', system-ui, -apple-system, Arial, sans-serif";

const FEATURES = [
  "Mensalidades com cobrança no WhatsApp e Pix",
  "Presença por QR Code",
  "Graduações, faixas e certificados",
  "App do aluno com a marca da academia",
];

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Imagem não carregou."));
    img.src = src;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function drawPromo(
  format: PromoFormat,
  input: { code: string; link: string; trialDays: number },
): Promise<HTMLCanvasElement> {
  const { w, h } = PROMO_SIZES[format];
  const story = format === "story";
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Seu navegador não gera imagens.");
  if (typeof document !== "undefined" && document.fonts?.ready) await document.fonts.ready;

  // Fundo
  ctx.fillStyle = "#0e0e10";
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w * 0.95, h * 0.02, 0, w * 0.95, h * 0.02, w * 0.95);
  glow.addColorStop(0, "rgba(193,18,31,0.55)");
  glow.addColorStop(1, "rgba(193,18,31,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  const glow2 = ctx.createRadialGradient(0, h, 0, 0, h, w * 0.8);
  glow2.addColorStop(0, "rgba(193,18,31,0.25)");
  glow2.addColorStop(1, "rgba(193,18,31,0)");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, w, h);

  const pad = 88;
  let y = story ? 150 : 90;

  // Logo
  try {
    const logo = await loadImage(DOJO_LOGO_DARK_SRC);
    const lh = story ? 150 : 100;
    const lw = (logo.width / logo.height) * lh;
    ctx.drawImage(logo, pad - 8, y, lw, lh);
    y += lh + (story ? 150 : 70);
  } catch {
    ctx.fillStyle = "#fff";
    ctx.font = `800 52px ${FONT}`;
    ctx.fillText("AMT Dojo Manager", pad, y + 60);
    y += story ? 200 : 140;
  }

  // Chamada
  ctx.fillStyle = RED;
  ctx.font = `800 ${story ? 34 : 30}px ${FONT}`;
  ctx.fillText("PARA DONOS DE ACADEMIA", pad, y);
  y += story ? 40 : 28;

  ctx.fillStyle = "#ffffff";
  const hs = story ? 96 : 84;
  ctx.font = `900 ${hs}px ${FONT}`;
  for (const line of wrap(ctx, "Sua academia organizada num sistema só.", w - pad * 2)) {
    y += hs * 1.05;
    ctx.fillText(line, pad, y);
  }
  y += story ? 115 : 95;

  // Recursos
  const fs = story ? 37 : 34;
  ctx.font = `600 ${fs}px ${FONT}`;
  for (const f of FEATURES) {
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.arc(pad + 14, y - fs * 0.34, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    const lines = wrap(ctx, f, w - pad * 2 - 46);
    lines.forEach((line, i) => ctx.fillText(line, pad + 46, y + i * fs * 1.2));
    y += (lines.length - 1) * fs * 1.2 + fs * (story ? 1.9 : 1.6);
  }

  // Cartão com o QR
  const cardH = story ? 520 : 400;
  const cardY = h - cardH - (story ? 150 : 80);
  roundRect(ctx, pad, cardY, w - pad * 2, cardH, 44);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  const qrSize = story ? 360 : 290;
  const qr = document.createElement("canvas");
  await qrToCanvas(qr, input.link, {
    width: qrSize,
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#111111", light: "#ffffff" },
  });
  const qrX = w - pad - 60 - qrSize;
  const qrY = cardY + (cardH - qrSize) / 2;
  ctx.drawImage(qr, qrX, qrY, qrSize, qrSize);

  const tx = pad + 56;
  const tw = qrX - tx - 30;
  let ty = cardY + (story ? 120 : 95);
  ctx.fillStyle = "#111111";
  const big = story ? 62 : 52;
  ctx.font = `900 ${big}px ${FONT}`;
  for (const line of wrap(ctx, `Teste ${input.trialDays} dias grátis`, tw)) {
    ctx.fillText(line, tx, ty);
    ty += big * 1.08;
  }
  ty += story ? 18 : 6;
  ctx.font = `600 ${story ? 32 : 28}px ${FONT}`;
  ctx.fillStyle = "rgba(17,17,17,0.65)";
  for (const line of wrap(ctx, "Implantação gratuita e sem fidelidade", tw)) {
    ctx.fillText(line, tx, ty);
    ty += (story ? 32 : 28) * 1.3;
  }
  ty += story ? 34 : 18;
  ctx.fillStyle = RED;
  ctx.font = `800 ${story ? 30 : 26}px ${FONT}`;
  ctx.fillText("Aponte a câmera para o QR", tx, ty);
  ty += story ? 46 : 38;
  ctx.fillStyle = "rgba(17,17,17,0.55)";
  ctx.font = `600 ${story ? 26 : 23}px ${FONT}`;
  ctx.fillText(`Código ${input.code}`, tx, ty);

  // Rodapé
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `600 ${story ? 30 : 26}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("amtdojomanager.com.br", w / 2, h - (story ? 80 : 34));
  ctx.textAlign = "left";

  return canvas;
}

export function downloadCanvas(canvas: HTMLCanvasElement, fileName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error("Não foi possível gerar a imagem."));
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      resolve();
    }, "image/png");
  });
}
