// Formulário da seção escolhida no editor do site. Só o que o dono escreve: o que vem do sistema (grade, planos,
// modalidades, professores, endereço) aparece com o atalho para a tela onde se muda.

import { useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { teachersFromClasses, type SiteData } from "@/lib/dojo/site/site-data";
import {
  SECTION_CATALOG,
  type Section,
  type SectionContent,
  type SectionType,
  type SiteImage,
} from "@/lib/dojo/site/site-doc";
import { uploadSiteImage } from "./site-images";

type Patch<T extends SectionType> = (content: Partial<SectionContent[T]>) => void;

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold">{label}</Label>
      {children}
      {hint && <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Text({
  value,
  onChange,
  max,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  max: number;
  placeholder?: string;
}) {
  return (
    <Input
      value={value}
      maxLength={max}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function LongText({
  value,
  onChange,
  max,
  rows = 4,
}: {
  value: string;
  onChange: (v: string) => void;
  max: number;
  rows?: number;
}) {
  return (
    <div className="space-y-1">
      <Textarea
        value={value}
        maxLength={max}
        rows={rows}
        onChange={(e) => onChange(e.target.value)}
      />
      <p className="text-right text-[10px] text-muted-foreground">
        {value.length}/{max}
      </p>
    </div>
  );
}

function FromSystem({ children, to, label }: { children: ReactNode; to: string; label: string }) {
  const [path, qs] = to.split("?");
  const search = qs ? Object.fromEntries(new URLSearchParams(qs)) : undefined;
  return (
    <div className="rounded-lg border border-dashed bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
      {children}{" "}
      <Link
        to={path as never}
        search={search as never}
        className="font-semibold text-primary underline-offset-2 hover:underline"
      >
        {label}
      </Link>
    </div>
  );
}

/** Uma foto: enviar, trocar ou tirar. */
export function ImageField({
  value,
  onChange,
  aspect = "16/9",
}: {
  value: SiteImage | null;
  onChange: (v: SiteImage | null) => void;
  aspect?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      onChange({ url: await uploadSiteImage(file), alt: value?.alt });
    } catch (e) {
      toast.error((e as Error).message || "Não foi possível enviar a foto");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="group relative flex w-full items-center justify-center overflow-hidden rounded-lg border bg-muted/50 text-xs text-muted-foreground transition hover:border-primary"
        style={{ aspectRatio: aspect }}
      >
        {value?.url ? (
          <img src={value.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-1">
            <ImagePlus className="h-5 w-5" /> Enviar foto
          </span>
        )}
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center bg-background/70">
            <Loader2 className="h-5 w-5 animate-spin" />
          </span>
        )}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/heic,image/heif"
        hidden
        onChange={(e) => pick(e.target.files?.[0])}
      />
      {value?.url && (
        <div className="flex gap-2">
          <Input
            value={value.alt ?? ""}
            maxLength={160}
            placeholder="Descrição da foto (acessibilidade e Google)"
            onChange={(e) => onChange({ ...value, alt: e.target.value })}
            className="h-8 text-xs"
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 shrink-0"
            onClick={() => onChange(null)}
            aria-label="Tirar foto"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}

function GalleryField({
  images,
  onChange,
}: {
  images: SiteImage[];
  onChange: (v: SiteImage[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = [...files].slice(0, 24 - images.length);
    setBusy(list.length);
    const added: SiteImage[] = [];
    for (const f of list) {
      try {
        added.push({ url: await uploadSiteImage(f) });
      } catch (e) {
        toast.error((e as Error).message || "Não foi possível enviar uma foto");
      }
      setBusy((n) => n - 1);
    }
    onChange([...images, ...added]);
    if (input.current) input.current.value = "";
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= images.length) return;
    const next = images.slice();
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        {images.map((img, i) => (
          <div
            key={img.url + i}
            className="group relative aspect-square overflow-hidden rounded-md border"
          >
            <img src={img.url} alt="" className="h-full w-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/55 p-0.5 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
              <button
                type="button"
                className="p-1 text-white"
                onClick={() => move(i, -1)}
                aria-label="Antes"
              >
                <ArrowUp className="h-3 w-3 -rotate-90" />
              </button>
              <button
                type="button"
                className="p-1 text-white"
                onClick={() => onChange(images.filter((_, k) => k !== i))}
                aria-label="Tirar"
              >
                <Trash2 className="h-3 w-3" />
              </button>
              <button
                type="button"
                className="p-1 text-white"
                onClick={() => move(i, 1)}
                aria-label="Depois"
              >
                <ArrowDown className="h-3 w-3 -rotate-90" />
              </button>
            </div>
          </div>
        ))}
        {images.length < 24 && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-md border border-dashed text-[11px] text-muted-foreground hover:border-primary"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ImagePlus className="h-4 w-4" />
            )}
            {busy ? `Enviando ${busy}` : "Adicionar"}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif"
        hidden
        onChange={(e) => add(e.target.files)}
      />
      <p className="text-[11px] text-muted-foreground">
        Até 24 fotos. As grandes são reduzidas antes de enviar.
      </p>
    </div>
  );
}

export function ListEditor<T>({
  items,
  onChange,
  empty,
  max,
  addLabel,
  render,
}: {
  items: T[];
  onChange: (v: T[]) => void;
  empty: T;
  max: number;
  addLabel: string;
  render: (item: T, set: (v: T) => void) => ReactNode;
}) {
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} className="relative space-y-2 rounded-lg border p-3 pr-9">
          {render(it, (v) => onChange(items.map((x, k) => (k === i ? v : x))))}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="absolute right-1 top-1 h-7 w-7"
            onClick={() => onChange(items.filter((_, k) => k !== i))}
            aria-label="Remover"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}
      {items.length < max && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() => onChange([...items, empty])}
        >
          <Plus className="mr-1 h-3.5 w-3.5" /> {addLabel}
        </Button>
      )}
    </div>
  );
}

export function VariantPicker({
  section,
  onChange,
}: {
  section: Section;
  onChange: (variant: string) => void;
}) {
  const variants = SECTION_CATALOG[section.type].variants;
  if (variants.length < 2) return null;
  return (
    <Field label="Desenho">
      <div className="grid grid-cols-2 gap-1.5">
        {variants.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => onChange(v.id)}
            className={cn(
              "rounded-md border px-2 py-1.5 text-left text-xs transition",
              section.variant === v.id
                ? "border-primary bg-primary/10 font-semibold text-primary"
                : "hover:border-primary/50",
            )}
          >
            {v.label}
          </button>
        ))}
      </div>
    </Field>
  );
}

export function SectionForm({
  section,
  data,
  onPatch,
}: {
  section: Section;
  data: SiteData;
  onPatch: (content: Record<string, unknown>) => void;
}) {
  switch (section.type) {
    case "capa": {
      const c = section.content;
      const set = onPatch as Patch<"capa">;
      return (
        <div className="space-y-4">
          <Field label="Título">
            <Text value={c.title} max={90} onChange={(title) => set({ title })} />
          </Field>
          <Field label="Frase abaixo do título">
            <LongText
              value={c.subtitle}
              max={220}
              rows={2}
              onChange={(subtitle) => set({ subtitle })}
            />
          </Field>
          {section.variant !== "centro" && (
            <Field
              label="Foto da capa"
              hint="Uma foto do tatame ou de um treino fica ótima. Sem foto, a capa usa a cor principal."
            >
              <ImageField value={c.image} onChange={(image) => set({ image })} />
            </Field>
          )}
          <Field label="Botão principal">
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ["experimental", "Aula experimental"],
                  ["matricula", "Matrícula"],
                  ["whatsapp", "WhatsApp"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => set({ cta: id })}
                  className={cn(
                    "rounded-md border px-2 py-1.5 text-xs",
                    c.cta === id
                      ? "border-primary bg-primary/10 font-semibold text-primary"
                      : "hover:border-primary/50",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Texto do botão">
            <Text value={c.ctaLabel} max={40} onChange={(ctaLabel) => set({ ctaLabel })} />
          </Field>
          <div className="flex items-center justify-between">
            <Label className="text-xs">Mostrar o logo na capa</Label>
            <Switch checked={c.showLogo} onCheckedChange={(showLogo) => set({ showLogo })} />
          </div>
        </div>
      );
    }
    case "sobre": {
      const c = section.content;
      const set = onPatch as Patch<"sobre">;
      return (
        <div className="space-y-4">
          <Field label="Título">
            <Text value={c.title} max={90} onChange={(title) => set({ title })} />
          </Field>
          <Field label="Texto">
            <LongText value={c.text} max={2000} rows={7} onChange={(text) => set({ text })} />
          </Field>
          {section.variant === "lado" && (
            <Field label="Foto" hint="Sem foto, aparece o logo da academia.">
              <ImageField value={c.image} onChange={(image) => set({ image })} aspect="4/3" />
            </Field>
          )}
          <Field label="Destaques" hint="Até 6 frases curtas.">
            <ListEditor
              items={c.highlights}
              max={6}
              empty=""
              addLabel="Adicionar destaque"
              onChange={(highlights) => set({ highlights })}
              render={(h, setH) => (
                <Input value={h} maxLength={80} onChange={(e) => setH(e.target.value)} />
              )}
            />
          </Field>
        </div>
      );
    }
    case "modalidades": {
      const c = section.content;
      const set = onPatch as Patch<"modalidades">;
      return (
        <div className="space-y-4">
          <Field label="Título">
            <Text value={c.title} max={90} onChange={(title) => set({ title })} />
          </Field>
          <Field label="Subtítulo">
            <Text value={c.subtitle} max={220} onChange={(subtitle) => set({ subtitle })} />
          </Field>
          {data.modalities.length
            ? data.modalities.map((m) => (
                <Field key={m.id} label={m.label} hint="Em branco, mostra as turmas da modalidade.">
                  <LongText
                    value={c.descriptions[m.id] ?? ""}
                    max={400}
                    rows={2}
                    onChange={(v) => set({ descriptions: { ...c.descriptions, [m.id]: v } })}
                  />
                </Field>
              ))
            : null}
          <FromSystem to="/dojo/app/classes" label="Abrir Turmas">
            As modalidades saem das turmas ativas e do cadastro da academia.
          </FromSystem>
        </div>
      );
    }
    case "grade": {
      const c = section.content;
      const set = onPatch as Patch<"grade">;
      return (
        <div className="space-y-4">
          <Field label="Título">
            <Text value={c.title} max={90} onChange={(title) => set({ title })} />
          </Field>
          <Field label="Subtítulo">
            <Text value={c.subtitle} max={220} onChange={(subtitle) => set({ subtitle })} />
          </Field>
          {data.units.length > 1 && (
            <Field label="Unidade">
              <select
                className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                value={c.unitId ?? ""}
                onChange={(e) => set({ unitId: e.target.value || null })}
              >
                <option value="">Todas as unidades</option>
                {data.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <FromSystem to="/dojo/app/schedule" label="Abrir Agenda">
            A grade é a agenda das turmas ativas, sempre atualizada: mudou um horário, o site muda
            junto.
          </FromSystem>
        </div>
      );
    }
    case "planos": {
      const c = section.content;
      const set = onPatch as Patch<"planos">;
      return (
        <div className="space-y-4">
          <Field label="Título">
            <Text value={c.title} max={90} onChange={(title) => set({ title })} />
          </Field>
          <Field label="Subtítulo">
            <Text value={c.subtitle} max={220} onChange={(subtitle) => set({ subtitle })} />
          </Field>
          <div className="flex items-center justify-between">
            <Label className="text-xs">Mostrar a taxa de matrícula</Label>
            <Switch
              checked={c.showEnrollmentFee}
              onCheckedChange={(showEnrollmentFee) => set({ showEnrollmentFee })}
            />
          </div>
          <FromSystem to="/dojo/app/plans" label="Abrir Planos">
            Aparecem os planos ativos (menos os de R$ 0, como bolsa), com o botão para a matrícula online.
          </FromSystem>
        </div>
      );
    }
    case "professores": {
      const c = section.content;
      const set = onPatch as Patch<"professores">;
      const teachers = teachersFromClasses(data.classes);
      return (
        <div className="space-y-4">
          <Field label="Título">
            <Text value={c.title} max={90} onChange={(title) => set({ title })} />
          </Field>
          <Field label="Subtítulo">
            <Text value={c.subtitle} max={220} onChange={(subtitle) => set({ subtitle })} />
          </Field>
          {teachers.map((t) => {
            const bio = c.bios[t.key] ?? { bio: "", photo: null };
            const setBio = (v: Partial<typeof bio>) =>
              set({ bios: { ...c.bios, [t.key]: { ...bio, ...v } } });
            return (
              <div key={t.key} className="space-y-2 rounded-lg border p-3">
                <p className="text-sm font-semibold">{t.name}</p>
                <div className="grid grid-cols-[88px_1fr] gap-3">
                  <ImageField
                    value={bio.photo}
                    onChange={(photo) => setBio({ photo })}
                    aspect="1/1"
                  />
                  <LongText
                    value={bio.bio}
                    max={500}
                    rows={4}
                    onChange={(v) => setBio({ bio: v })}
                  />
                </div>
              </div>
            );
          })}
          <FromSystem to="/dojo/app/classes" label="Abrir Turmas">
            Os professores saem das turmas ativas (campo Professor).
          </FromSystem>
        </div>
      );
    }
    case "galeria": {
      const c = section.content;
      const set = onPatch as Patch<"galeria">;
      return (
        <div className="space-y-4">
          <Field label="Título">
            <Text value={c.title} max={90} onChange={(title) => set({ title })} />
          </Field>
          <GalleryField images={c.images} onChange={(images) => set({ images })} />
        </div>
      );
    }
    case "depoimentos": {
      const c = section.content;
      const set = onPatch as Patch<"depoimentos">;
      return (
        <div className="space-y-4">
          <Field label="Título">
            <Text value={c.title} max={90} onChange={(title) => set({ title })} />
          </Field>
          <Field
            label="Depoimentos"
            hint="Use só depoimentos reais, com a autorização de quem escreveu."
          >
            <ListEditor
              items={c.items}
              max={12}
              empty={{ name: "", text: "" }}
              addLabel="Adicionar depoimento"
              onChange={(items) => set({ items })}
              render={(it, setIt) => (
                <>
                  <Input
                    value={it.name}
                    maxLength={60}
                    placeholder="Nome (ex.: Mãe do Pedro, 8 anos)"
                    onChange={(e) => setIt({ ...it, name: e.target.value })}
                  />
                  <Textarea
                    value={it.text}
                    maxLength={500}
                    rows={3}
                    placeholder="O que a pessoa disse"
                    onChange={(e) => setIt({ ...it, text: e.target.value })}
                  />
                </>
              )}
            />
          </Field>
        </div>
      );
    }
    case "experimental": {
      const c = section.content;
      const set = onPatch as Patch<"experimental">;
      return (
        <div className="space-y-4">
          <Field label="Título">
            <Text value={c.title} max={90} onChange={(title) => set({ title })} />
          </Field>
          <Field label="Texto">
            <LongText value={c.text} max={400} rows={3} onChange={(text) => set({ text })} />
          </Field>
          <Field
            label="Texto do botão"
            hint="O botão abre o WhatsApp da academia com a mensagem pronta (sem WhatsApp, a matrícula online)."
          >
            <Text value={c.ctaLabel} max={40} onChange={(ctaLabel) => set({ ctaLabel })} />
          </Field>
        </div>
      );
    }
    case "localizacao": {
      const c = section.content;
      const set = onPatch as Patch<"localizacao">;
      return (
        <div className="space-y-4">
          <Field label="Título">
            <Text value={c.title} max={90} onChange={(title) => set({ title })} />
          </Field>
          {section.variant === "mapa" && (
            <div className="flex items-center justify-between">
              <Label className="text-xs">Mostrar o mapa</Label>
              <Switch checked={c.showMap} onCheckedChange={(showMap) => set({ showMap })} />
            </div>
          )}
          <FromSystem to="/dojo/app/account?tab=academy" label="Abrir Dados da academia">
            Endereço da academia e das unidades ativas, lidos do cadastro.
          </FromSystem>
        </div>
      );
    }
    case "faq": {
      const c = section.content;
      const set = onPatch as Patch<"faq">;
      return (
        <div className="space-y-4">
          <Field label="Título">
            <Text value={c.title} max={90} onChange={(title) => set({ title })} />
          </Field>
          <ListEditor
            items={c.items}
            max={15}
            empty={{ question: "", answer: "" }}
            addLabel="Adicionar pergunta"
            onChange={(items) => set({ items })}
            render={(it, setIt) => (
              <>
                <Input
                  value={it.question}
                  maxLength={160}
                  placeholder="Pergunta"
                  onChange={(e) => setIt({ ...it, question: e.target.value })}
                />
                <Textarea
                  value={it.answer}
                  maxLength={800}
                  rows={3}
                  placeholder="Resposta"
                  onChange={(e) => setIt({ ...it, answer: e.target.value })}
                />
              </>
            )}
          />
        </div>
      );
    }
    case "contato": {
      const c = section.content;
      const set = onPatch as Patch<"contato">;
      return (
        <div className="space-y-4">
          <Field label="Título">
            <Text value={c.title} max={90} onChange={(title) => set({ title })} />
          </Field>
          <Field label="Texto">
            <LongText value={c.text} max={400} rows={3} onChange={(text) => set({ text })} />
          </Field>
          <FromSystem to="/dojo/app/account?tab=academy" label="Abrir Dados da academia">
            WhatsApp, telefone, e-mail, Instagram e Facebook vêm do cadastro da academia.
          </FromSystem>
        </div>
      );
    }
    case "livre":
      // A seção livre tem painel próprio (colunas e blocos, FreeSectionForm).
      return null;
  }
}
