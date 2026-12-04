import { createContext, useContext, type ReactNode } from "react";

import type { StaffSession } from "@/lib/dojo/staff-portal.functions";
import { canAccess, type AccessLevel } from "@/lib/dojo/permissions";

const StaffCtx = createContext<StaffSession | null>(null);

export function StaffProvider({ value, children }: { value: StaffSession; children: ReactNode }) {
  return <StaffCtx.Provider value={value}>{children}</StaffCtx.Provider>;
}

/** Sessão da equipe. Só pode ser usada dentro do Portal da Equipe. */
export function useStaff(): StaffSession {
  const ctx = useContext(StaffCtx);
  if (!ctx) throw new Error("useStaff deve ser usado dentro do Portal da Equipe");
  return ctx;
}

/**
 * Nível da equipe em um módulo (`none` | `read` | `write`). A sessão já traz o
 * mapa efetivo (padrão do cargo quando o dono não salvou nada, limitado ao que
 * cada módulo oferece no portal), o mesmo que o servidor exige.
 */
export function useStaffLevel(moduleKey: string): AccessLevel {
  return useStaff().permissions[moduleKey] ?? "none";
}

export function useStaffCan(moduleKey: string, need: AccessLevel = "read"): boolean {
  return canAccess(useStaff().permissions, moduleKey, need);
}
