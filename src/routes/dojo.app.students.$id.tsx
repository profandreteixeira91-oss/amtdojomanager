import { formatDegree, degreeSuffix, degreeUnit, formatBeltName, formatBeltFull } from "@/lib/dojo/degree-label";
import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, useEffect } from "react";
import { z } from "zod";

import {
  getDojoStudent, listDojoBelts, listDojoPlans,
  addDojoGraduation, deleteDojoGraduation, updateDojoGraduation,
  deleteDojoStudent, saveDojoStudent, freezeDojoStudent, unfreezeDojoStudent, restoreDojoStudent,
} from "@/lib/dojo/dojo.functions";
import { listCertificateTemplates, issueCertificate } from "@/lib/dojo/dojo.functions";
import { buildIssueValues } from "@/lib/dojo/certificates/issue";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { listAttendance, regenerateStudentCodes } from "@/lib/dojo/attendance.functions";
import { listStudentClasses } from "@/lib/dojo/schedule.functions";
import { getStudentCompetitionHistory } from "@/lib/dojo/competitions/rankings.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  Trash2, Award, Eye, Printer, Pencil, ArrowLeft, MessageSquare, Mail as MailIcon,
  Wallet, CalendarCheck, GraduationCap, Trophy, FileText, ShieldCheck,
  Activity, Heart, User as UserIcon, MapPin, Phone, ClipboardList,
  QrCode, RefreshCw, TrendingUp, Sparkles, AlertTriangle, Camera, Users, Clock, MapPin as PinIcon,
  KeyRound, LayoutDashboard, IdCard, NotebookPen, MoreHorizontal, ClipboardCheck, Receipt, Snowflake,
  RotateCcw, Plus, Loader2, PhoneOff, Building2, Gift, Download,
} from "lucide-react";
import { generateStudentPasswordResetCode } from "@/lib/student-auth/password-reset.functions";
import { BeltAuto } from "@/components/dojo/BeltSpecVisual";
import { CertificatePreviewDialog, openCertificatePrint, type CertificateTemplate } from "@/components/dojo/CertificatePreview";
import { openBrandedPrintDocument, escapeHtml, kvTable } from "@/lib/dojo/print-document";
import { useDojoBranding } from "@/hooks/useDojoBranding";
import { StudentCorporateBenefitsSection } from "@/components/dojo/corporate-benefits/StudentCorporateBenefitsSection";
import { StudentCompetitionHistory } from "@/components/dojo/competitions/StudentCompetitionHistory";
import { StudentContracts } from "@/components/dojo/StudentContracts";
import { StudentPhotoCapture } from "@/components/dojo/StudentPhotoCapture";
import { addStudentReferencePhoto, deleteStudentReferencePhoto } from "@/lib/dojo/dojo.functions";
import { brDate } from "@/lib/format";
import { addDaysISO, dayISO, todayISO } from "@/lib/dates";
import { SectionErrorBoundary } from "@/components/dojo/SectionErrorBoundary";
import { studentStatusLabel, studentStatusTone, type StudentStatusTone } from "@/lib/dojo/student-status";
import { enumLabel, CHECKIN_METHOD_LABEL } from "@/lib/dojo/enum-labels";
import { modalityLabel } from "@/lib/dojo/modalities";
import { qrToDataURL } from "@/lib/qrcode-lazy";
import { cn } from "@/lib/utils";
import {
  Panel, InfoGrid, Info, EmptyState, MiniStat, Kpi, SectionNav, SubNav, MoreLink, Field, SELECT_CLS, type NavItem,
} from "@/components/dojo/student-profile/ui";
import {
  EditStudentDialog, genderLabel, MARITAL_LABEL, ACTIVITY_LABEL, HEALTH_FLAGS, type EditPart,
} from "@/components/dojo/student-profile/EditStudentDialog";
import { EnrollmentPanel, EnrollmentBadge, enrollmentAmount } from "@/components/dojo/student-profile/EnrollmentPanel";
import { InvoicesPanel, isOpenInvoice, isOverdueInvoice } from "@/components/dojo/student-profile/InvoicesPanel";

// ============ Seções e subseções (ficam na URL: ?aba=…&sub=…) ============
const SECTION_KEYS = ["geral", "cadastro", "financeiro", "evolucao", "frequencia", "anotacoes"] as const;
type SectionKey = (typeof SECTION_KEYS)[number];

const SUBSECTIONS: Record<SectionKey, NavItem<string>[]> = {
  geral: [],
  cadastro: [
    { key: "dados", label: "Dados pessoais", icon: UserIcon },
    { key: "saude", label: "Saúde", icon: Heart },
    { key: "lgpd", label: "Termos e LGPD", icon: ShieldCheck },
    { key: "acesso", label: "App e check-in", icon: QrCode },
    { key: "beneficios", label: "Benefícios", icon: Gift },
  ],
  financeiro: [
    { key: "plano", label: "Plano", icon: Wallet },
    { key: "mensalidades", label: "Mensalidades", icon: Receipt },
    { key: "contratos", label: "Contratos", icon: FileText },
  ],
  evolucao: [
    { key: "graduacoes", label: "Graduações", icon: GraduationCap },
    { key: "certificados", label: "Certificados", icon: Award },
    { key: "competicoes", label: "Competições", icon: Trophy },
  ],
  frequencia: [
    { key: "presencas", label: "Presenças", icon: CalendarCheck },
    { key: "turmas", label: "Turmas", icon: Users },
  ],
  anotacoes: [],
};

const searchSchema = z.object({
  aba: z.enum(SECTION_KEYS).optional().catch(undefined),
  sub: z.string().max(30).optional().catch(undefined),
});

export const Route = createFileRoute("/dojo/app/students/$id")({
  head: () => ({ meta: [{ title: "Aluno — AMT Dojo Manager" }] }),
  validateSearch: (s) => searchSchema.parse(s),
  component: StudentDetail,
  // Um dado inesperado de um aluno não pode derrubar o painel inteiro: o erro
  // fica restrito ao perfil, com a mensagem real e opção de tentar de novo.
  errorComponent: ({ error, reset }) => (
    <ProfileError
      message={error instanceof Error ? error.message : String(error)}
      onRetry={reset}
    />
  ),
});

function ProfileError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mx-auto max-w-lg space-y-3 rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
      <AlertTriangle className="mx-auto h-6 w-6 text-red-600" />
      <div className="text-sm font-semibold text-red-800">Não foi possível abrir o perfil deste aluno.</div>
      <div className="break-words text-xs text-red-700">{message}</div>
      <div className="flex justify-center gap-2">
        <Button size="sm" variant="outline" onClick={onRetry}>
          <RefreshCw className="mr-1.5 h-4 w-4" /> Tentar de novo
        </Button>
        <Button size="sm" variant="ghost" asChild>
          <Link to="/dojo/app/students">Voltar para Alunos</Link>
        </Button>
      </div>
    </div>
  );
}

const brl = (n: number) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDate = (v?: string | null) => brDate(v);
/** Campos de JSON livre (anamnese, valores de certificado) só viram texto: objeto cru quebra o React. */
const textOrDash = (v: unknown) =>
  v == null || v === "" ? "—" : typeof v === "object" ? "—" : String(v);
const fmtDateTime = (v?: string | null) => {
  if (!v) return "—";
  try {
    return new Date(v).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  } catch { return String(v); }
};

/** wa.me exige DDI: números brasileiros (10/11 dígitos) ganham o 55. */
function whatsAppUrl(phone?: string | null) {
  const d = String(phone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.length < 10) return null;
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}`;
}

/** "3 meses", "1 ano e 2 meses"… a partir de dias corridos. */
function durationLabel(days: number) {
  if (days < 1) return "Hoje";
  if (days < 31) return `${days} ${days === 1 ? "dia" : "dias"}`;
  const months = Math.floor(days / 30.4375);
  if (months < 12) return `${months} ${months === 1 ? "mês" : "meses"}`;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return `${y} ${y === 1 ? "ano" : "anos"}${m ? ` e ${m} ${m === 1 ? "mês" : "meses"}` : ""}`;
}

/** Observações internas: blocos separados por linha em branco, o mais recente por último. */
function splitNotes(notes?: string | null) {
  return String(notes ?? "").split(/\n{2,}/).map((t) => t.trim()).filter(Boolean);
}

function StudentDetail() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  // Rota filha (ex.: /analysis) ativa? Comparar o pathname com a string do
  // perfil falhava com barra final ou UUID em outra caixa e deixava a página
  // em branco (renderizava só o <Outlet /> vazio).
  const isChildRoute = useRouterState({
    select: (s) => s.matches[s.matches.length - 1]?.routeId !== Route.id,
  });

  const getFn = useServerFn(getDojoStudent);
  const beltsFn = useServerFn(listDojoBelts);
  const plansFn = useServerFn(listDojoPlans);
  const attendanceFn = useServerFn(listAttendance);

  const delStudent = useServerFn(deleteDojoStudent);
  const freezeStudent = useServerFn(freezeDojoStudent);
  const unfreezeStudent = useServerFn(unfreezeDojoStudent);
  const restoreStudent = useServerFn(restoreDojoStudent);
  const addGrad = useServerFn(addDojoGraduation);
  const delGrad = useServerFn(deleteDojoGraduation);
  const updGrad = useServerFn(updateDojoGraduation);
  const saveStudent = useServerFn(saveDojoStudent);
  const addRefPhoto = useServerFn(addStudentReferencePhoto);
  const delRefPhoto = useServerFn(deleteStudentReferencePhoto);

  const q = useQuery({ queryKey: ["dojo-student", id], queryFn: () => getFn({ data: { id } }) });
  const belts = useQuery({ queryKey: ["dojo-belts"], queryFn: () => beltsFn() });
  const plans = useQuery({ queryKey: ["dojo-plans"], queryFn: () => plansFn() });
  const { data: branding } = useDojoBranding();
  const attendance = useQuery({
    queryKey: ["dojo-attendance", id],
    queryFn: () => attendanceFn({ data: { studentId: id } }),
  });
  const studentClassesFn = useServerFn(listStudentClasses);
  const studentClasses = useQuery({
    queryKey: ["dojo-student-classes", id],
    queryFn: () => studentClassesFn({ data: { studentId: id } }),
    staleTime: 30_000,
  });
  const compHistoryFn = useServerFn(getStudentCompetitionHistory);
  const competitionHistory = useQuery({
    queryKey: ["dojo-student-comp-history", id],
    queryFn: () => compHistoryFn({ data: { student_id: id } }),
    staleTime: 60_000,
  });
  const templatesFn = useServerFn(listCertificateTemplates);
  const issueCertFn = useServerFn(issueCertificate);
  const certTemplates = useQuery({
    queryKey: ["dojo-certificate-templates"],
    queryFn: () => templatesFn(),
    staleTime: 60_000,
  });

  const s = (q.data?.student ?? null) as any;
  const graduations = q.data?.graduations ?? [];
  const enrollments = q.data?.enrollments ?? [];
  const invoices = q.data?.invoices ?? [];
  const certificates = q.data?.certificates ?? [];
  const attendanceRows = (attendance.data ?? []) as any[];

  // Matrícula vigente: ativa, depois em atraso, depois trancada. Cancelada não conta como plano atual.
  const activeEnrollment =
    enrollments.find((e: any) => e.status === "active") ??
    enrollments.find((e: any) => e.status === "overdue") ??
    enrollments.find((e: any) => e.status === "paused") ??
    null;

  // ---- navegação por seção (URL) ----
  const section: SectionKey = search.aba ?? "geral";
  const subs = SUBSECTIONS[section];
  const sub = subs.some((x) => x.key === search.sub) ? (search.sub as string) : subs[0]?.key ?? "";
  const go = (aba: SectionKey, subKey?: string, opts?: { scroll?: boolean }) => {
    navigate({
      to: "/dojo/app/students/$id",
      params: { id },
      search: { aba: aba === "geral" ? undefined : aba, sub: subKey },
      replace: true,
      resetScroll: false,
    });
    if (opts?.scroll) {
      setTimeout(() => document.getElementById("perfil-secoes")?.scrollIntoView({ behavior: "smooth", block: "start" }), 40);
    }
  };

  // ---- diálogos e formulários ----
  const [grad, setGrad] = useState<{ open: boolean; belt_id: string; degree: number; graduation_date: string; evaluator: string; notes: string }>(
    { open: false, belt_id: "", degree: 0, graduation_date: todayISO(), evaluator: "", notes: "" },
  );
  const [gradBusy, setGradBusy] = useState(false);
  const [previewCert, setPreviewCert] = useState<any | null>(null);
  const [manualNote, setManualNote] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  const [cancelDialog, setCancelDialog] = useState<{ open: boolean; mode: "cancel" | "freeze"; frozen_until: string }>({ open: false, mode: "freeze", frozen_until: "" });
  const [cancelBusy, setCancelBusy] = useState(false);
  const [certIssue, setCertIssue] = useState<{ open: boolean; grad: any | null; template_id: string }>({ open: false, grad: null, template_id: "" });
  const [issuingCert, setIssuingCert] = useState(false);
  const [gradEdit, setGradEdit] = useState<{ open: boolean; grad: any | null; graduation_date: string; evaluator: string }>({ open: false, grad: null, graduation_date: "", evaluator: "" });
  const [gradEditBusy, setGradEditBusy] = useState(false);
  const [editPart, setEditPart] = useState<EditPart | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [refPhotoOpen, setRefPhotoOpen] = useState(false);
  const [createPlanSignal, setCreatePlanSignal] = useState(0);
  const [attendanceLimit, setAttendanceLimit] = useState(30);

  const refresh = () => {
    // Invalida tudo que depende do aluno para que as mudanças reflitam no perfil, na listagem, nos certificados e no
    // app do aluno.
    qc.invalidateQueries({ queryKey: ["dojo-student", id] });
    qc.invalidateQueries({ queryKey: ["dojo-students"] });
    qc.invalidateQueries({ queryKey: ["dojo-graduations"] });
    qc.invalidateQueries({ queryKey: ["dojo-certificates"] });
    qc.invalidateQueries({ queryKey: ["graduation-progress"] });
  };

  const anamn = (s?.anamnesis && typeof s.anamnesis === "object" ? s.anamnesis : {}) as Record<string, any>;

  // === Métricas (datas no fuso do Brasil) ===
  const today = todayISO();
  const enrollmentStart = useMemo(() => {
    const starts = enrollments.map((e: any) => String(e.start_date ?? "").slice(0, 10)).filter(Boolean).sort();
    return starts[0] ?? (s?.created_at ? dayISO(s.created_at) : null);
  }, [enrollments, s?.created_at]);
  const daysTraining = enrollmentStart
    ? Math.max(0, Math.round((new Date(`${today}T12:00:00Z`).getTime() - new Date(`${enrollmentStart}T12:00:00Z`).getTime()) / 86400000))
    : 0;
  const attendanceDays = attendanceRows.map((a) => dayISO(a.checked_in_at));
  const attendanceThisMonth = attendanceDays.filter((d) => d.startsWith(today.slice(0, 7))).length;
  const last28 = addDaysISO(today, -27);
  const weeklyAvg = attendanceDays.filter((d) => d >= last28).length / 4;
  const lastAttendance = attendanceRows[0]?.checked_in_at ?? null;
  const openInvoices = invoices.filter(isOpenInvoice);
  const overdueInvoices = invoices.filter(isOverdueInvoice);
  const openTotal = openInvoices.reduce((t: number, i: any) => t + Number(i.amount || 0), 0);
  const overdueTotal = overdueInvoices.reduce((t: number, i: any) => t + Number(i.amount || 0), 0);
  // Próxima a vencer (as vencidas aparecem à parte).
  const nextOpen = openInvoices
    .filter((i: any) => !isOverdueInvoice(i))
    .sort((a: any, b: any) => String(a.due_date).localeCompare(String(b.due_date)))[0] ?? null;
  const lastPaid = invoices
    .filter((i: any) => i.status === "paid" && i.paid_at)
    .sort((a: any, b: any) => String(b.paid_at).localeCompare(String(a.paid_at)))[0] ?? null;
  const paidInvoices = invoices.filter((i: any) => i.status === "paid").length;
  const age = s?.birth_date
    ? Math.floor((Date.now() - new Date(`${String(s.birth_date).slice(0, 10)}T12:00:00`).getTime()) / (365.25 * 86400000))
    : null;
  const notesList = splitNotes(s?.notes);

  const currentBelts: any[] = useMemo(() => {
    const list = (((q.data as any)?.current_belts ?? []) as any[]).filter((b) => b?.belt);
    if (list.length === 0 && s?.current_belt_id) {
      const belt = (belts.data ?? []).find((b: any) => b.id === s.current_belt_id);
      if (belt) list.push({ modality: belt.modality, belt, degree: s.current_degree ?? 0 });
    }
    return list;
  }, [q.data, belts.data, s?.current_belt_id, s?.current_degree]);
  const lastAppliedGrad = graduations.find((g: any) => g.applied_at) ?? null;

  // === Timeline === (hook chamado incondicionalmente para respeitar Rules of Hooks)
  const timeline = useMemo(
    () => (s ? buildTimeline({ graduations, invoices, certificates, attendanceRows, student: s }) : []),
    [graduations, invoices, certificates, attendanceRows, s],
  );

  if (isChildRoute) return <Outlet />;
  if (q.isLoading) return <LoadingState />;
  if (q.isError) {
    return <ProfileError message={(q.error as Error)?.message ?? "Erro ao carregar o aluno."} onRetry={() => q.refetch()} />;
  }
  if (!q.data || !s) return <div className="p-8 text-center text-destructive">Aluno não encontrado.</div>;

  const confirmCancelAction = async () => {
    setCancelBusy(true);
    try {
      if (cancelDialog.mode === "freeze") {
        const r = await freezeStudent({ data: { id, frozen_until: cancelDialog.frozen_until || null } });
        const parts = [
          r.paused ? `${r.paused} matrícula(s) trancada(s)` : null,
          r.cancelledInvoices ? `${r.cancelledInvoices} cobrança(s) futura(s) cancelada(s)` : null,
        ].filter(Boolean);
        toast.success("Matrícula trancada", {
          description: `${parts.length ? parts.join(" · ") + ". " : ""}O aluno não recebe cobranças e sai do MRR até ser reativado.`,
        });
        if (r.warnings?.length) toast.warning("Confira no Asaas", { description: r.warnings[0] });
        setCancelDialog((d) => ({ ...d, open: false }));
        refresh();
      } else {
        await delStudent({ data: { id } });
        toast.success("Matrícula cancelada", { description: "Todos os registros e o acesso ao app do aluno foram excluídos." });
        setCancelDialog((d) => ({ ...d, open: false }));
        navigate({ to: "/dojo/app/students" });
      }
    } catch (e: any) {
      toast.error("Erro", { description: e.message });
    } finally {
      setCancelBusy(false);
    }
  };
  const doUnfreeze = async () => {
    try {
      await unfreezeStudent({ data: { id } });
      toast.success("Matrícula reativada", { description: "As cobranças voltam a partir do próximo vencimento." });
      refresh();
    } catch (e: any) { toast.error("Erro ao reativar", { description: e.message }); }
  };
  const doRestore = async () => {
    try {
      await restoreStudent({ data: { id } });
      toast.success("Matrícula restaurada");
      refresh();
    } catch (e: any) { toast.error("Erro ao restaurar", { description: e.message }); }
  };

  const saveNote = async () => {
    const text = manualNote.trim();
    if (!text) return;
    const stamp = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
    const newNotes = [...notesList, `[${stamp}] ${text}`].join("\n\n");
    setNoteBusy(true);
    try {
      await saveStudent({ data: { id, full_name: s.full_name, notes: newNotes } });
      toast.success("Anotação salva");
      setManualNote("");
      refresh();
    } catch (e: any) { toast.error(e.message); }
    finally { setNoteBusy(false); }
  };
  const removeNote = async (index: number) => {
    if (!confirm("Excluir esta anotação?")) return;
    const next = notesList.filter((_, i) => i !== index).join("\n\n");
    try {
      await saveStudent({ data: { id, full_name: s.full_name, notes: next || null } });
      toast.success("Anotação excluída");
      refresh();
    } catch (e: any) { toast.error(e.message); }
  };

  const doAddGrad = async () => {
    if (gradBusy) return;
    if (!grad.belt_id) return void toast.error("Escolha a faixa");
    setGradBusy(true);
    try {
      const res = await addGrad({
        data: {
          student_id: id, belt_id: grad.belt_id, degree: Number(grad.degree), graduation_date: grad.graduation_date,
          evaluator: grad.evaluator, notes: grad.notes,
        },
      });
      if (res?.duplicate) toast.info("Esta graduação já estava registrada nesta data: nada foi duplicado.");
      else toast.success("Graduação registrada");
      refresh();
      setGrad((g) => ({ ...g, open: false, evaluator: "", notes: "" }));
    } catch (e: any) { toast.error(e.message); }
    finally { setGradBusy(false); }
  };

  const openFullEdit = () => {
    try { sessionStorage.setItem("dojo-edit-student", id); sessionStorage.setItem("dojo-edit-student-return", id); } catch {}
    navigate({ to: "/dojo/app/students" });
  };

  const printReport = () => printStudentReport({
    student: s, branding, belts: belts.data ?? [], graduations, enrollments, invoices, certificates,
    attendanceRows, competitions: competitionHistory.data ?? [],
    currentBelts: (q.data as any)?.current_belts ?? [],
    metrics: { daysTraining, attendanceThisMonth, paidInvoices, pendingInvoices: openInvoices.length, age, enrollmentDate: enrollmentStart, lastAttendance },
  });

  const whatsappLink = whatsAppUrl(s.phone) ?? whatsAppUrl(s.guardian_phone);
  const emailLink = s.email ? `mailto:${s.email}` : null;
  const isCancelled = s.status === "cancelled";
  const isFrozen = s.status === "frozen";
  const modalities = Array.from(new Set(currentBelts.map((b) => b.belt?.modality ?? b.modality).filter(Boolean))) as string[];

  // ---- alertas acionáveis ----
  type Alert = { key: string; tone: "danger" | "warn" | "info"; icon: any; title: string; text?: string; action?: { label: string; onClick: () => void } };
  const alerts: Alert[] = [];
  if (isFrozen) {
    alerts.push({
      key: "frozen", tone: "warn", icon: Snowflake, title: "Matrícula trancada",
      text: s.frozen_until ? `Sem cobranças até ${fmtDate(s.frozen_until)}, quando reativa sozinha.` : "Sem cobranças até ser reativada.",
      action: { label: "Reativar", onClick: () => void doUnfreeze() },
    });
  }
  if (isCancelled) {
    alerts.push({ key: "cancelled", tone: "danger", icon: AlertTriangle, title: "Matrícula cancelada", action: { label: "Restaurar", onClick: () => void doRestore() } });
  }
  if (!activeEnrollment && !isCancelled && !isFrozen) {
    alerts.push({
      key: "plan", tone: "warn", icon: Wallet, title: "Aluno sem plano ativo",
      text: "Cadastre um plano para iniciar as mensalidades. A primeira cobrança é gerada automaticamente.",
      action: { label: "Cadastrar plano", onClick: () => { go("financeiro", "plano", { scroll: true }); setCreatePlanSignal((n) => n + 1); } },
    });
  }
  if (overdueInvoices.length > 0) {
    alerts.push({
      key: "overdue", tone: "danger", icon: Receipt,
      title: `${overdueInvoices.length} ${overdueInvoices.length === 1 ? "cobrança vencida" : "cobranças vencidas"} · ${brl(overdueTotal)}`,
      text: "Receba, corrija ou envie a cobrança pelo WhatsApp.",
      action: { label: "Ver cobranças", onClick: () => go("financeiro", "mensalidades", { scroll: true }) },
    });
  }
  if (!s.phone && !s.guardian_phone && !isCancelled) {
    alerts.push({
      key: "phone", tone: "info", icon: PhoneOff, title: "Sem telefone cadastrado",
      text: "Sem telefone, o aluno não recebe cobranças e avisos pelo WhatsApp.",
      action: { label: "Adicionar", onClick: () => setEditPart("dados") },
    });
  }

  const navItems: NavItem<SectionKey>[] = [
    { key: "geral", label: "Visão geral", icon: LayoutDashboard },
    { key: "cadastro", label: "Cadastro", icon: IdCard },
    { key: "financeiro", label: "Plano e financeiro", icon: Wallet, badge: overdueInvoices.length || null, badgeTone: "danger" },
    { key: "evolucao", label: "Evolução", icon: TrendingUp, badge: graduations.length || null },
    { key: "frequencia", label: "Frequência", icon: CalendarCheck },
    { key: "anotacoes", label: "Anotações", icon: NotebookPen, badge: notesList.length || null },
  ];

  const beltOptions = (belts.data ?? []) as any[];
  const selBelt = beltOptions.find((b) => b.id === grad.belt_id);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* ================= HERO ================= */}
      <section className="dojo-hero relative overflow-hidden">
        <div aria-hidden className="dojo-hero-pattern pointer-events-none absolute inset-0" />
        <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-red-500 via-red-600 to-red-800" />

        <div className="relative flex flex-col gap-5 p-5 sm:p-7">
          <Link
            to="/dojo/app/students"
            className="inline-flex w-fit items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-600 shadow-xs transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Alunos
          </Link>

          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-4 sm:gap-5">
              <button
                type="button"
                onClick={() => setPhotoOpen(true)}
                title="Trocar foto"
                className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-4 border-white bg-white shadow-md ring-1 ring-neutral-200 sm:h-24 sm:w-24"
              >
                {s.photo_url ? (
                  <img src={s.photo_url} alt={s.full_name} className="h-full w-full object-cover" />
                ) : (
                  <div className="dojo-hero-icon grid h-full w-full place-items-center text-2xl font-bold text-white">
                    {s.full_name?.[0]?.toUpperCase() ?? "?"}
                  </div>
                )}
                <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition group-hover:opacity-100">
                  <Camera className="h-5 w-5" />
                </span>
              </button>

              <div className="min-w-0 space-y-2">
                <h1 className="break-words text-[22px] font-bold leading-tight tracking-tight text-neutral-950 sm:text-2xl md:text-[28px]">
                  {s.full_name}
                </h1>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-600">
                  <HeroStatusPill status={s.status} />
                  {age != null && <HeroChip>{age} anos</HeroChip>}
                  {s.unit?.name && <HeroChip icon={MapPin}>{s.unit.name}</HeroChip>}
                  {activeEnrollment?.plan?.name && <HeroChip icon={Wallet}>{activeEnrollment.plan.name}</HeroChip>}
                  {enrollmentStart && <HeroChip icon={Clock}>{durationLabel(daysTraining)} de academia</HeroChip>}
                </div>
              </div>
            </div>

            {currentBelts.length > 0 && (
              <button
                type="button"
                onClick={() => go("evolucao", "graduacoes", { scroll: true })}
                className="hidden shrink-0 flex-col items-end gap-2 rounded-2xl border border-neutral-200/80 bg-white/80 p-3 shadow-xs transition hover:border-red-200 md:flex"
                title="Ver graduações"
              >
                {currentBelts.slice(0, 2).map((b: any, i: number) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">{modalityLabel(b.belt?.modality ?? b.modality)}</div>
                      <div className="text-sm font-semibold text-neutral-900">{formatBeltFull(b.belt?.name ?? "", b.belt?.modality, b.degree ?? 0)}</div>
                    </div>
                    {/* Mesmo truque da linha do tempo: a faixa tem largura própria (220px) e é reduzida em escala. */}
                    <div className="h-[24px] w-[154px] shrink-0 overflow-hidden">
                      <div className="h-8 w-[220px] origin-top-left scale-[0.7]">
                        <BeltAuto belt={b.belt} degree={b.degree ?? 0} className="w-full" />
                      </div>
                    </div>
                  </div>
                ))}
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setEditPart("dados")} className="shadow-sm">
              <Pencil className="mr-1.5 h-4 w-4" /> Editar dados
            </Button>
            {whatsappLink && (
              <Button size="sm" variant="outline" asChild className="border-emerald-200 bg-white text-emerald-700 shadow-xs hover:bg-emerald-50 hover:text-emerald-800">
                <a href={whatsappLink} target="_blank" rel="noopener noreferrer">
                  <MessageSquare className="mr-1.5 h-4 w-4" /> WhatsApp
                </a>
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="border-neutral-200 bg-white text-neutral-800 shadow-xs hover:bg-neutral-50"
              onClick={() => navigate({ to: "/dojo/app/students/$id/analysis", params: { id } })}
            >
              <Activity className="mr-1.5 h-4 w-4" /> Desempenho
            </Button>
            {isFrozen && (
              <Button size="sm" variant="outline" onClick={() => void doUnfreeze()} className="border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100">
                <RefreshCw className="mr-1.5 h-4 w-4" /> Reativar matrícula
              </Button>
            )}
            {isCancelled && (
              <Button size="sm" variant="outline" onClick={() => void doRestore()} className="border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100">
                <RotateCcw className="mr-1.5 h-4 w-4" /> Restaurar matrícula
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="border-neutral-200 bg-white text-neutral-800 shadow-xs hover:bg-neutral-50">
                  <MoreHorizontal className="mr-1.5 h-4 w-4" /> Mais ações
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-60">
                <DropdownMenuItem asChild>
                  <Link to="/dojo/app/evaluations" search={{ nova: 1, aluno: id }}>
                    <ClipboardCheck className="mr-2 h-4 w-4" /> Aplicar avaliação
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setGrad((g) => ({ ...g, open: true, graduation_date: todayISO() }))}>
                  <GraduationCap className="mr-2 h-4 w-4" /> Registrar graduação
                </DropdownMenuItem>
                <DropdownMenuItem onClick={printReport}>
                  <Printer className="mr-2 h-4 w-4" /> Ficha em PDF
                </DropdownMenuItem>
                {emailLink && (
                  <DropdownMenuItem asChild>
                    <a href={emailLink}><MailIcon className="mr-2 h-4 w-4" /> Enviar e-mail</a>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={openFullEdit}>
                  <IdCard className="mr-2 h-4 w-4" /> Cadastro completo
                  <span className="ml-auto text-[10px] text-muted-foreground">faixas, turmas</span>
                </DropdownMenuItem>
                {!isCancelled && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-[11px] text-muted-foreground">Matrícula</DropdownMenuLabel>
                    {!isFrozen && (
                      <DropdownMenuItem onClick={() => setCancelDialog({ open: true, mode: "freeze", frozen_until: "" })}>
                        <Snowflake className="mr-2 h-4 w-4 text-amber-600" /> Trancar matrícula
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem className="text-red-600 focus:text-red-700" onClick={() => setCancelDialog({ open: true, mode: "cancel", frozen_until: "" })}>
                      <Trash2 className="mr-2 h-4 w-4" /> Cancelar matrícula
                    </DropdownMenuItem>
                  </>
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
                <Button size="sm" variant="outline" className="shrink-0 bg-white" onClick={a.action.onClick}>{a.action.label}</Button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ================= KPIs (linha deslizante no celular) ================= */}
      <div className="-mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-6 [&::-webkit-scrollbar]:hidden">
        <Kpi icon={Clock} label="Tempo de academia" value={enrollmentStart ? durationLabel(daysTraining) : "—"} hint={enrollmentStart ? `desde ${fmtDate(enrollmentStart)}` : undefined} />
        <Kpi icon={CalendarCheck} label="Presenças no mês" value={attendanceThisMonth} hint={lastAttendance ? `última ${relativeTime(lastAttendance).toLowerCase()}` : "nenhuma ainda"} onClick={() => go("frequencia", "presencas", { scroll: true })} />
        <Kpi icon={Activity} label="Média semanal" value={`${weeklyAvg.toFixed(1).replace(".", ",")}x`} hint="últimas 4 semanas" onClick={() => go("frequencia", "presencas", { scroll: true })} />
        <Kpi
          icon={Receipt}
          label="Em aberto"
          value={brl(openTotal)}
          hint={overdueInvoices.length ? `${overdueInvoices.length} vencida(s)` : openInvoices.length ? `${openInvoices.length} a vencer` : "tudo em dia"}
          tone={overdueInvoices.length ? "danger" : openInvoices.length ? "warn" : "ok"}
          onClick={() => go("financeiro", "mensalidades", { scroll: true })}
        />
        <Kpi icon={GraduationCap} label="Graduações" value={graduations.length} hint={lastAppliedGrad ? `última em ${fmtDate(lastAppliedGrad.graduation_date)}` : undefined} onClick={() => go("evolucao", "graduacoes", { scroll: true })} />
        <Kpi icon={Award} label="Certificados" value={certificates.length} onClick={() => go("evolucao", "certificados", { scroll: true })} />
      </div>

      {/* ================= NAVEGAÇÃO ================= */}
      <SectionNav<SectionKey> id="perfil-secoes" items={navItems} value={section} onChange={(k) => go(k)} />

      {subs.length > 1 && (
        <SubNav<string> items={subs} value={sub} onChange={(k) => go(section, k)} />
      )}

      <SectionErrorBoundary key={`${section}:${sub}`} label={navItems.find((n) => n.key === section)?.label} resetKey={q.dataUpdatedAt}>
        {/* ================= VISÃO GERAL ================= */}
        {section === "geral" && (
          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Plano" icon={Wallet} action={<MoreLink onClick={() => go("financeiro", "plano", { scroll: true })}>Gerenciar</MoreLink>}>
              {activeEnrollment ? (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-base font-semibold text-neutral-900">{activeEnrollment.plan?.name ?? "Plano"}</div>
                      <div className="text-2xl font-black tracking-tight tabular-nums text-neutral-950">{brl(enrollmentAmount(activeEnrollment))}</div>
                    </div>
                    <EnrollmentBadge status={activeEnrollment.status} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-neutral-50 px-2.5 py-2"><div className="text-neutral-500">Vencimento</div><div className="font-semibold text-neutral-900">todo dia {activeEnrollment.due_day ?? "—"}</div></div>
                    <div className="rounded-lg bg-neutral-50 px-2.5 py-2"><div className="text-neutral-500">Desde</div><div className="font-semibold text-neutral-900">{fmtDate(activeEnrollment.start_date)}</div></div>
                  </div>
                </div>
              ) : (
                <EmptyState
                  icon={Wallet}
                  title="Sem plano ativo"
                  action={!isCancelled ? <Button size="sm" onClick={() => { go("financeiro", "plano", { scroll: true }); setCreatePlanSignal((n) => n + 1); }}><Plus className="mr-1 h-4 w-4" /> Cadastrar plano</Button> : undefined}
                />
              )}
            </Panel>

            <Panel title="Financeiro" icon={Receipt} action={<MoreLink onClick={() => go("financeiro", "mensalidades", { scroll: true })}>Mensalidades</MoreLink>}>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <MiniStat label="Em aberto" value={brl(openTotal)} tone={openInvoices.length ? "warn" : undefined} />
                  <MiniStat label="Vencidas" value={overdueInvoices.length} tone={overdueInvoices.length ? "danger" : "ok"} />
                </div>
                <dl className="space-y-1.5 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-neutral-500">Próxima cobrança</dt>
                    <dd className="text-right font-medium text-neutral-900">{nextOpen ? `${fmtDate(nextOpen.due_date)} · ${brl(nextOpen.amount)}` : "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-neutral-500">Último pagamento</dt>
                    <dd className="text-right font-medium text-neutral-900">{lastPaid ? `${fmtDate(lastPaid.paid_at)} · ${brl(lastPaid.amount)}` : "—"}</dd>
                  </div>
                </dl>
              </div>
            </Panel>

            <Panel title="Frequência" icon={CalendarCheck} action={<MoreLink onClick={() => go("frequencia", "presencas", { scroll: true })}>Presenças</MoreLink>}>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <MiniStat label="Este mês" value={attendanceThisMonth} />
                  <MiniStat label="Por semana" value={`${weeklyAvg.toFixed(1).replace(".", ",")}x`} />
                </div>
                <div>
                  <div className="mb-1.5 flex justify-between text-[11px] text-neutral-500">
                    <span>Últimos 30 dias</span>
                    <span>{lastAttendance ? `última ${relativeTime(lastAttendance).toLowerCase()}` : "sem presenças"}</span>
                  </div>
                  <AttendanceStrip days={attendanceDays} />
                </div>
              </div>
            </Panel>

            <Panel title="Graduação" icon={GraduationCap} action={<MoreLink onClick={() => go("evolucao", "graduacoes", { scroll: true })}>Evolução</MoreLink>}>
              {currentBelts.length === 0 ? (
                <EmptyState
                  icon={GraduationCap}
                  title="Faixa ainda não registrada"
                  action={<Button size="sm" variant="outline" onClick={() => setGrad((g) => ({ ...g, open: true, graduation_date: todayISO() }))}><Plus className="mr-1 h-4 w-4" /> Registrar graduação</Button>}
                />
              ) : (
                <div className="space-y-3">
                  {currentBelts.map((b: any, i: number) => (
                    <div key={i} className="space-y-1.5">
                      <BeltAuto belt={b.belt} degree={b.degree ?? 0} className="w-full max-w-[260px]" />
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-neutral-900">{formatBeltFull(b.belt?.name ?? "", b.belt?.modality, b.degree ?? 0)}</span>
                        <span className="text-[11px] uppercase tracking-wide text-neutral-500">{modalityLabel(b.belt?.modality ?? b.modality)}</span>
                      </div>
                    </div>
                  ))}
                  {lastAppliedGrad && (
                    <p className="text-xs text-neutral-500">
                      Última graduação em {fmtDate(lastAppliedGrad.graduation_date)}
                      {lastAppliedGrad.graduation_date ? ` (há ${durationLabel(Math.max(0, Math.round((Date.now() - new Date(`${String(lastAppliedGrad.graduation_date).slice(0, 10)}T12:00:00`).getTime()) / 86400000))).toLowerCase()})` : ""}.
                    </p>
                  )}
                </div>
              )}
            </Panel>

            <Panel title="Contato" icon={Phone} action={<Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setEditPart("dados")}><Pencil className="mr-1 h-3.5 w-3.5" /> Editar</Button>}>
              <dl className="space-y-2.5 text-sm">
                <ContactLine label="Telefone" value={s.phone} href={whatsAppUrl(s.phone)} hrefLabel="WhatsApp" />
                <ContactLine label="E-mail" value={s.email} href={emailLink} hrefLabel="Escrever" />
                {(s.guardian_name || s.guardian_phone) && (
                  <ContactLine label="Responsável" value={[s.guardian_name, s.guardian_phone].filter(Boolean).join(" · ")} href={whatsAppUrl(s.guardian_phone)} hrefLabel="WhatsApp" />
                )}
                {(s.emergency_contact_name || s.emergency_contact_phone) && (
                  <ContactLine
                    label="Emergência"
                    value={[s.emergency_contact_name, s.emergency_contact_relationship ? `(${s.emergency_contact_relationship})` : null, s.emergency_contact_phone].filter(Boolean).join(" ")}
                  />
                )}
              </dl>
            </Panel>

            <Panel title="Turmas" icon={Users} action={<MoreLink onClick={() => go("frequencia", "turmas", { scroll: true })}>Ver turmas</MoreLink>}>
              {studentClasses.isLoading ? (
                <div className="space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
              ) : !studentClasses.data?.length ? (
                <EmptyState icon={Users} title="Sem turma" hint="Adicione o aluno a uma turma pela Agenda ou pelo cadastro completo." />
              ) : (
                <ul className="space-y-2">
                  {(studentClasses.data as any[]).slice(0, 4).map((row: any) => {
                    const cls = row.dojo_classes;
                    if (!cls) return null;
                    return (
                      <li key={row.id} className="flex items-center gap-2.5 rounded-lg bg-neutral-50 px-2.5 py-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: cls.color || "#dc2626" }} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-neutral-900">{cls.name}</div>
                          <div className="truncate text-[11px] text-neutral-500">{scheduleSummary(cls.schedules)}</div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            <Panel
              title="Atividade recente"
              icon={Sparkles}
              className="lg:col-span-3"
              action={<MoreLink onClick={() => go("anotacoes", undefined, { scroll: true })}>Histórico completo</MoreLink>}
            >
              {timeline.length === 0 ? (
                <EmptyState title="Nenhuma movimentação ainda" />
              ) : (
                <ol className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {timeline.slice(0, 8).map((ev, idx) => <TimelineItem key={idx} ev={ev} />)}
                </ol>
              )}
              {notesList.length > 0 && (
                <div className="mt-4 rounded-xl border border-amber-200/70 bg-amber-50/60 p-3 text-sm">
                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-800"><NotebookPen className="h-3.5 w-3.5" /> Última anotação</div>
                  <p className="line-clamp-3 whitespace-pre-wrap text-neutral-800">{notesList[notesList.length - 1]}</p>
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
                <Info label="Nome" value={s.full_name} wide />
                <Info label="Nascimento" value={s.birth_date ? `${fmtDate(s.birth_date)}${age != null ? ` · ${age} anos` : ""}` : null} />
                <Info label="Gênero" value={genderLabel(s.gender)} />
                <Info label="CPF" value={s.cpf} />
                <Info label="RG" value={s.rg} />
                <Info label="Nacionalidade" value={s.nationality} />
                <Info label="Estado civil" value={MARITAL_LABEL[s.marital_status] ?? s.marital_status} />
                <Info label="Profissão" value={s.profession} />
              </InfoGrid>
            </Panel>
            <Panel title="Contato" icon={Phone} action={<EditBtn onClick={() => setEditPart("dados")} />}>
              <InfoGrid>
                <Info label="Telefone / WhatsApp" value={s.phone} />
                <Info label="E-mail" value={s.email} />
              </InfoGrid>
            </Panel>
            <Panel title="Endereço" icon={MapPin} action={<EditBtn onClick={() => setEditPart("dados")} />}>
              <InfoGrid>
                <Info label="Logradouro" value={[s.street, s.address_number].filter(Boolean).join(", ") || s.address} wide />
                <Info label="Complemento" value={s.address_complement} />
                <Info label="Bairro" value={s.neighborhood} />
                <Info label="Cidade / UF" value={[s.city, s.state].filter(Boolean).join(" / ")} />
                <Info label="CEP" value={s.zip} />
              </InfoGrid>
            </Panel>
            <Panel title="Responsável e emergência" icon={ShieldCheck} action={<EditBtn onClick={() => setEditPart("dados")} />}>
              <InfoGrid>
                <Info label="Responsável" value={s.guardian_name} />
                <Info label="Tel. responsável" value={s.guardian_phone} />
                <Info label="CPF do responsável" value={s.guardian_cpf} />
                <Info label="RG do responsável" value={s.guardian_rg} />
                <Info label="Contato de emergência" value={s.emergency_contact_name} />
                <Info label="Tel. emergência" value={s.emergency_contact_phone} />
                <Info label="Parentesco" value={s.emergency_contact_relationship} />
              </InfoGrid>
            </Panel>
            <Panel
              title="Na academia"
              icon={Building2}
              className="lg:col-span-2"
              action={<Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={openFullEdit}><IdCard className="mr-1 h-3.5 w-3.5" /> Cadastro completo</Button>}
              description="Unidade, faixas e turmas são alteradas no cadastro completo."
            >
              <InfoGrid cols={3}>
                <Info label="Nº de matrícula" value={s.id?.slice(0, 8).toUpperCase()} />
                <Info label="Situação" value={studentStatusLabel(s.status)} />
                <Info label="Unidade" value={s.unit?.name} />
                <Info label="Modalidades" value={modalities.map((m) => modalityLabel(m)).join(", ")} />
                <Info label="Cadastrado em" value={fmtDate(s.created_at)} />
                <Info label="Origem" value={s.source} />
              </InfoGrid>
            </Panel>
          </div>
        )}

        {section === "cadastro" && sub === "saude" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Ficha de saúde" icon={Heart} action={<EditBtn onClick={() => setEditPart("saude")} />}>
              <InfoGrid>
                <Info label="Tipo sanguíneo" value={s.blood_type} />
                <Info label="Plano de saúde" value={s.health_insurance} />
                <Info label="Nº carteirinha" value={textOrDash(anamn.health_card_number)} />
                <Info label="Contato médico" value={textOrDash(anamn.doctor_contact)} />
                <Info label="Peso" value={anamn.weight ? `${textOrDash(anamn.weight)} kg` : null} />
                <Info label="Altura" value={anamn.height ? `${textOrDash(anamn.height)} m` : null} />
                <Info label="Nível de atividade" value={ACTIVITY_LABEL[anamn.physical_activity_level] ?? textOrDash(anamn.physical_activity_level)} />
                <Info
                  label="Liberação médica"
                  value={s.has_medical_clearance
                    ? <span className="font-medium text-emerald-700">Sim{s.medical_clearance_date ? ` · ${fmtDate(s.medical_clearance_date)}` : ""}</span>
                    : <span className="font-medium text-amber-700">Não informada</span>}
                />
              </InfoGrid>
            </Panel>
            <Panel title="Histórico clínico" icon={ClipboardList} action={<EditBtn onClick={() => setEditPart("saude")} />}>
              {(() => {
                const flags = HEALTH_FLAGS.filter(([k]) => !!anamn[k]).map(([, l]) => l);
                return flags.length > 0 ? (
                  <div className="mb-3 flex flex-wrap gap-1.5">
                    {flags.map((f) => (
                      <span key={f} className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-200">
                        <AlertTriangle className="h-3 w-3" /> {f}
                      </span>
                    ))}
                  </div>
                ) : null;
              })()}
              <InfoGrid>
                <Info label="Doenças / condições" value={textOrDash(anamn.medical_conditions)} />
                <Info label="Medicações" value={textOrDash(anamn.medications)} />
                <Info label="Alergias" value={textOrDash(anamn.allergies)} />
                <Info label="Cirurgias" value={textOrDash(anamn.surgeries)} />
                <Info label="Lesões anteriores" value={textOrDash(anamn.injuries)} />
                <Info label="Objetivos" value={textOrDash(anamn.objectives)} />
                <Info label="Restrições e observações" value={textOrDash(anamn.other ?? anamn.restrictions)} wide />
              </InfoGrid>
            </Panel>
          </div>
        )}

        {section === "cadastro" && sub === "lgpd" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Termos e consentimentos" icon={ShieldCheck} description="Registrados no cadastro e no app do aluno.">
              <div className="space-y-2">
                <ConsentRow label="Uso de dados (LGPD)" granted={!!s.lgpd_consent} date={s.lgpd_consent_date ?? s.lgpd_consent_at} />
                <ConsentRow label="Aceite dos termos" granted={!!s.terms_accepted} date={s.terms_accepted_date} />
                <ConsentRow label="Uso de imagem" granted={!!s.image_rights_consent} />
                <ConsentRow label="Reconhecimento facial (check-in)" granted={!!s.facial_recognition_consent} date={s.facial_recognition_consent_at} />
                <ConsentRow label="Comunicações de marketing" granted={!!s.marketing_consent} />
              </div>
            </Panel>
            <Panel
              title="Fotos de referência"
              icon={Camera}
              description="Usadas para identificar o aluno no check-in por foto."
              action={s.facial_recognition_consent ? (
                <Button size="sm" variant="outline" onClick={() => setRefPhotoOpen(true)}><Plus className="mr-1 h-4 w-4" /> Adicionar</Button>
              ) : undefined}
            >
              {!s.facial_recognition_consent ? (
                <EmptyState icon={AlertTriangle} title="Sem autorização de reconhecimento facial" hint="Com a autorização registrada no cadastro, você pode adicionar fotos de referência aqui." />
              ) : !((q.data as any)?.referencePhotos?.length) ? (
                <EmptyState icon={Camera} title="Nenhuma foto de referência" hint="Adicione 2 ou 3 fotos do rosto, de frente e com boa luz." />
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {(q.data as any).referencePhotos.map((p: any) => (
                    <div key={p.id} className="group relative aspect-square overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100">
                      <img src={p.photo_url} alt="Foto de referência" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        aria-label="Excluir foto"
                        onClick={() => {
                          if (!confirm("Excluir esta foto?")) return;
                          delRefPhoto({ data: { id: p.id } })
                            .then(() => { toast.success("Foto removida"); refresh(); })
                            .catch((e) => toast.error(e.message));
                        }}
                        className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
                      >
                        <Trash2 className="h-5 w-5 text-white" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>
        )}

        {section === "cadastro" && sub === "acesso" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <CheckinCodesCard student={s} onUpdated={() => q.refetch()} />
            <AppPasswordResetCard student={s} />
          </div>
        )}

        {section === "cadastro" && sub === "beneficios" && (
          <Panel title="Benefícios corporativos" icon={Gift} description="Vincule o aluno a plataformas como Gympass e TotalPass. A validação do check-in é automática.">
            <StudentCorporateBenefitsSection studentId={id} />
          </Panel>
        )}

        {/* ================= PLANO E FINANCEIRO ================= */}
        {section === "financeiro" && sub === "plano" && (
          <EnrollmentPanel
            studentId={id}
            enrollments={enrollments}
            plans={(plans.data ?? []) as any[]}
            current={activeEnrollment}
            onChanged={refresh}
            createSignal={createPlanSignal}
          />
        )}
        {section === "financeiro" && sub === "mensalidades" && (
          <InvoicesPanel student={s} invoices={invoices} onChanged={refresh} />
        )}
        {section === "financeiro" && sub === "contratos" && (
          <Panel title="Contratos do aluno" icon={FileText}>
            <StudentContracts studentId={id} student={s} />
          </Panel>
        )}

        {/* ================= EVOLUÇÃO ================= */}
        {section === "evolucao" && sub === "graduacoes" && (
          <div className="space-y-4">
            <Panel
              title="Linha do tempo de graduações"
              icon={TrendingUp}
              action={
                <>
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/dojo/app/evaluations" search={{ nova: 1, aluno: id }}><ClipboardCheck className="mr-1 h-4 w-4" /> Avaliar</Link>
                  </Button>
                  <Button size="sm" onClick={() => setGrad((g) => ({ ...g, open: true, graduation_date: todayISO() }))}>
                    <Plus className="mr-1 h-4 w-4" /> Registrar
                  </Button>
                </>
              }
            >
              {graduations.length === 0 ? (
                <EmptyState icon={GraduationCap} title="Sem graduações registradas" hint="Registre a faixa atual do aluno para acompanhar o tempo até a próxima graduação." />
              ) : (
                <GraduationTimeline
                  graduations={graduations}
                  onEdit={(g) => setGradEdit({ open: true, grad: g, graduation_date: String(g.graduation_date ?? "").slice(0, 10), evaluator: g.evaluator ?? "" })}
                  onIssue={(g) => setCertIssue({ open: true, grad: g, template_id: "" })}
                  onDelete={async (g) => {
                    if (!confirm("Excluir esta graduação? Ela será removida de todo o sistema, incluindo certificados emitidos e o app do aluno.")) return;
                    try {
                      await delGrad({ data: { id: g.id } });
                      refresh();
                      toast.success("Graduação excluída de todo o sistema");
                    } catch (e: any) {
                      toast.error(e?.message ?? "Não foi possível excluir a graduação");
                    }
                  }}
                />
              )}
            </Panel>
            <GraduationCriteriaCard
              student={s}
              belts={belts.data ?? []}
              graduations={graduations}
              attendanceRows={attendanceRows}
              onSaved={refresh}
              saveStudent={saveStudent}
            />
          </div>
        )}

        {section === "evolucao" && sub === "certificados" && (
          <Panel title="Certificados emitidos" icon={Award} description="Emita a partir de uma graduação, na aba Graduações.">
            {certificates.length === 0 ? (
              <EmptyState
                icon={Award}
                title="Nenhum certificado emitido"
                action={graduations.length ? <Button size="sm" variant="outline" onClick={() => go("evolucao", "graduacoes")}>Ir para Graduações</Button> : undefined}
              />
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {certificates.map((c: any) => {
                  const hasTemplate = !!c.template && (!!c.template.background_url || (Array.isArray(c.template.fields) && c.template.fields.length > 0));
                  const beltLabel = c.graduation?.belt?.name
                    ? formatBeltFull(c.graduation.belt.name, c.graduation.belt?.modality, c.graduation.degree)
                    : textOrDash(c.values?.belt);
                  return (
                    <li key={c.id} className="flex items-center gap-3 rounded-xl border border-neutral-200/80 bg-white p-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-100"><Award className="h-5 w-5" /></span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-neutral-900">{c.template?.name ?? "Certificado"}</div>
                        <div className="truncate text-xs text-neutral-500">{beltLabel} · {fmtDate(c.issued_at)}</div>
                      </div>
                      <Button size="icon" variant="ghost" className="h-8 w-8" disabled={!hasTemplate} title="Visualizar" onClick={() => setPreviewCert(c)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8" disabled={!hasTemplate} title="Imprimir"
                        onClick={() => openCertificatePrint([{ template: c.template as CertificateTemplate, values: c.values ?? {} }])}>
                        <Printer className="h-4 w-4" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        )}

        {section === "evolucao" && sub === "competicoes" && (
          <Panel title="Competições" icon={Trophy}>
            <StudentCompetitionHistory studentId={id} />
          </Panel>
        )}

        {/* ================= FREQUÊNCIA ================= */}
        {section === "frequencia" && sub === "presencas" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <MiniStat label="Este mês" value={attendanceThisMonth} />
              <MiniStat label="Total registrado" value={attendanceRows.length} />
              <MiniStat label="Média semanal" value={`${weeklyAvg.toFixed(1).replace(".", ",")}x`} hint="últimas 4 semanas" />
              <MiniStat label="Última presença" value={lastAttendance ? fmtDate(lastAttendance) : "—"} hint={lastAttendance ? relativeTime(lastAttendance) : undefined} />
            </div>
            <Panel title="Últimas 12 semanas" icon={CalendarCheck} description="Cada quadrado é um dia; os preenchidos têm presença.">
              <AttendanceCalendar days={attendanceDays} />
            </Panel>
            <Panel title="Histórico de check-ins" icon={Clock}>
              {attendance.isLoading ? (
                <div className="space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
              ) : attendanceRows.length === 0 ? (
                <EmptyState icon={CalendarCheck} title="Nenhum check-in registrado" />
              ) : (
                <>
                  <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200/80">
                    {attendanceRows.slice(0, attendanceLimit).map((a: any) => (
                      <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                        <span className="flex items-center gap-2 text-neutral-800">
                          <CalendarCheck className="h-4 w-4 text-emerald-600" />
                          <span className="capitalize">{fmtDateTime(a.checked_in_at)}</span>
                        </span>
                        <span className="truncate text-xs text-neutral-500">
                          {[a.dojo_units?.name, enumLabel(CHECKIN_METHOD_LABEL, a.method)].filter((x) => x && x !== "—").join(" · ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {attendanceRows.length > attendanceLimit && (
                    <div className="mt-3 text-center">
                      <Button size="sm" variant="outline" onClick={() => setAttendanceLimit((n) => n + 50)}>
                        Mostrar mais ({attendanceRows.length - attendanceLimit} restantes)
                      </Button>
                    </div>
                  )}
                </>
              )}
            </Panel>
          </div>
        )}

        {section === "frequencia" && sub === "turmas" && (
          <Panel title="Turmas do aluno" icon={Users} description="Para incluir ou tirar o aluno de uma turma, use a Agenda ou o cadastro completo.">
            {studentClasses.isLoading ? (
              <div className="space-y-2"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>
            ) : !studentClasses.data || studentClasses.data.length === 0 ? (
              <EmptyState icon={Users} title="Este aluno ainda não está em nenhuma turma" />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {(studentClasses.data as any[]).map((row: any) => {
                  const cls = row.dojo_classes;
                  if (!cls) return null;
                  const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
                  const schedules = (cls.schedules ?? []).slice().sort((a: any, b: any) => (a.weekday - b.weekday) || String(a.start_time).localeCompare(String(b.start_time)));
                  const hhmm = (t?: string | null) => (t ? String(t).slice(0, 5) : "—");
                  const isActive = (row.status ?? "active") === "active";
                  return (
                    <Link
                      key={row.id}
                      to="/dojo/app/schedule"
                      search={{ studentId: id }}
                      className="group rounded-xl border border-neutral-200 bg-white p-3 shadow-sm transition hover:border-red-300 hover:shadow-md"
                    >
                      <div className="flex items-start gap-3">
                        <span className="mt-1 h-3 w-3 shrink-0 rounded-full ring-2 ring-white" style={{ background: cls.color || "#dc2626" }} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-semibold text-neutral-900">{cls.name}</p>
                            <Badge variant={isActive ? "default" : "secondary"} className="text-[10px]">{isActive ? "Ativo" : row.status ?? "—"}</Badge>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-neutral-500">
                            {cls.modality ? <span>{modalityLabel(cls.modality)}</span> : null}
                            {cls.level ? <span>· {cls.level}</span> : null}
                            {cls.teacher_name ? <span>· Prof. {cls.teacher_name}</span> : null}
                          </div>
                          {(cls.dojo_units?.name || cls.dojo_spaces?.name) ? (
                            <div className="mt-1 flex items-center gap-1 text-[11px] text-neutral-500">
                              <PinIcon className="h-3 w-3" />
                              <span className="truncate">{[cls.dojo_units?.name, cls.dojo_spaces?.name].filter(Boolean).join(" · ")}</span>
                            </div>
                          ) : null}
                          {schedules.length > 0 ? (
                            <ul className="mt-2 flex flex-wrap gap-1">
                              {schedules.map((sc: any) => (
                                <li key={sc.id} className="rounded-md bg-neutral-100 px-1.5 py-0.5 text-[11px] text-neutral-700">
                                  <b>{weekdays[Number(sc.weekday)] ?? "—"}</b> {hhmm(sc.start_time)}–{hhmm(sc.end_time)}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-2 text-[11px] text-neutral-400">Sem horários cadastrados</p>
                          )}
                          <p className="mt-2 text-[10px] uppercase tracking-wide text-neutral-400">Na turma desde {fmtDate(row.enrolled_at)}</p>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </Panel>
        )}

        {/* ================= ANOTAÇÕES ================= */}
        {section === "anotacoes" && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              <Panel title="Nova anotação" icon={NotebookPen} description="Visível só para a equipe da academia.">
                <Textarea
                  rows={3}
                  placeholder="Ex.: conversou sobre a troca de horário; lesão no joelho esquerdo…"
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void saveNote(); } }}
                />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-neutral-400">Ctrl + Enter para salvar</span>
                  <Button size="sm" onClick={() => void saveNote()} disabled={!manualNote.trim() || noteBusy}>
                    {noteBusy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Salvar anotação
                  </Button>
                </div>
              </Panel>
              <Panel title="Anotações" icon={ClipboardList}>
                {notesList.length === 0 ? (
                  <EmptyState icon={NotebookPen} title="Nenhuma anotação" />
                ) : (
                  <ul className="space-y-2">
                    {notesList.map((n, i) => ({ n, i })).reverse().map(({ n, i }) => {
                      const m = n.match(/^\[(\d{2}\/\d{2}\/\d{4})\]\s*([\s\S]*)$/);
                      return (
                        <li key={i} className="group relative rounded-xl border border-neutral-200/80 bg-neutral-50/50 p-3 pr-10">
                          {m && <div className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{m[1]}</div>}
                          <p className="whitespace-pre-wrap break-words text-sm text-neutral-800">{m ? m[2] : n}</p>
                          <button
                            type="button"
                            aria-label="Excluir anotação"
                            onClick={() => void removeNote(i)}
                            className="absolute right-2 top-2 rounded-md p-1.5 text-neutral-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 focus:opacity-100"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Panel>
            </div>
            <Panel title="Histórico do aluno" icon={Sparkles} description="Cadastro, graduações, certificados, pagamentos e presenças recentes.">
              {timeline.length === 0 ? (
                <EmptyState title="Nenhuma movimentação ainda" />
              ) : (
                <ol className="space-y-3">
                  {timeline.slice(0, 60).map((ev, idx) => <TimelineItem key={idx} ev={ev} withDate />)}
                </ol>
              )}
            </Panel>
          </div>
        )}
      </SectionErrorBoundary>

      {/* ================= DIÁLOGOS ================= */}
      <EditStudentDialog
        open={!!editPart}
        onOpenChange={(v) => { if (!v) setEditPart(null); }}
        part={editPart ?? "dados"}
        student={s}
        onSaved={refresh}
      />

      {/* Foto do aluno */}
      <Dialog open={photoOpen} onOpenChange={setPhotoOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Foto do aluno</DialogTitle>
            <DialogDescription>Aparece na ficha, no app do aluno e na carteirinha.</DialogDescription>
          </DialogHeader>
          <StudentPhotoCapture
            value={s.photo_url}
            onChange={async (url) => {
              try {
                await saveStudent({ data: { id, full_name: s.full_name, photo_url: url } });
                toast.success(url ? "Foto atualizada" : "Foto removida");
                refresh();
                if (url) setPhotoOpen(false);
              } catch (e: any) { toast.error(e?.message ?? "Não foi possível salvar a foto"); }
            }}
          />
        </DialogContent>
      </Dialog>

      {/* Foto de referência (check-in por foto) */}
      <Dialog open={refPhotoOpen} onOpenChange={setRefPhotoOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nova foto de referência</DialogTitle>
            <DialogDescription>Rosto de frente, sem boné ou óculos escuros, com boa luz.</DialogDescription>
          </DialogHeader>
          <StudentPhotoCapture
            value={null}
            onChange={async (url) => {
              if (!url) return;
              try {
                await addRefPhoto({ data: { studentId: id, photoUrl: url } });
                toast.success("Foto de referência adicionada");
                refresh();
                setRefPhotoOpen(false);
              } catch (e: any) { toast.error(e?.message ?? "Não foi possível adicionar a foto"); }
            }}
          />
        </DialogContent>
      </Dialog>

      {/* Registrar graduação */}
      <Dialog open={grad.open} onOpenChange={(v) => { if (!gradBusy) setGrad((g) => ({ ...g, open: v })); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Registrar graduação</DialogTitle>
            <DialogDescription>Com data futura, a graduação fica agendada e passa a valer no dia.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Faixa" className="sm:col-span-2">
              <select className={SELECT_CLS} value={grad.belt_id} onChange={(e) => setGrad({ ...grad, belt_id: e.target.value, degree: 0 })}>
                <option value="">Selecione a faixa</option>
                {Object.entries(
                  beltOptions.reduce((acc: Record<string, any[]>, b: any) => {
                    const k = b.modality ?? "jiu-jitsu";
                    (acc[k] ??= []).push(b);
                    return acc;
                  }, {}),
                ).map(([mod, list]) => (
                  <optgroup key={mod} label={modalityLabel(mod)}>
                    {(list as any[]).map((b) => <option key={b.id} value={b.id}>{formatBeltName(b.name, b.modality)}</option>)}
                  </optgroup>
                ))}
              </select>
            </Field>
            <Field label={selBelt ? `${degreeUnit(selBelt.modality)[0]?.toUpperCase()}${degreeUnit(selBelt.modality).slice(1)}` : "Grau"}>
              <select className={SELECT_CLS} value={grad.degree} disabled={!selBelt} onChange={(e) => setGrad({ ...grad, degree: Number(e.target.value) })}>
                {Array.from({ length: (selBelt?.max_degrees ?? 4) + 1 }).map((_, i) => (
                  <option key={i} value={i}>{formatDegree(i, selBelt?.modality, selBelt?.name)}</option>
                ))}
              </select>
            </Field>
            <Field label="Data">
              <Input type="date" value={grad.graduation_date} onChange={(e) => setGrad({ ...grad, graduation_date: e.target.value })} />
            </Field>
            <Field label="Avaliador">
              <Input placeholder="Nome do professor" value={grad.evaluator} onChange={(e) => setGrad({ ...grad, evaluator: e.target.value })} />
            </Field>
            <Field label="Observação">
              <Input placeholder="Opcional" value={grad.notes} onChange={(e) => setGrad({ ...grad, notes: e.target.value })} />
            </Field>
            {selBelt && (
              <div className="sm:col-span-2 flex justify-center rounded-xl bg-neutral-50 p-3">
                <BeltAuto belt={selBelt} degree={grad.degree} className="w-[240px]" />
              </div>
            )}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setGrad((g) => ({ ...g, open: false }))} disabled={gradBusy}>Cancelar</Button>
            <Button onClick={() => void doAddGrad()} disabled={gradBusy || !grad.belt_id}>
              {gradBusy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Registrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Trancar / cancelar matrícula */}
      <Dialog open={cancelDialog.open} onOpenChange={(v) => { if (!cancelBusy) setCancelDialog((d) => ({ ...d, open: v })); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Trancar ou cancelar matrícula</DialogTitle>
            <DialogDescription>
              Escolha como encerrar o vínculo de <strong>{s.full_name}</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {!isFrozen && (
              <label className={cn(
                "block cursor-pointer rounded-xl border p-3 transition",
                cancelDialog.mode === "freeze" ? "border-amber-400 bg-amber-50 dark:bg-amber-950/20" : "border-neutral-200 hover:border-amber-300 dark:border-neutral-800",
              )}>
                <div className="flex items-start gap-3">
                  <input type="radio" name="cancel-mode" className="mt-1" checked={cancelDialog.mode === "freeze"} onChange={() => setCancelDialog((d) => ({ ...d, mode: "freeze" }))} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">Trancar matrícula</div>
                    <div className="text-xs text-muted-foreground">
                      Suspende as mensalidades (cancela as que ainda não venceram), os lembretes e o valor no MRR. O aluno continua cadastrado e pode ser reativado a qualquer momento.
                    </div>
                    {cancelDialog.mode === "freeze" && (
                      <div className="mt-2">
                        <label className="text-xs font-medium">Reativar automaticamente em (opcional)</label>
                        <Input type="date" value={cancelDialog.frozen_until} min={todayISO()} onChange={(e) => setCancelDialog((d) => ({ ...d, frozen_until: e.target.value }))} className="mt-1" />
                        <p className="mt-1 text-[11px] text-muted-foreground">Deixe em branco para trancar por tempo indeterminado.</p>
                      </div>
                    )}
                  </div>
                </div>
              </label>
            )}

            <label className={cn(
              "block cursor-pointer rounded-xl border p-3 transition",
              cancelDialog.mode === "cancel" ? "border-red-400 bg-red-50 dark:bg-red-950/20" : "border-neutral-200 hover:border-red-300 dark:border-neutral-800",
            )}>
              <div className="flex items-start gap-3">
                <input type="radio" name="cancel-mode" className="mt-1" checked={cancelDialog.mode === "cancel"} onChange={() => setCancelDialog((d) => ({ ...d, mode: "cancel" }))} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-red-700 dark:text-red-300">Cancelar definitivamente</div>
                  <div className="text-xs text-muted-foreground">
                    Encerra a matrícula e apaga <strong>todos</strong> os registros do aluno (presenças, mensalidades, contratos, graduações, avaliações, fotos) e o acesso ao app do aluno. Esta ação não pode ser desfeita.
                  </div>
                </div>
              </div>
            </label>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setCancelDialog((d) => ({ ...d, open: false }))} disabled={cancelBusy}>Voltar</Button>
            <Button
              onClick={() => void confirmCancelAction()}
              disabled={cancelBusy}
              className={cancelDialog.mode === "cancel" ? "bg-red-600 text-white hover:bg-red-700" : "bg-amber-600 text-white hover:bg-amber-700"}
            >
              {cancelBusy ? "Processando..." : cancelDialog.mode === "freeze" ? "Trancar matrícula" : "Cancelar definitivamente"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Editar graduação (data / avaliador) */}
      <Dialog open={gradEdit.open} onOpenChange={(v) => { if (!v) setGradEdit({ open: false, grad: null, graduation_date: "", evaluator: "" }); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Editar graduação</DialogTitle>
            <DialogDescription>
              {gradEdit.grad ? formatBeltFull(gradEdit.grad.belt?.name ?? "", gradEdit.grad.belt?.modality, gradEdit.grad.degree) : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Data da graduação">
              <Input type="date" value={gradEdit.graduation_date} onChange={(e) => setGradEdit((p) => ({ ...p, graduation_date: e.target.value }))} />
            </Field>
            <Field label="Avaliador">
              <Input placeholder="Nome do avaliador" value={gradEdit.evaluator} onChange={(e) => setGradEdit((p) => ({ ...p, evaluator: e.target.value }))} />
            </Field>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setGradEdit({ open: false, grad: null, graduation_date: "", evaluator: "" })}>Cancelar</Button>
            <Button
              disabled={gradEditBusy || !gradEdit.graduation_date}
              onClick={async () => {
                if (!gradEdit.grad) return;
                setGradEditBusy(true);
                try {
                  await updGrad({ data: { id: gradEdit.grad.id, graduation_date: gradEdit.graduation_date, evaluator: gradEdit.evaluator.trim() || null } });
                  setGradEdit({ open: false, grad: null, graduation_date: "", evaluator: "" });
                  refresh();
                  toast.success("Graduação atualizada");
                } catch (e: any) {
                  toast.error(e?.message ?? "Não foi possível atualizar a graduação");
                } finally {
                  setGradEditBusy(false);
                }
              }}
            >
              {gradEditBusy ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Emitir certificado a partir de uma graduação */}
      <Dialog open={certIssue.open} onOpenChange={(v) => { if (!v) setCertIssue({ open: false, grad: null, template_id: "" }); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Emitir certificado</DialogTitle>
            <DialogDescription>
              {certIssue.grad
                ? `${formatBeltFull(certIssue.grad.belt?.name ?? "", certIssue.grad.belt?.modality, certIssue.grad.degree)} · ${fmtDate(certIssue.grad.graduation_date)}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Modelo de certificado</label>
            <Select value={certIssue.template_id} onValueChange={(v) => setCertIssue((p) => ({ ...p, template_id: v }))}>
              <SelectTrigger><SelectValue placeholder="Selecione um modelo" /></SelectTrigger>
              <SelectContent>
                {(certTemplates.data ?? []).map((t: any) => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {(certTemplates.data ?? []).length === 0 && (
              <p className="text-xs text-muted-foreground">
                Nenhum modelo cadastrado. Crie um em <Link to="/dojo/app/certificates" className="font-medium text-primary underline">Certificados</Link>.
              </p>
            )}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setCertIssue({ open: false, grad: null, template_id: "" })}>Cancelar</Button>
            <Button
              disabled={!certIssue.template_id || issuingCert}
              onClick={async () => {
                if (!certIssue.grad || !certIssue.template_id) return;
                setIssuingCert(true);
                try {
                  const publicHash = (globalThis.crypto?.randomUUID?.() ?? String(Date.now())).replace(/-/g, "").slice(0, 24);
                  const values = buildIssueValues({
                    student: s,
                    academy: branding ?? {},
                    graduation: certIssue.grad,
                    publicHash,
                    origin: typeof window !== "undefined" ? window.location.origin : "",
                    extra: {
                      professor_nome: certIssue.grad.evaluator ?? "",
                      graduacao_observacoes: certIssue.grad.notes ?? "",
                      certificado_data: fmtDate(certIssue.grad.graduation_date),
                    },
                  });
                  await issueCertFn({
                    data: { student_id: id, graduation_id: certIssue.grad.id, template_id: certIssue.template_id, values },
                  });
                  setCertIssue({ open: false, grad: null, template_id: "" });
                  refresh();
                  toast.success("Certificado emitido e salvo nos certificados do aluno");
                  go("evolucao", "certificados");
                } catch (e: any) {
                  toast.error(e?.message ?? "Não foi possível emitir o certificado");
                } finally {
                  setIssuingCert(false);
                }
              }}
            >
              {issuingCert ? "Emitindo..." : "Emitir"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CertificatePreviewDialog
        open={!!previewCert}
        onOpenChange={(v) => { if (!v) setPreviewCert(null); }}
        template={previewCert?.template ?? null}
        values={previewCert?.values ?? {}}
        title={previewCert ? `Certificado — ${s.full_name}` : undefined}
      />
    </div>
  );
}

// ============ HELPERS ============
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

/** Mantido para o cartão de critério de graduação. */
function SectionCard({ title, icon, children }: { title: string; icon: any; children: React.ReactNode }) {
  return <Panel title={title} icon={icon}>{children}</Panel>;
}

function EditBtn({ onClick }: { onClick: () => void }) {
  return (
    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onClick}>
      <Pencil className="mr-1 h-3.5 w-3.5" /> Editar
    </Button>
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

function HeroStatusPill({ status }: { status?: string }) {
  const tones: Record<StudentStatusTone, { cls: string; dot: string }> = {
    ok: { cls: "border-emerald-200 bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
    muted: { cls: "border-neutral-200 bg-neutral-50 text-neutral-600", dot: "bg-neutral-400" },
    warn: { cls: "border-amber-200 bg-amber-50 text-amber-800", dot: "bg-amber-500" },
    danger: { cls: "border-red-200 bg-red-50 text-red-700", dot: "bg-red-500" },
    info: { cls: "border-sky-200 bg-sky-50 text-sky-700", dot: "bg-sky-500" },
  };
  const cfg = { ...tones[studentStatusTone(status)], label: studentStatusLabel(status) };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] ${cfg.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} /> {cfg.label}
    </span>
  );
}

function ConsentRow({ label, granted, date }: { label: string; granted: boolean; date?: string | null }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200/80 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-neutral-900">{label}</div>
        {granted && date && <div className="mt-0.5 text-[11px] text-neutral-500">Registrado em {fmtDate(date)}</div>}
      </div>
      <span className={cn(
        "shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1",
        granted ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-neutral-100 text-neutral-500 ring-neutral-200",
      )}>
        {granted ? "Autorizado" : "Pendente"}
      </span>
    </div>
  );
}

/** Faixa de 30 dias (visão geral). */
function AttendanceStrip({ days }: { days: string[] }) {
  const set = new Set(days);
  const list = Array.from({ length: 30 }).map((_, i) => addDaysISO(todayISO(), -(29 - i)));
  return (
    <div className="flex gap-[3px]">
      {list.map((key) => (
        <div
          key={key}
          title={`${brDate(key)}${set.has(key) ? " — presença" : ""}`}
          className={cn("h-7 flex-1 rounded-[3px]", set.has(key) ? "bg-emerald-500" : "bg-neutral-100")}
        />
      ))}
    </div>
  );
}

/** Calendário de 12 semanas (colunas = semanas, linhas = dias da semana). */
function AttendanceCalendar({ days }: { days: string[] }) {
  const counts = new Map<string, number>();
  for (const d of days) counts.set(d, (counts.get(d) ?? 0) + 1);
  const today = todayISO();
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay(); // 0 = domingo
  const start = addDaysISO(today, -(7 * 11 + weekday));
  const weeks = Array.from({ length: 12 }).map((_, w) => Array.from({ length: 7 }).map((__, d) => addDaysISO(start, w * 7 + d)));
  const labels = ["D", "S", "T", "Q", "Q", "S", "S"];
  const total = weeks.flat().filter((d) => d <= today && counts.has(d)).length;
  return (
    <div className="space-y-2">
      <div className="flex gap-1 overflow-x-auto pb-1">
        <div className="grid shrink-0 grid-rows-7 gap-1 pr-1 text-[10px] font-medium text-neutral-400">
          {labels.map((l, i) => <div key={i} className="grid h-4 place-items-center sm:h-5">{l}</div>)}
        </div>
        {weeks.map((week, wi) => (
          <div key={wi} className="grid w-4 shrink-0 grid-rows-7 gap-1 sm:w-5">
            {week.map((d) => {
              const future = d > today;
              const n = counts.get(d) ?? 0;
              return (
                <div
                  key={d}
                  title={future ? "" : `${brDate(d)}${n ? ` — ${n} check-in${n > 1 ? "s" : ""}` : ""}`}
                  className={cn(
                    "h-4 rounded-[4px] sm:h-5",
                    future ? "bg-transparent" : n > 1 ? "bg-emerald-700" : n === 1 ? "bg-emerald-500" : "bg-neutral-100",
                    d === today && "ring-2 ring-red-400 ring-offset-1",
                  )}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
        <span>{total} {total === 1 ? "dia com presença" : "dias com presença"} nas últimas 12 semanas</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] bg-neutral-100" /> sem
          <span className="ml-2 h-3 w-3 rounded-[3px] bg-emerald-500" /> presença
          <span className="ml-2 h-3 w-3 rounded-[3px] bg-emerald-700" /> 2+
        </span>
      </div>
    </div>
  );
}

function scheduleSummary(schedules?: any[] | null) {
  const wd = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const list = (schedules ?? []).slice().sort((a: any, b: any) => (a.weekday - b.weekday) || String(a.start_time).localeCompare(String(b.start_time)));
  if (!list.length) return "Sem horários";
  const days = Array.from(new Set(list.map((x: any) => wd[Number(x.weekday)] ?? ""))).join(", ");
  const first = String(list[0].start_time ?? "").slice(0, 5);
  return `${days}${first ? ` · ${first}` : ""}`;
}

function relativeTime(iso: string): string {
  const diffDays = Math.round(
    (new Date(`${todayISO()}T12:00:00Z`).getTime() - new Date(`${dayISO(iso)}T12:00:00Z`).getTime()) / 86400000,
  );
  if (diffDays <= 0) return "Hoje";
  if (diffDays === 1) return "Ontem";
  if (diffDays < 7) return `Há ${diffDays} dias`;
  if (diffDays < 30) { const w = Math.floor(diffDays / 7); return `Há ${w} ${w === 1 ? "semana" : "semanas"}`; }
  if (diffDays < 365) { const m = Math.floor(diffDays / 30); return `Há ${m} ${m === 1 ? "mês" : "meses"}`; }
  const y = Math.floor(diffDays / 365);
  return `Há ${y} ${y === 1 ? "ano" : "anos"}`;
}

type TimelineEvent = { date: string; title: string; description?: string; Icon: any; tone: "red" | "emerald" | "amber" | "sky" | "neutral" };

const TONE_BG: Record<TimelineEvent["tone"], string> = {
  red: "bg-red-50 text-red-600 ring-red-100",
  emerald: "bg-emerald-50 text-emerald-600 ring-emerald-100",
  amber: "bg-amber-50 text-amber-600 ring-amber-100",
  sky: "bg-sky-50 text-sky-600 ring-sky-100",
  neutral: "bg-neutral-100 text-neutral-500 ring-neutral-200",
};

function TimelineItem({ ev, withDate }: { ev: TimelineEvent; withDate?: boolean }) {
  return (
    <li className="flex gap-3">
      <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ring-1", TONE_BG[ev.tone])}>
        <ev.Icon className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-medium text-neutral-900">{ev.title}</span>
          <span className="shrink-0 text-[11px] text-neutral-400">{withDate ? fmtDate(ev.date) : relativeTime(ev.date)}</span>
        </div>
        {ev.description && <div className="truncate text-xs text-neutral-500">{ev.description}</div>}
      </div>
    </li>
  );
}

function buildTimeline({ graduations, invoices, certificates, attendanceRows, student }: {
  graduations: any[]; invoices: any[]; certificates: any[]; attendanceRows: any[]; student: any;
}): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  if (student.created_at) {
    events.push({ date: student.created_at, title: "Aluno cadastrado", description: "Registro inicial no dojo", Icon: UserIcon, tone: "neutral" });
  }
  for (const g of graduations) {
    if (!g.graduation_date) continue;
    events.push({
      date: g.graduation_date,
      title: `${g.applied_at ? "Graduação" : "Graduação agendada"} · ${formatBeltFull(g.belt?.name ?? "faixa", g.belt?.modality, g.degree ?? 0)}`,
      description: g.evaluator ? `Avaliador: ${g.evaluator}` : undefined,
      Icon: GraduationCap,
      tone: "red",
    });
  }
  for (const c of certificates) {
    if (!c.issued_at) continue;
    events.push({ date: c.issued_at, title: "Certificado emitido", description: c.template?.name, Icon: Award, tone: "amber" });
  }
  for (const i of invoices) {
    if (i.status === "paid" && i.paid_at) {
      events.push({ date: i.paid_at, title: `Pagamento recebido · ${brl(i.amount)}`, description: i.description ?? "Mensalidade", Icon: Wallet, tone: "emerald" });
    }
  }
  for (const a of attendanceRows.slice(0, 10)) {
    events.push({ date: a.checked_in_at, title: "Presença na aula", description: a.dojo_units?.name ?? undefined, Icon: CalendarCheck, tone: "sky" });
  }

  events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return events;
}

/** Graduações agrupadas por modalidade, da mais recente para a mais antiga. */
function GraduationTimeline({
  graduations, onEdit, onIssue, onDelete,
}: {
  graduations: any[]; onEdit: (g: any) => void; onIssue: (g: any) => void; onDelete: (g: any) => void;
}) {
  const groups = new Map<string, any[]>();
  for (const g of graduations) {
    const mod = String(g.belt?.modality ?? "jiu-jitsu");
    groups.set(mod, [...(groups.get(mod) ?? []), g]);
  }
  const entries = Array.from(groups.entries());
  return (
    <div className="space-y-6">
      {entries.map(([mod, items]) => (
        <div key={mod}>
          {entries.length > 1 && (
            <div className="mb-3 flex items-center gap-2">
              <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-red-700">{modalityLabel(mod)}</span>
              <span className="text-[11px] text-neutral-500">{items.length} {items.length === 1 ? "graduação" : "graduações"}</span>
            </div>
          )}
          <ol className="relative space-y-3 border-l-2 border-neutral-200 pl-5">
            {items.map((g: any, idx: number) => (
              <li key={g.id} className="relative">
                <span className={cn(
                  "absolute -left-[27px] top-4 h-3.5 w-3.5 rounded-full border-2 bg-white",
                  idx === 0 && g.applied_at ? "border-red-500 ring-4 ring-red-100" : "border-neutral-300",
                )} />
                <div className="flex flex-col gap-3 rounded-xl border border-neutral-200/80 bg-white p-3 sm:flex-row sm:items-center sm:gap-4">
                  <div className="h-[26px] w-[176px] shrink-0 overflow-hidden">
                    <div className="h-8 w-[220px] origin-top-left scale-[0.8]">
                      {g.belt ? <BeltAuto belt={g.belt} degree={g.degree} className="w-full" /> : null}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="truncate font-semibold text-neutral-900">{formatBeltFull(g.belt?.name ?? "", g.belt?.modality, g.degree)}</span>
                      {!g.applied_at && (
                        <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">Agendada</span>
                      )}
                    </div>
                    <div className="truncate text-xs text-neutral-500">
                      {fmtDate(g.graduation_date)} · {g.evaluator || "Avaliador não informado"}{g.notes ? ` · ${g.notes}` : ""}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 self-end sm:self-auto">
                    <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => onIssue(g)}>
                      <Award className="h-3.5 w-3.5" /> Certificado
                    </Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" title="Editar" onClick={() => onEdit(g)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" title="Excluir" onClick={() => onDelete(g)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

// ============ CHECK-IN ============
function CheckinCodesCard({ student, onUpdated }: { student: any; onUpdated: () => void }) {
  const regen = useServerFn(regenerateStudentCodes);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!student.qr_token) { setQr(null); return; }
    qrToDataURL(student.qr_token, { width: 320, margin: 1, color: { dark: "#0a0a0a", light: "#ffffff" } })
      .then((u) => { if (alive) setQr(u); })
      .catch(() => { if (alive) setQr(null); });
    return () => { alive = false; };
  }, [student.qr_token]);

  async function run(kind: "pin" | "qr") {
    if (!confirm(kind === "pin" ? "Gerar um novo PIN? O PIN atual deixa de funcionar." : "Gerar um novo QR Code? O QR atual (inclusive na carteirinha do app) deixa de funcionar.")) return;
    setBusy(true);
    try {
      await regen({ data: { studentId: student.id, resetPin: kind === "pin", resetQr: kind === "qr" } });
      toast.success(kind === "pin" ? "Novo PIN gerado" : "Novo QR Code gerado");
      onUpdated();
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  }
  return (
    <Panel title="Check-in" icon={QrCode} description="O aluno faz check-in com o PIN no totem ou com o QR Code da carteirinha do app.">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="grid h-36 w-36 shrink-0 place-items-center overflow-hidden rounded-xl border border-neutral-200 bg-white">
          {qr ? <img src={qr} alt="QR Code de check-in" className="h-full w-full" /> : <QrCode className="h-10 w-10 text-neutral-300" />}
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">PIN</div>
            <div className="font-mono text-3xl font-bold tracking-[0.25em] text-neutral-950">{student.checkin_pin ?? "—"}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void run("pin")}>
              <RefreshCw className="mr-1 h-3.5 w-3.5" /> Novo PIN
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void run("qr")}>
              <RefreshCw className="mr-1 h-3.5 w-3.5" /> Novo QR
            </Button>
            {qr && (
              <Button size="sm" variant="ghost" asChild>
                <a href={qr} download={`qr-checkin-${String(student.full_name ?? "aluno").split(" ")[0].toLowerCase()}.png`}>
                  <Download className="mr-1 h-3.5 w-3.5" /> Baixar QR
                </a>
              </Button>
            )}
          </div>
        </div>
      </div>
    </Panel>
  );
}

// ============ SENHA DO APP ============
function AppPasswordResetCard({ student }: { student: any }) {
  const generate = useServerFn(generateStudentPasswordResetCode);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<{ code: string; expiresAt: string } | null>(null);
  async function run() {
    setBusy(true);
    try {
      setIssued(await generate({ data: { studentId: student.id } }));
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  }
  const expiresAt = issued
    ? new Date(issued.expiresAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : null;
  return (
    <Panel title="App do aluno" icon={KeyRound}>
      {!student.user_id ? (
        <EmptyState icon={KeyRound} title="O aluno ainda não ativou o app" hint="No primeiro acesso, com o e-mail do cadastro, ele mesmo cria a senha." />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-200">
            <ShieldCheck className="h-4 w-4" /> App ativado{student.email ? ` · ${student.email}` : ""}
          </div>
          <p className="text-sm text-neutral-600">
            Esqueceu a senha? Gere um código e passe ao aluno. Ele digita o código no app, em “Esqueci minha senha”, e cria uma nova.
          </p>
          {issued && (
            <div className="rounded-xl border border-red-200 bg-red-50/60 p-3 text-center">
              <div className="font-mono text-3xl font-bold tracking-[0.3em] text-neutral-950">{issued.code}</div>
              <div className="mt-1 text-[11px] text-neutral-500">Vale até {expiresAt} · uso único</div>
            </div>
          )}
          <Button size="sm" variant={issued ? "outline" : "default"} disabled={busy} onClick={() => void run()}>
            <KeyRound className="mr-1 h-3.5 w-3.5" /> {issued ? "Gerar novo código" : "Gerar código de recuperação"}
          </Button>
        </div>
      )}
    </Panel>
  );
}

// ============ Impressão: Ficha Cadastral do Aluno (padrão A4 premium) ============
function printStudentReport(p: {
  student: any;
  branding: any;
  belts: any[];
  graduations: any[];
  enrollments: any[];
  invoices: any[];
  certificates: any[];
  attendanceRows: any[];
  competitions: any[];
  currentBelts: any[];
  metrics: {
    daysTraining: number;
    attendanceThisMonth: number;
    paidInvoices: number;
    pendingInvoices: number;
    age: number | null;
    enrollmentDate: string | null;
    lastAttendance: string | null;
  };
}) {
  const {
    student: s, branding, belts, graduations, enrollments, invoices, certificates,
    attendanceRows, competitions, currentBelts, metrics,
  } = p;
  const anamn = s?.anamnesis ?? {};
  const currentEnroll = enrollments.find((e: any) => e.status === "active") ?? enrollments[0];
  const primary = branding?.brand_primary || "#dc2626";
  const now = new Date();
  const printedAt = now.toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
  const academyName = branding?.trade_name || branding?.legal_name || "AMT Dojo Manager";
  const cnpj = (branding as any)?.cnpj || (branding as any)?.tax_id || null;
  const bAddress = [
    (branding as any)?.address_street, (branding as any)?.address_number,
    (branding as any)?.address_neighborhood, (branding as any)?.address_city,
    (branding as any)?.address_state,
  ].filter(Boolean).join(", ");
  const bPhone = (branding as any)?.phone;
  const bEmail = (branding as any)?.email;
  const studentCode = String(s.id ?? "").slice(0, 8).toUpperCase();

  // ---- Status financeiro ----
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const overdue = invoices.filter((i: any) =>
    i.status !== "paid" && i.status !== "cancelled" && i.due_date && new Date(i.due_date) < today);
  const pending = invoices.filter((i: any) =>
    i.status !== "paid" && i.status !== "cancelled" && (!i.due_date || new Date(i.due_date) >= today));
  const totalPaid = invoices.filter((i: any) => i.status === "paid").reduce((sum: number, i: any) => sum + Number(i.amount || 0), 0);
  const totalOverdue = overdue.reduce((sum: number, i: any) => sum + Number(i.amount || 0), 0);
  const finState: { label: string; tone: "ok" | "warn" | "danger" } =
    overdue.length > 0 ? { label: "Em atraso", tone: "danger" }
    : pending.length > 0 ? { label: "Cobrança pendente", tone: "warn" }
    : { label: "Adimplente", tone: "ok" };

  // ---- Frequência: últimos 6 meses ----
  const monthBuckets: Array<{ key: string; label: string; count: number }> = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
    monthBuckets.push({ key, label: label.charAt(0).toUpperCase() + label.slice(1), count: 0 });
  }
  attendanceRows.forEach((a: any) => {
    if (!a.checked_in_at) return;
    const d = new Date(a.checked_in_at);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const b = monthBuckets.find((x) => x.key === k);
    if (b) b.count += 1;
  });
  const attMax = Math.max(1, ...monthBuckets.map((b) => b.count));
  const totalCheckins = attendanceRows.length;

  // ---- Competições: estatísticas ----
  const compStats = competitions.reduce(
    (acc: any, r: any) => {
      acc.total += 1;
      if (r.medal === "gold") acc.gold += 1;
      else if (r.medal === "silver") acc.silver += 1;
      else if (r.medal === "bronze") acc.bronze += 1;
      acc.wins += Number(r.wins ?? 0);
      acc.losses += Number(r.losses ?? 0);
      return acc;
    },
    { total: 0, gold: 0, silver: 0, bronze: 0, wins: 0, losses: 0 },
  );

  // ---- Helpers de linha ----
  const rowSafe = (label: string, value: any) => {
    const v = value == null || value === "" ? "—" : String(value);
    return `<div class="fd"><div class="fd-l">${escapeHtml(label)}</div><div class="fd-v">${escapeHtml(v)}</div></div>`;
  };
  const gridBlock = (rows: Array<[string, any]>) =>
    `<div class="grid-2">${rows.map(([k, v]) => rowSafe(k, v)).join("")}</div>`;

  // ---- Header repetido ----
  const logoImg = branding?.logo_url
    ? `<img src="${escapeHtml(branding.logo_url)}" crossorigin="anonymous" alt="${escapeHtml(academyName)}"/>`
    : `<div class="rh-fallback">${escapeHtml(academyName.slice(0,1).toUpperCase())}</div>`;
  const headerHtml = `
    <div class="rh">
      <div class="rh-brand">
        <div class="rh-logo">${logoImg}</div>
        <div>
          <div class="rh-eyebrow">Ficha Cadastral</div>
          <div class="rh-name">${escapeHtml(academyName)}</div>
        </div>
      </div>
      <div class="rh-meta">
        <span class="rh-tag">${escapeHtml(s.full_name)}</span>
        <span>Cód. ${escapeHtml(studentCode)}</span>
      </div>
    </div>`;
  const footerHtml = `
    <div class="rf">
      <span>Documento gerado pelo AMT Dojo Manager</span>
      <span>${escapeHtml(printedAt)}</span>
      <span>Página {{pagina_atual}} de {{total_paginas}}</span>
    </div>`;

  // ---- Cover / hero ----
  const photo = s.photo_url
    ? `<img src="${escapeHtml(s.photo_url)}" crossorigin="anonymous" alt="${escapeHtml(s.full_name)}"/>`
    : `<div class="ph-fallback">${escapeHtml((s.full_name ?? "?").slice(0, 1).toUpperCase())}</div>`;

  const statusTone = s.status === "active" ? "ok" : (s.status === "inactive" ? "muted" : "warn");
  const statusLabel = studentStatusLabel(s.status);

  const heroChips = [
    ["Código", studentCode],
    ["Unidade", s.unit?.name || "—"],
    ["Modalidade", anamn.modality || "—"],
    ["Matrícula", fmtDate(metrics.enrollmentDate)],
    ["Idade", metrics.age != null ? `${metrics.age} anos` : "—"],
  ]
    .map(([k, v]) => `<div class="chip"><span>${escapeHtml(String(k))}</span><strong>${escapeHtml(String(v ?? "—"))}</strong></div>`)
    .join("");

  // ---- Graduações ----
  const gradsRows = graduations.length
    ? graduations
        .map((g: any) =>
          `<tr>
            <td>${escapeHtml(fmtDate(g.graduation_date))}</td>
            <td>${escapeHtml(g.belt?.name ?? "—")}</td>
            <td>${escapeHtml(formatDegree(g.degree, g.belt?.modality, g.belt?.name))}</td>
            <td>${escapeHtml(g.belt?.modality ?? "—")}</td>
            <td>${escapeHtml(g.evaluator ?? "—")}</td>
          </tr>`)
        .join("")
    : `<tr><td colspan="5" class="empty">Sem graduações registradas.</td></tr>`;

  // ---- Competições ----
  const medalMap: Record<string, string> = { gold: "🥇 Ouro", silver: "🥈 Prata", bronze: "🥉 Bronze", participation: "🎗 Participação" };
  const compRows = competitions.length
    ? competitions
        .map((c: any) => `<tr>
            <td>${escapeHtml(fmtDate(c.competition_start_at))}</td>
            <td>${escapeHtml(c.competition_name ?? "—")}</td>
            <td>${escapeHtml(c.category ?? "—")}</td>
            <td>${escapeHtml(c.belt_name ?? "—")}</td>
            <td>${c.medal ? `<span class="pill pill-${c.medal}">${escapeHtml(medalMap[c.medal] ?? c.medal)}</span>` : "—"}</td>
            <td class="num">${escapeHtml(String(c.wins ?? 0))}–${escapeHtml(String(c.losses ?? 0))}</td>
          </tr>`)
        .join("")
    : `<tr><td colspan="6" class="empty">Sem participações registradas.</td></tr>`;

  // ---- Certificados ----
  const certRows = certificates.length
    ? certificates
        .map((c: any) => `<tr>
            <td>${escapeHtml(fmtDate(c.issued_at ?? c.created_at))}</td>
            <td>${escapeHtml(c.title ?? c.template_name ?? "—")}</td>
            <td>${escapeHtml((c as any).certificate_code ?? c.id?.slice(0, 8)?.toUpperCase() ?? "—")}</td>
          </tr>`)
        .join("")
    : `<tr><td colspan="3" class="empty">Sem certificados emitidos.</td></tr>`;

  // ---- Frequência: últimas presenças ----
  const attendanceRecent = attendanceRows.slice(0, 12);
  const attendanceRowsHtml = attendanceRecent.length
    ? attendanceRecent
        .map((a: any) => `<tr>
            <td>${escapeHtml(fmtDate(a.checked_in_at))}</td>
            <td>${escapeHtml(a.checked_in_at ? new Date(a.checked_in_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "—")}</td>
            <td>${escapeHtml(a.class_name ?? a.dojo_class?.name ?? "—")}</td>
          </tr>`)
        .join("")
    : `<tr><td colspan="3" class="empty">Sem presenças recentes.</td></tr>`;

  // ---- Financeiro ----
  const invRows = invoices.length
    ? invoices
        .slice(0, 24)
        .map((i: any) => {
          const isPaid = i.status === "paid";
          const isOver = !isPaid && i.status !== "cancelled" && i.due_date && new Date(i.due_date) < today;
          const cls = isPaid ? "pill-ok" : isOver ? "pill-danger" : "pill-warn";
          const label = isPaid ? "Paga" : isOver ? "Atrasada" : (i.status === "cancelled" ? "Cancelada" : "Pendente");
          return `<tr>
            <td>${escapeHtml(i.description ?? "Mensalidade")}</td>
            <td class="num">${escapeHtml(brl(i.amount))}</td>
            <td>${escapeHtml(fmtDate(i.due_date))}</td>
            <td>${escapeHtml(i.paid_at ? fmtDate(i.paid_at) : "—")}</td>
            <td><span class="pill ${cls}">${label}</span></td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="5" class="empty">Sem cobranças lançadas.</td></tr>`;

  // ---- Anamnese: alerts ----
  const alerts = [
    anamn.heart_issues && "Cardíaco",
    anamn.diabetes && "Diabetes",
    anamn.hypertension && "Hipertensão",
    anamn.asthma && "Asma",
    anamn.pregnant && "Gestante",
    anamn.smoking && "Fumante",
    anamn.alcohol && "Álcool",
  ].filter(Boolean) as string[];

  // ---- Documentos ----
  const docItems: Array<{ label: string; status: "ok" | "off" | "muted"; note?: string }> = [
    { label: "Foto do aluno", status: s.photo_url ? "ok" : "off" },
    { label: "CPF cadastrado", status: s.cpf ? "ok" : "off" },
    { label: "RG cadastrado", status: s.rg ? "ok" : "off" },
    { label: "Atestado médico", status: s.has_medical_clearance ? "ok" : "off",
      note: s.has_medical_clearance && s.medical_clearance_date ? `Validade ${fmtDate(s.medical_clearance_date)}` : undefined },
    { label: "Contrato assinado", status: (s as any).contract_signed_at ? "ok" : "muted",
      note: (s as any).contract_signed_at ? fmtDate((s as any).contract_signed_at) : undefined },
    { label: "Termo de responsabilidade", status: (s as any).liability_waiver_signed ? "ok" : "muted" },
  ];
  const docsHtml = `<div class="doc-list">${docItems.map((d) => `
    <div class="doc-item">
      <span class="doc-dot doc-dot-${d.status}"></span>
      <div class="doc-item-text">
        <strong>${escapeHtml(d.label)}</strong>
        ${d.note ? `<span class="doc-item-note">${escapeHtml(d.note)}</span>` : ""}
      </div>
      <span class="doc-item-status doc-item-status-${d.status}">${d.status === "ok" ? "Entregue" : d.status === "muted" ? "—" : "Pendente"}</span>
    </div>`).join("")}</div>`;

  // ---- Faixas atuais / graduação atual ----
  const beltList = (currentBelts.length ? currentBelts : (s.current_belt_id
    ? [{ belt: belts.find((b: any) => b.id === s.current_belt_id), degree: s.current_degree ?? 0 }]
    : []));
  const currentBeltHtml = beltList.length
    ? `<div class="belt-list">${beltList.map((b: any) => `
        <div class="belt-item">
          <div class="belt-swatch" style="background:${escapeHtml(b.belt?.color ?? "#111827")}"></div>
          <div>
            <div class="belt-name">${escapeHtml(b.belt?.name ?? "—")}</div>
            <div class="belt-sub">${escapeHtml(b.belt?.modality ?? "—")} · ${escapeHtml(formatDegree(b.degree ?? 0, b.belt?.modality, b.belt?.name))}</div>
          </div>
        </div>`).join("")}</div>`
    : `<div class="empty-block">Faixa ainda não registrada.</div>`;

  const attendanceChartHtml = `
    <div class="chart">
      ${monthBuckets.map((b) => `
        <div class="chart-col">
          <div class="chart-bar-wrap">
            <div class="chart-bar" style="height:${Math.max(4, Math.round((b.count / attMax) * 100))}%"></div>
          </div>
          <div class="chart-label">${escapeHtml(b.label)}</div>
          <div class="chart-value">${b.count}</div>
        </div>`).join("")}
    </div>`;

  // ---- Body HTML ----
  const section = (title: string, inner: string) => `
    <section class="ficha-section">
      <div class="ficha-section-head">
        <h2>${escapeHtml(title)}</h2>
        <div class="ficha-section-line"></div>
      </div>
      <div class="ficha-section-body">${inner}</div>
    </section>`;

  const bodyHtml = `
    <style>
      /* ============ FICHA CADASTRAL — estilos escopados ============ */
      main.doc-body { padding: 0 12mm 6mm !important; }
      .doc-title-block { display:none !important; }
      .ficha-cover {
        display:grid; grid-template-columns: 34mm 1fr; gap: 8mm;
        padding: 6mm 0 6mm; border-bottom: 1px solid #e2e8f0;
        break-inside: avoid; page-break-inside: avoid;
      }
      .ficha-photo {
        width: 34mm; height: 44mm; border-radius: 4mm; overflow: hidden;
        background: #f1f5f9; border: 1px solid #e2e8f0; position: relative;
      }
      .ficha-photo img { width:100%; height:100%; object-fit: cover; display:block; }
      .ph-fallback { display:grid; place-items:center; width:100%; height:100%; font-size: 40pt; font-weight: 800; color: ${primary}; background: linear-gradient(135deg, #fff5f5 0%, #fed7d7 100%); }
      .ficha-head-main h1 { font-size: 20pt; font-weight: 800; letter-spacing: -0.01em; margin: 0 0 2mm; color: #0f172a; line-height: 1.15; }
      .ficha-head-main .ficha-doc-title { font-size: 8pt; text-transform: uppercase; letter-spacing: .22em; color: ${primary}; font-weight: 700; margin-bottom: 2mm; }
      .ficha-head-inst {
        display:grid; grid-template-columns: 1fr; gap: 1mm;
        color: #475569; font-size: 8.5pt; margin-top: 1mm;
      }
      .ficha-head-inst div { display: flex; gap: 6px; align-items: flex-start; }
      .ficha-head-inst strong { color:#0f172a; font-weight: 600; }
      .ficha-chips { display:grid; grid-template-columns: repeat(5, 1fr); gap: 2mm; margin-top: 4mm; }
      .chip { border:1px solid #e2e8f0; border-radius: 3mm; padding: 2mm 3mm; background: #fafbfc; }
      .chip span { display:block; font-size: 6.5pt; text-transform: uppercase; letter-spacing: .12em; color: #64748b; font-weight: 600; }
      .chip strong { display:block; font-size: 9pt; font-weight: 700; color: #0f172a; margin-top: 1px; }
      .chip.status-ok strong { color: #15803d; }
      .chip.status-warn strong { color: #a16207; }
      .chip.status-muted strong { color: #64748b; }

      .ficha-section { margin-top: 5mm; break-inside: avoid; page-break-inside: avoid; }
      .ficha-section-head { display:flex; align-items:center; gap: 3mm; margin-bottom: 2.5mm; break-after: avoid; page-break-after: avoid; }
      .ficha-section-head h2 {
        margin: 0; font-size: 9pt; font-weight: 700; text-transform: uppercase; letter-spacing: .16em;
        color: ${primary};
        display:flex; align-items:center; gap: 2mm;
      }
      .ficha-section-head h2::before { content:""; width: 6mm; height: 1.2mm; background: ${primary}; border-radius: 1mm; }
      .ficha-section-line { flex: 1; height: 1px; background: #e2e8f0; }
      .ficha-section-body { break-inside: avoid; page-break-inside: avoid; }
      /* seções grandes (tabelas) permitem quebra interna */
      .ficha-section.flow { break-inside: auto; page-break-inside: auto; }

      .grid-2 { display:grid; grid-template-columns: 1fr 1fr; gap: 2mm 6mm; }
      .fd { display:grid; grid-template-columns: 30mm 1fr; gap: 2mm; padding: 1.5mm 0; border-bottom: 1px dashed #edf2f7; break-inside: avoid; }
      .fd-l { font-size: 8pt; text-transform: uppercase; letter-spacing: .1em; color: #64748b; font-weight: 500; padding-top: 1px; }
      .fd-v { font-size: 9.5pt; color: #0f172a; font-weight: 600; word-break: break-word; }

      /* Tabelas de dados */
      table.tbl { width: 100%; border-collapse: separate; border-spacing: 0; border: 1px solid #e2e8f0; border-radius: 3mm; overflow: hidden; font-size: 8.5pt; }
      table.tbl thead th { background: #0f172a; color: #fff; font-weight: 600; text-transform: uppercase; letter-spacing: .08em; font-size: 7pt; padding: 2.4mm 3mm; text-align: left; }
      table.tbl tbody td { padding: 2.2mm 3mm; border-top: 1px solid #eef2f7; color: #0f172a; }
      table.tbl tbody tr:nth-child(odd) td { background: #fafbfc; }
      table.tbl tbody tr:first-child td { border-top: 0; }
      table.tbl td.num { text-align: right; font-variant-numeric: tabular-nums; }
      table.tbl td.empty { text-align: center; color: #94a3b8; padding: 4mm; font-style: italic; }
      table.tbl { break-inside: auto; page-break-inside: auto; }
      table.tbl thead { display: table-header-group; }
      table.tbl tr { break-inside: avoid; page-break-inside: avoid; }

      .pill { display:inline-block; padding: 0.6mm 2mm; border-radius: 999px; font-size: 7.5pt; font-weight: 600; border:1px solid transparent; }
      .pill-ok { background:#dcfce7; color:#166534; border-color:#bbf7d0; }
      .pill-warn { background:#fef3c7; color:#854d0e; border-color:#fde68a; }
      .pill-danger { background:#fee2e2; color:#991b1b; border-color:#fecaca; }
      .pill-gold { background:#fef3c7; color:#854d0e; border-color:#fde68a; }
      .pill-silver { background:#f1f5f9; color:#334155; border-color:#e2e8f0; }
      .pill-bronze { background:#fed7aa; color:#9a3412; border-color:#fdba74; }
      .pill-participation { background:#e0e7ff; color:#3730a3; border-color:#c7d2fe; }

      .fin-status { display:flex; gap: 3mm; padding: 3mm; border-radius: 3mm; margin-bottom: 3mm; align-items:center; }
      .fin-status-ok { background:#f0fdf4; border:1px solid #bbf7d0; }
      .fin-status-warn { background:#fffbeb; border:1px solid #fde68a; }
      .fin-status-danger { background:#fef2f2; border:1px solid #fecaca; }
      .fin-dot { width: 3mm; height: 3mm; border-radius: 999px; flex:0 0 auto; }
      .fin-dot-ok { background:#16a34a; } .fin-dot-warn { background:#d97706; } .fin-dot-danger { background:#dc2626; }
      .fin-status strong { font-size: 10pt; }
      .fin-status .fin-sub { color:#475569; font-size: 8.5pt; margin-top: 0.5mm; display:block; }
      .fin-kpis { display:grid; grid-template-columns: repeat(4, 1fr); gap: 2mm; margin-bottom: 3mm; }
      .fin-kpi { border:1px solid #e2e8f0; border-radius: 3mm; padding: 2.5mm 3mm; background: #fff; }
      .fin-kpi .l { font-size: 7pt; text-transform: uppercase; letter-spacing: .12em; color: #64748b; font-weight: 600; }
      .fin-kpi .v { font-size: 12pt; font-weight: 800; color: #0f172a; margin-top: 1mm; letter-spacing: -0.01em; }
      .fin-kpi.accent .v { color: ${primary}; }
      .fin-kpi.ok .v { color: #15803d; }
      .fin-kpi.danger .v { color: #b91c1c; }

      /* Chart de frequência */
      .att-kpis { display:grid; grid-template-columns: repeat(3, 1fr); gap: 2mm; margin-bottom: 3mm; }
      .att-kpi { border:1px solid #e2e8f0; border-radius: 3mm; padding: 2.5mm 3mm; background: #fafbfc; }
      .att-kpi .l { font-size: 7pt; text-transform: uppercase; letter-spacing: .12em; color: #64748b; font-weight: 600; }
      .att-kpi .v { font-size: 14pt; font-weight: 800; color: #0f172a; margin-top: 1mm; letter-spacing: -0.02em; }
      .chart { display:grid; grid-template-columns: repeat(6, 1fr); gap: 2mm; height: 32mm; margin-bottom: 3mm; padding: 2mm; border: 1px solid #e2e8f0; border-radius: 3mm; background: #fafbfc; }
      .chart-col { display:flex; flex-direction: column; justify-content: flex-end; align-items: center; }
      .chart-bar-wrap { width: 100%; height: 22mm; display:flex; align-items: flex-end; justify-content: center; }
      .chart-bar { width: 70%; background: linear-gradient(180deg, ${primary} 0%, ${primary}bb 100%); border-radius: 1.5mm 1.5mm 0 0; min-height: 1mm; }
      .chart-label { font-size: 7pt; color: #64748b; text-transform: uppercase; letter-spacing: .1em; margin-top: 1mm; }
      .chart-value { font-size: 8pt; font-weight: 700; color: #0f172a; }

      /* Faixas atuais */
      .belt-list { display:grid; grid-template-columns: repeat(2, 1fr); gap: 2mm; }
      .belt-item { display:flex; align-items:center; gap: 3mm; border: 1px solid #e2e8f0; border-radius: 3mm; padding: 2.5mm 3mm; background: #fff; }
      .belt-swatch { width: 8mm; height: 8mm; border-radius: 2mm; border: 1px solid #e2e8f0; flex: 0 0 auto; box-shadow: inset 0 -2px 4px rgba(0,0,0,.1); }
      .belt-name { font-size: 10pt; font-weight: 700; color: #0f172a; }
      .belt-sub { font-size: 8pt; color: #64748b; }

      /* Documentos */
      .doc-list { display:grid; grid-template-columns: 1fr 1fr; gap: 1.5mm 3mm; }
      .doc-item { display:flex; align-items:center; gap: 3mm; padding: 2mm 3mm; border:1px solid #e2e8f0; border-radius: 2.5mm; background: #fff; }
      .doc-item-text { flex: 1; }
      .doc-item-text strong { display:block; font-size: 9pt; color: #0f172a; font-weight: 600; }
      .doc-item-note { display:block; font-size: 7.5pt; color: #64748b; margin-top: 0.5mm; }
      .doc-dot { width: 2.5mm; height: 2.5mm; border-radius: 999px; flex: 0 0 auto; }
      .doc-dot-ok { background:#16a34a; }
      .doc-dot-off { background:#dc2626; }
      .doc-dot-muted { background:#cbd5e1; }
      .doc-item-status { font-size: 7pt; padding: 0.6mm 2mm; border-radius: 999px; font-weight: 600; text-transform: uppercase; letter-spacing: .06em; }
      .doc-item-status-ok { background:#dcfce7; color:#166534; }
      .doc-item-status-off { background:#fee2e2; color:#991b1b; }
      .doc-item-status-muted { background:#f1f5f9; color:#64748b; }

      /* Anamnese alerts */
      .alerts { display:flex; flex-wrap: wrap; gap: 1.5mm; margin-top: 2.5mm; }
      .alerts .pill { background: #fff7ed; color: #9a3412; border-color: #fed7aa; }

      /* Observações */
      .notes-box { padding: 3mm 4mm; background: #fafbfc; border: 1px solid #e2e8f0; border-left: 3px solid ${primary}; border-radius: 2mm; font-size: 9pt; color: #0f172a; white-space: pre-wrap; line-height: 1.55; }
      .empty-block { padding: 4mm; text-align: center; color: #94a3b8; font-style: italic; font-size: 9pt; border: 1px dashed #e2e8f0; border-radius: 2mm; }

      /* Header/Footer repetidos */
      .rh { display:flex; align-items:center; justify-content: space-between; gap: 4mm; padding: 2mm 0 3mm; border-bottom: 2px solid ${primary}; }
      .rh-brand { display:flex; align-items:center; gap: 3mm; }
      .rh-logo { width: 12mm; height: 12mm; border-radius: 2mm; overflow: hidden; background:#fff; border:1px solid #e2e8f0; display:grid; place-items:center; }
      .rh-logo img { width: 100%; height: 100%; object-fit: contain; }
      .rh-fallback { font-weight: 800; color: ${primary}; font-size: 14pt; }
      .rh-eyebrow { font-size: 7pt; text-transform: uppercase; letter-spacing: .22em; color: #64748b; font-weight: 700; }
      .rh-name { font-size: 11pt; font-weight: 800; color: #0f172a; letter-spacing: -0.01em; }
      .rh-meta { display:flex; flex-direction: column; align-items: flex-end; gap: 1mm; font-size: 8pt; color: #64748b; }
      .rh-tag { color: #0f172a; font-weight: 600; }
      .rf { display:flex; justify-content: space-between; gap: 4mm; padding-top: 2mm; border-top: 1px solid #e2e8f0; font-size: 7.5pt; color: #94a3b8; font-variant-numeric: tabular-nums; }

      /* Print */
      @media print {
        main.doc-body { padding: 0 !important; }
        .ficha-cover { padding-top: 2mm; }
      }
    </style>

    <div class="ficha-cover">
      <div class="ficha-photo">${photo}</div>
      <div class="ficha-head-main">
        <div class="ficha-doc-title">Ficha Cadastral do Aluno</div>
        <h1>${escapeHtml(s.full_name)}</h1>
        <div class="ficha-head-inst">
          <div><strong>${escapeHtml(academyName)}</strong>${cnpj ? ` · <span>CNPJ ${escapeHtml(cnpj)}</span>` : ""}</div>
          ${bAddress ? `<div>${escapeHtml(bAddress)}</div>` : ""}
          ${(bPhone || bEmail) ? `<div>${bPhone ? escapeHtml(String(bPhone)) : ""}${bPhone && bEmail ? " · " : ""}${bEmail ? escapeHtml(String(bEmail)) : ""}</div>` : ""}
          <div>Emitido em <strong>${escapeHtml(printedAt)}</strong></div>
        </div>
        <div class="ficha-chips">
          ${heroChips}
          <div class="chip status-${statusTone}"><span>Status</span><strong>${escapeHtml(statusLabel)}</strong></div>
        </div>
      </div>
    </div>

    ${section("Dados Pessoais", gridBlock([
      ["Nome completo", s.full_name],
      ["CPF", s.cpf],
      ["RG", s.rg],
      ["Data de nascimento", fmtDate(s.birth_date)],
      ["Idade", metrics.age != null ? `${metrics.age} anos` : null],
      ["Sexo", s.gender],
      ["Nacionalidade", s.nationality],
      ["Estado civil", s.marital_status],
      ["Profissão", s.profession],
      ["Tipo sanguíneo", s.blood_type],
    ]))}

    ${section("Contato", gridBlock([
      ["Telefone", s.phone],
      ["Celular", (s as any).mobile_phone],
      ["E-mail", s.email],
      ["Instagram", (s as any).instagram],
    ]))}

    ${section("Endereço Completo", gridBlock([
      ["Logradouro", s.street],
      ["Número", s.address_number],
      ["Complemento", (s as any).address_complement],
      ["Bairro", s.neighborhood],
      ["Cidade", s.city],
      ["Estado (UF)", s.state],
      ["CEP", s.zip],
      ["País", (s as any).country ?? "Brasil"],
    ]))}

    ${section("Responsáveis", gridBlock([
      ["Responsável legal", s.guardian_name],
      ["Telefone do responsável", s.guardian_phone],
      ["CPF do responsável", (s as any).guardian_cpf],
      ["Parentesco", (s as any).guardian_relationship],
      ["Contato de emergência", s.emergency_contact_name],
      ["Telefone de emergência", s.emergency_contact_phone],
      ["Parentesco (emergência)", s.emergency_contact_relationship],
    ]))}

    ${section("Informações da Modalidade", gridBlock([
      ["Modalidade principal", anamn.modality],
      ["Unidade", s.unit?.name],
      ["Plano atual", currentEnroll?.plan?.name],
      ["Valor mensal", currentEnroll ? brl(currentEnroll.custom_amount ?? currentEnroll.plan?.amount ?? 0) : null],
      ["Dia de vencimento", currentEnroll?.due_day],
      ["Data de matrícula", fmtDate(metrics.enrollmentDate)],
      ["Status atual", statusLabel],
      ["Matriculado a (dias)", metrics.daysTraining],
    ]))}

    ${section("Graduação Atual", currentBeltHtml)}

    ${section("Histórico Completo de Graduações",
      `<table class="tbl"><thead><tr>
          <th>Data</th><th>Faixa</th><th>Grau</th><th>Modalidade</th><th>Avaliador</th>
        </tr></thead><tbody>${gradsRows}</tbody></table>`)}

    ${section("Histórico de Competições", `
      <div class="fin-kpis" style="grid-template-columns: repeat(6, 1fr)">
        <div class="fin-kpi"><div class="l">Total</div><div class="v">${compStats.total}</div></div>
        <div class="fin-kpi ok"><div class="l">Vitórias</div><div class="v">${compStats.wins}</div></div>
        <div class="fin-kpi danger"><div class="l">Derrotas</div><div class="v">${compStats.losses}</div></div>
        <div class="fin-kpi"><div class="l">🥇 Ouro</div><div class="v">${compStats.gold}</div></div>
        <div class="fin-kpi"><div class="l">🥈 Prata</div><div class="v">${compStats.silver}</div></div>
        <div class="fin-kpi"><div class="l">🥉 Bronze</div><div class="v">${compStats.bronze}</div></div>
      </div>
      <table class="tbl"><thead><tr>
        <th>Data</th><th>Evento</th><th>Categoria</th><th>Faixa</th><th>Resultado</th><th class="num">V–D</th>
      </tr></thead><tbody>${compRows}</tbody></table>`)}

    ${section("Certificados Emitidos",
      `<table class="tbl"><thead><tr>
          <th>Emitido em</th><th>Título / modelo</th><th>Código</th>
        </tr></thead><tbody>${certRows}</tbody></table>`)}

    ${section("Frequência", `
      <div class="att-kpis">
        <div class="att-kpi"><div class="l">Presenças totais</div><div class="v">${totalCheckins}</div></div>
        <div class="att-kpi"><div class="l">No mês atual</div><div class="v">${metrics.attendanceThisMonth}</div></div>
        <div class="att-kpi"><div class="l">Última presença</div><div class="v" style="font-size:11pt">${escapeHtml(metrics.lastAttendance ? fmtDate(metrics.lastAttendance) : "—")}</div></div>
      </div>
      ${attendanceChartHtml}
      <table class="tbl"><thead><tr>
        <th>Data</th><th>Horário</th><th>Turma</th>
      </tr></thead><tbody>${attendanceRowsHtml}</tbody></table>`)}

    ${section("Financeiro", `
      <div class="fin-status fin-status-${finState.tone}">
        <span class="fin-dot fin-dot-${finState.tone}"></span>
        <div>
          <strong>Situação financeira: ${escapeHtml(finState.label)}</strong>
          <span class="fin-sub">
            ${overdue.length} em atraso · ${pending.length} pendente(s) · ${metrics.paidInvoices} paga(s)
          </span>
        </div>
      </div>
      <div class="fin-kpis">
        <div class="fin-kpi ok"><div class="l">Total pago</div><div class="v">${escapeHtml(brl(totalPaid))}</div></div>
        <div class="fin-kpi accent"><div class="l">Mensalidade</div><div class="v">${escapeHtml(currentEnroll ? brl(currentEnroll.custom_amount ?? currentEnroll.plan?.amount ?? 0) : "—")}</div></div>
        <div class="fin-kpi"><div class="l">Pendente</div><div class="v">${pending.length}</div></div>
        <div class="fin-kpi danger"><div class="l">Em atraso</div><div class="v">${escapeHtml(brl(totalOverdue))}</div></div>
      </div>
      <table class="tbl"><thead><tr>
        <th>Descrição</th><th class="num">Valor</th><th>Vencimento</th><th>Pagamento</th><th>Status</th>
      </tr></thead><tbody>${invRows}</tbody></table>`)}

    ${section("Anamnese", `
      ${gridBlock([
        ["Peso", anamn.weight ? `${anamn.weight} kg` : null],
        ["Altura", anamn.height ? `${anamn.height} m` : null],
        ["Plano de saúde", s.health_insurance],
        ["Atestado médico", s.has_medical_clearance ? `Válido${s.medical_clearance_date ? ` até ${fmtDate(s.medical_clearance_date)}` : ""}` : "Não apresentado"],
        ["Medicações em uso", anamn.medications],
        ["Alergias", anamn.allergies],
        ["Doenças / condições", anamn.medical_conditions],
        ["Lesões anteriores", anamn.injuries],
        ["Cirurgias", (anamn as any).surgeries],
        ["Objetivos", anamn.objectives],
      ])}
      ${alerts.length ? `<div class="alerts">${alerts.map((a) => `<span class="pill">${escapeHtml(a)}</span>`).join("")}</div>` : ""}`)}

    ${section("Documentos", docsHtml)}

    ${section("Observações", s.notes
      ? `<div class="notes-box">${escapeHtml(s.notes)}</div>`
      : `<div class="empty-block">Nenhuma observação registrada.</div>`)}
  `;

  openBrandedPrintDocument({
    branding,
    title: "Ficha Cadastral do Aluno",
    subtitle: s.full_name,
    documentId: studentCode,
    headerHtml,
    footerHtml,
    bodyHtml,
    marginMm: 14,
  });
}


// ============ Critério de graduação (aluno) ============
function GraduationCriteriaCard({
  student, belts, graduations, attendanceRows, onSaved, saveStudent,
}: {
  student: any; belts: any[]; graduations: any[]; attendanceRows: any[];
  onSaved: () => void; saveStudent: (args: any) => Promise<any>;
}) {
  // Última graduação já aplicada (a agendada para data futura ainda não vale).
  const lastGrad = graduations.find((g: any) => g.applied_at);
  const currentBelt =
    (lastGrad?.belt as any) ??
    (student?.current_belt_id ? belts.find((b: any) => b.id === student.current_belt_id) : null);

  const sinceDate = lastGrad?.graduation_date
    ? new Date(lastGrad.graduation_date)
    : (student?.created_at ? new Date(student.created_at) : new Date(0));
  const attendanceSince = attendanceRows.filter(
    (a: any) => a?.checked_in_at && new Date(a.checked_in_at) >= sinceDate,
  ).length;
  const monthsSince = Math.floor(
    (Date.now() - sinceDate.getTime()) / (1000 * 60 * 60 * 24 * 30.4375),
  );

  const hasOverride = Boolean(
    student?.graduation_criteria_mode ||
    student?.graduation_min_classes != null ||
    student?.graduation_min_months != null,
  );

  const [useOverride, setUseOverride] = useState<boolean>(hasOverride);
  const [mode, setMode] = useState<string>(
    student?.graduation_criteria_mode ?? currentBelt?.criteria_mode ?? "time",
  );
  const [minClasses, setMinClasses] = useState<string>(
    student?.graduation_min_classes != null
      ? String(student.graduation_min_classes)
      : (currentBelt?.min_classes != null ? String(currentBelt.min_classes) : ""),
  );
  const [minMonths, setMinMonths] = useState<string>(
    student?.graduation_min_months != null
      ? String(student.graduation_min_months)
      : (currentBelt?.min_months != null ? String(currentBelt.min_months) : ""),
  );
  const [saving, setSaving] = useState(false);

  const effectiveMode = useOverride ? mode : (currentBelt?.criteria_mode ?? "time");
  const effectiveMinClasses = useOverride
    ? (minClasses.trim() === "" ? null : Number(minClasses))
    : (currentBelt?.min_classes ?? null);
  const effectiveMinMonths = useOverride
    ? (minMonths.trim() === "" ? null : Number(minMonths))
    : (currentBelt?.min_months ?? null);

  const save = async () => {
    setSaving(true);
    try {
      await saveStudent({ data: {
        id: student.id,
        full_name: student.full_name,
        graduation_criteria_mode: useOverride ? (mode as any) : null,
        graduation_min_classes: useOverride
          ? (minClasses.trim() === "" ? null : Number(minClasses))
          : null,
        graduation_min_months: useOverride
          ? (minMonths.trim() === "" ? null : Number(minMonths))
          : null,
      }});
      toast.success("Critério do aluno atualizado");
      onSaved();
    } catch (e: any) {
      toast.error(e?.message ?? "Falha ao salvar critério");
    } finally {
      setSaving(false);
    }
  };

  const classesPct = effectiveMinClasses && effectiveMinClasses > 0
    ? Math.min(100, Math.round((attendanceSince / effectiveMinClasses) * 100)) : 0;
  const monthsPct = effectiveMinMonths && effectiveMinMonths > 0
    ? Math.min(100, Math.round((monthsSince / effectiveMinMonths) * 100)) : 0;

  return (
    <SectionCard title="Critério para próxima graduação" icon={TrendingUp}>
      <div className="space-y-4">
        <div className="text-xs text-muted-foreground">
          Faixa atual: <strong>{currentBelt?.name ?? "—"}</strong>
          {" · "}Desde {sinceDate.getTime() > 0 ? sinceDate.toLocaleDateString("pt-BR") : "—"}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {(effectiveMode === "classes" || effectiveMode === "time") && effectiveMinClasses != null && (
            <div className="rounded-md border p-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Aulas realizadas</span>
                <span className="font-mono">{attendanceSince}/{effectiveMinClasses}</span>
              </div>
              <div className="mt-2 h-2 rounded bg-muted overflow-hidden">
                <div className="h-full bg-primary" style={{ width: `${classesPct}%` }} />
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                {attendanceSince >= effectiveMinClasses ? "Meta atingida" : `${effectiveMinClasses - attendanceSince} restantes`}
              </div>
            </div>
          )}
          {(effectiveMode === "time" || effectiveMode === "classes") && effectiveMinMonths != null && (
            <div className="rounded-md border p-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Tempo de permanência</span>
                <span className="font-mono">{monthsSince}/{effectiveMinMonths} meses</span>
              </div>
              <div className="mt-2 h-2 rounded bg-muted overflow-hidden">
                <div className="h-full bg-primary" style={{ width: `${monthsPct}%` }} />
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                {monthsSince >= effectiveMinMonths ? "Carência cumprida" : `${effectiveMinMonths - monthsSince} meses restantes`}
              </div>
            </div>
          )}
          {effectiveMode === "evaluation" && (
            <div className="rounded-md border p-3 text-xs sm:col-span-2">
              Critério: <strong>mediante avaliação</strong>. A promoção depende do resultado de uma avaliação registrada pelo instrutor.
            </div>
          )}
          {effectiveMode === "merit" && (
            <div className="rounded-md border p-3 text-xs sm:col-span-2">
              Critério: <strong>por mérito</strong>. A promoção é decidida pelo instrutor, sem meta objetiva.
            </div>
          )}
        </div>

        <div className="rounded-md border border-dashed p-3 space-y-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={useOverride} onChange={(e) => setUseOverride(e.target.checked)} />
            <span>Sobrescrever critério para este aluno (caso a caso)</span>
          </label>
          {!useOverride && (
            <p className="text-[11px] text-muted-foreground">
              Sem sobrescrita, vale o critério universal da faixa atual
              ({currentBelt?.criteria_mode === "classes" ? "por aulas" :
                currentBelt?.criteria_mode === "evaluation" ? "por avaliação" :
                currentBelt?.criteria_mode === "merit" ? "por mérito" : "por tempo"}).
            </p>
          )}
          {useOverride && (
            <div className="grid gap-2 sm:grid-cols-3">
              <select
                className="h-10 rounded-md border border-input bg-background px-2 text-sm sm:col-span-3"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                <option value="time">Tempo mínimo</option>
                <option value="classes">Mínimo de aulas</option>
                <option value="evaluation">Mediante avaliação</option>
                <option value="merit">Por mérito</option>
              </select>
              <Input
                type="number" min={0} placeholder="Meses mínimos"
                value={minMonths} onChange={(e) => setMinMonths(e.target.value)}
                disabled={mode === "evaluation" || mode === "merit"}
              />
              <Input
                type="number" min={0} placeholder="Aulas mínimas"
                value={minClasses} onChange={(e) => setMinClasses(e.target.value)}
                disabled={mode === "evaluation" || mode === "merit"}
              />
              <div className="flex justify-end sm:col-span-1">
                <Button size="sm" onClick={save} disabled={saving}>
                  {saving ? "Salvando…" : "Salvar critério"}
                </Button>
              </div>
            </div>
          )}
          {!useOverride && (
            <Button size="sm" variant="outline" onClick={save} disabled={saving}>
              {hasOverride ? "Remover sobrescrita" : "Salvar"}
            </Button>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
