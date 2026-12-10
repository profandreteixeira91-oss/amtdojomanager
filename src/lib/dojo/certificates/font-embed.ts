/**
 * Fontes embutidas na imagem do certificado (html-to-image).
 *
 * Sem `fontEmbedCSS`, o html-to-image baixa e converte em base64 TODAS as fontes web da página a cada imagem:
 * no app do aluno eram ~270 arquivos (Inter, Raleway, Montserrat, Merriweather... em todos os alfabetos) por
 * clique em "Baixar PDF", e na impressão em lote isso se repetia por certificado. Aqui entram só as famílias
 * que o certificado usa, só no alfabeto latino (cobre o português), e cada arquivo é baixado uma vez por sessão.
 */

const sheetTextCache = new Map<string, Promise<string>>();
const fontDataCache = new Map<string, Promise<string>>();

/** Faixa do alfabeto latino básico: é onde ficam todas as letras e acentos do português. */
const LATIN_BASIC = /U\+0+-0*FF\b/i;

function normFamily(f: string): string {
  return f.trim().replace(/^['"]|['"]$/g, "").trim().toLowerCase();
}

/** Famílias de fonte de fato usadas pelos elementos do certificado. */
function usedFamilies(root: HTMLElement): Set<string> {
  const out = new Set<string>();
  const els = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of els) {
    for (const f of getComputedStyle(el).fontFamily.split(",")) {
      const n = normFamily(f);
      if (n) out.add(n);
    }
  }
  return out;
}

function fetchText(url: string): Promise<string> {
  let p = sheetTextCache.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.text() : ""))
      .catch(() => "");
    sheetTextCache.set(url, p);
  }
  return p;
}

function toDataUrl(url: string): Promise<string> {
  let p = fontDataCache.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then(
        (blob) =>
          new Promise<string>((res, rej) => {
            const fr = new FileReader();
            fr.onload = () => res(String(fr.result));
            fr.onerror = () => rej(fr.error);
            fr.readAsDataURL(blob);
          }),
      )
      .catch(() => url); // sem rede/CORS: mantém a URL (a fonte cai no fallback, mas o certificado sai)
    fontDataCache.set(url, p);
  }
  return p;
}

/** Blocos @font-face de todas as folhas de estilo da página, com a URL base de cada um. */
async function fontFaceBlocks(): Promise<Array<{ css: string; base: string }>> {
  const blocks: Array<{ css: string; base: string }> = [];
  const pending: Array<Promise<void>> = [];
  for (const sheet of Array.from(document.styleSheets)) {
    const base = sheet.href ?? location.href;
    let rules: CSSRuleList | null = null;
    try {
      rules = sheet.cssRules;
    } catch {
      rules = null; // folha de outro domínio sem CORS (Google Fonts): lê o texto
    }
    if (rules) {
      for (const r of Array.from(rules)) {
        if (r instanceof CSSFontFaceRule) {
          blocks.push({ css: r.cssText, base });
        } else if (r instanceof CSSImportRule && r.href) {
          const href = new URL(r.href, base).href;
          pending.push(fetchText(href).then((t) => { for (const m of t.match(/@font-face\s*{[^}]*}/g) ?? []) blocks.push({ css: m, base: href }); }));
        }
      }
    } else if (sheet.href) {
      const href = sheet.href;
      pending.push(fetchText(href).then((t) => { for (const m of t.match(/@font-face\s*{[^}]*}/g) ?? []) blocks.push({ css: m, base: href }); }));
    }
  }
  await Promise.all(pending);
  return blocks;
}

/**
 * CSS de fontes para passar ao html-to-image (`fontEmbedCSS`), com as fontes já em base64.
 * Chame depois de o certificado estar desenhado no `root`.
 */
export async function certificateFontEmbedCss(root: HTMLElement): Promise<string> {
  const families = usedFamilies(root);
  const seen = new Set<string>();
  const chosen: Array<{ css: string; base: string }> = [];
  for (const b of await fontFaceBlocks()) {
    const fam = b.css.match(/font-family\s*:\s*([^;]+);?/i)?.[1];
    if (!fam || !families.has(normFamily(fam))) continue;
    const range = b.css.match(/unicode-range\s*:\s*([^;}]+)/i)?.[1];
    if (range && !LATIN_BASIC.test(range)) continue;
    if (seen.has(b.css)) continue;
    seen.add(b.css);
    chosen.push(b);
  }
  const parts = await Promise.all(
    chosen.map(async ({ css, base }) => {
      const urls = Array.from(css.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)).map((m) => m[2]).filter((u) => !u.startsWith("data:"));
      let out = css;
      for (const u of urls) {
        const data = await toDataUrl(new URL(u, base).href);
        out = out.split(u).join(data);
      }
      return out;
    }),
  );
  return parts.join("\n");
}
