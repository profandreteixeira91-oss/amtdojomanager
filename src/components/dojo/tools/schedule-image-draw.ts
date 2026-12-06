import {
  ROW_METRICS,
  fitSchedule,
  formatRange,
  rowHeight,
  type ImageFormat,
} from "@/lib/dojo/schedule-image-calculator";

// Desenho da arte do Gerador de Grade de Horários (ferramenta pública) num canvas 2D. Só desenha: o encaixe
// (colunas e escala) vem de fitSchedule, em schedule-image-calculator.ts.

export type ScheduleLogo = {
  image: CanvasImageSource & { width: number; height: number };
  name: string;
};

export type DrawOptions = {
  format: ImageFormat;
  fit: ReturnType<typeof fitSchedule>;
  academy: string;
  subtitle: string;
  contact: string;
  accent: string;
  dark: boolean;
  logo: ScheduleLogo | null;
};

const FONT = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";
const font = (weight: number, size: number) => `${weight} ${Math.round(size)}px ${FONT}`;

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Maior fonte (até `size`, no mínimo `min`) em que o texto cabe na largura. */
function fittedSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  size: number,
  min: number,
  maxWidth: number,
) {
  let current = size;
  ctx.font = font(weight, current);
  while (current > min && ctx.measureText(text).width > maxWidth) {
    current -= 2;
    ctx.font = font(weight, current);
  }
  return current;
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

export function drawSchedule(ctx: CanvasRenderingContext2D, o: DrawOptions) {
  const { format, fit } = o;
  const W = format.width;
  const H = format.height;
  const P = format.padding;
  const fg = o.dark ? "#FFFFFF" : "#111111";
  const muted = o.dark ? "rgba(255,255,255,0.62)" : "rgba(17,17,17,0.58)";
  const faint = o.dark ? "rgba(255,255,255,0.12)" : "rgba(17,17,17,0.10)";

  // Fundo, faixas de destaque e um brilho suave da cor escolhida no canto.
  ctx.fillStyle = o.dark ? "#0F0F10" : "#FFFFFF";
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W, 0, 0, W, 0, W * 0.9);
  glow.addColorStop(0, `${o.accent}${o.dark ? "55" : "22"}`);
  glow.addColorStop(1, `${o.accent}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = o.accent;
  ctx.fillRect(0, 0, W, 14);
  ctx.fillRect(0, H - 14, W, 14);

  // Cabeçalho: logo, título da arte e nome da academia.
  const headerTop = P + 10;
  let textX = P;
  if (o.logo) {
    const size = format.id === "story" ? 150 : 124;
    const { image } = o.logo;
    const side = Math.min(image.width, image.height);
    ctx.save();
    ctx.beginPath();
    ctx.arc(P + size / 2, headerTop + size / 2, size / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.clip();
    ctx.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      P,
      headerTop,
      size,
      size,
    );
    ctx.restore();
    textX = P + size + 36;
  }
  const textWidth = W - P - textX;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = o.accent;
  ctx.font = font(800, 30);
  ctx.fillText(
    ellipsize(ctx, o.subtitle.trim().toUpperCase() || "GRADE DE HORÁRIOS", textWidth),
    textX,
    headerTop + 42,
  );
  const name = o.academy.trim() || "Sua Academia";
  const labelBaseline = headerTop + 42;
  const nameBase = format.id === "story" ? 76 : 66;
  ctx.fillStyle = fg;
  const singleSize = fittedSize(ctx, name, 800, nameBase, 44, textWidth);
  if (ctx.measureText(name).width <= textWidth) {
    ctx.fillText(name, textX, labelBaseline + singleSize + 14);
  } else {
    // Nome comprido: duas linhas, quebrando no espaço mais perto do meio, no tamanho que couber no cabeçalho.
    const maxBaseline = format.headerHeight - 60;
    const words = name.split(/\s+/);
    let best = 1;
    for (let i = 1; i < words.length; i += 1) {
      const diff = (cut: number) =>
        Math.abs(words.slice(0, cut).join(" ").length - words.slice(cut).join(" ").length);
      if (diff(i) < diff(best)) best = i;
    }
    const [first, second] =
      words.length > 1 ? [words.slice(0, best).join(" "), words.slice(best).join(" ")] : [name, ""];
    const limit = Math.min(nameBase * 0.85, (maxBaseline - labelBaseline - 14) / 2.08);
    const size = Math.min(
      fittedSize(ctx, first, 800, limit, 34, textWidth),
      second ? fittedSize(ctx, second, 800, limit, 34, textWidth) : limit,
    );
    ctx.font = font(800, size);
    ctx.fillText(ellipsize(ctx, first, textWidth), textX, labelBaseline + size + 14);
    if (second)
      ctx.fillText(ellipsize(ctx, second, textWidth), textX, labelBaseline + 14 + size * 2.08);
  }

  ctx.fillStyle = faint;
  ctx.fillRect(P, format.headerHeight - 36, W - 2 * P, 2);

  // Grade: colunas de dias.
  const top = format.headerHeight;
  const s = fit.scale;
  const gap = 44;
  const colWidth = (W - 2 * P - gap * (fit.count - 1)) / fit.count;

  if (fit.columns.flat().length === 0) {
    ctx.fillStyle = muted;
    ctx.font = font(600, 36);
    ctx.textAlign = "center";
    ctx.fillText("Adicione as aulas da semana", W / 2, top + fit.available / 2);
    ctx.textAlign = "left";
  }

  fit.columns.forEach((column, columnIndex) => {
    const x = P + columnIndex * (colWidth + gap);
    let y = top;
    column.forEach((group, groupIndex) => {
      // Etiqueta do dia.
      ctx.font = font(800, 26 * s);
      const label = group.label.toUpperCase();
      const pillHeight = 46 * s;
      const pillWidth = ctx.measureText(label).width + 40 * s;
      ctx.fillStyle = o.accent;
      roundRect(ctx, x, y, pillWidth, pillHeight, pillHeight / 2);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(label, x + 20 * s, y + pillHeight / 2 + 9.5 * s);
      y += ROW_METRICS.dayHeader * s;

      group.items.forEach((item) => {
        const height = rowHeight(item, fit.stacked) * s;
        const range = formatRange(item.start, item.end);
        if (fit.stacked) {
          ctx.fillStyle = o.accent;
          ctx.font = font(800, 25 * s);
          ctx.fillText(range, x, y + 26 * s);
          ctx.fillStyle = fg;
          ctx.font = font(700, 31 * s);
          ctx.fillText(ellipsize(ctx, item.title, colWidth), x, y + 64 * s);
          if (item.teacher) {
            ctx.fillStyle = muted;
            ctx.font = font(500, 23 * s);
            ctx.fillText(ellipsize(ctx, item.teacher, colWidth), x, y + 96 * s);
          }
        } else {
          const timeWidth = 270 * s;
          ctx.fillStyle = o.accent;
          ctx.font = font(800, 30 * s);
          ctx.fillText(ellipsize(ctx, range, timeWidth - 16 * s), x, y + 38 * s);
          ctx.fillStyle = fg;
          ctx.font = font(700, 33 * s);
          ctx.fillText(ellipsize(ctx, item.title, colWidth - timeWidth), x + timeWidth, y + 38 * s);
          if (item.teacher) {
            ctx.fillStyle = muted;
            ctx.font = font(500, 24 * s);
            ctx.fillText(
              ellipsize(ctx, item.teacher, colWidth - timeWidth),
              x + timeWidth,
              y + 70 * s,
            );
          }
        }
        y += height;
      });
      if (groupIndex < column.length - 1) y += ROW_METRICS.dayGap * s;
    });
  });

  // Rodapé: contato e a marca do Dojo Manager.
  const footerTop = H - format.footerHeight;
  ctx.fillStyle = faint;
  ctx.fillRect(P, footerTop, W - 2 * P, 2);
  if (o.contact.trim()) {
    ctx.fillStyle = fg;
    ctx.font = font(700, 30);
    ctx.fillText(ellipsize(ctx, o.contact.trim(), W - 2 * P), P, footerTop + 50);
  }
  ctx.fillStyle = muted;
  ctx.font = font(500, 22);
  ctx.fillText(
    "Grade feita grátis em amtdojomanager.com.br",
    P,
    footerTop + format.footerHeight - 26,
  );
}
