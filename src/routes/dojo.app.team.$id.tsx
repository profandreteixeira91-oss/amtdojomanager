import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import {
  AlertTriangle, ArrowLeft, Award, Briefcase, Building2, CalendarCheck, CalendarDays, Camera, CheckCircle2, Clock,
  FileText, History, IdCard, KeyRound, LayoutDashboard, Mail as MailIcon, MapPin, MessageSquare, MoreHorizontal,
  NotebookPen, Pencil, Phone, PhoneOff, Plane, Plus, Printer, Receipt, RefreshCw, Scale, ShieldCheck, Sparkles, UserX,
  User as UserIcon, Users, Wallet,
} from "lucide-react";

import {
  getTeamMember, listPayments, listTeamDocuments, listTeamHistory, updateTeamMemberStatus, upsertTeamMember,
} from "@/lib/dojo/team.functions";
import { listTeamSchedule } from "@/lib/dojo/team-schedule.functions";
import { listClasses } from "@/lib/dojo/schedule.functions";
import { listDojoBelts } from "@/lib/dojo/dojo.functions";
import { STAFF_MODULES, effectiveStaffPermissions } from "@/lib/dojo/staff-modules";
import { supabase } from "@/integrations/supabase/client";
import { addDaysISO, brDate, dayISO, todayISO } from "@/lib/dates";
import { formatBeltFull } from "@/lib/dojo/degree-label";
import { modalityLabel } from "@/lib/dojo/modalities";
import { openBrandedPrintDocument, kvTable } from "@/lib/dojo/print-document";
import { useDojoBranding } from "@/hooks/useDojoBranding";
import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BeltAuto } from "@/components/dojo/BeltSpecVisual";
import { StudentPhotoCapture } from "@/components/dojo/StudentPhotoCapture";
import { SectionErrorBoundary } from "@/components/dojo/SectionErrorBoundary";
import { TeamContracts } from "@/components/dojo/TeamContracts";
import { PermissionsTab } from "@/components/dojo/team/PermissionsTab";
import {
  EmptyState, Info, InfoGrid, Kpi, MiniStat, MoreLink, Panel, SectionNav, SubNav, type NavItem,
} from "@/components/dojo/student-profile/ui";
import { EditMemberDialog, type MemberEditPart } from "@/components/dojo/team-profile/EditMemberDialog";
import { PayrollConfigDialog } from "@/components/dojo/team-profile/PayrollConfigDialog";
import { PaymentDialog } from "@/components/dojo/team-profile/PaymentDialog";
import { MemberPayments } from "@/components/dojo/team-profile/MemberPayments";
import { MemberDocuments } from "@/components/dojo/team-profile/MemberDocuments";
import { MemberClasses, MemberUpcoming, UpcomingClassRow, teachesOccurrence } from "@/components/dojo/team-profile/MemberSchedule";
import { HistoryItem, MemberHistory } from "@/components/dojo/team-profile/MemberHistory";
import { MemberPayslips } from "@/components/dojo/team-profile/MemberPayslips";
import { MemberLabor } from "@/components/dojo/team-profile/MemberLabor";
import { TerminationDialog } from "@/components/dojo/team-profile/TerminationDialog";
import { employmentLabel } from "@/lib/dojo/hr/payroll-calc";
import { payDateFor, payDayRuleLabel } from "@/lib/dojo/hr/business-days";
import {
  GENDER_LABEL, MARITAL_LABEL, PIX_KEY_TYPES, STATUS_OPTIONS, STATUS_TONE, brl, durationLabel, memberModalities,
  paymentTypeLabel, payrollFields, payrollSummary, roleLabel, statusLabel, whatsAppUrl,
} from "@/components/dojo/team-profile/labels";

// ============ Seções e subseções (ficam na URL: ?aba=…&sub=…) ============
const SECTION_KEYS = ["geral", "cadastro", "acesso", "agenda", "financeiro", "documentos", "historico"] as const;
type SectionKey = (typeof SECTION_KEYS)[number];

const SUBSECTIONS: Record<SectionKey, NavItem<string>[]> = {
  geral: [],
  cadastro: [
    { key: "dados", label: "Dados pessoais", icon: UserIcon },
    { key: "profissional", label: "Profissional", icon: Briefcase },
  ],
  acesso: [],
  agenda: [
    { key: "aulas", label: "Próximas aulas", icon: CalendarDays },
    { key: "turmas", label: "Turmas", icon: Users },
  ],
  financeiro: [
    { key: "remuneracao", label: "Remuneração", icon: Wallet },
    { key: "lancamentos", label: "Lançamentos", icon: Receipt },
    { key: "holerites", label: "Holerites", icon: FileText },
    { key: "ferias", label: "Férias e 13º", icon: Plane },
  ],
  documentos: [
    { key: "arquivos", label: "Arquivos", icon: FileText },
    { key: "contratos", label: "Contratos", icon: NotebookPen },
  ],
  historico: [],
};

const searchSchema = z.object({
  aba: z.enum(SECTION_KEYS).optional().catch(undefined),
  sub: z.string().max(30).optional().catch(undefined),
});

export const Route = createFileRoute("/dojo/app/team/$id")({
  head: () => ({ meta: [{ title: "Colaborador — Equipe" }] }),
  validateSearch: (s) => searchSchema.parse(s),
  component: TeamMemberDetail,
  errorComponent: ({ error, reset }) => (
    <ProfileError message={error instanceof Error ? error.message : String(error)} onRetry={reset} />
  ),
});

function ProfileError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mx-auto max-w-lg space-y-3 rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
      <AlertTriangle className="mx-auto h-6 w-6 text-red-600" />
      <div className="text-sm font-semibold text-red-800">Não foi possível abrir a ficha deste colaborador.</div>
      <div className="break-words text-xs text-red-700">{message}</div>
      <div className="flex justify-center gap-2">
        <Button size="sm" variant="outline" onClick={onRetry}><RefreshCw className="mr-1.5 h-4 w-4" /> Tentar de novo</Button>
        <Button size="sm" variant="ghost" asChild><Link to="/dojo/app/team">Voltar para Equipe</Link></Button>
      </div>
    </div>
  );
}

const daysBetween = (from: string, to: string) =>
  Math.max(0, Math.round((new Date(`${to}T12:00:00Z`).getTime() - new Date(`${from}T12:00:00Z`).getTime()) / 86400000));

function TeamMemberDetail() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: branding } = useDojoBranding();

  const getFn = useServerFn(getTeamMember);
  const saveFn = useServerFn(upsertTeamMember);
  const statusFn = useServerFn(updateTeamMemberStatus);
  const listPayFn = useServerFn(listPayments);
  const listDocsFn = useServerFn(listTeamDocuments);
  const historyFn = useServerFn(listTeamHistory);
  const beltsFn = useServerFn(listDojoBelts);
  const scheduleFn = useServerFn(listTeamSchedule);
  const classesFn = useServerFn(listClasses);

  const today = todayISO();
  const range = useMemo(() => ({ from: today, to: addDaysISO(today, 27) }), [today]);

  const q = useQuery({ queryKey: ["team-member", id], queryFn: () => getFn({ data: { id } }) });
  const payments = useQuery({ queryKey: ["team-member-payments", id], queryFn: () => listPayFn({ data: { member_id: id } }) });
  const docs = useQuery({ queryKey: ["team-member-docs", id], queryFn: () => listDocsFn({ data: { member_id: id } }) });
  const history = useQuery({ queryKey: ["team-member-history", id], queryFn: () => historyFn({ data: { member_id: id } }) });
  const belts = useQuery({ queryKey: ["dojo-belts"], queryFn: () => beltsFn(), staleTime: 300_000 });
  const schedule = useQuery({
    queryKey: ["teacher-schedule", id, range.from, range.to],
    queryFn: () => scheduleFn({ data: { from: range.from, to: range.to, teacher_id: id } }),
    staleTime: 60_000,
  });
  const classes = useQuery({ queryKey: ["dojo-classes"], queryFn: () => classesFn(), staleTime: 60_000 });

  // Mudanças feitas em outra aba (ou pelo próprio colaborador) aparecem sem recarregar.
  useEffect(() => {
    if (!id) return;
    const channel = supabase.channel(`team-member-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "dojo_team_members", filter: `id=eq.${id}` },
        () => qc.invalidateQueries({ queryKey: ["team-member", id] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "dojo_team_payroll_config", filter: `member_id=eq.${id}` },
        () => qc.invalidateQueries({ queryKey: ["team-member", id] }))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "dojo_team_history", filter: `member_id=eq.${id}` },
        () => qc.invalidateQueries({ queryKey: ["team-member-history", id] }))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id, qc]);

  // ---- navegação por seção (URL) ----
  const section: SectionKey = search.aba ?? "geral";
  const subs = SUBSECTIONS[section];
  const sub = subs.some((x) => x.key === search.sub) ? (search.sub as string) : subs[0]?.key ?? "";
  const go = (aba: SectionKey, subKey?: string, opts?: { scroll?: boolean }) => {
    navigate({
      to: "/dojo/app/team/$id",
      params: { id },
      search: { aba: aba === "geral" ? undefined : aba, sub: subKey },
      replace: true,
      resetScroll: false,
    });
    if (opts?.scroll) {
      setTimeout(() => document.getElementById("perfil-secoes")?.scrollIntoView({ behavior: "smooth", block: "start" }), 40);
    }
  };

  // ---- diálogos ----
  const [editPart, setEditPart] = useState<MemberEditPart | null>(null);
  const [payrollOpen, setPayrollOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [confirmTerminate, setConfirmTerminate] = useState(false);
  const [terminationOpen, setTerminationOpen] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  const invalidateMember = () => {
    qc.invalidateQueries({ queryKey: ["team-member", id] });
    qc.invalidateQueries({ queryKey: ["team-members"] });
    qc.invalidateQueries({ queryKey: ["team-dashboard"] });
    qc.invalidateQueries({ queryKey: ["team-member-history", id] });
  };
  const invalidatePayments = () => {
    qc.invalidateQueries({ queryKey: ["team-member-payments", id] });
    qc.invalidateQueries({ queryKey: ["team-payments"] });
    qc.invalidateQueries({ queryKey: ["payroll-month"] });
    qc.invalidateQueries({ queryKey: ["team-dashboard"] });
    qc.invalidateQueries({ queryKey: ["dojo-expenses"] });
    qc.invalidateQueries({ queryKey: ["dojo-finance"] });
    qc.invalidateQueries({ queryKey: ["team-member-history", id] });
  };

  const m = (q.data?.member ?? null) as any;
  const payroll = (q.data?.payroll ?? null) as any;
  const payRows = (payments.data ?? []) as any[];
  const docRows = (docs.data ?? []) as any[];
  const histRows = (history.data ?? []) as any[];
  const occurrences = (schedule.data ?? []) as any[];
  const myClasses = useMemo(
    () => ((classes.data ?? []) as any[]).filter((c) => c.teacher_id === id),
    [classes.data, id],
  );

  // ---- métricas ----
  const monthKey = today.slice(0, 7);
  const liveRows = payRows.filter((p) => p.status !== "canceled");
  const paidThisMonth = liveRows
    .filter((p) => p.status === "paid" && p.kind !== "discount" && p.paid_at && dayISO(p.paid_at).startsWith(monthKey))
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  const pendingRows = liveRows.filter((p) => p.status === "pending" && p.kind !== "discount");
  const pendingTotal = pendingRows.reduce((s, p) => s + Number(p.amount || 0), 0);
  const overdueRows = pendingRows.filter((p) => p.due_date && String(p.due_date).slice(0, 10) < today);
  const lastPaid = liveRows
    .filter((p) => p.status === "paid" && p.paid_at)
    .sort((a, b) => String(b.paid_at).localeCompare(String(a.paid_at)))[0] ?? null;
  const teaching = occurrences.filter((o) => teachesOccurrence(o, id));
  const week = teaching.filter((o) => String(o.occurrence_date) <= addDaysISO(today, 6));
  const nextClasses = occurrences.filter((o) => o.status !== "canceled").slice(0, 4);
  const activeClasses = myClasses.filter((c) => c.status !== "inactive");

  if (q.isLoading) return <LoadingState />;
  if (q.isError) return <ProfileError message={(q.error as Error)?.message ?? "Erro ao carregar."} onRetry={() => q.refetch()} />;
  if (!m) {
    return (
      <div className="mx-auto max-w-lg space-y-3 rounded-2xl border border-neutral-200 bg-white p-6 text-center">
        <UserX className="mx-auto h-7 w-7 text-neutral-300" />
        <div className="text-sm font-semibold text-neutral-800">Colaborador não encontrado.</div>
        <Button size="sm" variant="outline" asChild><Link to="/dojo/app/team">Voltar para Equipe</Link></Button>
      </div>
    );
  }

  const status = m.status ?? "active";
  const isTerminated = status === "terminated";
  const isCltMember = payroll?.employment_type === "clt" || payroll?.employment_type === "apprentice";
  const hasLogin = !!m.user_id;
  const portalActive = hasLogin && status === "active";
  const since = m.admission_date ? String(m.admission_date).slice(0, 10) : null;
  const sinceDays = since ? daysBetween(since, today) : 0;
  const age = m.birth_date ? Math.floor(daysBetween(String(m.birth_date).slice(0, 10), today) / 365.25) : null;
  const modalities = memberModalities(m.modalities);
  const belt = ((belts.data ?? []) as any[]).find((b) => b.id === m.belt_id) ?? null;
  const whatsappLink = whatsAppUrl(m.whatsapp) ?? whatsAppUrl(m.phone);
  const emailLink = m.email ? `mailto:${m.email}` : null;
  const perms = effectiveStaffPermissions(m.permissions, m.role);
  const canWrite = STAFF_MODULES.filter((x) => perms[x.key] === "write");
  const canRead = STAFF_MODULES.filter((x) => perms[x.key] === "read");
  const docCount = docRows.length;

  const changeStatus = async (next: string) => {
    if (next === status) return;
    if (next === "terminated" && !confirmTerminate) return setConfirmTerminate(true);
    setConfirmTerminate(false);
    setStatusBusy(true);
    try {
      const r: any = await statusFn({ data: { id, status: next as any } });
      toast.success(`Situação: ${statusLabel(next)}`, {
        description: r?.hasLogin
          ? r.portalActive ? "Acesso ao Portal da Equipe liberado." : "Acesso ao Portal da Equipe suspenso enquanto não estiver Ativo."
          : undefined,
      });
      invalidateMember();
    } catch (e: any) { toast.error(e.message); }
    finally { setStatusBusy(false); }
  };

  const savePhoto = async (url: string | null) => {
    try {
      await saveFn({ data: { id, full_name: m.full_name, photo_url: url } });
      toast.success(url ? "Foto atualizada" : "Foto removida");
      invalidateMember();
      if (url) setPhotoOpen(false);
    } catch (e: any) { toast.error(e.message); }
  };

  const printProfile = () => {
    const address = [
      [m.address_street, m.address_number].filter(Boolean).join(", "), m.address_complement, m.address_neighborhood,
      [m.city, m.state].filter(Boolean).join("/"), m.zip_code,
    ].filter(Boolean).join(" · ");
    openBrandedPrintDocument({
      branding,
      title: "Ficha do Colaborador",
      subtitle: m.full_name,
      documentId: String(m.id).slice(0, 8).toUpperCase(),
      footerLeft: "Documento interno",
      sections: [
        {
          title: "Identificação",
          html: kvTable([
            ["Nome", m.full_name], ["Nascimento", m.birth_date ? `${brDate(m.birth_date)}${age != null ? ` (${age} anos)` : ""}` : null],
            ["CPF", m.cpf], ["RG", m.rg], ["Gênero", GENDER_LABEL[m.gender] ?? m.gender],
            ["Estado civil", MARITAL_LABEL[m.marital_status] ?? m.marital_status], ["Nacionalidade", m.nationality],
            ["Escolaridade", m.education_level], ["Mãe", m.mother_name], ["Pai", m.father_name],
          ]),
        },
        {
          title: "Contato",
          html: kvTable([
            ["Telefone", m.phone], ["WhatsApp", m.whatsapp], ["E-mail", m.email], ["Endereço", address],
            ["Emergência", [m.emergency_contact_name, m.emergency_contact_relation ? `(${m.emergency_contact_relation})` : null, m.emergency_contact_phone].filter(Boolean).join(" ")],
          ]),
        },
        {
          title: "Profissional",
          html: kvTable([
            ["Cargo", roleLabel(m.role)], ["Situação", statusLabel(status)], ["Admissão", since ? brDate(since) : null],
            ["Desligamento", m.termination_date ? brDate(m.termination_date) : null], ["CREF / registro", m.professional_registry],
            ["Modalidades", modalities.map(modalityLabel).join(", ")], ["Especialidades", m.specialties],
            ["Graduação", belt ? formatBeltFull(belt.name, belt.modality, m.belt_grade ?? 0) : null],
            ["Federação", [m.confederation_name, m.confederation_number].filter(Boolean).join(" · ")],
            ["Remuneração", payroll ? `${paymentTypeLabel(payroll.payment_type)}${payrollSummary(payroll) ? ` · ${payrollSummary(payroll)}` : ""}` : null],
          ]),
        },
      ],
    });
  };

  // ---- alertas acionáveis ----
  type Alert = { key: string; tone: "danger" | "warn" | "info"; icon: any; title: string; text?: string; action?: { label: string; onClick: () => void } };
  const alerts: Alert[] = [];
  if (isTerminated) {
    alerts.push({
      key: "terminated", tone: "danger", icon: UserX,
      title: `Colaborador desligado${m.termination_date ? ` em ${brDate(m.termination_date)}` : ""}`,
      text: "Sem acesso ao Portal da Equipe e fora da folha. O histórico fica guardado.",
      action: { label: "Reativar", onClick: () => void changeStatus("active") },
    });
  } else if (status !== "active") {
    alerts.push({
      key: "away", tone: "warn", icon: Clock, title: `Situação: ${statusLabel(status)}`,
      text: hasLogin ? "O acesso ao Portal da Equipe fica suspenso até voltar a Ativo." : undefined,
      action: { label: "Marcar como Ativo", onClick: () => void changeStatus("active") },
    });
  }
  if (!isTerminated && !hasLogin) {
    alerts.push({
      key: "login", tone: "info", icon: KeyRound, title: "Sem acesso ao Portal da Equipe",
      text: m.email ? "Crie o login para ele registrar presença, graduações e consultar a agenda." : "Cadastre o e-mail para poder criar o login.",
      action: m.email
        ? { label: "Criar login", onClick: () => go("acesso", undefined, { scroll: true }) }
        : { label: "Cadastrar e-mail", onClick: () => setEditPart("dados") },
    });
  }
  if (!isTerminated && !payroll) {
    alerts.push({
      key: "payroll", tone: "warn", icon: Wallet, title: "Remuneração não configurada",
      text: "Sem ela, a Folha de Pagamento não calcula o valor a pagar.",
      action: { label: "Configurar", onClick: () => setPayrollOpen(true) },
    });
  }
  if (overdueRows.length > 0) {
    const total = overdueRows.reduce((s, p) => s + Number(p.amount || 0), 0);
    alerts.push({
      key: "overdue", tone: "danger", icon: Receipt,
      title: `${overdueRows.length} ${overdueRows.length === 1 ? "pagamento vencido" : "pagamentos vencidos"} · ${brl(total)}`,
      action: { label: "Ver lançamentos", onClick: () => go("financeiro", "lancamentos", { scroll: true }) },
    });
  }
  if (!isTerminated && !m.phone && !m.whatsapp) {
    alerts.push({
      key: "phone", tone: "info", icon: PhoneOff, title: "Sem telefone cadastrado",
      action: { label: "Adicionar", onClick: () => setEditPart("dados") },
    });
  }

  const navItems: NavItem<SectionKey>[] = [
    { key: "geral", label: "Visão geral", icon: LayoutDashboard },
    { key: "cadastro", label: "Cadastro", icon: IdCard },
    { key: "acesso", label: "Acesso ao portal", icon: ShieldCheck },
    { key: "agenda", label: "Agenda", icon: CalendarDays, badge: week.length || null },
    {
      key: "financeiro", label: "Remuneração e pagamentos", icon: Wallet,
      badge: overdueRows.length || pendingRows.length || null, badgeTone: overdueRows.length ? "danger" : "neutral",
    },
    { key: "documentos", label: "Documentos", icon: FileText, badge: docCount || null },
    { key: "historico", label: "Histórico", icon: History },
  ];

  const payrollInfo = payroll ? payrollFields(payroll.payment_type) : null;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* ================= HERO ================= */}
      <section className="dojo-hero relative overflow-hidden">
        <div aria-hidden className="dojo-hero-pattern pointer-events-none absolute inset-0" />
        <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-red-500 via-red-600 to-red-800" />

        <div className="relative flex flex-col gap-5 p-5 sm:p-7">
          <Link
            to="/dojo/app/team"
            className="inline-flex w-fit items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-600 shadow-xs transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Equipe
          </Link>

          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-4 sm:gap-5">
              <button
                type="button"
                onClick={() => setPhotoOpen(true)}
                title="Trocar foto"
                aria-label="Trocar foto"
                className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-4 border-white bg-white shadow-md ring-1 ring-neutral-200 sm:h-24 sm:w-24"
              >
                {m.photo_url ? (
                  <img src={m.photo_url} alt={m.full_name} className="h-full w-full object-cover" />
                ) : (
                  <div className="dojo-hero-icon grid h-full w-full place-items-center text-2xl font-bold text-white">
                    {initials(m.full_name)}
                  </div>
                )}
                <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition group-hover:opacity-100">
                  <Camera className="h-5 w-5" />
                </span>
              </button>

              <div className="min-w-0 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-red-600">
                  <Briefcase className="h-3 w-3" /> {roleLabel(m.role)}
                </div>
                <h1 className="break-words text-[22px] font-bold leading-tight tracking-tight text-neutral-950 sm:text-2xl md:text-[28px]">
                  {m.full_name}
                </h1>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-600">
                  <StatusPill status={status} />
                  <HeroChip icon={KeyRound}>{portalActive ? "Portal liberado" : hasLogin ? "Portal suspenso" : "Sem login"}</HeroChip>
                  {since && <HeroChip icon={Clock}>{durationLabel(sinceDays)} de casa</HeroChip>}
                  {modalities.length > 0 && <HeroChip icon={Award}>{modalities.slice(0, 3).map(modalityLabel).join(", ")}</HeroChip>}
                  {m.city && <HeroChip icon={MapPin}>{m.city}{m.state ? `/${m.state}` : ""}</HeroChip>}
                </div>
              </div>
            </div>

            {belt && (
              <button
                type="button"
                onClick={() => go("cadastro", "profissional", { scroll: true })}
                className="hidden shrink-0 items-center gap-3 rounded-2xl border border-neutral-200/80 bg-white/80 p-3 shadow-xs transition hover:border-red-200 md:flex"
                title="Ver dados profissionais"
              >
                <div className="text-right">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">{modalityLabel(belt.modality)}</div>
                  <div className="text-sm font-semibold text-neutral-900">{formatBeltFull(belt.name, belt.modality, m.belt_grade ?? 0)}</div>
                </div>
                {/* A faixa tem largura própria (220px): reduzida em escala para caber no cartão. */}
                <div className="h-[24px] w-[154px] shrink-0 overflow-hidden">
                  <div className="h-8 w-[220px] origin-top-left scale-[0.7]">
                    <BeltAuto belt={belt} degree={m.belt_grade ?? 0} className="w-full" />
                  </div>
                </div>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setEditPart("dados")} className="shadow-sm">
              <Pencil className="mr-1.5 h-4 w-4" /> Editar dados
            </Button>
            {whatsappLink && (
              <Button size="sm" variant="outline" asChild className="border-emerald-200 bg-white text-emerald-700 shadow-xs hover:bg-emerald-50 hover:text-emerald-800">
                <a href={whatsappLink} target="_blank" rel="noopener noreferrer"><MessageSquare className="mr-1.5 h-4 w-4" /> WhatsApp</a>
              </Button>
            )}
            {!isTerminated && (
              <Button size="sm" variant="outline" className="border-neutral-200 bg-white text-neutral-800 shadow-xs hover:bg-neutral-50" onClick={() => setPaymentOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" /> Lançamento
              </Button>
            )}
            {isTerminated && (
              <Button size="sm" variant="outline" disabled={statusBusy} onClick={() => void changeStatus("active")} className="border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100">
                <RefreshCw className="mr-1.5 h-4 w-4" /> Reativar
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="border-neutral-200 bg-white text-neutral-800 shadow-xs hover:bg-neutral-50">
                  <MoreHorizontal className="mr-1.5 h-4 w-4" /> Mais ações
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-60">
                <DropdownMenuItem onClick={() => setEditPart("profissional")}>
                  <Briefcase className="mr-2 h-4 w-4" /> Dados profissionais
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setPayrollOpen(true)}>
                  <Wallet className="mr-2 h-4 w-4" /> Remuneração
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => go("acesso", undefined, { scroll: true })}>
                  <ShieldCheck className="mr-2 h-4 w-4" /> Login e permissões
                </DropdownMenuItem>
                <DropdownMenuItem onClick={printProfile}>
                  <Printer className="mr-2 h-4 w-4" /> Ficha em PDF
                </DropdownMenuItem>
                {emailLink && (
                  <DropdownMenuItem asChild>
                    <a href={emailLink}><MailIcon className="mr-2 h-4 w-4" /> Enviar e-mail</a>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[11px] text-muted-foreground">Situação</DropdownMenuLabel>
                {STATUS_OPTIONS.filter(([k]) => k !== "terminated").map(([k, l]) => (
                  <DropdownMenuItem key={k} disabled={statusBusy || k === status} onClick={() => void changeStatus(k)}>
                    <span className={cn("mr-2 h-2 w-2 rounded-full", STATUS_TONE[k]?.dot)} />
                    {l}
                    {k === status && <CheckCircle2 className="ml-auto h-4 w-4 text-emerald-600" />}
                  </DropdownMenuItem>
                ))}
                {!isTerminated && isCltMember && (
                  <DropdownMenuItem className="text-red-600 focus:text-red-700" onClick={() => setTerminationOpen(true)}>
                    <Scale className="mr-2 h-4 w-4" /> Calcular rescisão e desligar
                  </DropdownMenuItem>
                )}
                {!isTerminated && (
                  <DropdownMenuItem className="text-red-600 focus:text-red-700" disabled={statusBusy} onClick={() => setConfirmTerminate(true)}>
                    <UserX className="mr-2 h-4 w-4" /> {isCltMember ? "Só desligar (sem rescisão)" : "Desligar colaborador"}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </section>

      {/* ================= ALERTAS ================= */}
      {alerts.length > 0 && (
        <div className="grid gap-2 md:grid-cols-2">
          {alerts.map((a) => (
            <div
              key={a.key}
              className={cn(
                "flex items-center gap-3 rounded-2xl border px-4 py-3",
                a.tone === "danger" ? "border-red-200 bg-red-50/70" : a.tone === "warn" ? "border-amber-200 bg-amber-50/70" : "border-sky-200 bg-sky-50/60",
              )}
            >
              <span className={cn(
                "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
                a.tone === "danger" ? "bg-red-100 text-red-600" : a.tone === "warn" ? "bg-amber-100 text-amber-700" : "bg-sky-100 text-sky-700",
              )}>
                <a.icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-neutral-900">{a.title}</div>
                {a.text && <div className="text-xs text-neutral-600">{a.text}</div>}
              </div>
              {a.action && (
                <Button size="sm" variant="outline" className="shrink-0 bg-white" disabled={statusBusy} onClick={a.action.onClick}>{a.action.label}</Button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ================= KPIs (linha deslizante no celular) ================= */}
      <div className="-mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-6 [&::-webkit-scrollbar]:hidden">
        <Kpi
          icon={Clock}
          label="Tempo de casa"
          value={since ? durationLabel(sinceDays) : "—"}
          hint={since ? `desde ${brDate(since)}` : "admissão não informada"}
          onClick={() => go("cadastro", "profissional", { scroll: true })}
        />
        <Kpi
          icon={CalendarCheck}
          label="Aulas em 7 dias"
          value={schedule.isLoading ? "…" : week.length}
          hint={schedule.isLoading ? undefined : `${teaching.length} nas próximas 4 semanas`}
          onClick={() => go("agenda", "aulas", { scroll: true })}
        />
        <Kpi
          icon={Users}
          label="Turmas"
          value={classes.isLoading ? "…" : activeClasses.length}
          hint="como titular"
          onClick={() => go("agenda", "turmas", { scroll: true })}
        />
        <Kpi
          icon={CheckCircle2}
          label="Pago neste mês"
          value={brl(paidThisMonth)}
          hint={lastPaid ? `último em ${brDate(lastPaid.paid_at)}` : "nenhum pagamento ainda"}
          onClick={() => go("financeiro", "lancamentos", { scroll: true })}
        />
        <Kpi
          icon={Receipt}
          label="A pagar"
          value={brl(pendingTotal)}
          hint={overdueRows.length ? `${overdueRows.length} vencido(s)` : pendingRows.length ? `${pendingRows.length} pendente(s)` : "tudo em dia"}
          tone={overdueRows.length ? "danger" : pendingRows.length ? "warn" : "ok"}
          onClick={() => go("financeiro", "lancamentos", { scroll: true })}
        />
        <Kpi
          icon={FileText}
          label="Documentos"
          value={docs.isLoading ? "…" : docCount}
          onClick={() => go("documentos", "arquivos", { scroll: true })}
        />
      </div>

      {/* ================= NAVEGAÇÃO ================= */}
      <SectionNav<SectionKey> id="perfil-secoes" items={navItems} value={section} onChange={(k) => go(k)} />
      {subs.length > 1 && <SubNav<string> items={subs} value={sub} onChange={(k) => go(section, k)} />}

      <SectionErrorBoundary key={`${section}:${sub}`} label={navItems.find((n) => n.key === section)?.label} resetKey={q.dataUpdatedAt}>
        {/* ================= VISÃO GERAL ================= */}
        {section === "geral" && (
          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Remuneração" icon={Wallet} action={<MoreLink onClick={() => go("financeiro", "remuneracao", { scroll: true })}>Detalhes</MoreLink>}>
              {payroll ? (
                <div className="space-y-3">
                  <div>
                    <div className="text-xs font-medium uppercase tracking-wide text-neutral-500">{employmentLabel(payroll.employment_type)} · {paymentTypeLabel(payroll.payment_type)}</div>
                    <div className="text-2xl font-black tracking-tight tabular-nums text-neutral-950">{payrollSummary(payroll) ?? "Valor não informado"}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-neutral-50 px-2.5 py-2">
                      <div className="text-neutral-500">Próximo pagamento</div>
                      <div className="font-semibold text-neutral-900">{brDate(payDateFor(today.slice(0, 7), payroll.pay_day_rule, payroll.pay_day))}</div>
                    </div>
                    <div className="rounded-lg bg-neutral-50 px-2.5 py-2">
                      <div className="text-neutral-500">PIX</div>
                      <div className="truncate font-semibold text-neutral-900">{payroll.pix_key || "não informado"}</div>
                    </div>
                  </div>
                  {!payroll.employment_type && (
                    <button type="button" onClick={() => setPayrollOpen(true)} className="text-xs font-semibold text-amber-700 hover:underline">
                      Defina o tipo de vínculo para calcular INSS, IRRF e FGTS
                    </button>
                  )}
                </div>
              ) : (
                <EmptyState
                  icon={Wallet}
                  title="Remuneração não configurada"
                  action={!isTerminated ? <Button size="sm" onClick={() => setPayrollOpen(true)}><Plus className="mr-1 h-4 w-4" /> Configurar</Button> : undefined}
                />
              )}
            </Panel>

            <Panel title="Pagamentos" icon={Receipt} action={<MoreLink onClick={() => go("financeiro", "lancamentos", { scroll: true })}>Lançamentos</MoreLink>}>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <MiniStat label="Pago no mês" value={brl(paidThisMonth)} />
                  <MiniStat label="A pagar" value={brl(pendingTotal)} tone={overdueRows.length ? "danger" : pendingRows.length ? "warn" : "ok"} />
                </div>
                <dl className="space-y-1.5 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-neutral-500">Último pagamento</dt>
                    <dd className="text-right font-medium text-neutral-900">{lastPaid ? `${brDate(lastPaid.paid_at)} · ${brl(lastPaid.amount)}` : "—"}</dd>
                  </div>
                </dl>
                {!isTerminated && (
                  <Button size="sm" variant="outline" className="w-full" onClick={() => setPaymentOpen(true)}>
                    <Plus className="mr-1 h-4 w-4" /> Novo lançamento
                  </Button>
                )}
              </div>
            </Panel>

            <Panel title="Próximas aulas" icon={CalendarDays} action={<MoreLink onClick={() => go("agenda", "aulas", { scroll: true })}>Agenda</MoreLink>}>
              {schedule.isLoading ? (
                <div className="space-y-2"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></div>
              ) : nextClasses.length === 0 ? (
                <EmptyState icon={CalendarDays} title="Nenhuma aula nas próximas 4 semanas" />
              ) : (
                <ul className="space-y-2.5">
                  {nextClasses.map((o) => (
                    <li key={o.occurrence_id}>
                      <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-500">{shortDay(o.occurrence_date, today)}</div>
                      <UpcomingClassRow o={o} memberId={id} compact />
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title="Profissional" icon={Briefcase} action={<EditBtn onClick={() => setEditPart("profissional")} />}>
              <div className="space-y-3">
                {belt ? (
                  <div className="space-y-1.5">
                    <div className="w-full max-w-[260px] overflow-hidden"><BeltAuto belt={belt} degree={m.belt_grade ?? 0} className="w-full" /></div>
                    <div className="text-sm font-semibold text-neutral-900">{formatBeltFull(belt.name, belt.modality, m.belt_grade ?? 0)}</div>
                  </div>
                ) : null}
                <dl className="space-y-1.5 text-sm">
                  <Row label="Cargo" value={roleLabel(m.role)} />
                  <Row label="Admissão" value={since ? brDate(since) : null} />
                  <Row label="Registro" value={m.professional_registry} />
                </dl>
                {modalities.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {modalities.map((x) => (
                      <span key={x} className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-100">{modalityLabel(x)}</span>
                    ))}
                  </div>
                ) : (
                  <button type="button" onClick={() => setEditPart("profissional")} className="text-xs font-semibold text-red-600 hover:underline">
                    + Informar modalidades
                  </button>
                )}
              </div>
            </Panel>

            <Panel title="Contato" icon={Phone} action={<EditBtn onClick={() => setEditPart("dados")} />}>
              <dl className="space-y-2.5 text-sm">
                <ContactLine label="Telefone" value={m.phone} href={whatsAppUrl(m.phone)} hrefLabel="WhatsApp" />
                {m.whatsapp && m.whatsapp !== m.phone && <ContactLine label="WhatsApp" value={m.whatsapp} href={whatsAppUrl(m.whatsapp)} hrefLabel="Conversar" />}
                <ContactLine label="E-mail" value={m.email} href={emailLink} hrefLabel="Escrever" />
                {(m.emergency_contact_name || m.emergency_contact_phone) && (
                  <ContactLine
                    label="Emergência"
                    value={[m.emergency_contact_name, m.emergency_contact_relation ? `(${m.emergency_contact_relation})` : null, m.emergency_contact_phone].filter(Boolean).join(" ")}
                    href={whatsAppUrl(m.emergency_contact_phone)}
                    hrefLabel="WhatsApp"
                  />
                )}
              </dl>
            </Panel>

            <Panel title="Portal da Equipe" icon={ShieldCheck} action={<MoreLink onClick={() => go("acesso", undefined, { scroll: true })}>Gerenciar</MoreLink>}>
              {!hasLogin ? (
                <EmptyState
                  icon={KeyRound}
                  title="Sem login"
                  hint={m.email ? "Crie o login para liberar o portal." : "Cadastre o e-mail para criar o login."}
                  action={!isTerminated ? (
                    <Button size="sm" onClick={() => (m.email ? go("acesso", undefined, { scroll: true }) : setEditPart("dados"))}>
                      {m.email ? "Criar login" : "Cadastrar e-mail"}
                    </Button>
                  ) : undefined}
                />
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <MiniStat label="Registra" value={canWrite.length} hint={canWrite.length === 1 ? "módulo" : "módulos"} />
                    <MiniStat label="Só consulta" value={canRead.length} hint={canRead.length === 1 ? "módulo" : "módulos"} />
                  </div>
                  <p className={cn("text-xs", portalActive ? "text-emerald-700" : "text-amber-700")}>
                    {portalActive ? "Acesso liberado." : "Acesso suspenso enquanto a situação não for Ativo."}
                  </p>
                  {canWrite.length + canRead.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {[...canWrite, ...canRead].slice(0, 6).map((x) => (
                        <span key={x.key} className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] text-neutral-600">{x.label}</span>
                      ))}
                      {canWrite.length + canRead.length > 6 && (
                        <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] text-neutral-500">+{canWrite.length + canRead.length - 6}</span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </Panel>

            <Panel
              title="Atividade recente"
              icon={Sparkles}
              className="lg:col-span-3"
              action={<MoreLink onClick={() => go("historico", undefined, { scroll: true })}>Histórico completo</MoreLink>}
            >
              {history.isLoading ? (
                <div className="space-y-2"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></div>
              ) : histRows.length === 0 ? (
                <EmptyState title="Nenhuma movimentação ainda" />
              ) : (
                <ol className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {histRows.slice(0, 6).map((h) => <HistoryItem key={h.id} h={h} />)}
                </ol>
              )}
              {m.notes && (
                <div className="mt-4 rounded-xl border border-amber-200/70 bg-amber-50/60 p-3 text-sm">
                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-800"><NotebookPen className="h-3.5 w-3.5" /> Observações internas</div>
                  <p className="line-clamp-3 whitespace-pre-wrap text-neutral-800">{m.notes}</p>
                </div>
              )}
            </Panel>
          </div>
        )}

        {/* ================= CADASTRO ================= */}
        {section === "cadastro" && sub === "dados" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Identificação" icon={UserIcon} action={<EditBtn onClick={() => setEditPart("dados")} />}>
              <InfoGrid>
                <Info label="Nome" value={m.full_name} wide />
                <Info label="Nascimento" value={m.birth_date ? `${brDate(m.birth_date)}${age != null ? ` · ${age} anos` : ""}` : null} />
                <Info label="Gênero" value={GENDER_LABEL[m.gender] ?? m.gender} />
                <Info label="CPF" value={m.cpf} />
                <Info label="RG" value={m.rg} />
                <Info label="Estado civil" value={MARITAL_LABEL[m.marital_status] ?? m.marital_status} />
                <Info label="Nacionalidade" value={m.nationality} />
                <Info label="Escolaridade" value={m.education_level} />
                <Info label="Nome da mãe" value={m.mother_name} />
                <Info label="Nome do pai" value={m.father_name} />
              </InfoGrid>
            </Panel>
            <Panel title="Contato" icon={Phone} action={<EditBtn onClick={() => setEditPart("dados")} />}>
              <InfoGrid>
                <Info label="Telefone" value={m.phone} />
                <Info label="WhatsApp" value={m.whatsapp} />
                <Info label="E-mail" value={m.email} wide />
              </InfoGrid>
              {hasLogin && <p className="mt-3 text-[11px] text-neutral-500">O e-mail é o login do Portal da Equipe.</p>}
            </Panel>
            <Panel title="Endereço" icon={MapPin} action={<EditBtn onClick={() => setEditPart("dados")} />}>
              <InfoGrid>
                <Info label="Logradouro" value={[m.address_street, m.address_number].filter(Boolean).join(", ")} wide />
                <Info label="Complemento" value={m.address_complement} />
                <Info label="Bairro" value={m.address_neighborhood} />
                <Info label="Cidade / UF" value={[m.city, m.state].filter(Boolean).join(" / ")} />
                <Info label="CEP" value={m.zip_code} />
              </InfoGrid>
            </Panel>
            <Panel title="Contato de emergência" icon={AlertTriangle} action={<EditBtn onClick={() => setEditPart("dados")} />}>
              <InfoGrid>
                <Info label="Nome" value={m.emergency_contact_name} />
                <Info label="Telefone" value={m.emergency_contact_phone} />
                <Info label="Parentesco" value={m.emergency_contact_relation} />
              </InfoGrid>
            </Panel>
            <Panel title="Observações internas" icon={NotebookPen} className="lg:col-span-2" description="Visíveis só para você." action={<EditBtn onClick={() => setEditPart("dados")} />}>
              {m.notes ? <p className="whitespace-pre-wrap text-sm text-neutral-800">{m.notes}</p> : <p className="text-sm text-neutral-300">—</p>}
            </Panel>
          </div>
        )}

        {section === "cadastro" && sub === "profissional" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Vínculo" icon={Building2} action={<EditBtn onClick={() => setEditPart("profissional")} />}>
              <InfoGrid>
                <Info label="Cargo" value={roleLabel(m.role)} />
                <Info label="Situação" value={statusLabel(status)} />
                <Info label="Admissão" value={since ? brDate(since) : null} />
                <Info label="Tempo de casa" value={since ? durationLabel(sinceDays) : null} />
                <Info label="Desligamento" value={m.termination_date ? brDate(m.termination_date) : null} />
                <Info label="CREF / registro" value={m.professional_registry} />
                <Info label="PIS/PASEP" value={m.pis_pasep} />
                <Info label="CBO" value={m.cbo} />
                <Info label="CTPS" value={[m.ctps_number, m.ctps_series].filter(Boolean).join(" / ")} />
              </InfoGrid>
            </Panel>
            <Panel title="Modalidades e graduação" icon={Award} action={<EditBtn onClick={() => setEditPart("profissional")} />}>
              <div className="space-y-3">
                {belt ? (
                  <div className="space-y-1.5">
                    <div className="w-full max-w-[260px] overflow-hidden"><BeltAuto belt={belt} degree={m.belt_grade ?? 0} className="w-full" /></div>
                    <div className="text-sm font-semibold text-neutral-900">{formatBeltFull(belt.name, belt.modality, m.belt_grade ?? 0)}</div>
                    <div className="text-[11px] uppercase tracking-wide text-neutral-500">{modalityLabel(belt.modality)}</div>
                  </div>
                ) : (
                  <p className="text-sm text-neutral-400">Graduação não informada.</p>
                )}
                <InfoGrid>
                  <Info label="Modalidades" value={modalities.map(modalityLabel).join(", ")} wide />
                  <Info label="Especialidades" value={m.specialties} wide />
                  <Info label="Federação" value={m.confederation_name} />
                  <Info label="Nº de registro" value={m.confederation_number} />
                </InfoGrid>
              </div>
            </Panel>
            <Panel title="Apresentação" icon={IdCard} className="lg:col-span-2" action={<EditBtn onClick={() => setEditPart("profissional")} />}>
              <InfoGrid>
                <Info label="Mini currículo" value={m.mini_resume ? <span className="whitespace-pre-wrap">{m.mini_resume}</span> : null} wide />
                <Info label="Biografia" value={m.biography ? <span className="whitespace-pre-wrap">{m.biography}</span> : null} wide />
              </InfoGrid>
            </Panel>
          </div>
        )}

        {/* ================= ACESSO ================= */}
        {section === "acesso" && (
          <PermissionsTab
            memberId={id}
            fullName={m.full_name}
            role={m.role}
            email={m.email}
            status={status}
            whatsappUrl={whatsappLink}
            linkedUserId={m.user_id}
            initialPermissions={(m.permissions ?? {}) as Record<string, "none" | "read" | "write">}
            onEditData={() => setEditPart("dados")}
          />
        )}

        {/* ================= AGENDA ================= */}
        {section === "agenda" && sub === "aulas" && (
          <MemberUpcoming memberId={id} occurrences={occurrences} loading={schedule.isLoading} />
        )}
        {section === "agenda" && sub === "turmas" && (
          <MemberClasses classes={myClasses} loading={classes.isLoading} />
        )}

        {/* ================= FINANCEIRO ================= */}
        {section === "financeiro" && sub === "remuneracao" && (
          payroll ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title="Como recebe"
                icon={Wallet}
                description="É o que a Folha de Pagamento e o “Calcular pela agenda” usam."
                action={<EditBtn onClick={() => setPayrollOpen(true)} />}
              >
                <InfoGrid>
                  <Info label="Vínculo" value={employmentLabel(payroll.employment_type)} />
                  <Info label="Tipo" value={paymentTypeLabel(payroll.payment_type)} />
                  <Info label="Data de pagamento" value={`${payDayRuleLabel(payroll.pay_day_rule, payroll.pay_day)} · próximo em ${brDate(payDateFor(today.slice(0, 7), payroll.pay_day_rule, payroll.pay_day))}`} wide />
                  {payrollInfo?.base_salary && <Info label="Salário mensal" value={payroll.base_salary != null ? brl(payroll.base_salary) : null} />}
                  {payrollInfo?.hourly_rate && <Info label="Valor por hora" value={payroll.hourly_rate != null ? brl(payroll.hourly_rate) : null} />}
                  {payrollInfo?.per_class_rate && <Info label="Valor por aula" value={payroll.per_class_rate != null ? brl(payroll.per_class_rate) : null} />}
                  {payrollInfo?.commission_percent && <Info label="Percentual" value={payroll.commission_percent != null ? `${String(payroll.commission_percent).replace(".", ",")}%` : null} />}
                  {payrollInfo?.commissions && (
                    <>
                      <Info label="Por matrícula" value={payroll.commission_on_enrollment != null ? brl(payroll.commission_on_enrollment) : null} />
                      <Info label="Por renovação" value={payroll.commission_on_renewal != null ? brl(payroll.commission_on_renewal) : null} />
                      <Info label="Por venda" value={payroll.commission_on_sale != null ? brl(payroll.commission_on_sale) : null} />
                    </>
                  )}
                  {["clt", "apprentice", "intern", "autonomous"].includes(payroll.employment_type) && (
                    <>
                      <Info label="Jornada" value={payroll.weekly_hours ? `${String(payroll.weekly_hours).replace(".", ",")} h/semana` : null} />
                      <Info label="Dependentes (IR)" value={String(payroll.ir_dependents ?? 0)} />
                    </>
                  )}
                  {["clt", "apprentice"].includes(payroll.employment_type) && (
                    <>
                      <Info label="Salário-família" value={payroll.family_allowance_children ? `${payroll.family_allowance_children} filho(s)` : "Não"} />
                      <Info label="Vale-transporte" value={payroll.transport_voucher ? `Sim${payroll.transport_voucher_cost != null ? ` · custo ${brl(payroll.transport_voucher_cost)}` : ""}` : "Não"} />
                    </>
                  )}
                  {payroll.employment_type === "autonomous" && <Info label="ISS retido" value={payroll.iss_rate != null ? `${String(payroll.iss_rate).replace(".", ",")}%` : "Não"} />}
                  {Array.isArray(payroll.recurring_items) && payroll.recurring_items.length > 0 && (
                    <Info
                      label="Itens fixos"
                      value={payroll.recurring_items.map((x: any) => `${x.type === "deduction" ? "−" : "+"} ${x.label} ${brl(x.amount)}`).join(" · ")}
                      wide
                    />
                  )}
                </InfoGrid>
              </Panel>
              <Panel title="Para pagar" icon={Receipt} action={<EditBtn onClick={() => setPayrollOpen(true)} />}>
                <InfoGrid>
                  <Info label="Chave PIX" value={payroll.pix_key ? `${payroll.pix_key}${payroll.pix_key_type ? ` (${PIX_KEY_TYPES[payroll.pix_key_type] ?? payroll.pix_key_type})` : ""}` : null} wide />
                  <Info label="Banco" value={payroll.bank_name} />
                  <Info label="Agência / conta" value={[payroll.bank_agency, payroll.bank_account].filter(Boolean).join(" / ")} />
                  <Info label="CPF/CNPJ" value={payroll.tax_id} />
                  <Info label="Observações" value={payroll.notes} wide />
                </InfoGrid>
              </Panel>
              <p className="text-xs text-neutral-500 lg:col-span-2">
                O fechamento mensal de toda a equipe fica em{" "}
                <Link to="/dojo/app/team/payroll" className="font-semibold text-red-600 hover:underline">Folha de Pagamento</Link>.
              </p>
            </div>
          ) : (
            <Panel title="Remuneração" icon={Wallet}>
              <EmptyState
                icon={Wallet}
                title="Remuneração não configurada"
                hint="Escolha como o colaborador recebe (salário fixo, hora/aula, por aula, comissão…) para a Folha de Pagamento calcular o valor."
                action={<Button size="sm" onClick={() => setPayrollOpen(true)}><Plus className="mr-1 h-4 w-4" /> Configurar remuneração</Button>}
              />
            </Panel>
          )
        )}
        {section === "financeiro" && sub === "lancamentos" && (
          <MemberPayments payments={payRows} loading={payments.isLoading} onNew={() => setPaymentOpen(true)} onChanged={invalidatePayments} />
        )}
        {section === "financeiro" && sub === "holerites" && <MemberPayslips memberId={id} hasConfig={!!payroll} />}
        {section === "financeiro" && sub === "ferias" && <MemberLabor memberId={id} memberName={m.full_name} onTerminate={() => setTerminationOpen(true)} />}

        {/* ================= DOCUMENTOS ================= */}
        {section === "documentos" && sub === "arquivos" && (
          <MemberDocuments
            memberId={id}
            docs={docRows}
            loading={docs.isLoading}
            onChanged={() => qc.invalidateQueries({ queryKey: ["team-member-docs", id] })}
          />
        )}
        {section === "documentos" && sub === "contratos" && (
          <Panel title="Contratos" icon={NotebookPen}>
            <TeamContracts teamMemberId={id} member={m} />
          </Panel>
        )}

        {/* ================= HISTÓRICO ================= */}
        {section === "historico" && <MemberHistory history={histRows} loading={history.isLoading} />}
      </SectionErrorBoundary>

      {/* ================= DIÁLOGOS ================= */}
      <Dialog open={photoOpen} onOpenChange={setPhotoOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Foto do colaborador</DialogTitle>
            <DialogDescription>Aparece na Equipe, nas Escalas e no Portal da Equipe.</DialogDescription>
          </DialogHeader>
          <StudentPhotoCapture value={m.photo_url} onChange={(url) => void savePhoto(url)} />
        </DialogContent>
      </Dialog>

      {editPart && (
        <EditMemberDialog
          open={!!editPart}
          onOpenChange={(v) => !v && setEditPart(null)}
          part={editPart}
          member={m}
          belts={(belts.data ?? []) as any[]}
          onSaved={invalidateMember}
        />
      )}

      <PayrollConfigDialog
        open={payrollOpen}
        onOpenChange={setPayrollOpen}
        memberId={id}
        memberName={m.full_name}
        config={payroll}
        onSaved={() => { qc.invalidateQueries({ queryKey: ["team-member", id] }); qc.invalidateQueries({ queryKey: ["payroll-month"] }); qc.invalidateQueries({ queryKey: ["team-member-history", id] }); }}
      />

      <PaymentDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        memberId={id}
        memberName={m.full_name}
        paymentType={payroll?.payment_type}
        onSaved={() => { invalidatePayments(); go("financeiro", "lancamentos"); }}
      />

      <TerminationDialog
        open={terminationOpen}
        onOpenChange={setTerminationOpen}
        memberId={id}
        memberName={m.full_name}
        onDone={() => {
          invalidateMember();
          invalidatePayments();
          for (const k of ["team-member-labor", "team-member-payslips", "dojo-expenses"]) qc.invalidateQueries({ queryKey: [k] });
          go("financeiro", "ferias");
        }}
      />

      <AlertDialog open={confirmTerminate} onOpenChange={setConfirmTerminate}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desligar {m.full_name}?</AlertDialogTitle>
            <AlertDialogDescription>
              O acesso ao Portal da Equipe é revogado na hora, a data de desligamento é registrada e o colaborador sai da folha.
              O histórico, os pagamentos e os documentos ficam guardados. Dá para reativar depois.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={() => void changeStatus("terminated")}>Desligar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ============ blocos visuais ============

function initials(name?: string | null) {
  return (name ?? "?").split(" ").filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("") || "?";
}

function shortDay(iso: string, today: string) {
  if (iso === today) return "Hoje";
  if (iso === addDaysISO(today, 1)) return "Amanhã";
  return new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" });
}

function LoadingState() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-56 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}
      </div>
      <Skeleton className="h-12 w-full rounded-2xl" />
      <div className="grid gap-4 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-48 w-full rounded-2xl" />)}
      </div>
    </div>
  );
}

function EditBtn({ onClick }: { onClick: () => void }) {
  return (
    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onClick}>
      <Pencil className="mr-1 h-3.5 w-3.5" /> Editar
    </Button>
  );
}

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-neutral-500">{label}</dt>
      <dd className={cn("text-right font-medium", value ? "text-neutral-900" : "text-neutral-300")}>{value || "—"}</dd>
    </div>
  );
}

function ContactLine({ label, value, href, hrefLabel }: { label: string; value?: string | null; href?: string | null; hrefLabel?: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <dt className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">{label}</dt>
        <dd className={cn("break-words", value ? "text-neutral-900" : "text-neutral-300")}>{value || "—"}</dd>
      </div>
      {value && href && (
        <a
          href={href}
          target={href.startsWith("http") ? "_blank" : undefined}
          rel="noopener noreferrer"
          className="mt-3 shrink-0 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
        >
          {hrefLabel}
        </a>
      )}
    </div>
  );
}

function HeroChip({ icon: Icon, children }: { icon?: any; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 shadow-xs">
      {Icon ? <Icon className="h-3 w-3 text-red-600" /> : null}
      {children}
    </span>
  );
}

function StatusPill({ status }: { status: string }) {
  const tone = STATUS_TONE[status] ?? STATUS_TONE.inactive;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] ${tone.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} /> {statusLabel(status)}
    </span>
  );
}
