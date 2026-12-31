// Controles do editor do site: cor (com "automática"), escolha em botões, link de botão/imagem e lista de textos.

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { LINK_KINDS, safeUrl, type SiteLink } from "@/lib/dojo/site/site-blocks";
import type { SitePage } from "@/lib/dojo/site/site-doc";
import { Field } from "./SectionForm";

export function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-12 cursor-pointer rounded-md border bg-background p-1"
          aria-label={label}
        />
        <Input
          value={text}
          maxLength={7}
          className="font-mono text-sm"
          onChange={(e) => {
            setText(e.target.value);
            if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) onChange(e.target.value.toLowerCase());
          }}
        />
      </div>
    </Field>
  );
}

/** Cor que pode ficar "automática" (null): o site escolhe pelo fundo. */
export function OptionalColorField({
  label,
  value,
  fallback,
  onChange,
  autoLabel = "Automática",
}: {
  label: string;
  value: string | null | undefined;
  fallback: string;
  onChange: (v: string | null) => void;
  autoLabel?: string;
}) {
  const on = Boolean(value);
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(on ? null : fallback)}
          className={cn(
            "rounded-md border px-2 py-1.5 text-xs",
            !on
              ? "border-primary bg-primary/10 font-semibold text-primary"
              : "hover:border-primary/50",
          )}
        >
          {autoLabel}
        </button>
        <input
          type="color"
          value={value || fallback}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            "h-8 w-11 cursor-pointer rounded-md border bg-background p-1",
            !on && "opacity-50",
          )}
          aria-label={label}
        />
        {on && <span className="font-mono text-xs text-muted-foreground">{value}</span>}
      </div>
    </Field>
  );
}

export function Choice<T extends string | number>({
  value,
  options,
  onChange,
  cols,
}: {
  value: T | undefined;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
  cols?: number;
}) {
  return (
    <div
      className="grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${cols ?? options.length}, minmax(0, 1fr))` }}
    >
      {options.map(([id, label]) => (
        <button
          key={String(id)}
          type="button"
          onClick={() => onChange(id)}
          className={cn(
            "rounded-md border px-1.5 py-1.5 text-xs",
            value === id
              ? "border-primary bg-primary/10 font-semibold text-primary"
              : "hover:border-primary/50",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Para onde leva: matrícula, experimental, WhatsApp, outra página ou endereço. */
export function LinkField({
  label = "Leva para",
  value,
  pages,
  onChange,
  allowNone = true,
}: {
  label?: string;
  value: SiteLink;
  pages: SitePage[];
  onChange: (v: SiteLink) => void;
  allowNone?: boolean;
}) {
  const [url, setUrl] = useState(value.kind === "url" ? value.url : "");
  useEffect(() => {
    if (value.kind === "url") setUrl(value.url);
  }, [value]);
  const kinds = LINK_KINDS.filter((k) => allowNone || k.id !== "nenhum");
  return (
    <Field label={label}>
      <select
        className="h-9 w-full rounded-md border bg-background px-2 text-sm"
        value={value.kind}
        onChange={(e) => {
          const kind = e.target.value as SiteLink["kind"];
          if (kind === "pagina") onChange({ kind, pageId: pages[0]?.id ?? "" });
          else if (kind === "url") onChange({ kind, url: "" });
          else onChange({ kind } as SiteLink);
        }}
      >
        {kinds.map((k) => (
          <option key={k.id} value={k.id}>
            {k.label}
          </option>
        ))}
      </select>
      {value.kind === "pagina" && (
        <select
          className="mt-1.5 h-9 w-full rounded-md border bg-background px-2 text-sm"
          value={value.pageId}
          onChange={(e) => onChange({ kind: "pagina", pageId: e.target.value })}
        >
          {pages.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title || "Página"} ({p.slug ? `/${p.slug}` : "início"})
            </option>
          ))}
        </select>
      )}
      {value.kind === "url" && (
        <>
          <Input
            className="mt-1.5"
            value={url}
            maxLength={600}
            placeholder="https://… ou instagram.com/…"
            onChange={(e) => {
              setUrl(e.target.value);
              if (e.target.value === "" || safeUrl(e.target.value))
                onChange({ kind: "url", url: e.target.value });
            }}
          />
          {url && !safeUrl(url) && (
            <p className="text-[11px] text-destructive">Endereço inválido: comece com https://</p>
          )}
        </>
      )}
    </Field>
  );
}

/** Lista de textos curtos (itens de lista). */
export function StringList({
  items,
  onChange,
  max,
  placeholder,
}: {
  items: string[];
  onChange: (v: string[]) => void;
  max: number;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      {items.map((it, i) => (
        <div key={i} className="flex items-center gap-1">
          <Input
            value={it}
            maxLength={200}
            placeholder={placeholder}
            onChange={(e) => onChange(items.map((x, k) => (k === i ? e.target.value : x)))}
            className="h-8 text-sm"
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7 shrink-0"
            disabled={i === 0}
            onClick={() => {
              const n = items.slice();
              [n[i - 1], n[i]] = [n[i]!, n[i - 1]!];
              onChange(n);
            }}
            aria-label="Subir"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7 shrink-0"
            disabled={i === items.length - 1}
            onClick={() => {
              const n = items.slice();
              [n[i + 1], n[i]] = [n[i]!, n[i + 1]!];
              onChange(n);
            }}
            aria-label="Descer"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7 shrink-0"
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
          size="sm"
          variant="outline"
          className="w-full"
          onClick={() => onChange([...items, ""])}
        >
          <Plus className="mr-1 h-3.5 w-3.5" /> Adicionar item
        </Button>
      )}
    </div>
  );
}

/** Abas internas do painel (Conteúdo / Estilo). */
export function SubTabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex rounded-lg bg-muted p-0.5 text-xs font-medium">
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          className={cn(
            "flex-1 rounded-md px-2 py-1.5 transition",
            value === id
              ? "bg-background shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
