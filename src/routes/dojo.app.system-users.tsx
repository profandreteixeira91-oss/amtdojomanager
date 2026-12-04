import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  KeyRound,
  ShieldCheck,
  UserCircle,
  Save,
  Mail,
  Lock,
  CheckCircle2,
  XCircle,
  ChevronDown,
} from "lucide-react";


import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  listTeamMembers,
  setTeamMemberLogin,
  updateTeamMemberPermissions,
  unlinkTeamMemberUser,
} from "@/lib/dojo/team.functions";
import { PERMISSION_MODULES, type PermissionMap } from "@/lib/dojo/permissions";
import { useDojoPermissions } from "@/components/dojo/DojoPermissionsProvider";

export const Route = createFileRoute("/dojo/app/system-users")({
  head: () => ({ meta: [{ title: "Usuários do Sistema — AMT Dojo Manager" }] }),
  component: SystemUsersPage,
});

const ROLE_LABELS: Record<string, string> = {
  owner: "Dono",
  admin: "Administrador",
  manager: "Gestor",
  teacher: "Professor",
  instructor: "Instrutor",
  assistant: "Assistente",
  receptionist: "Recepcionista",
  reception: "Recepção",
  staff: "Colaborador",
  student: "Aluno",
  financial: "Financeiro",
  coach: "Treinador",
};

function translateRole(role: string): string {
  const key = role.trim().toLowerCase();
  return ROLE_LABELS[key] ?? role;
}

function SystemUsersPage() {
  const { isOwner, loading } = useDojoPermissions();
  const qc = useQueryClient();
  const listFn = useServerFn(listTeamMembers);

  const { data: members = [], isLoading } = useQuery({
    queryKey: ["dojo", "team", "system-users"],
    queryFn: () => listFn(),
    enabled: isOwner,
  });

  if (loading) {
    return <div className="p-6 text-sm text-muted-foreground">Carregando…</div>;
  }

  if (!isOwner) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <Card>
          <CardContent className="space-y-2 p-6 text-center">
            <ShieldCheck className="mx-auto h-8 w-8 text-muted-foreground" />
            <h2 className="text-lg font-semibold">Acesso restrito</h2>
            <p className="text-sm text-muted-foreground">
              Apenas o dono do dojo pode gerenciar os usuários do sistema.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-6 overflow-x-hidden md:gap-7">
      {/* ============ HERO — ============ */}
      <div className="dojo-hero relative overflow-hidden p-5 md:p-7">
        <div aria-hidden className="dojo-hero-pattern pointer-events-none absolute inset-0" />
        <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-red-500 via-red-600 to-red-800" />
        <div className="relative flex flex-wrap items-center gap-4">
          <div className="dojo-hero-icon grid h-12 w-12 shrink-0 place-items-center rounded-xl text-white">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-red-600">
              <UserCircle className="h-3.5 w-3.5" />
              Estrutura · Usuários do Sistema
            </div>
            <h1 className="mt-1 truncate text-[22px] font-bold leading-tight tracking-tight text-neutral-950 sm:text-2xl md:text-[28px]">Logins e permissões da equipe</h1>
            <p className="mt-1 max-w-2xl text-sm text-neutral-600">
              Crie logins de acesso ao painel para cada colaborador e escolha quais módulos ficarão visíveis para ele.
            </p>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-[color:var(--dojo-border)] bg-white p-6 text-sm text-neutral-500">Carregando colaboradores…</div>
      ) : members.length === 0 ? (
        <div className="rounded-xl border border-[color:var(--dojo-border)] bg-white p-6 text-sm text-neutral-500">
          Nenhum colaborador cadastrado ainda. Cadastre em <b className="text-neutral-800">Pessoas › Equipe</b>.
        </div>
      ) : (
        <div className="space-y-3">
          {members.map((m: any) => (
            <MemberRow key={m.id} member={m} qc={qc} />
          ))}
        </div>
      )}
    </div>
  );
}

function MemberRow({ member, qc }: { member: any; qc: ReturnType<typeof useQueryClient> }) {
  const saveLoginFn = useServerFn(setTeamMemberLogin);
  const savePermsFn = useServerFn(updateTeamMemberPermissions);
  const unlinkFn = useServerFn(unlinkTeamMemberUser);

  const [passOpen, setPassOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);


  const initialPerms: PermissionMap = useMemo(() => {
    const p = (member.permissions ?? {}) as PermissionMap;
    return { ...p };
  }, [member.permissions]);
  const [perms, setPerms] = useState<PermissionMap>(initialPerms);
  const [dirty, setDirty] = useState(false);

  const toggle = (key: string, checked: boolean) => {
    setPerms((prev) => ({ ...prev, [key]: checked ? "write" : "none" }));
    setDirty(true);
  };
  const setAll = (checked: boolean) => {
    setPerms(
      Object.fromEntries(
        PERMISSION_MODULES.map((m) => [m.key, checked ? "write" : "none"]),
      ) as PermissionMap,
    );
    setDirty(true);
  };

  const hasLogin = !!member.user_id;
  const emailMissing = !member.email;

  const saveLogin = async () => {
    if (!password || password.length < 6) {
      toast.error("A senha precisa ter pelo menos 6 caracteres");
      return;
    }
    if (password !== password2) {
      toast.error("As senhas não conferem");
      return;
    }
    setBusy(true);
    try {
      const r: any = await saveLoginFn({ data: { id: member.id, password } });
      if (r?.linkedExisting) {
        toast.success("Login vinculado", {
          description: "Este e-mail já tinha conta no sistema (app do aluno ou loja). A senha dela NÃO foi trocada: o colaborador entra com a senha que já usa ou usa “Esqueci minha senha”.",
          duration: 12000,
        });
      } else {
        toast.success(hasLogin ? "Senha atualizada" : "Login criado com sucesso");
      }
      qc.invalidateQueries({ queryKey: ["team-members"] });
      setPassOpen(false);
      setPassword("");
      setPassword2("");
      qc.invalidateQueries({ queryKey: ["dojo", "team", "system-users"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Falha ao salvar login");
    } finally {
      setBusy(false);
    }
  };

  const savePerms = async () => {
    setBusy(true);
    try {
      await savePermsFn({ data: { id: member.id, permissions: perms } });
      toast.success("Permissões atualizadas");
      setDirty(false);
      qc.invalidateQueries({ queryKey: ["dojo", "team", "system-users"] });
      qc.invalidateQueries({ queryKey: ["dojo-my-permissions"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Falha ao salvar permissões");
    } finally {
      setBusy(false);
    }
  };

  const revokeLogin = async () => {
    if (!confirm("Revogar o acesso deste colaborador? Ele sai do painel e do Portal da Equipe na hora.")) return;
    setBusy(true);
    try {
      await unlinkFn({ data: { id: member.id } });
      toast.success("Acesso revogado", { description: "Painel e Portal da Equipe bloqueados para este login." });
      qc.invalidateQueries({ queryKey: ["team-members"] });
      qc.invalidateQueries({ queryKey: ["dojo", "team", "system-users"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Falha ao revogar acesso");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="overflow-hidden border-[color:var(--dojo-border)] bg-white text-neutral-950 shadow-xs">
      <CardContent className="p-0">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-neutral-50"
          aria-expanded={expanded}
        >
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-amber-400 via-red-500 to-red-700 text-white ring-1 ring-neutral-200 shadow-xs">
            <UserCircle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-neutral-950">{member.full_name}</div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3 w-3" />
                {member.email || <em className="text-red-600">e-mail não cadastrado</em>}
              </span>
              {member.role && (
                <Badge variant="outline" className="border-red-500/30 bg-red-500/10 text-[10px] uppercase text-red-700">
                  {translateRole(member.role)}
                </Badge>
              )}
              {hasLogin ? (
                <Badge className="gap-1 border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15">
                  <CheckCircle2 className="h-3 w-3" /> Login ativo
                </Badge>
              ) : (
                <Badge variant="outline" className="gap-1 border-neutral-700 bg-white text-neutral-500">
                  <XCircle className="h-3 w-3" /> Sem login
                </Badge>
              )}
            </div>
          </div>
          <ChevronDown
            className={`h-5 w-5 shrink-0 text-neutral-400 transition-transform ${expanded ? "rotate-180" : ""}`}
          />
        </button>


        {expanded && (
          <div className="space-y-4 border-t border-[color:var(--dojo-border)] bg-white p-4">
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                className="border-red-500/30 bg-red-500/10 text-red-700 hover:bg-red-500/20 hover:text-red-800"
                disabled={emailMissing || busy}
                onClick={() => setPassOpen(true)}
              >
                <KeyRound className="mr-2 h-4 w-4" />
                {hasLogin ? "Trocar senha" : "Criar login"}
              </Button>
              {hasLogin && (
                <Button size="sm" variant="ghost" className="text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950" disabled={busy} onClick={revokeLogin}>
                  Revogar acesso
                </Button>
              )}
            </div>

            <Separator className="bg-red-500/15" />

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-neutral-950">
                  <ShieldCheck className="h-4 w-4 text-red-600" />
                  Módulos visíveis para {member.full_name?.split(" ")[0] ?? "o usuário"}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="border-[color:var(--dojo-border)] bg-transparent text-neutral-800 hover:bg-neutral-50 hover:text-neutral-950" onClick={() => setAll(true)}>
                    Marcar todos
                  </Button>
                  <Button size="sm" variant="outline" className="border-[color:var(--dojo-border)] bg-transparent text-neutral-800 hover:bg-neutral-50 hover:text-neutral-950" onClick={() => setAll(false)}>
                    Desmarcar todos
                  </Button>
                </div>
              </div>
              <p className="text-xs text-neutral-500">
                Só os módulos marcados aparecerão na barra lateral quando este colaborador
                entrar no sistema.
              </p>
              <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                {PERMISSION_MODULES.map((mod) => {
                  const checked = (perms[mod.key] ?? "none") !== "none";
                  const id = `${member.id}-${mod.key}`;
                  return (
                    <label
                      key={mod.key}
                      htmlFor={id}
                      className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 transition-colors ${
                        checked
                          ? "border-red-500/40 bg-red-500/10"
                          : "border-[color:var(--dojo-border)] bg-white hover:bg-neutral-50"
                      }`}
                    >
                      <Checkbox
                        id={id}
                        checked={checked}
                        onCheckedChange={(v) => toggle(mod.key, v === true)}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-medium leading-tight text-neutral-950">{mod.label}</div>
                        <div className="text-[11px] text-neutral-500">{mod.description}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
              <div className="flex justify-end pt-1">
                <Button
                  size="sm"
                  disabled={!dirty || busy}
                  onClick={savePerms}
                  className="bg-gradient-to-br from-red-600 to-red-800 text-white shadow-xs hover:from-red-500 hover:to-red-700 disabled:opacity-50"
                >
                  <Save className="mr-2 h-4 w-4" /> Salvar permissões
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>



      <Dialog open={passOpen} onOpenChange={setPassOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {hasLogin ? "Trocar senha do colaborador" : "Criar login de acesso"}
            </DialogTitle>
            <DialogDescription>
              O login usará o e-mail cadastrado: <b>{member.email}</b>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label className="text-xs">Nova senha</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-8"
                  placeholder="Mínimo 6 caracteres"
                  autoFocus
                />
              </div>
            </div>
            <div>
              <Label className="text-xs">Confirmar senha</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="password"
                  value={password2}
                  onChange={(e) => setPassword2(e.target.value)}
                  className="pl-8"
                  placeholder="Repita a senha"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPassOpen(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button onClick={saveLogin} disabled={busy}>
              <Save className="mr-2 h-4 w-4" /> Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
