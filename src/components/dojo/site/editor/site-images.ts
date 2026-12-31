// Navegador: leitura das cores do logo (canvas) e envio das fotos do site para o bucket do Dojo, já reduzidas.

import { supabase } from "@/integrations/supabase/client";
import { CERTIFICATE_BUCKET, siteImageUploadPath } from "@/lib/dojo/certificates/upload-path";
import { paletteFromPixels } from "@/lib/dojo/site/logo-palette";

function loadImage(src: string, cors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (cors) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Não foi possível abrir a imagem"));
    img.src = src;
  });
}

/** Duas cores do logo da academia; null se o logo não abrir ou for preto e branco. */
export async function readLogoPalette(
  url: string | null,
): Promise<{ primary: string; secondary: string | null } | null> {
  if (!url || typeof document === "undefined") return null;
  try {
    const img = await loadImage(url, true);
    const size = 96;
    const scale = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    return paletteFromPixels(ctx.getImageData(0, 0, w, h).data);
  } catch {
    return null;
  }
}

const MAX_SIDE = 1920;
const MAX_BYTES = 10 * 1024 * 1024;

/** Reduz para no máximo 1920 px no lado maior, em WebP (site mais leve). GIF e imagens pequenas vão como estão. */
async function shrink(file: File): Promise<Blob> {
  if (file.type === "image/gif") return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url, false);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    if (
      scale === 1 &&
      file.size < 600 * 1024 &&
      file.type !== "image/heic" &&
      file.type !== "image/heif"
    )
      return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.82));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    // Formato que o navegador não abre (ex.: HEIC no Chrome): vai o original.
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Envia uma foto do site (pasta <dono>/site/ do bucket dojo-brand) e devolve o endereço público. */
export async function uploadSiteImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml")
    throw new Error("Escolha uma foto (JPG, PNG ou WebP).");
  if (file.size > MAX_BYTES * 3) throw new Error("Foto muito grande (máximo 30 MB).");
  const blob = await shrink(file);
  if (blob.size > MAX_BYTES)
    throw new Error("Foto muito grande depois de reduzida (máximo 10 MB).");
  const type = blob.type || file.type;
  const ext =
    type === "image/webp"
      ? "webp"
      : type === "image/png"
        ? "png"
        : type === "image/gif"
          ? "gif"
          : "jpg";
  const path = await siteImageUploadPath(
    `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`,
  );
  const { error } = await supabase.storage
    .from(CERTIFICATE_BUCKET)
    .upload(path, blob, { contentType: type, cacheControl: "31536000", upsert: false });
  if (error) throw new Error(error.message);
  return supabase.storage.from(CERTIFICATE_BUCKET).getPublicUrl(path).data.publicUrl;
}
