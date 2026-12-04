import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { maskCEP, maskCPF, maskPhone } from "@/lib/br-masks";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  listTeamMembers,
  upsertTeamMember,
  getTeamDashboard,
  updateTeamMemberStatus,
  purgeTeamMembers,
} from "@/lib/dojo/team.functions";
import { getMyStaffPortalLink } from "@/lib/dojo/staff-portal.functions";
import { DojoPageShell } from "@/components/dojo/DojoPageShell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Users, GraduationCap, UserSquare2, ShieldCheck, Cake, Wallet, Search, Plus, Trash2, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";

export const Route = createFileRoute("/dojo/app/team/")({
  head: () => ({
    meta: [
      { title: "Equipe — AMT Dojo Manager" },
      { name: "description", content: "Gestão completa da equipe da academia — professores, instrutores, colaboradores e folha de pagamento." },
    ],
  }),
  component: TeamPage,
});

const ROLE_LABELS: Record<string, string> = {
  teacher: "Professor",
  instructor: "Instrutor",
  assistant: "Auxiliar",
  receptionist: "Recepção",
  finance: "Financeiro",
  admin: "Administrador",
  manager: "Gerente",
  other: "Outro",
};

const STATUS_LABELS: Record<string, string> = {
  active: "Ativo",
  inactive: "Inativo",
  leave: "Afastado",
  vacation: "Férias",
  terminated: "Desligado",
};

const STATUS_COLORS: Record<string, string> = {
  active: "bg-emerald-100 text-emerald-800 border-emerald-200",
  inactive: "bg-gray-100 text-gray-700 border-gray-200",
  leave: "bg-amber-100 text-amber-800 border-amber-200",
  vacation: "bg-blue-100 text-blue-800 border-blue-200",
  terminated: "bg-red-100 text-red-800 border-red-200",
};

function formatCurrency(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function TeamPage() {
  const listFn = useServerFn(listTeamMembers);
  const dashFn = useServerFn(getTeamDashboard);
  const saveFn = useServerFn(upsertTeamMember);
  const statusFn = useServerFn(updateTeamMemberStatus);
  const purgeFn = useServerFn(purgeTeamMembers);
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [purgeBusy, setPurgeBusy] = useState(false);

  const list = useQuery({ queryKey: ["team-members"], queryFn: () => listFn() });
  const dash = useQuery({ queryKey: ["team-dashboard"], queryFn: () => dashFn() });
  const staffLinkFn = useServerFn(getMyStaffPortalLink);
  const staffLink = useQuery({ queryKey: ["staff-portal-link"], queryFn: () => staffLinkFn() });

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({
    full_name: "",
    role: "teacher",
    email: "",
    phone: "",
    whatsapp: "",
    cpf: "",
    rg: "",
    birth_date: "",
    gender: "",
    nationality: "",
    admission_date: "",
    zip_code: "",
    address_street: "",
    address_number: "",
    address_neighborhood: "",
    city: "",
    state: "",
    emergency_contact_name: "",
    emergency_contact_phone: "",
  });

  const filtered = useMemo(() => {
    const s = search.toLowerCase().trim();
    return (list.data ?? []).filter((m: any) => {
      if (roleFilter !== "all" && m.role !== roleFilter) return false;
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (!s) return true;
      const digits = s.replace(/\D/g, "");
      return (
        m.full_name?.toLowerCase().includes(s) ||
        m.email?.toLowerCase().includes(s) ||
        m.cpf?.toLowerCase().includes(s) ||
        (digits.length >= 3 && [m.phone, m.whatsapp, m.cpf].some((v: string | null) => String(v ?? "").replace(/\D/g, "").includes(digits)))
      );
    });
  }, [list.data, search, roleFilter, statusFilter]);

  const lookupCep = async (cep: string) => {
    const clean = cep.replace(/\D/g, "");
    if (clean.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
      const d = await r.json();
      if (d?.erro) return;
      setForm((f: any) => ({
        ...f,
        address_street: d.logradouro || f.address_street,
        address_neighborhood: d.bairro || f.address_neighborhood,
        city: d.localidade || f.city,
        state: d.uf || f.state,
      }));
    } catch {}
  };

  const [creating, setCreating] = useState(false);
  const onCreate = async () => {
    if (!form.full_name.trim()) {
      toast.error("Informe o nome completo");
      return;
    }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      toast.error("E-mail inválido");
      return;
    }
    setCreating(true);
    try {
      const payload = Object.fromEntries(
        Object.entries(form).map(([k, v]) => [k, v === "" ? null : v]),
      );
      const r: any = await saveFn({ data: { ...payload, full_name: form.full_name.trim(), role: form.role } as any });
      toast.success("Colaborador cadastrado", { description: "Complete o cadastro, o acesso e o financeiro na ficha dele." });
      setOpen(false);
      setForm({
        full_name: "", role: "teacher", email: "", phone: "", whatsapp: "",
        cpf: "", rg: "", birth_date: "", gender: "", nationality: "",
        admission_date: "", zip_code: "", address_street: "", address_number: "",
        address_neighborhood: "", city: "", state: "",
        emergency_contact_name: "", emergency_contact_phone: "",
      });
      qc.invalidateQueries({ queryKey: ["team-members"] });
      qc.invalidateQueries({ queryKey: ["team-dashboard"] });
      if (r?.id) navigate({ to: "/dojo/app/team/$id", params: { id: r.id } });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setCreating(false);
    }
  };

  const onStatusChange = async (id: string, status: string) => {
    if (status === "terminated" && !confirm("Marcar como desligado? O acesso ao sistema e ao Portal da Equipe é revogado.")) return;
    try {
      const r: any = await statusFn({ data: { id, status: status as any } });
      toast.success(`Situação: ${STATUS_LABELS[status] ?? status}`, {
        description: r?.hasLogin
          ? r.portalActive ? "Acesso ao Portal da Equipe liberado." : "Acesso ao Portal da Equipe suspenso enquanto não estiver Ativo."
          : undefined,
      });
      qc.invalidateQueries({ queryKey: ["team-members"] });
      qc.invalidateQueries({ queryKey: ["team-dashboard"] });
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const toggleSelected = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelected([]);
  };

  const onPurge = async () => {
    if (selected.length === 0) return;
    setPurgeBusy(true);
    try {
      const r = await purgeFn({ data: { ids: selected } });
      if (r.purged_count > 0) {
        toast.success(
          r.purged_count === 1
            ? "Colaborador excluído definitivamente"
            : `${r.purged_count} colaboradores excluídos definitivamente`,
        );
      }
      if (r.failed.length > 0) {
        toast.error(`${r.failed.length} não pôde(ram) ser excluído(s)`, {
          description: r.failed[0]?.error,
        });
      }
      setConfirmPurge(false);
      exitSelectMode();
      qc.invalidateQueries({ queryKey: ["team-members"] });
      qc.invalidateQueries({ queryKey: ["team-dashboard"] });
    } catch (e: any) {
      toast.error(e.message ?? "Falha ao excluir");
    } finally {
      setPurgeBusy(false);
    }
  };

  const d = dash.data;
  const cards = [
    { label: "Total de colaboradores", value: d?.total ?? 0, icon: Users, ring: "ring-red-400/30", glow: "from-red-500/15 to-red-500/5", iconTone: "text-red-600" },
    { label: "Professores ativos", value: d?.teachers ?? 0, icon: GraduationCap, ring: "ring-emerald-400/30", glow: "from-emerald-400/15 to-emerald-500/5", iconTone: "text-emerald-600" },
    { label: "Instrutores", value: d?.instructors ?? 0, icon: UserSquare2, ring: "ring-indigo-400/30", glow: "from-indigo-400/15 to-indigo-500/5", iconTone: "text-indigo-600" },
    { label: "Administradores", value: d?.admins ?? 0, icon: ShieldCheck, ring: "ring-violet-400/30", glow: "from-violet-400/15 to-violet-500/5", iconTone: "text-violet-600" },
    { label: "Aniversariantes do mês", value: d?.birthdays?.length ?? 0, icon: Cake, ring: "ring-pink-400/30", glow: "from-pink-400/15 to-pink-500/5", iconTone: "text-pink-600" },
    { label: "Folha do mês", value: formatCurrency(d?.payroll_month_total ?? 0), icon: Wallet, ring: "ring-amber-400/30", glow: "from-amber-400/15 to-amber-500/5", iconTone: "text-amber-600" },
  ];


  const MASKS: Record<string, (v: string) => string> = {
    cpf: maskCPF, phone: maskPhone, whatsapp: maskPhone, emergency_contact_phone: maskPhone, zip_code: maskCEP,
    state: (v) => v.toUpperCase().slice(0, 2),
  };
  const fld = (k: string, ph: string, extra?: any) => (
    <Input
      placeholder={ph}
      value={form[k] ?? ""}
      onChange={(e) => setForm({ ...form, [k]: MASKS[k] ? MASKS[k](e.target.value) : e.target.value })}
      {...extra}
    />
  );

  const createDialog = (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="bg-red-600 text-white hover:bg-red-500 shadow-xs">
          <Plus className="mr-2 h-4 w-4" /> Novo Colaborador
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Novo colaborador</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <section className="space-y-2">
            <div className="text-xs font-semibold uppercase text-muted-foreground">Identificação</div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {fld("full_name", "Nome completo *")}
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(ROLE_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fld("cpf", "CPF")}
              {fld("rg", "RG")}
              {fld("birth_date", "Data de nascimento", { type: "date" })}
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.gender ?? ""}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
              >
                <option value="">Sexo</option>
                <option value="masculino">Masculino</option>
                <option value="feminino">Feminino</option>
                <option value="outro">Outro</option>
                <option value="prefiro_nao_informar">Prefiro não informar</option>
              </select>
              {fld("nationality", "Nacionalidade")}
              {fld("admission_date", "Data de admissão", { type: "date" })}
            </div>
          </section>

          <section className="space-y-2">
            <div className="text-xs font-semibold uppercase text-muted-foreground">Contato</div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {fld("email", "E-mail", { type: "email" })}
              {fld("phone", "Telefone")}
              {fld("whatsapp", "WhatsApp")}
            </div>
          </section>

          <section className="space-y-2">
            <div className="text-xs font-semibold uppercase text-muted-foreground">Endereço</div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
              <Input
                placeholder="CEP"
                inputMode="numeric"
                value={form.zip_code ?? ""}
                onChange={(e) => setForm({ ...form, zip_code: maskCEP(e.target.value) })}
                onBlur={(e) => lookupCep(e.target.value)}
              />
              <div className="md:col-span-2">{fld("address_street", "Rua")}</div>
              {fld("address_number", "Nº")}
              {fld("address_neighborhood", "Bairro")}
              {fld("city", "Cidade")}
              {fld("state", "UF")}
            </div>
          </section>

          <section className="space-y-2">
            <div className="text-xs font-semibold uppercase text-muted-foreground">Contato de emergência</div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {fld("emergency_contact_name", "Nome do contato")}
              {fld("emergency_contact_phone", "Telefone")}
            </div>
          </section>

          <p className="text-xs text-muted-foreground">
            Após criar o cadastro você poderá completar graduação, confederação, documentos, permissões, agenda e financeiro na tela do colaborador.
          </p>
          <Button onClick={() => void onCreate()} disabled={creating} className="w-full bg-red-600 text-white hover:bg-red-500">
            {creating ? "Cadastrando…" : "Cadastrar colaborador"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  return (
    <DojoPageShell>
      {/* HERO PREMIUM */}
      <section className="dojo-hero relative overflow-hidden">
        <div aria-hidden className="dojo-hero-pattern pointer-events-none absolute inset-0" />
        <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-red-500 via-red-600 to-red-800" />

        <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 p-5 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:p-7 md:p-9">
          <div className="min-w-0 space-y-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-red-600">
              <Users className="h-3 w-3" /> Equipe
            </div>
            <h1 className="text-[22px] font-bold leading-tight tracking-tight text-neutral-950 sm:text-2xl md:text-[28px]">
              Sua equipe, com <span className="text-red-600">precisão de tatame</span>
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-neutral-600 md:text-base">
              Cadastre professores, instrutores, recepção e administrativo. Gerencie escalas, folha de pagamento, documentos e permissões em um único lugar.
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            <Button
              variant="outline"
              className="border-neutral-200 bg-white text-neutral-800 shadow-xs hover:bg-neutral-50 hover:text-neutral-950"
              onClick={async () => {
                const link = staffLink.data;
                if (!link) return;
                const url = `${window.location.origin}${link.path}`;
                try {
                  await navigator.clipboard.writeText(url);
                  toast.success("Link do Portal da Equipe copiado", { description: url });
                } catch {
                  toast.info("Link do Portal da Equipe", { description: url });
                }
              }}
            >
              Link do Portal da Equipe
            </Button>
            <Button variant="outline" asChild className="border-neutral-200 bg-white text-neutral-800 shadow-xs hover:bg-neutral-50 hover:text-neutral-950">
              <Link to="/dojo/app/team/schedules">Escalas</Link>
            </Button>
            <Button variant="outline" asChild className="border-neutral-200 bg-white text-neutral-800 shadow-xs hover:bg-neutral-50 hover:text-neutral-950">
              <Link to="/dojo/app/team/payroll">Folha</Link>
            </Button>
            {selectMode ? (
              <Button
                variant="outline"
                className="border-neutral-200 bg-white text-neutral-800 shadow-xs hover:bg-neutral-50 hover:text-neutral-950"
                onClick={exitSelectMode}
              >
                <X className="mr-2 h-4 w-4" /> Cancelar seleção
              </Button>
            ) : (
              <Button
                variant="outline"
                className="border-red-400/40 bg-red-500/10 text--700 hover:bg-red-500/20 hover:text-neutral-950"
                onClick={() => setSelectMode(true)}
              >
                <Trash2 className="mr-2 h-4 w-4" /> Excluir
              </Button>
            )}

            {createDialog}
          </div>
        </div>
      </section>

      {/* Dashboard cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className={`group relative overflow-hidden rounded-2xl border border-neutral-200/70 bg-white p-4 shadow-sm ring-1 ${c.ring} transition-all hover:-translate-y-0.5 hover:shadow-md`}
            >
              <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${c.glow} opacity-70`} aria-hidden />
              <div className="relative flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{c.label}</div>
                  <div className="mt-1.5 font-display text-xl font-black leading-none tabular-nums text-neutral-900 md:text-2xl">{c.value}</div>
                </div>
                <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/70 ring-1 ring-inset ring-neutral-200/70 ${c.iconTone}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Barra de seleção em massa */}
      {selectMode && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-red-200 bg-red-50/70 p-3 shadow-sm">
          <Checkbox
            checked={filtered.length > 0 && filtered.every((m: any) => selected.includes(m.id))}
            onCheckedChange={(v) =>
              setSelected(v ? filtered.map((m: any) => m.id) : [])
            }
            aria-label="Selecionar todos os colaboradores listados"
          />
          <span className="text-sm font-medium text-neutral-800">
            {selected.length === 0
              ? "Selecione os colaboradores a excluir"
              : `${selected.length} selecionado(s)`}
          </span>
          <div className="ml-auto flex gap-2">
            <Button variant="outline" size="sm" onClick={exitSelectMode}>
              Cancelar
            </Button>
            <Button
              size="sm"
              className="bg-red-600 text-white hover:bg-red-500"
              disabled={selected.length === 0 || purgeBusy}
              onClick={() => setConfirmPurge(true)}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Excluir selecionados
            </Button>
          </div>
        </div>
      )}

      <AlertDialog open={confirmPurge} onOpenChange={setConfirmPurge}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {selected.length} colaborador(es)?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação é definitiva. Todos os registros dos colaboradores selecionados serão
              apagados: folha de pagamento, pagamentos, presenças, documentos, assinaturas,
              histórico, contratos e o acesso ao Portal da Equipe. Não é possível desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={purgeBusy}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-500"
              disabled={purgeBusy}
              onClick={(e) => {
                e.preventDefault();
                void onPurge();
              }}
            >
              {purgeBusy ? "Excluindo..." : "Confirmar exclusão"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Filters */}
      <div className="flex flex-col gap-2 rounded-2xl border border-neutral-200/70 bg-white/80 p-3 shadow-sm sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative w-full min-w-0 flex-1 sm:min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome, e-mail, CPF..."
            className="pl-10 border-neutral-200 bg-white focus-visible:ring-red-500/40"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={roleFilter} onValueChange={setRoleFilter}>
          <SelectTrigger className="w-[180px] rounded-xl"><SelectValue placeholder="Cargo" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os cargos</SelectItem>
            {Object.entries(ROLE_LABELS).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[160px] rounded-xl"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            {Object.entries(STATUS_LABELS).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* List */}
      <div className="overflow-hidden rounded-2xl border border-neutral-200/70 bg-white shadow-sm">
        {list.isLoading && (
          <div className="p-10 text-center text-sm text-muted-foreground">Carregando colaboradores…</div>
        )}
        {!list.isLoading && filtered.length === 0 && (
          <div className="relative overflow-hidden p-10 text-center">
            <div aria-hidden className="absolute -right-16 -top-16 h-40 w-40 rounded-full bg-red-500/10 blur-2xl" />
            <div className="relative">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/10 ring-1 ring-red-500/30">
                <Users className="h-6 w-6 text-red-600" />
              </div>
              <p className="mt-3 text-sm font-semibold">Nenhum colaborador encontrado</p>
              <p className="text-xs text-muted-foreground">Comece cadastrando um novo colaborador.</p>
            </div>
          </div>
        )}
        {filtered.map((m: any) => (
          <div
            key={m.id}
            className="group flex flex-wrap items-center gap-3 border-b border-neutral-200/70 p-3 transition-colors last:border-0 hover:bg-red-50/40"
          >
            {selectMode && (
              <Checkbox
                checked={selected.includes(m.id)}
                onCheckedChange={() => toggleSelected(m.id)}
                aria-label={`Selecionar ${m.full_name}`}
              />
            )}
            <Avatar className="h-11 w-11 ring-2 ring-white shadow-sm">
              <AvatarImage src={m.photo_url ?? undefined} />
              <AvatarFallback className="dojo-hero-icon font-bold text-white">
                {m.full_name?.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 basis-[calc(100%-3.75rem)] sm:basis-auto">
              <Link
                to="/dojo/app/team/$id"
                params={{ id: m.id }}
                className="block truncate font-semibold tracking-tight text-neutral-900 hover:text-red-600 hover:underline"
              >
                {m.full_name}
              </Link>
              <div className="truncate text-xs text-muted-foreground">
                <span className="font-medium text-neutral-700">{ROLE_LABELS[m.role] ?? m.role}</span>
                {m.email ? ` · ${m.email}` : ""}
                {m.phone ? ` · ${m.phone}` : ""}
              </div>
            </div>
            <Select value={m.status} onValueChange={(v) => onStatusChange(m.id, v)}>
              <SelectTrigger
                className={`h-9 w-full rounded-full border px-3 text-xs font-medium sm:w-[150px] ${STATUS_COLORS[m.status] ?? ""}`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(STATUS_LABELS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" className="w-full bg-red-600 text-white hover:bg-red-500 sm:w-auto" asChild>
              <Link to="/dojo/app/team/$id" params={{ id: m.id }}>Abrir</Link>
            </Button>
          </div>
        ))}
      </div>
    </DojoPageShell>
  );
}

