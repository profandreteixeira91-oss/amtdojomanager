/**
 * Registro dos módulos do Portal da Equipe (fonte única).
 *
 * O portal tem navegação PRÓPRIA: cada módulo aponta para uma rota
 * `/dojo/staff/*` (nunca para `/dojo/app/*`, que é exclusivo do dono).
 * A chave (`key`) é a mesma usada nas permissões definidas pelo dono
 * (Usuários do Sistema e ficha do colaborador › Acesso ao portal).
 *
 * Cada módulo declara o que a equipe faz com "Consultar" e, quando existe,
 * com "Consultar e registrar". Um módulo sem `write` é só de consulta: um
 * "Acesso total" salvo nele vale como consulta. O editor de permissões do
 * dono mostra exatamente estes textos, para o que ele marca ser o que a
 * equipe vê — e o servidor (`staff-data.functions.ts`) exige o mesmo nível.
 *
 * O "Início" do portal não é um módulo: aparece para todos e mostra só
 * dados dos módulos liberados.
 */
import type { AccessLevel, PermissionMap } from "@/lib/dojo/permissions";
import { canAccess, normalizeAccessLevel, resolveStaffPermissions } from "@/lib/dojo/permissions";

export type StaffIcon =
  | "dashboard"
  | "students"
  | "schedule"
  | "checkin"
  | "graduations"
  | "evaluations"
  | "announcements"
  | "competitions"
  | "belts"
  | "certificates"
  | "store"
  | "sales";

export type StaffModule = {
  key: string;
  label: string;
  /** Uma linha: para que serve (menu do portal e editor do dono). */
  description: string;
  to: string;
  icon: StaffIcon;
  /** O que "Consultar" libera. */
  read: string;
  /** O que "Consultar e registrar" acrescenta. Ausente = módulo só de consulta. */
  write?: string;
};

export const STAFF_HOME = { label: "Início", to: "/dojo/staff", icon: "dashboard" as StaffIcon };

export const STAFF_MODULES: StaffModule[] = [
  {
    key: "checkin",
    label: "Frequência",
    description: "Presenças do dia e de outras datas",
    to: "/dojo/staff/checkin",
    icon: "checkin",
    read: "Vê as presenças de qualquer dia",
    write: "Registra presença de aluno e desfaz presença registrada hoje",
  },
  {
    key: "students",
    label: "Alunos",
    description: "Ficha dos alunos do dojo",
    to: "/dojo/staff/students",
    icon: "students",
    read: "Consulta a ficha: faixa, turmas, contato e últimas presenças",
  },
  {
    key: "schedule",
    label: "Turmas",
    description: "Turmas e grade de horários",
    to: "/dojo/staff/schedule",
    icon: "schedule",
    read: "Vê as turmas, os horários e as aulas de hoje",
  },
  {
    key: "graduations",
    label: "Graduações",
    description: "Histórico e registro de faixas e graus",
    to: "/dojo/staff/graduations",
    icon: "graduations",
    read: "Vê o histórico de graduações",
    write: "Registra nova faixa ou grau de um aluno",
  },
  {
    key: "evaluations",
    label: "Avaliações",
    description: "Provas e critérios do dojo",
    to: "/dojo/staff/evaluations",
    icon: "evaluations",
    read: "Consulta as avaliações cadastradas",
  },
  {
    key: "belts",
    label: "Faixas",
    description: "Faixas e requisitos por modalidade",
    to: "/dojo/staff/belts",
    icon: "belts",
    read: "Consulta as faixas, graus e requisitos de cada modalidade",
  },
  {
    key: "certificates",
    label: "Certificados",
    description: "Certificados emitidos",
    to: "/dojo/staff/certificates",
    icon: "certificates",
    read: "Consulta os certificados emitidos, com link de validação e PDF",
  },
  {
    key: "announcements",
    label: "Avisos",
    description: "Quadro de avisos do app do aluno",
    to: "/dojo/staff/announcements",
    icon: "announcements",
    read: "Lê os avisos publicados",
    write: "Publica avisos para os alunos e apaga os que publicou",
  },
  {
    key: "competitions",
    label: "Competições",
    description: "Calendário de competições",
    to: "/dojo/staff/competitions",
    icon: "competitions",
    read: "Consulta o calendário de competições",
  },
  {
    key: "sales",
    label: "Vendas",
    description: "Vendas de produtos e serviços",
    to: "/dojo/staff/sales",
    icon: "sales",
    read: "Vê as vendas registradas",
    write: "Registra vendas pagas na hora (dinheiro, PIX ou cartão na academia)",
  },
  {
    key: "store",
    label: "AMT Store",
    description: "Catálogo da AMT Store",
    to: "/dojo/staff/store",
    icon: "store",
    read: "Consulta o catálogo e os preços da AMT Store",
  },
];

const BY_KEY = new Map(STAFF_MODULES.map((m) => [m.key, m]));

export function staffModule(key: string): StaffModule | undefined {
  return BY_KEY.get(key);
}

/** Maior nível que o módulo oferece no portal. */
export function maxStaffLevel(key: string): AccessLevel {
  const m = BY_KEY.get(key);
  if (!m) return "none";
  return m.write ? "write" : "read";
}

/** Nível que vale de fato no portal: "Acesso total" num módulo só de consulta vira consulta. */
export function clampStaffLevel(key: string, level: unknown): AccessLevel {
  const lvl = normalizeAccessLevel(level);
  const max = maxStaffLevel(key);
  if (max === "none") return "none";
  if (lvl === "write" && max === "read") return "read";
  return lvl;
}

/** Permissões efetivas do portal, já limitadas ao que cada módulo oferece. */
export function effectiveStaffPermissions(perms: PermissionMap | null | undefined, role?: string | null): PermissionMap {
  const resolved = resolveStaffPermissions(perms, role);
  const out: PermissionMap = {};
  for (const m of STAFF_MODULES) out[m.key] = clampStaffLevel(m.key, resolved[m.key]);
  return out;
}

/** Módulos visíveis (nível >= consulta) na navegação da equipe. */
export function visibleStaffModules(perms: PermissionMap | null | undefined, role?: string | null): StaffModule[] {
  const eff = effectiveStaffPermissions(perms, role);
  return STAFF_MODULES.filter((m) => canAccess(eff, m.key, "read"));
}

/** Nível efetivo da equipe em um módulo. */
export function staffLevel(perms: PermissionMap | null | undefined, key: string, role?: string | null): AccessLevel {
  return effectiveStaffPermissions(perms, role)[key] ?? "none";
}

/**
 * Mapa para gravar: só os módulos do portal, cada um limitado ao que oferece,
 * e os demais (Financeiro, Planos, Equipe…) sempre "none" — a equipe não os
 * acessa por nenhum caminho, e o mapa salvo passa a ser exatamente o que vale.
 */
export function staffPermissionsForSave(perms: PermissionMap, allKeys: string[]): PermissionMap {
  const out: PermissionMap = {};
  for (const k of allKeys) out[k] = "none";
  for (const m of STAFF_MODULES) out[m.key] = clampStaffLevel(m.key, perms[m.key]);
  return out;
}

export const STAFF_ROLE_LABELS: Record<string, string> = {
  owner: "Dono",
  admin: "Administrador",
  manager: "Gestor",
  teacher: "Professor",
  instructor: "Instrutor",
  assistant: "Assistente",
  receptionist: "Recepção",
  reception: "Recepção",
  finance: "Financeiro",
  financial: "Financeiro",
  coach: "Treinador",
  staff: "Colaborador",
  other: "Colaborador",
};

export function staffRoleLabel(role?: string | null): string {
  if (!role) return "Equipe";
  return STAFF_ROLE_LABELS[role.trim().toLowerCase()] ?? role;
}
