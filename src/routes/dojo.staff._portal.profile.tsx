import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Ban, Eye, KeyRound, Loader2, LogOut, PencilLine, ShieldCheck } from "lucide-react";

import { staffSupabase as supabase } from "@/lib/dojo/staff-auth/staff-client";
import { useStaff } from "@/components/dojo/staff/staff-context";
import { STAFF_ICONS, StaffPageHeader } from "@/components/dojo/staff/StaffShell";
import { STAFF_MODULES, staffRoleLabel } from "@/lib/dojo/staff-modules";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dojo/staff/_portal/profile")({
  head: () => ({
    meta: [
      { title: "Meu perfil — Portal da Equipe" },
      { name: "description", content: "Conta da equipe e acessos liberados pelo dono do dojo." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffProfile,
});

const LEVEL = {
  none: { label: "Sem acesso", icon: Ban, cls: "border-neutral-200 bg-neutral-50 text-neutral-500" },
  read: { label: "Consultar", icon: Eye, cls: "border-sky-200 bg-sky-50 text-sky-700" },
  write: { label: "Consultar e registrar", icon: PencilLine, cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
} as const;

function StaffProfile() {
  const staff = useStaff();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  const [saving, setSaving] = useState(false);

  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut().catch(() => {});
    navigate({ to: "/dojo/staff/auth", replace: true });
  };

  const changePassword = async () => {
    if (pwd.length < 8) return toast.error("A nova senha precisa ter pelo menos 8 caracteres.");
    if (pwd !== pwd2) return toast.error("As senhas não conferem.");
    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pwd });
      if (error) throw error;
      toast.success("Senha alterada", { description: "Use a nova senha no próximo acesso." });
      setPwd("");
      setPwd2("");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      toast.error(/same|different/i.test(msg) ? "A nova senha precisa ser diferente da atual." : "Não foi possível alterar a senha. Saia e entre de novo e tente outra vez.");
    } finally {
      setSaving(false);
    }
  };

  const academy = staff.academy?.trade_name ?? staff.academy?.legal_name ?? "—";

  return (
    <div className="space-y-4">
      <StaffPageHeader title="Meu perfil" subtitle="Sua conta no Portal da Equipe e o que o dono do dojo liberou para você." />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-4">
          <Card className="space-y-1 border-[color:var(--dojo-border)] p-4 text-sm">
            <Row label="Nome" value={staff.full_name ?? "—"} />
            <Row label="E-mail de acesso" value={staff.email} />
            <Row label="Cargo" value={staffRoleLabel(staff.role)} />
            <Row label="Dojo" value={academy} />
          </Card>

          <Card className="space-y-3 border-[color:var(--dojo-border)] p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-neutral-950">
              <KeyRound className="h-4 w-4 text-red-600" /> Trocar minha senha
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pwd" className="text-xs text-neutral-600">
                Nova senha
              </Label>
              <PasswordInput id="pwd" value={pwd} onChange={(e) => setPwd(e.target.value)} autoComplete="new-password" placeholder="Mínimo 8 caracteres" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pwd2" className="text-xs text-neutral-600">
                Repita a nova senha
              </Label>
              <PasswordInput id="pwd2" value={pwd2} onChange={(e) => setPwd2(e.target.value)} autoComplete="new-password" />
            </div>
            <Button onClick={changePassword} disabled={saving || !pwd || !pwd2} className="w-full sm:w-auto">
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Salvar nova senha
            </Button>
          </Card>

          <Button variant="outline" onClick={signOut} className="w-full text-red-600 sm:w-auto">
            <LogOut className="mr-2 h-4 w-4" /> Sair do portal
          </Button>
        </div>

        <Card className="border-[color:var(--dojo-border)] p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-neutral-950">
            <ShieldCheck className="h-4 w-4 text-red-600" /> Meus acessos
          </div>
          <p className="mb-3 mt-1 text-xs text-neutral-500">Só o dono do dojo pode mudar estes acessos. As mudanças valem na hora.</p>
          <ul className="space-y-1.5">
            {STAFF_MODULES.map((m) => {
              const lvl = (staff.permissions[m.key] ?? "none") as keyof typeof LEVEL;
              const L = LEVEL[lvl];
              const Icon = STAFF_ICONS[m.icon];
              return (
                <li key={m.key} className={cn("flex items-start gap-3 rounded-lg border p-2.5", lvl === "none" ? "border-dashed border-[color:var(--dojo-border)]" : "border-[color:var(--dojo-border)] bg-white")}>
                  <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", lvl === "none" ? "text-neutral-300" : "text-red-600")} />
                  <div className="min-w-0 flex-1">
                    <div className={cn("text-sm font-semibold", lvl === "none" ? "text-neutral-400" : "text-neutral-950")}>{m.label}</div>
                    {lvl !== "none" && <div className="text-[11px] text-neutral-500">{lvl === "write" ? `${m.read}. ${m.write}.` : `${m.read}.`}</div>}
                  </div>
                  <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold", L.cls)}>
                    <L.icon className="h-3 w-3" /> {L.label}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[color:var(--dojo-border)] py-2 last:border-0">
      <span className="shrink-0 text-xs text-neutral-500">{label}</span>
      <span className="truncate text-right font-medium text-neutral-950">{value}</span>
    </div>
  );
}
