import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Save, KeyRound, Unlink, ShieldCheck, Eye, EyeOff } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PermissionMap } from "@/lib/dojo/permissions";
import {
  StaffPermissionsEditor,
  hasSavedPermissions,
  initialStaffPermissions,
  staffPermissionsPayload,
} from "@/components/dojo/team/StaffPermissionsEditor";
import {
  updateTeamMemberPermissions,
  setTeamMemberLogin,
  unlinkTeamMemberUser,
} from "@/lib/dojo/team.functions";

export function PermissionsTab({
  memberId,
  role,
  email,
  initialPermissions,
  linkedUserId,
}: {
  memberId: string;
  role?: string | null;
  email?: string | null;
  initialPermissions?: PermissionMap | null;
  linkedUserId?: string | null;
}) {
  const qc = useQueryClient();
  const saveFn = useServerFn(updateTeamMemberPermissions);
  const setLoginFn = useServerFn(setTeamMemberLogin);
  const unlinkFn = useServerFn(unlinkTeamMemberUser);

  // O que vale hoje no portal (padrão do cargo enquanto nada foi salvo).
  const [perms, setPerms] = useState<PermissionMap>(() => initialStaffPermissions(initialPermissions, role));
  const [dirty, setDirty] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  // Recarrega do servidor só quando não há edição pendente (não apaga o que o dono está mexendo).
  useEffect(() => {
    if (!dirty) setPerms(initialStaffPermissions(initialPermissions, role));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPermissions, role]);

  const save = async () => {
    setBusy(true);
    try {
      await saveFn({ data: { id: memberId, permissions: staffPermissionsPayload(perms) } });
      setDirty(false);
      toast.success("Permissões salvas", { description: "Valem na hora no Portal da Equipe." });
      qc.invalidateQueries({ queryKey: ["team-member", memberId] });
      qc.invalidateQueries({ queryKey: ["dojo-my-permissions"] });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const createOrUpdateLogin = async () => {
    if (!email) {
      toast.error("Cadastre um e-mail no perfil do colaborador antes de criar o login");
      return;
    }
    if (password.length < 6) {
      toast.error("A senha deve ter no mínimo 6 caracteres");
      return;
    }
    setBusy(true);
    try {
      const r: any = await setLoginFn({ data: { id: memberId, password } });
      if (r?.linkedExisting) {
        toast.success("Login vinculado", {
          description: "Este e-mail já tinha conta no sistema (app do aluno ou loja). A senha dela NÃO foi trocada: o colaborador entra com a senha que já usa ou usa “Esqueci minha senha”.",
          duration: 12000,
        });
      } else {
        toast.success(linkedUserId ? "Senha atualizada" : "Login criado", {
          description: "Passe o e-mail e a senha ao colaborador. Ele entra pelo link do Portal da Equipe.",
        });
      }
      setPassword("");
      qc.invalidateQueries({ queryKey: ["team-member", memberId] });
      qc.invalidateQueries({ queryKey: ["team-member-history", memberId] });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const unlink = async () => {
    if (!confirm("Desvincular o login? O colaborador perde o acesso ao painel e ao Portal da Equipe na hora.")) return;
    setBusy(true);
    try {
      await unlinkFn({ data: { id: memberId } });
      toast.success("Login desvinculado", { description: "O acesso ao sistema e ao Portal da Equipe foi removido." });
      qc.invalidateQueries({ queryKey: ["team-member", memberId] });
      qc.invalidateQueries({ queryKey: ["team-member-history", memberId] });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Conta de login (criação direta pelo dono do dojo) */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="h-4 w-4" /> Conta de login
          </div>
          <p className="text-xs text-muted-foreground">
            Defina uma senha e o sistema cria o login com o e-mail do cadastro. Se o e-mail já tiver conta (ex.: app do aluno),
            o login é só vinculado e a senha dele não muda. Só o colaborador com situação <b>Ativo</b> entra no Portal da Equipe.
          </p>

          <div className="rounded-md border bg-muted/30 p-2 text-xs">
            <span className="text-muted-foreground">E-mail: </span>
            <span className="font-mono">{email || <em className="text-destructive">nenhum e-mail cadastrado</em>}</span>
          </div>

          {linkedUserId && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs dark:border-emerald-900/40 dark:bg-emerald-950/30">
              <div className="text-emerald-700 dark:text-emerald-300">
                Conta ativa — o colaborador já pode acessar o sistema.
              </div>
              <Button variant="outline" size="sm" onClick={unlink} disabled={busy}>
                <Unlink className="mr-2 h-4 w-4" /> Desvincular
              </Button>
            </div>
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Label className="text-xs">{linkedUserId ? "Nova senha" : "Senha de acesso"}</Label>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <Button onClick={createOrUpdateLogin} disabled={busy || !email}>
              <KeyRound className="mr-2 h-4 w-4" />
              {linkedUserId ? "Atualizar senha" : "Criar login"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Permissões do Portal da Equipe */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4" /> O que esta pessoa acessa no Portal da Equipe
          </div>
          <StaffPermissionsEditor
            value={perms}
            onChange={(next) => {
              setPerms(next);
              setDirty(true);
            }}
            role={role}
            usingRoleDefault={!hasSavedPermissions(initialPermissions)}
            disabled={busy}
          />
          <div className="flex items-center justify-end gap-3 pt-1">
            {dirty && <span className="text-xs text-amber-700">Alterações não salvas</span>}
            <Button onClick={save} disabled={busy || (!dirty && hasSavedPermissions(initialPermissions))}>
              <Save className="mr-2 h-4 w-4" /> Salvar permissões
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
