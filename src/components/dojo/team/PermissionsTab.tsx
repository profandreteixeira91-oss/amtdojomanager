import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, Eye, EyeOff, KeyRound, Loader2, MessageSquare, Save, ShieldCheck, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Panel } from "@/components/dojo/student-profile/ui";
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
import { getMyStaffPortalLink } from "@/lib/dojo/staff-portal.functions";

/** Mesmo mínimo da troca de senha feita pelo próprio colaborador no portal. */
const MIN_PASSWORD = 8;

/** Ficha do colaborador › Acesso: login do Portal da Equipe e o que a pessoa acessa nele. */
export function PermissionsTab({
  memberId,
  fullName,
  role,
  email,
  status,
  whatsappUrl,
  initialPermissions,
  linkedUserId,
  onEditData,
}: {
  memberId: string;
  fullName?: string | null;
  role?: string | null;
  email?: string | null;
  status?: string | null;
  whatsappUrl?: string | null;
  initialPermissions?: PermissionMap | null;
  linkedUserId?: string | null;
  onEditData?: () => void;
}) {
  const qc = useQueryClient();
  const saveFn = useServerFn(updateTeamMemberPermissions);
  const setLoginFn = useServerFn(setTeamMemberLogin);
  const unlinkFn = useServerFn(unlinkTeamMemberUser);
  const linkFn = useServerFn(getMyStaffPortalLink);
  const portalLink = useQuery({ queryKey: ["staff-portal-link"], queryFn: () => linkFn(), staleTime: 300_000 });

  // O que vale hoje no portal (padrão do cargo enquanto nada foi salvo).
  const [perms, setPerms] = useState<PermissionMap>(() => initialStaffPermissions(initialPermissions, role));
  const [dirty, setDirty] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<"" | "perms" | "login" | "unlink">("");
  const [confirmUnlink, setConfirmUnlink] = useState(false);

  // Recarrega do servidor só quando não há edição pendente (não apaga o que o dono está mexendo).
  useEffect(() => {
    if (!dirty) setPerms(initialStaffPermissions(initialPermissions, role));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPermissions, role]);

  const portalUrl = portalLink.data?.path && typeof window !== "undefined" ? `${window.location.origin}${portalLink.data.path}` : null;
  const active = (status ?? "active") === "active";

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["team-member", memberId] });
    qc.invalidateQueries({ queryKey: ["team-member-history", memberId] });
    qc.invalidateQueries({ queryKey: ["team-members"] });
  };

  const save = async () => {
    setBusy("perms");
    try {
      await saveFn({ data: { id: memberId, permissions: staffPermissionsPayload(perms) } });
      setDirty(false);
      toast.success("Permissões salvas", { description: "Valem na hora no Portal da Equipe." });
      refresh();
      qc.invalidateQueries({ queryKey: ["dojo-my-permissions"] });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy("");
    }
  };

  const createOrUpdateLogin = async () => {
    if (!email) return void toast.error("Cadastre o e-mail do colaborador antes de criar o login.");
    if (password.length < MIN_PASSWORD) return void toast.error(`A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`);
    setBusy("login");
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
      refresh();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy("");
    }
  };

  const unlink = async () => {
    setConfirmUnlink(false);
    setBusy("unlink");
    try {
      await unlinkFn({ data: { id: memberId } });
      toast.success("Login desvinculado", { description: "O acesso ao Portal da Equipe foi removido." });
      refresh();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy("");
    }
  };

  const copyLink = async () => {
    if (!portalUrl) return;
    try {
      await navigator.clipboard.writeText(portalUrl);
      toast.success("Link do Portal da Equipe copiado", { description: portalUrl });
    } catch {
      toast.info("Link do Portal da Equipe", { description: portalUrl });
    }
  };

  const whatsappInvite = whatsappUrl && portalUrl && email
    ? `${whatsappUrl}?text=${encodeURIComponent(
        `Olá${fullName ? `, ${fullName.split(" ")[0]}` : ""}! Seu acesso ao Portal da Equipe: ${portalUrl}\nEntre com o e-mail ${email} e a senha que combinamos.`,
      )}`
    : null;

  return (
    <div className="space-y-4">
      <div>
        <Panel title="Login do Portal da Equipe" icon={KeyRound} description="É com ele que o colaborador entra no portal.">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-neutral-200/80 bg-neutral-50/60 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-neutral-500">E-mail de acesso</span>
                {!email && onEditData && (
                  <button type="button" onClick={onEditData} className="text-xs font-semibold text-red-600 hover:underline">Cadastrar e-mail</button>
                )}
              </div>
              <div className="break-all font-medium text-neutral-900">{email || <span className="text-red-600">Nenhum e-mail cadastrado</span>}</div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {linkedUserId ? (
                  active ? (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">Acesso liberado</span>
                  ) : (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">Suspenso enquanto não estiver Ativo</span>
                  )
                ) : (
                  <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-[11px] font-semibold text-neutral-600 ring-1 ring-neutral-200">Sem login</span>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="staff-password" className="text-xs font-medium text-neutral-600">
                {linkedUserId ? "Nova senha" : "Senha de acesso"}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Input
                    id="staff-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={`Mínimo ${MIN_PASSWORD} caracteres`}
                    autoComplete="new-password"
                    className="pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
                    aria-label={showPassword ? "Esconder senha" : "Mostrar senha"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <Button onClick={() => void createOrUpdateLogin()} disabled={!!busy || !email}>
                  {busy === "login" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <KeyRound className="mr-1.5 h-4 w-4" />}
                  {linkedUserId ? "Trocar senha" : "Criar login"}
                </Button>
              </div>
              <p className="text-[11px] leading-relaxed text-neutral-500">
                Se o e-mail já tiver conta no sistema (por exemplo, no app do aluno), o login é só vinculado e a senha dela não muda.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-neutral-100 pt-3 lg:col-span-2">
              <Button size="sm" variant="outline" onClick={() => void copyLink()} disabled={!portalUrl}>
                <Copy className="mr-1.5 h-4 w-4" /> Copiar link do portal
              </Button>
              {linkedUserId && whatsappInvite && (
                <Button size="sm" variant="outline" asChild className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800">
                  <a href={whatsappInvite} target="_blank" rel="noopener noreferrer"><MessageSquare className="mr-1.5 h-4 w-4" /> Enviar acesso</a>
                </Button>
              )}
              {linkedUserId && (
                <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => setConfirmUnlink(true)} disabled={!!busy}>
                  {busy === "unlink" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Unlink className="mr-1.5 h-4 w-4" />}
                  Desvincular login
                </Button>
              )}
            </div>
          </div>
        </Panel>
      </div>

      <Panel
        title="O que acessa no portal"
        icon={ShieldCheck}
        description={hasSavedPermissions(initialPermissions) ? "Permissões personalizadas." : "Valendo o padrão do cargo até você salvar."}
        action={dirty ? <span className="text-xs font-medium text-amber-700">Não salvo</span> : undefined}
      >
        <StaffPermissionsEditor
          value={perms}
          onChange={(next) => {
            setPerms(next);
            setDirty(true);
          }}
          role={role}
          usingRoleDefault={!hasSavedPermissions(initialPermissions)}
          disabled={!!busy}
        />
        <div className="mt-4 flex items-center justify-end gap-2 border-t border-neutral-100 pt-3">
          {dirty && (
            <Button
              variant="ghost"
              onClick={() => { setPerms(initialStaffPermissions(initialPermissions, role)); setDirty(false); }}
              disabled={!!busy}
            >
              Descartar
            </Button>
          )}
          <Button onClick={() => void save()} disabled={!!busy || (!dirty && hasSavedPermissions(initialPermissions))}>
            {busy === "perms" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
            Salvar permissões
          </Button>
        </div>
      </Panel>

      <AlertDialog open={confirmUnlink} onOpenChange={setConfirmUnlink}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desvincular o login?</AlertDialogTitle>
            <AlertDialogDescription>
              O colaborador perde o acesso ao Portal da Equipe na hora. Para voltar, crie o login de novo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={() => void unlink()}>Desvincular</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
