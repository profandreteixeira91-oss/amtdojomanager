import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Lista com rolagem própria, do tamanho da tela: com muitos itens (ex.: 200 alunos numa graduação),
 * rola só a lista, e os filtros acima e os botões abaixo continuam à vista.
 *
 * Use junto com `StickyActions` para o rodapé (Continuar, Salvar…). Em telas de seleção, coloque os
 * filtros logo acima da lista, dentro do mesmo cartão.
 */
export function ScrollList({
  children,
  className,
  size = "default",
  "aria-label": ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  /** default: até a altura da tela menos o espaço de cabeçalho/filtros; compact: metade da tela. */
  size?: "default" | "compact";
  "aria-label"?: string;
}) {
  return (
    <div
      role={ariaLabel ? "region" : undefined}
      aria-label={ariaLabel}
      className={cn(
        "overflow-y-auto overscroll-contain rounded-xl border bg-background [scrollbar-gutter:stable]",
        size === "compact"
          ? "max-h-[max(14rem,calc(50dvh))]"
          : "max-h-[max(16rem,calc(100dvh-23rem))]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Barra de ações que acompanha a rolagem da página e fica presa no rodapé da tela enquanto o
 * cartão está visível. O cartão que a contém não pode ter `overflow-hidden` (use `overflow-clip`).
 */
export function StickyActions({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "sticky bottom-2 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-background/95 px-3 py-2.5 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/85 sm:gap-3 sm:px-4",
        "mb-[env(safe-area-inset-bottom)]",
        className,
      )}
    >
      {children}
    </div>
  );
}
