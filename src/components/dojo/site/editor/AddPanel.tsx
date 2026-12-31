// Aba Adicionar do editor do site: blocos (arrastar para uma coluna da prévia ou clicar), seções em colunas e as
// seções prontas ligadas ao sistema (grade, planos, professores…).

import { useDraggable } from "@dnd-kit/core";
import {
  Columns3,
  Hash,
  Heading,
  Image as ImageIcon,
  List,
  Minus,
  MousePointerClick,
  MoveVertical,
  Quote,
  Type,
  Youtube,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  SECTION_CATALOG,
  SECTION_TYPES,
  canAddSection,
  type SectionType,
  type SitePage,
} from "@/lib/dojo/site/site-doc";
import {
  BLOCK_CATALOG,
  BLOCK_TYPES,
  type BlockType,
  type LayoutId,
} from "@/lib/dojo/site/site-blocks";
import { LayoutPicker } from "./Inspector";

export const BLOCK_ICONS: Record<BlockType, LucideIcon> = {
  titulo: Heading,
  texto: Type,
  imagem: ImageIcon,
  botao: MousePointerClick,
  video: Youtube,
  lista: List,
  citacao: Quote,
  numero: Hash,
  espaco: MoveVertical,
  divisor: Minus,
};

function PaletteItem({ type, onAdd }: { type: BlockType; onAdd: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `new:${type}`,
    data: { kind: "new", type },
  });
  const Icon = BLOCK_ICONS[type];
  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={onAdd}
      title={BLOCK_CATALOG[type].hint}
      className={cn(
        "flex touch-none flex-col items-center gap-1 rounded-lg border bg-background px-1 py-2.5 text-[11px] font-medium transition hover:border-primary hover:text-primary",
        isDragging && "opacity-40",
      )}
      {...attributes}
      {...listeners}
    >
      <Icon className="h-5 w-5" />
      {BLOCK_CATALOG[type].label}
    </button>
  );
}

export function AddPanel({
  page,
  target,
  onAddBlock,
  onAddLayout,
  onAddSection,
}: {
  page: SitePage;
  /** Onde o clique num bloco coloca: na coluna escolhida ou numa seção nova. */
  target: string;
  onAddBlock: (type: BlockType) => void;
  onAddLayout: (layout: LayoutId) => void;
  onAddSection: (type: SectionType) => void;
}) {
  const ready = SECTION_TYPES.filter((t) => t !== "livre" && canAddSection(page.sections, t));
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h4 className="text-xs font-semibold">Blocos</h4>
        <p className="text-[11px] leading-snug text-muted-foreground">
          Arraste para uma coluna da prévia, ou clique para colocar {target}.
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          {BLOCK_TYPES.map((t) => (
            <PaletteItem key={t} type={t} onAdd={() => onAddBlock(t)} />
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <h4 className="flex items-center gap-1 text-xs font-semibold">
          <Columns3 className="h-3.5 w-3.5" /> Seção em colunas
        </h4>
        <p className="text-[11px] text-muted-foreground">
          Uma seção nova no fim da página, vazia, com as colunas escolhidas.
        </p>
        <LayoutPicker onChange={onAddLayout} />
      </div>
      <div className="space-y-2">
        <h4 className="text-xs font-semibold">Seções prontas</h4>
        <p className="text-[11px] text-muted-foreground">
          Ligadas ao sistema: a grade, os planos e os professores se atualizam sozinhos.
        </p>
        {ready.length ? (
          <div className="space-y-1">
            {ready.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onAddSection(t)}
                className="block w-full rounded-md border bg-background px-2.5 py-2 text-left transition hover:border-primary"
              >
                <span className="block text-sm font-medium">{SECTION_CATALOG[t].label}</span>
                <span className="block text-[11px] text-muted-foreground">
                  {SECTION_CATALOG[t].hint}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Todas as seções prontas já estão nesta página.
          </p>
        )}
      </div>
    </div>
  );
}
