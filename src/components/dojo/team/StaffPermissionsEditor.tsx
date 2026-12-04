/**
 * Editor de permissões da equipe (Portal da Equipe), usado na ficha do
 * colaborador (seção Acesso ao portal) e em Usuários do Sistema.
 *
 * Mostra só os módulos que existem no portal e, para cada um, só os níveis
 * que ele oferece, com o texto do que a pessoa passa a fazer — o mesmo
 * registro (`staff-modules.ts`) que o portal e o servidor usam. Assim o que o
 * dono marca é exatamente o que a equipe vê e consegue fazer.
 */
import { Ban, Eye, Info, PencilLine } from "lucide-react";

import type { AccessLevel, PermissionMap } from "@/lib/dojo/permissions";
import { PERMISSION_MODULES } from "@/lib/dojo/permissions";
import {
  STAFF_MODULES,
  clampStaffLevel,
  effectiveStaffPermissions,
  staffPermissionsForSave,
  staffRoleLabel,
} from "@/lib/dojo/staff-modules";
import { STAFF_ICONS } from "@/components/dojo/staff/staff-icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Mapa inicial do editor: o que vale hoje (padrão do cargo enquanto nada foi salvo). */
export function initialStaffPermissions(saved: PermissionMap | null | undefined, role?: string | null): PermissionMap {
  return effectiveStaffPermissions(saved, role);
}

/** Mapa para gravar (módulos do portal + todos os outros como "none"). */
export function staffPermissionsPayload(perms: PermissionMap): PermissionMap {
  return staffPermissionsForSave(perms, PERMISSION_MODULES.map((m) => m.key));
}

export function hasSavedPermissions(saved: PermissionMap | null | undefined) {
  return !!saved && Object.keys(saved).length > 0;
}

const OPTIONS: { value: AccessLevel; label: string; short: string; icon: typeof Eye }[] = [
  { value: "none", label: "Sem acesso", short: "Nada", icon: Ban },
  { value: "read", label: "Consultar", short: "Consultar", icon: Eye },
  { value: "write", label: "Consultar e registrar", short: "Registrar", icon: PencilLine },
];

export function StaffPermissionsEditor({
  value,
  onChange,
  role,
  usingRoleDefault,
  disabled,
}: {
  value: PermissionMap;
  onChange: (next: PermissionMap) => void;
  role?: string | null;
  /** Nada salvo ainda: vale o padrão do cargo. */
  usingRoleDefault?: boolean;
  disabled?: boolean;
}) {
  const set = (key: string, lvl: AccessLevel) => onChange({ ...value, [key]: clampStaffLevel(key, lvl) });
  const setAll = (lvl: AccessLevel) =>
    onChange(Object.fromEntries(STAFF_MODULES.map((m) => [m.key, clampStaffLevel(m.key, lvl)])) as PermissionMap);
  const preset = () => onChange(effectiveStaffPermissions({}, role));
  const enabled = STAFF_MODULES.filter((m) => (value[m.key] ?? "none") !== "none").length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-neutral-600">
          <b className="text-neutral-950">{enabled}</b> de {STAFF_MODULES.length} módulos liberados no Portal da Equipe
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" variant="outline" size="sm" className="h-8" onClick={preset} disabled={disabled}>
            Padrão do cargo{role ? ` (${staffRoleLabel(role)})` : ""}
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-8" onClick={() => setAll("read")} disabled={disabled}>
            Tudo: consultar
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-8" onClick={() => setAll("write")} disabled={disabled}>
            Tudo liberado
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-8" onClick={() => setAll("none")} disabled={disabled}>
            Bloquear tudo
          </Button>
        </div>
      </div>

      {usingRoleDefault && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Permissões ainda não salvas: até você salvar, vale o padrão do cargo (o que aparece abaixo).
        </div>
      )}

      <ul className="grid gap-2 lg:grid-cols-2">
        {STAFF_MODULES.map((m) => {
          const lvl = (value[m.key] ?? "none") as AccessLevel;
          const Icon = STAFF_ICONS[m.icon];
          const opts = OPTIONS.filter((o) => o.value !== "write" || m.write);
          const effect = lvl === "write" ? `${m.read}. ${m.write}.` : lvl === "read" ? `${m.read}.` : "Não aparece no portal.";
          return (
            <li
              key={m.key}
              className={cn(
                "flex flex-col gap-2 rounded-lg border p-3 transition-colors",
                lvl === "none" ? "border-[color:var(--dojo-border)] bg-white" : "border-red-200 bg-red-50/40",
              )}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className={cn(
                    "grid h-8 w-8 shrink-0 place-items-center rounded-lg",
                    lvl === "none" ? "bg-neutral-100 text-neutral-400" : "bg-red-600 text-white",
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-neutral-950">{m.label}</div>
                  <div className="text-[11px] leading-snug text-neutral-500">{effect}</div>
                </div>
              </div>
              <div
                role="radiogroup"
                aria-label={`Acesso a ${m.label}`}
                className="grid gap-1 rounded-lg border border-[color:var(--dojo-border)] bg-white p-0.5"
                style={{ gridTemplateColumns: `repeat(${opts.length}, minmax(0, 1fr))` }}
              >
                {opts.map((o) => {
                  const active = lvl === o.value;
                  return (
                    <button
                      key={o.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={disabled}
                      onClick={() => set(m.key, o.value)}
                      title={o.label}
                      className={cn(
                        "flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50 disabled:opacity-50",
                        active
                          ? o.value === "none"
                            ? "bg-neutral-800 text-white"
                            : "bg-red-600 text-white shadow-sm"
                          : "text-neutral-600 hover:bg-neutral-100",
                      )}
                    >
                      <o.icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{opts.length === 2 || o.value !== "write" ? o.label : o.short}</span>
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>

      <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-neutral-500">
        <Info className="mt-0.5 h-3 w-3 shrink-0" />
        Financeiro, Planos, Equipe, Unidades, AMT Pay e as configurações da academia ficam só com você: a equipe não acessa esses
        módulos. O Início do portal aparece para todos e só mostra dados dos módulos liberados.
      </p>
    </div>
  );
}
