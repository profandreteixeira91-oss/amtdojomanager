import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { HttpError } from "../_shared/control-center.ts";

// Material de divulgação dos Parceiros AMT (fase 2): a AMT sobe arquivos, links e textos no Control Center e eles
// aparecem na área do parceiro (amtdojomanager.com.br/parceiro › Material). Arquivos no bucket privado
// dojo-partner-materials, pasta materiais/ (só o servidor lê e grava; o parceiro baixa por link assinado de 1 hora).
// No tipo texto, {link} vira o link do parceiro na área dele.

export const MATERIAL_BUCKET = "dojo-partner-materials";
const MATERIAL_MIMES = ["image/jpeg", "image/png", "image/webp", "application/pdf", "video/mp4"];
const MAX_BYTES = 50 * 1024 * 1024;
const PATH_RE = /^materiais\/[A-Za-z0-9._/-]+$/;
const KINDS = ["arquivo", "link", "texto"];
const COLS =
  "id, title, description, kind, storage_path, file_name, mime_type, size_bytes, url, body, active, sort, created_at, updated_at";

type Row = Record<string, any>;

function text(v: unknown, max: number, multiline = false): string | null {
  let s = String(v ?? "").trim();
  if (!multiline) s = s.replace(/\s+/g, " ");
  else s = s.replace(/\r\n/g, "\n").replace(/\n{4,}/g, "\n\n\n");
  return s ? s.slice(0, max) : null;
}

function safeName(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  return (base || "arquivo").slice(-80);
}

export async function listMaterials(admin: SupabaseClient) {
  const { data, error } = await admin
    .from("dojo_amt_partner_materials")
    .select(COLS)
    .order("sort", { ascending: true })
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.code);
  const rows = (data ?? []) as Row[];
  const paths = rows.filter((r) => r.storage_path).map((r) => String(r.storage_path));
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data: urls } = await admin.storage.from(MATERIAL_BUCKET).createSignedUrls(paths, 60 * 60);
    for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl);
  }
  return { materials: rows.map((r) => ({ ...r, file_url: r.storage_path ? signed.get(r.storage_path) ?? null : null })) };
}

/** Link assinado para o navegador do Control Center subir o arquivo direto no bucket. */
export async function materialUploadUrl(admin: SupabaseClient, body: Row) {
  const fileName = text(body.file_name, 160) ?? "arquivo";
  const mime = String(body.mime_type ?? "");
  const size = Number(body.size_bytes ?? 0);
  if (!MATERIAL_MIMES.includes(mime)) throw new HttpError(400, "Tipo de arquivo não aceito (JPG, PNG, WebP, PDF ou MP4).");
  if (!Number.isFinite(size) || size <= 0 || size > MAX_BYTES) throw new HttpError(400, "O arquivo precisa ter até 50 MB.");
  const path = `materiais/${crypto.randomUUID()}-${safeName(fileName)}`;
  const { data, error } = await admin.storage.from(MATERIAL_BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new Error("upload_url");
  return { path: data.path, token: data.token, signedUrl: data.signedUrl };
}

export async function saveMaterial(admin: SupabaseClient, body: Row) {
  const id = body.id ? String(body.id) : null;
  const kind = String(body.kind ?? "");
  if (!KINDS.includes(kind)) throw new HttpError(400, "Tipo de material inválido.");
  const title = text(body.title, 120);
  if (!title || title.length < 2) throw new HttpError(400, "Dê um título ao material.");
  const row: Row = {
    title,
    description: text(body.description, 500),
    kind,
    active: body.active !== false,
    sort: Number.isFinite(Number(body.sort)) ? Math.max(-1000, Math.min(1000, Math.trunc(Number(body.sort)))) : 0,
    storage_path: null,
    file_name: null,
    mime_type: null,
    size_bytes: null,
    url: null,
    body: null,
  };
  if (kind === "arquivo") {
    const path = String(body.storage_path ?? "");
    if (!PATH_RE.test(path)) throw new HttpError(400, "Suba o arquivo antes de salvar.");
    const mime = String(body.mime_type ?? "");
    if (!MATERIAL_MIMES.includes(mime)) throw new HttpError(400, "Tipo de arquivo não aceito.");
    row.storage_path = path;
    row.file_name = text(body.file_name, 160);
    row.mime_type = mime;
    row.size_bytes = Number(body.size_bytes) || null;
  } else if (kind === "link") {
    const url = String(body.url ?? "").trim();
    if (!/^https:\/\/[^\s]+$/.test(url) || url.length > 500) throw new HttpError(400, "O link precisa começar com https://.");
    row.url = url;
  } else {
    const b = text(body.body, 4000, true);
    if (!b) throw new HttpError(400, "Escreva o texto do material.");
    row.body = b;
  }

  let previousPath: string | null = null;
  if (id) {
    const { data: prev } = await admin.from("dojo_amt_partner_materials").select("storage_path").eq("id", id).maybeSingle();
    if (!prev) throw new HttpError(404, "Material não encontrado.");
    previousPath = prev.storage_path ?? null;
  }
  const query = id
    ? admin.from("dojo_amt_partner_materials").update(row).eq("id", id)
    : admin.from("dojo_amt_partner_materials").insert(row);
  const { data, error } = await query.select(COLS).single();
  if (error) throw new Error(error.code);
  // Arquivo trocado ou material que deixou de ser arquivo: o antigo sai do bucket.
  if (previousPath && previousPath !== row.storage_path) {
    await admin.storage.from(MATERIAL_BUCKET).remove([previousPath]);
  }
  return { material: data };
}

export async function deleteMaterial(admin: SupabaseClient, id: string) {
  const { data: prev } = await admin.from("dojo_amt_partner_materials").select("storage_path").eq("id", id).maybeSingle();
  if (!prev) return { ok: true };
  const { error } = await admin.from("dojo_amt_partner_materials").delete().eq("id", id);
  if (error) throw new Error(error.code);
  if (prev.storage_path) await admin.storage.from(MATERIAL_BUCKET).remove([prev.storage_path]);
  return { ok: true };
}
