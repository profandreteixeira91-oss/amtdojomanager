// Cores da academia tiradas do logo, para o site já abrir com a cara dela. Função pura: recebe os pixels (RGBA,
// como o canvas devolve) e escolhe as duas cores mais marcantes, ignorando fundo transparente, branco, preto e
// cinzas. O desenho do logo no canvas fica no navegador (editor).

export type Rgb = { r: number; g: number; b: number };

export function toHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

export function fromHex(hex: string): Rgb | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function hsl({ r, g, b }: Rgb): { h: number; s: number; l: number } {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rr) h = ((gg - bb) / d + (gg < bb ? 6 : 0)) * 60;
  else if (max === gg) h = ((bb - rr) / d + 2) * 60;
  else h = ((rr - gg) / d + 4) * 60;
  return { h, s, l };
}

/** Luminância relativa (WCAG). */
export function luminance({ r, g, b }: Rgb): number {
  const ch = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

/** Texto que fica legível sobre a cor: branco ou quase preto. */
export function textOn(hex: string): "#ffffff" | "#111111" {
  const c = fromHex(hex);
  if (!c) return "#ffffff";
  return contrast(c, { r: 255, g: 255, b: 255 }) >= contrast(c, { r: 17, g: 17, b: 17 })
    ? "#ffffff"
    : "#111111";
}

/**
 * Duas cores do logo: a mais presente entre as "de verdade" (com saturação) e a seguinte de matiz bem diferente.
 * Logo só em preto e branco (ou cinza) devolve `null`: o editor usa as cores do modelo.
 */
export function paletteFromPixels(
  data: ArrayLike<number>,
): { primary: string; secondary: string | null } | null {
  // Agrupa em caixas de 24 níveis por canal para juntar tons parecidos.
  const boxes = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < data.length; i += 4) {
    const a = data[i + 3]!;
    if (a < 160) continue;
    const c = { r: data[i]!, g: data[i + 1]!, b: data[i + 2]! };
    const { s, l } = hsl(c);
    if (s < 0.28 || l < 0.12 || l > 0.9) continue;
    const key = (Math.floor(c.r / 24) << 10) | (Math.floor(c.g / 24) << 5) | Math.floor(c.b / 24);
    const box = boxes.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    box.n += 1;
    box.r += c.r;
    box.g += c.g;
    box.b += c.b;
    boxes.set(key, box);
  }
  const ranked = [...boxes.values()]
    .filter((b) => b.n >= 6)
    .map((b) => ({ n: b.n, c: { r: b.r / b.n, g: b.g / b.n, b: b.b / b.n } }))
    .sort((a, b) => b.n - a.n);
  if (!ranked.length) return null;
  const first = ranked[0]!.c;
  const h1 = hsl(first).h;
  const second = ranked.find((x) => {
    const d = Math.abs(hsl(x.c).h - h1);
    return Math.min(d, 360 - d) >= 40;
  });
  return { primary: toHex(first), secondary: second ? toHex(second.c) : null };
}

/** Escurece (amount < 0) ou clareia (amount > 0) uma cor, de -1 a 1. */
export function shade(hex: string, amount: number): string {
  const c = fromHex(hex);
  if (!c) return hex;
  const t = amount < 0 ? 0 : 255;
  const p = Math.min(1, Math.abs(amount));
  return toHex({ r: c.r + (t - c.r) * p, g: c.g + (t - c.g) * p, b: c.b + (t - c.b) * p });
}
