import { formatDegree, degreeSuffix, degreeUnit, formatBeltName, formatBeltFull } from "@/lib/dojo/degree-label";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  listDojoStudents, listDojoBelts, addBulkGraduation,
  listCertificateTemplates, issueCertificate,
  listGraduationProgress,
  getGraduationSettings, saveGraduationSettings,
} from "@/lib/dojo/dojo.functions";
import { BeltAuto } from "@/components/dojo/BeltSpecVisual";
import { CertificatePreviewDialog, openCertificatePrint, type CertificateTemplate } from "@/components/dojo/CertificatePreview";
import { computeAge, ageCategory, filterBeltsByAge, isBeltAllowedForAge, suggestNextBelt } from "@/lib/dojo/belt-age-rules";

import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { CheckCircle2, Award, Eye, Printer, GraduationCap, Users, ScrollText, Search, ArrowRight, ArrowLeft, RotateCcw, Info, Sparkles, DollarSign, Save } from "lucide-react";
import { todayISO } from "@/lib/dates";
import { currentBeltEntries, rankedBelts, beltLabel, beltEntryKey } from "@/lib/dojo/current-belts";
import { DojoPageHero } from "@/components/dojo/DojoPageHero";
import { ScrollList, StickyActions } from "@/components/dojo/ScrollPanel";
import { listClasses } from "@/lib/dojo/schedule.functions";
import { modalityLabel, normalizeModality } from "@/lib/dojo/modalities";
import { CurrencyInput, currencyText } from "@/components/ui/currency-input";
import { planGraduations, listGraduationPlans } from "@/lib/dojo/graduation-plans.functions";
import { GraduationHistory, PlannedGraduations, type GraduationForCertificate } from "@/components/dojo/graduations/GraduationLists";
import { ClipboardList, History, SlidersHorizontal, ChevronDown, X } from "lucide-react";

/** Situações que não aparecem para escolher numa nova graduação. */
const HIDDEN_FROM_GRADUATION = new Set(["inactive", "frozen", "cancelled"]);

export const Route = createFileRoute("/dojo/app/graduations")({
  head: () => ({ meta: [{ title: "Graduações — AMT Dojo Manager" }] }),
  validateSearch: (s: Record<string, unknown>) => ({
    student: typeof s.student === "string" ? s.student : undefined,
    session: typeof s.session === "string" ? s.session : undefined,
    aba: s.aba === "previstas" || s.aba === "historico" ? (s.aba as "previstas" | "historico") : undefined,
  }),
  component: NewGraduationPage,
});

type Step = "select" | "grad" | "payment" | "cert";


function NewGraduationPage() {
  const routeSearch = Route.useSearch();
  const studentsFn = useServerFn(listDojoStudents);
  const beltsFn = useServerFn(listDojoBelts);
  const bulkFn = useServerFn(addBulkGraduation);
  const templatesFn = useServerFn(listCertificateTemplates);
  const issueFn = useServerFn(issueCertificate);
  const settingsFn = useServerFn(getGraduationSettings);
  const saveSettingsFn = useServerFn(saveGraduationSettings);
  const qc = useQueryClient();

  const students = useQuery({ queryKey: ["dojo-students"], queryFn: () => studentsFn() });
  const belts = useQuery({ queryKey: ["dojo-belts"], queryFn: () => beltsFn() });
  const templates = useQuery({ queryKey: ["dojo-templates"], queryFn: () => templatesFn() });
  const settings = useQuery({ queryKey: ["dojo-grad-settings"], queryFn: () => settingsFn() });
  const academyModalities = useQuery({
    queryKey: ["dojo-academy-modalities"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return [] as string[];
      const { data } = await supabase
        .from("dojo_academy_profile")
        .select("modalities")
        .eq("owner_id", u.user.id)
        .maybeSingle();
      return ((data?.modalities ?? []) as string[]).map((s) => String(s));
    },
  });
  const progressFn = useServerFn(listGraduationProgress);
  const progress = useQuery({ queryKey: ["dojo-grad-progress"], queryFn: () => progressFn() });
  const classesFn = useServerFn(listClasses);
  const classesQ = useQuery({ queryKey: ["dojo-classes-grad-filter"], queryFn: () => classesFn() });
  /** Turmas ativas (para o filtro) e, para cada turma, os alunos dela. */
  const classOptions = useMemo(() => {
    return ((classesQ.data ?? []) as any[])
      .filter((c) => c.status !== "inactive" && c.status !== "archived")
      .map((c) => ({
        id: String(c.id),
        name: String(c.name ?? "Turma"),
        students: new Set<string>(((c.students ?? []) as any[]).map((x) => String(x.student_id))),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [classesQ.data]);

  const progressById = useMemo(() => {
    const m = new Map<string, any>();
    for (const p of (progress.data ?? []) as any[]) m.set(p.student_id, p);
    return m;
  }, [progress.data]);

  const priceByBelt: Record<string, number> = ((settings.data as any)?.price_by_belt ?? {}) as Record<string, number>;

  const [step, setStep] = useState<Step>("select");
  // Abas: nova graduação (assistente), aguardando confirmação e histórico.
  const [view, setView] = useState<"nova" | "previstas" | "historico">(routeSearch.aba ?? "nova");
  const planFn = useServerFn(planGraduations);
  const plansListFn = useServerFn(listGraduationPlans);
  const plansQ = useQuery({ queryKey: ["dojo-graduation-plans"], queryFn: () => plansListFn() });
  const pendingCount = (plansQ.data ?? []).length;
  const [planning, setPlanning] = useState(false);
  // Trava o envio: registrar é lento (cobranças e avisos) e o clique repetido duplicava as graduações.
  const [registering, setRegistering] = useState(false);
  const [selectedStudents, setSelectedStudents] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [modality, setModality] = useState<string>("jiu-jitsu");
  // Filtros da lista de seleção
  const [filterModality, setFilterModality] = useState<string>("all");
  const [filterBeltId, setFilterBeltId] = useState<string>("all");
  const [filterClassId, setFilterClassId] = useState<string>("all");
  const [onlyEligible, setOnlyEligible] = useState(false);
  const [onlySelected, setOnlySelected] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showCriteriaHelp, setShowCriteriaHelp] = useState(false);
  const stepTopRef = useRef<HTMLDivElement>(null);

  // Preços por faixa (edição local)
  const [showPricing, setShowPricing] = useState(false);
  const [priceDraft, setPriceDraft] = useState<Record<string, string>>({});
  const [bulkPrice, setBulkPrice] = useState("");
  const [savingPrices, setSavingPrices] = useState(false);
  const [pricingModality, setPricingModality] = useState<string>("all");

  // Defaults ("aplicar a todos")
  const [beltId, setBeltId] = useState("");
  const [degree, setDegree] = useState(0);
  const [date, setDate] = useState(todayISO());
  const [evaluator, setEvaluator] = useState("");
  const [notes, setNotes] = useState("");

  // Graduação individual por aluno (faixa/grau + cobrança)
  const [perStudent, setPerStudent] = useState<Record<string, { beltId: string; degree: number; fee?: string; paid?: boolean }>>({});
  // Modalidade escolhida por aluno (quando o aluno é graduado em mais de uma)
  const [perStudentMod, setPerStudentMod] = useState<Record<string, string>>({});

  // Sincroniza a taxa exibida com os preços salvos em "Preços de graduação
  // por faixa" sempre que os valores mudarem (inclui o caso das settings
  // carregarem depois da tela já estar montada). Assim os valores
  // configurados anteriormente aparecem automaticamente na confirmação de
  // pagamento e são mantidos até o dono ajustar.
  const priceByBeltKey = JSON.stringify(priceByBelt);
  useEffect(() => {
    setPerStudent(prev => {
      let changed = false;
      const next: typeof prev = { ...prev };
      for (const [sid, p] of Object.entries(prev)) {
        if (!p?.beltId) continue;
        const target = priceByBelt[p.beltId];
        if (target == null) continue;
        const targetStr = String(target);
        const feeStr = (p.fee ?? "").toString().trim();
        // Só preenche automaticamente quando o campo está vazio — assim
        // uma edição manual do professor não é sobrescrita, mas os valores
        // configurados pelo dono do dojo sempre aparecem por padrão.
        if (feeStr === "") {
          next[sid] = { ...p, fee: targetStr };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [priceByBeltKey]);

  const [registered, setRegistered] = useState<Array<{ id: string; student_id: string }>>([]);
  const [templateId, setTemplateId] = useState("");
  const [issued, setIssued] = useState<Map<string, { template: CertificateTemplate; values: Record<string, string>; studentName: string }>>(new Map());
  const [previewFor, setPreviewFor] = useState<string | null>(null);
  const [issueProgress, setIssueProgress] = useState<{ current: number; total: number } | null>(null);

  const modalities = useMemo(() => {
    const set = new Set<string>();
    (belts.data ?? []).forEach((b: any) => set.add(b.modality ?? "jiu-jitsu"));
    return Array.from(set);
  }, [belts.data]);

  const visibleBelts = useMemo(
    () => (belts.data ?? []).filter((b: any) => (b.modality ?? "jiu-jitsu") === modality),
    [belts.data, modality]
  );

  const selectedBelt = useMemo(
    () => (belts.data ?? []).find((b: any) => b.id === beltId),
    [belts.data, beltId]
  );
  const selectedIsBJJ = (selectedBelt?.modality ?? "jiu-jitsu") === "jiu-jitsu";
  const isPretaBase = selectedIsBJJ && /^preta$/i.test(selectedBelt?.name ?? "");
  // BJJ Preta usa max_degrees=7 codificados como: 0 base, 1 aparador, 2..7 = 1º..6º grau.
  const effectiveBelt = selectedBelt;

  const maxDeg = selectedBelt?.max_degrees ?? 4;
  const fixedDegreeName = /^vermelha e preta$/i.test(selectedBelt?.name ?? "")
    ? 7
    : /^vermelha e branca$/i.test(selectedBelt?.name ?? "")
    ? 8
    : /^vermelha$/i.test(selectedBelt?.name ?? "")
    ? 9
    : null;
  const isFixedDegree = fixedDegreeName !== null;
  if (isFixedDegree && degree !== fixedDegreeName) {
    setTimeout(() => setDegree(fixedDegreeName as number), 0);
  }



  const selectedRows = useMemo(
    () => (students.data ?? []).filter((s: any) => selectedStudents.has(s.id)),
    [students.data, selectedStudents]
  );

  // Inativo, trancado ou cancelado não entra na lista de graduação: não pode
  // receber a taxa (o banco recusa a cobrança) nem deveria ser graduado.
  // O histórico e os certificados de graduações antigas continuam com todos.
  const graduatableStudents = useMemo(
    () => (students.data ?? []).filter((s: any) => !HIDDEN_FROM_GRADUATION.has(String(s.status ?? "active"))),
    [students.data],
  );
  const hiddenStudentsCount = (students.data ?? []).length - graduatableStudents.length;

  /** Cumpre o critério: tem meta de aulas e/ou meses e todas as metas definidas foram atingidas. */
  const meetsCriteria = (studentId: string) => {
    const p = progressById.get(studentId);
    if (!p || (p.criteria_mode !== "classes" && p.criteria_mode !== "time")) return false;
    if (p.min_classes == null && p.min_months == null) return false;
    if (p.min_classes != null && p.attendance_since < p.min_classes) return false;
    if (p.min_months != null && p.months_since < p.min_months) return false;
    return true;
  };

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cls = filterClassId === "all" ? null : classOptions.find((c) => c.id === filterClassId) ?? null;
    return graduatableStudents.filter((s: any) => {
      if (q && !s.full_name.toLowerCase().includes(q)) return false;
      if (cls && !cls.students.has(s.id)) return false;
      if (onlySelected && !selectedStudents.has(s.id)) return false;
      if (onlyEligible && !meetsCriteria(s.id)) return false;
      // Contrato único: nunca acessar `belt.x` direto — entradas de modalidade
      // sem graduação chegam com `belt: null`.
      const beltsOfStudent = currentBeltEntries(s);
      if (filterModality !== "all") {
        const has = beltsOfStudent.some(
          (b) => (b.belt?.modality ?? b.modality ?? "jiu-jitsu") === filterModality,
        );
        if (!has) return false;
      }
      if (filterBeltId !== "all") {
        const has = beltsOfStudent.some((b) => b.belt?.id === filterBeltId);
        if (!has) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graduatableStudents, search, filterModality, filterBeltId, filterClassId, classOptions, onlySelected, onlyEligible, selectedStudents, progressById]);
  const activeFilterCount =
    (filterModality !== "all" ? 1 : 0) + (filterBeltId !== "all" ? 1 : 0) + (filterClassId !== "all" ? 1 : 0) +
    (onlyEligible ? 1 : 0) + (onlySelected ? 1 : 0);
  const clearFilters = () => {
    setFilterModality("all"); setFilterBeltId("all"); setFilterClassId("all"); setOnlyEligible(false); setOnlySelected(false);
  };
  // Ao trocar de etapa, leva o topo da etapa para a tela (antes era preciso rolar de volta).
  useEffect(() => {
    if (view !== "nova") return;
    const el = stepTopRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.6) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [step, view]);

  // Faixas disponíveis para o filtro (respeita a modalidade escolhida no filtro)
  const filterBeltOptions = useMemo(() => {
    return (belts.data ?? []).filter(
      (b: any) => filterModality === "all" || (b.modality ?? "jiu-jitsu") === filterModality,
    );
  }, [belts.data, filterModality]);


  const toggleStudent = (id: string) => {
    setSelectedStudents(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const beltById = useMemo(() => {
    const m = new Map<string, any>();
    for (const b of (belts.data ?? []) as any[]) m.set(b.id, b);
    return m;
  }, [belts.data]);

  const resolveStudentGrad = (studentId: string) => {
    const p = perStudent[studentId] ?? { beltId, degree };
    return { beltId: p.beltId, degree: p.degree, belt: beltById.get(p.beltId) };
  };

  const goToGrad = () => {
    if (selectedStudents.size === 0) return toast.error("Selecione ao menos um aluno");
    // Inicializa entradas por aluno com sugestão da próxima graduação (mantém escolhas prévias).
    const allBelts = (belts.data ?? []) as any[];
    const studentsList = (students.data ?? []) as any[];
    const modDefaults: Record<string, string> = {};
    setPerStudent(prev => {
      const next = { ...prev };
      for (const id of selectedStudents) {
        const s = studentsList.find((x: any) => x.id === id);
        const age = computeAge(s?.birth_date);
        // Faixa atual do aluno na modalidade escolhida (fallback: primeira encontrada).
        const currents: any[] = (s?.current_belts && s.current_belts.length > 0)
          ? s.current_belts
          : (s?.belt ? [{ belt: s.belt, degree: s.current_degree ?? 0 }] : []);
        const currentInMod = currents.find((b: any) => (b.belt?.modality ?? "jiu-jitsu") === modality) ?? currents[0] ?? null;
        const targetMod = perStudentMod[id] ?? currentInMod?.belt?.modality ?? modality;
        modDefaults[id] = targetMod;
        if (next[id]?.beltId) continue;
        const currentTarget = currents.find((b: any) => (b.belt?.modality ?? "jiu-jitsu") === targetMod) ?? null;
        const suggestion = suggestNextBelt({
          current: currentTarget?.belt ? { belt: currentTarget.belt, degree: currentTarget.degree ?? 0 } : null,
          belts: allBelts,
          modality: targetMod,
          age,
        });
        if (suggestion) {
          next[id] = {
            beltId: suggestion.beltId,
            degree: suggestion.degree,
            fee: String(priceByBelt[suggestion.beltId] ?? ""),
            paid: prev[id]?.paid ?? false,
          };
        } else if (!next[id]) {
          next[id] = { beltId: "", degree: 0, fee: "", paid: false };
        }
      }
      return next;
    });
    setPerStudentMod(prev => ({ ...modDefaults, ...prev }));
    setStep("grad");
  };

  // Deep-link vindo da avaliação aprovada: ?student=<id>&session=<id>
  const autoStudentApplied = useMemo(() => ({ current: false }), []);
  useEffect(() => {
    if (autoStudentApplied.current) return;
    const targetId = routeSearch?.student;
    if (!targetId) return;
    if (!students.data || !belts.data) return;
    const s = (students.data as any[]).find((x: any) => x.id === targetId);
    if (!s) return;
    autoStudentApplied.current = true;
    setSelectedStudents(new Set([targetId]));
    // aguarda tick para o estado propagar e então avança
    setTimeout(() => goToGrad(), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeSearch?.student, students.data, belts.data]);

  const savePrices = async () => {
    try {
      setSavingPrices(true);
      const priceMap: Record<string, number> = {};
      for (const [bid, raw] of Object.entries(priceDraft)) {
        const v = Number((raw ?? "").toString().replace(",", ".").trim());
        if (!Number.isNaN(v) && v > 0) priceMap[bid] = v;
      }
      await saveSettingsFn({ data: {
        system: (settings.data as any)?.system ?? "merit",
        classes_by_belt: (settings.data as any)?.classes_by_belt ?? {},
        period_months_by_belt: (settings.data as any)?.period_months_by_belt ?? {},
        default_classes: (settings.data as any)?.default_classes ?? 60,
        default_period_months: (settings.data as any)?.default_period_months ?? 12,
        price_by_belt: priceMap,
      }});
      toast.success("Preços salvos");
      qc.invalidateQueries({ queryKey: ["dojo-grad-settings"] });
    } catch (e: any) {
      toast.error(e.message ?? "Erro ao salvar preços");
    } finally {
      setSavingPrices(false);
    }
  };

  const applyDefaultsToAll = () => {
    if (!beltId) return toast.error("Selecione uma faixa padrão");
    const chosen = beltById.get(beltId);
    const studentsList = (students.data ?? []) as any[];
    let skipped = 0;
    setPerStudent(prev => {
      const next = { ...prev };
      for (const id of selectedStudents) {
        const s = studentsList.find((x: any) => x.id === id);
        const age = computeAge(s?.birth_date);
        if (chosen && !isBeltAllowedForAge(chosen, age)) { skipped += 1; continue; }
        next[id] = { beltId, degree, fee: String(priceByBelt[beltId] ?? ""), paid: prev[id]?.paid ?? false };
      }
      return next;
    });
    if (skipped > 0) {
      toast.warning(`Faixa aplicada — ${skipped} aluno(s) ignorado(s) por regra de idade`);
    } else {
      toast.success("Faixa aplicada a todos os alunos");
    }
  };

  // Troca a modalidade em que o aluno será graduado e recalcula a sugestão
  const setStudentModality = (studentId: string, newMod: string) => {
    setPerStudentMod(prev => ({ ...prev, [studentId]: newMod }));
    const s = (students.data ?? []).find((x: any) => x.id === studentId) as any;
    const age = computeAge(s?.birth_date);
    const currents: any[] = (s?.current_belts && s.current_belts.length > 0)
      ? s.current_belts
      : (s?.belt ? [{ belt: s.belt, degree: s.current_degree ?? 0 }] : []);
    const currentTarget = currents.find((b: any) => (b.belt?.modality ?? "jiu-jitsu") === newMod) ?? null;
    const suggestion = suggestNextBelt({
      current: currentTarget?.belt ? { belt: currentTarget.belt, degree: currentTarget.degree ?? 0 } : null,
      belts: (belts.data ?? []) as any[],
      modality: newMod,
      age,
    });
    setPerStudent(prev => ({
      ...prev,
      [studentId]: {
        beltId: suggestion?.beltId ?? "",
        degree: suggestion?.degree ?? 0,
        fee: suggestion ? String(priceByBelt[suggestion.beltId] ?? "") : "",
        paid: prev[studentId]?.paid ?? false,
      },
    }));
  };

  const setStudentBelt = (studentId: string, newBeltId: string) => {
    setPerStudent(prev => ({
      ...prev,
      [studentId]: {
        beltId: newBeltId,
        degree: 0,
        fee: String(priceByBelt[newBeltId] ?? ""),
        paid: prev[studentId]?.paid ?? false,
      },
    }));
  };
  const setStudentDegree = (studentId: string, newDegree: number) => {
    setPerStudent(prev => ({
      ...prev,
      [studentId]: {
        beltId: prev[studentId]?.beltId ?? "",
        degree: newDegree,
        fee: prev[studentId]?.fee,
        paid: prev[studentId]?.paid,
      },
    }));
  };
  const setStudentFee = (studentId: string, fee: string) => {
    setPerStudent(prev => ({
      ...prev,
      [studentId]: {
        beltId: prev[studentId]?.beltId ?? "",
        degree: prev[studentId]?.degree ?? 0,
        fee,
        paid: prev[studentId]?.paid ?? false,
      },
    }));
  };
  const setStudentPaid = (studentId: string, paid: boolean) => {
    setPerStudent(prev => ({
      ...prev,
      [studentId]: {
        beltId: prev[studentId]?.beltId ?? "",
        degree: prev[studentId]?.degree ?? 0,
        fee: prev[studentId]?.fee,
        paid,
      },
    }));
  };

  const goToPayment = () => {
    const missing: string[] = [];
    for (const sid of selectedStudents) {
      const p = perStudent[sid];
      if (!p?.beltId) missing.push(sid);
    }
    if (missing.length > 0) {
      return toast.error(`Selecione a faixa de ${missing.length} aluno(s) pendente(s)`);
    }
    // sincroniza a taxa da faixa selecionada com o valor atual definido em
    // "Preços de graduação por faixa" — se o dono do dojo acabou de ajustar,
    // o valor precisa refletir imediatamente na confirmação de pagamento.
    setPerStudent(prev => {
      const next = { ...prev };
      for (const sid of selectedStudents) {
        const p = next[sid];
        if (p && p.beltId && priceByBelt[p.beltId] != null) {
          next[sid] = { ...p, fee: String(priceByBelt[p.beltId]) };
        }
      }
      return next;
    });
    setStep("payment");
  };

  const paymentTotals = useMemo(() => {
    let paid = 0, pending = 0;
    for (const sid of selectedStudents) {
      const p = perStudent[sid];
      const raw = (p?.fee ?? "").toString().replace(",", ".").trim();
      const fallback = p?.beltId && priceByBelt[p.beltId] != null ? Number(priceByBelt[p.beltId]) : 0;
      const v = raw === "" ? fallback : Number(raw);
      if (Number.isNaN(v)) continue;
      if (p?.paid) paid += v; else pending += v;
    }
    return { paid, pending, total: paid + pending };
  }, [selectedStudents, perStudent, priceByBeltKey]);

  /** Itens da etapa de pagamento (faixa, grau, taxa e se já pagou) — usados para registrar ou confirmar. */
  const paymentItems = () => Array.from(selectedStudents).map(sid => {
    const p = perStudent[sid] ?? { beltId, degree };
    const rawFee = (p.fee ?? "").toString().replace(",", ".").trim();
    const fallbackFee = p.beltId && priceByBelt[p.beltId] != null ? Number(priceByBelt[p.beltId]) : NaN;
    const feeNum = rawFee === "" ? fallbackFee : Number(rawFee);
    return {
      student_id: sid,
      belt_id: p.beltId,
      degree: p.degree,
      fee_amount: Number.isFinite(feeNum) ? feeNum : null,
      paid: !!p.paid,
    };
  });

  /** Registra quem vai graduar e as taxas, sem aplicar a faixa nem emitir certificado. */
  const submitPlan = async () => {
    if (planning || registering) return;
    const items = paymentItems();
    if (items.some(i => !i.belt_id)) return toast.error("Selecione a faixa de todos os alunos");
    for (const it of items) {
      const b = beltById.get(it.belt_id);
      if (it.degree < 0 || it.degree > (b?.max_degrees ?? 4)) return toast.error(`Grau inválido para ${b?.name ?? "faixa"}`);
    }
    setPlanning(true);
    try {
      const res = await planFn({ data: { items, planned_date: date, evaluator: evaluator || null, notes: notes || null } });
      toast.success(`${res.count} graduação(ões) registrada(s) para confirmar depois`, {
        description: [
          res.invoices > 0 ? `${res.invoices} taxa(s) lançada(s) no financeiro.` : "",
          res.updated > 0 ? `${res.updated} já estava(m) aguardando confirmação e só foi(ram) atualizado(s).` : "",
        ].filter(Boolean).join(" ") || undefined,
      });
      qc.invalidateQueries({ queryKey: ["dojo-graduation-plans"] });
      qc.invalidateQueries({ queryKey: ["dojo-invoices"] });
      reset();
      setView("previstas");
    } catch (e: any) {
      toast.error(e.message ?? "Erro ao registrar");
    } finally {
      setPlanning(false);
    }
  };

  /** Leva graduações já confirmadas para a etapa de certificados do assistente. */
  const loadForCertificates = (grads: GraduationForCertificate[]) => {
    if (!grads.length) return;
    const dates = Array.from(new Set(grads.map(g => g.graduation_date)));
    if (dates.length > 1) toast.message("Certificados de datas diferentes: usando a data de cada cerimônia separadamente é o ideal.", { description: `Data usada: ${dates[0].split("-").reverse().join("/")}` });
    setSelectedStudents(new Set(grads.map(g => g.student_id)));
    setPerStudent(Object.fromEntries(grads.map(g => [g.student_id, { beltId: g.belt_id, degree: g.degree }])));
    setDate(dates[0]);
    setEvaluator(grads.find(g => g.evaluator)?.evaluator ?? "");
    setNotes(grads.find(g => g.notes)?.notes ?? "");
    setRegistered(grads.map(g => ({ id: g.id, student_id: g.student_id })));
    setIssued(new Map());
    setPreviewFor(null);
    setView("nova");
    setStep("cert");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submitGrad = async () => {
    if (registering || planning) return;
    const items = Array.from(selectedStudents).map(sid => {
      const p = perStudent[sid] ?? { beltId, degree };
      const rawFee = (p.fee ?? "").toString().replace(",", ".").trim();
      const fallbackFee = p.beltId && priceByBelt[p.beltId] != null ? Number(priceByBelt[p.beltId]) : NaN;
      const feeNum = rawFee === "" ? fallbackFee : Number(rawFee);
      return {
        student_id: sid,
        belt_id: p.beltId,
        degree: p.degree,
        fee_amount: Number.isFinite(feeNum) ? feeNum : null,
        paid: !!p.paid,
      };
    });
    const missing = items.filter(i => !i.belt_id);
    if (missing.length > 0) {
      return toast.error(`Selecione a faixa de ${missing.length} aluno(s) pendente(s)`);
    }
    for (const it of items) {
      const b = beltById.get(it.belt_id);
      const max = b?.max_degrees ?? 4;
      if (it.degree < 0 || it.degree > max) {
        return toast.error(`Grau inválido para ${b?.name ?? "faixa"}`);
      }
    }

    setRegistering(true);
    try {
      const res = await bulkFn({ data: {
        items,
        graduation_date: date,
        evaluator: evaluator || null,
        notes: notes || null,
      }});

      const invCount = (res as any).invoices?.length ?? 0;
      const skipped = (res as any).skipped ?? 0;
      if (res.count > 0) {
        toast.success(
          `${res.count} graduação(ões) registrada(s)` +
          (invCount > 0 ? ` · ${invCount} cobrança(s) lançada(s) no financeiro` : ""),
          skipped > 0 ? { description: `${skipped} já estava(m) registrada(s) nesta data e não foi(ram) duplicada(s).` } : undefined,
        );
      } else if (skipped > 0) {
        toast.info(`${skipped} graduação(ões) já estava(m) registrada(s) nesta data: nada foi duplicado.`);
      }
      setRegistered(res.graduations ?? []);
      qc.invalidateQueries({ queryKey: ["dojo-students"] });
      qc.invalidateQueries({ queryKey: ["dojo-invoices"] });
      qc.invalidateQueries({ queryKey: ["finance"] });
      setStep("cert");
    } catch (e: any) { toast.error(e.message ?? "Erro ao registrar"); }
    finally { setRegistering(false); }
  };

  const issueOne = async (studentId: string, gradId: string | null, onDone?: () => void, silent = false): Promise<boolean> => {
    let ok = false;
    if (!templateId) { toast.error("Selecione um modelo de certificado"); return false; }
    const student = selectedRows.find((s: any) => s.id === studentId);
    if (!student) { onDone?.(); return false; }
    const tpl = (templates.data ?? []).find((t: any) => t.id === templateId);

    const { belt: studentBelt, degree: studentDeg } = resolveStudentGrad(studentId);
    const studentMod = studentBelt?.modality ?? modality;

    // Rótulo completo com prefixo "Faixa"/"Grau" + grau, conforme modalidade
    // (configurado em Modalidades e Faixas). Ex.: "Faixa Marrom", "Grau Preto · 2º grau".
    const beltLabel = studentBelt?.name
      ? formatBeltFull(studentBelt.name, studentMod, studentDeg)
      : "";
    const beltNameOnly = studentBelt?.name ? formatBeltName(studentBelt.name, studentMod) : "";
    const grauLabel = studentDeg ? formatDegree(studentDeg, studentMod, studentBelt?.name) : "";
    const grauValueForVar = /^sem\s+(grau|dan)$/i.test(grauLabel) ? "" : grauLabel;
    const dateBr = new Date(date).toLocaleDateString("pt-BR");
    const dateLong = new Date(date).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
    const now = new Date();
    const values: Record<string, string> = {
      // Aluno
      aluno_nome: student.full_name ?? "",
      aluno_nome_social: (student as any).social_name || student.full_name || "",
      aluno_cpf: (student as any).cpf ?? "",
      aluno_data_nascimento: (student as any).birth_date ? new Date((student as any).birth_date).toLocaleDateString("pt-BR") : "",
      aluno_faixa: beltLabel,
      aluno_faixa_nome: beltNameOnly,
      // Faixa escolhida em "Graduação por aluno" (o grau vai em {{aluno_grau}}).
      aluno_nova_faixa: beltNameOnly,
      aluno_grau: grauValueForVar,
      aluno_grau_numero: String(Number(studentDeg ?? 0) || 0),
      aluno_modalidade: (student as any).modality || (student as any).discipline || studentMod || "",
      aluno_foto: (student as any).photo_url ?? "",
      // Graduação
      graduacao_atual: beltLabel,
      graduacao_data: dateLong,
      graduacao_modalidade: studentMod || "",
      graduacao_observacoes: notes || "",
      // Professor
      professor_nome: evaluator || "",
      // Certificado
      certificado_data: dateLong,
      certificado_numero: gradId ? gradId.slice(0, 8).toUpperCase() : "",
      // Sistema
      data_atual: now.toLocaleDateString("pt-BR"),
      hora_atual: now.toLocaleTimeString("pt-BR"),
      ano_atual: String(now.getFullYear()),
      // Compat (templates legados)
      student_name: student.full_name ?? "",
      belt: beltLabel,
      date: dateBr,
      signature: evaluator || "",
    };
    try {
      await issueFn({ data: { student_id: studentId, graduation_id: gradId, template_id: templateId, values } });
      setIssued(prev => {
        const next = new Map(prev);
        next.set(studentId, { template: tpl as unknown as CertificateTemplate, values, studentName: student.full_name });
        return next;
      });
      ok = true;
      if (!silent) toast.success(`Certificado emitido: ${student.full_name}`);
      if (registered.length <= 1) setPreviewFor(studentId);
    } catch (e: any) { toast.error(`${student.full_name}: ${e.message ?? "Erro ao emitir"}`); }
    finally { onDone?.(); }
    return ok;
  };


  const issueAll = async () => {
    if (!templateId) return toast.error("Selecione um modelo de certificado");
    const pending = registered.filter((g: any) => !issued.has(g.student_id));
    if (pending.length === 0) return;
    setIssueProgress({ current: 0, total: pending.length });
    let okCount = 0;
    try {
      for (const g of pending) {
        const ok = await issueOne(g.student_id, g.id, () =>
          setIssueProgress((p) => (p ? { ...p, current: p.current + 1 } : p)),
        true);
        if (ok) okCount++;
      }
      const fail = pending.length - okCount;
      if (fail === 0) toast.success(`${okCount} certificado(s) emitido(s)`);
      else toast.warning(`${okCount} emitido(s), ${fail} com erro — clique em "Emitir todos" para tentar novamente`);
    } finally {
      setIssueProgress(null);
    }
  };

  const printAll = async () => {
    const items = Array.from(issued.values()).map(v => ({ template: v.template, values: v.values }));
    if (items.length === 0) return toast.error("Emita ao menos um certificado");
    setIssueProgress({ current: 0, total: items.length });
    try {
      await openCertificatePrint(items, (done, total) => setIssueProgress({ current: done, total }));
    } finally {
      setIssueProgress(null);
    }
  };

  const reset = () => {
    setStep("select"); setSelectedStudents(new Set()); setBeltId(""); setDegree(0);
    setEvaluator(""); setNotes(""); setRegistered([]); setTemplateId(""); setIssued(new Map()); setPreviewFor(null);
    setPerStudent({});
  };


  const stepMeta: Record<Step, { label: string; icon: any; hint: string }> = {
    select: { label: "Alunos", icon: Users, hint: "Escolha quem será graduado" },
    grad: { label: "Graduação", icon: GraduationCap, hint: "Defina faixa e grau" },
    payment: { label: "Pagamento", icon: Award, hint: "Confirme taxas e status" },
    cert: { label: "Certificado", icon: ScrollText, hint: "Emita e imprima os diplomas" },
  };

  const initials = (name: string) =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map((n) => n[0]?.toUpperCase()).join("") || "?";

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 md:gap-7">
      <DojoPageHero
        icon={GraduationCap}
        eyebrow={<><Sparkles className="h-3 w-3" /> Cerimônia</>}
        title="Graduações"
        description="Registre quem vai graduar e as taxas, confirme depois das avaliações e emita os certificados. Todas as graduações ficam no histórico, com as datas."
        actions={
          view === "nova" && step !== "select" ? (
            <Button variant="outline" size="sm" onClick={reset} className="shrink-0">
              <RotateCcw className="h-4 w-4 mr-1.5" /> Recomeçar
            </Button>
          ) : undefined
        }
      />

      {/* ============ ABAS ============ */}
      <div role="tablist" aria-label="Graduações" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden">
        {([
          { id: "nova", label: "Nova graduação", icon: GraduationCap },
          { id: "previstas", label: `Aguardando confirmação${pendingCount ? ` (${pendingCount})` : ""}`, icon: ClipboardList },
          { id: "historico", label: "Histórico", icon: History },
        ] as const).map(t => {
          const Icon = t.icon;
          const on = view === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setView(t.id)}
              className={`inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors ${
                on ? "border-red-600 bg-red-600 text-white shadow-sm" : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
              }`}
            >
              <Icon className="h-4 w-4" /> {t.label}
              {t.id === "previstas" && pendingCount > 0 && !on ? <span className="h-2 w-2 rounded-full bg-amber-500" /> : null}
            </button>
          );
        })}
      </div>

      {view === "previstas" && <PlannedGraduations onIssue={loadForCertificates} />}
      {view === "historico" && <GraduationHistory onIssue={loadForCertificates} />}

      {view === "nova" && (<>
      {/* ============ STEPPER ============ */}
      <div ref={stepTopRef} className="scroll-mt-20" />
      <nav aria-label="Etapas" className="rounded-2xl border border-neutral-200 bg-white p-2 md:p-4">
        <ol className="grid grid-cols-4 gap-1.5 md:gap-3">
          {(["select", "grad", "payment", "cert"] as Step[]).map((s, i) => {
            const meta = stepMeta[s];
            const Icon = meta.icon;
            const active = step === s;
            const order: Step[] = ["select", "grad", "payment", "cert"];
            const done = order.indexOf(s) < order.indexOf(step);
            return (
              <li key={s} className="relative">
                <div
                  aria-current={active ? "step" : undefined}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-center transition-all md:flex-row md:items-start md:gap-3 md:p-4 md:text-left ${
                    active
                      ? "border-red-300 bg-red-50 shadow-xs"
                      : done
                        ? "border-emerald-200 bg-emerald-50/70"
                        : "border-neutral-200 bg-white"
                  }`}
                >
                  <div
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-sm font-bold ring-1 transition-colors md:h-9 md:w-9 ${
                      active
                        ? "dojo-hero-icon text-white ring-red-200"
                        : done
                          ? "bg-emerald-500 text-white ring-emerald-300/40"
                          : "bg-neutral-50 text-neutral-600 ring-neutral-200"
                    }`}
                  >
                    {done ? <CheckCircle2 className="h-5 w-5" /> : <Icon className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0 max-w-full">
                    <div className="hidden text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500 md:block">
                      Etapa {i + 1}
                    </div>
                    <div
                      className={`truncate text-[11px] font-semibold md:text-sm ${
                        active ? "text-red-700" : done ? "text-emerald-700" : "text-neutral-800"
                      }`}
                    >
                      {meta.label}
                    </div>
                    <div className="mt-0.5 hidden truncate text-xs text-neutral-500 md:block">
                      {meta.hint}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </nav>


      {/* ============ STEP 1: SELECIONAR ALUNOS ============ */}
      {step === "select" && (
        <Card className="overflow-clip shadow-sm">
          <CardHeader className="border-b bg-muted/30 p-4 md:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Users className="h-4 w-4 text-primary" />
                  Selecionar alunos
                </CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  Marque quem participa desta cerimônia. A lista rola sozinha; filtros e botões ficam à vista.{" "}
                  <button type="button" onClick={() => setShowCriteriaHelp((v) => !v)} className="font-medium text-primary underline-offset-2 hover:underline">
                    {showCriteriaHelp ? "Ocultar ajuda" : "Como ler os critérios?"}
                  </button>
                </p>
              </div>
              <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {selectedStudents.size}
                <span className="hidden sm:inline"> selecionado{selectedStudents.size === 1 ? "" : "s"}</span>
              </span>
            </div>
            {showCriteriaHelp && (
              <div className="mt-3 space-y-1.5 rounded-lg border bg-background p-3 text-xs leading-relaxed text-muted-foreground">
                <p>
                  Cada aluno mostra o progresso no critério da faixa:
                  <span className="mx-1 rounded border bg-muted px-1 font-mono text-[10px] text-foreground">aulas feitas / mínimo</span>e
                  <span className="mx-1 rounded border bg-muted px-1 font-mono text-[10px] text-foreground">meses / carência</span>
                  (em verde quando cumprido). A etiqueta
                  <span className="mx-1 rounded bg-amber-100 px-1 text-[10px] font-medium text-amber-800">critério individual</span>
                  indica regra própria do aluno.
                </p>
                <p>
                  Os critérios padrão ficam em{" "}
                  <a href="/dojo/app/belts" className="font-medium text-primary hover:underline">Modalidades e Faixas</a>; regras caso a caso, no cadastro do aluno em{" "}
                  <a href="/dojo/app/students" className="font-medium text-primary hover:underline">Alunos</a>.
                </p>
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-3 p-3 md:p-5">
            {/* Busca + filtros */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Buscar aluno…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-10 pl-9"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                className="h-10 shrink-0 gap-1.5 md:hidden"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
              >
                <SlidersHorizontal className="h-4 w-4" /> Filtros
                {activeFilterCount > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{activeFilterCount}</span>
                )}
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showFilters ? "rotate-180" : ""}`} />
              </Button>
            </div>

            <div className={`${showFilters ? "grid" : "hidden"} grid-cols-1 gap-2 sm:grid-cols-3 md:grid`}>
              <FilterSelect
                label="Turma"
                value={filterClassId}
                onChange={setFilterClassId}
                options={[{ value: "all", label: "Todas as turmas" }, ...classOptions.map((c) => ({ value: c.id, label: `${c.name} (${c.students.size})` }))]}
              />
              <FilterSelect
                label="Modalidade"
                value={filterModality}
                onChange={(v) => { setFilterModality(v); setFilterBeltId("all"); }}
                options={[{ value: "all", label: "Todas as modalidades" }, ...modalities.map((m) => ({ value: m, label: modalityLabel(m) || m }))]}
              />
              <FilterSelect
                label="Graduação atual"
                value={filterBeltId}
                onChange={setFilterBeltId}
                options={[
                  { value: "all", label: "Todas as graduações" },
                  ...filterBeltOptions.map((b: any) => ({
                    value: b.id,
                    label: `${b.name}${filterModality === "all" ? ` (${modalityLabel(b.modality ?? "jiu-jitsu")})` : ""}`,
                  })),
                ]}
              />
            </div>

            <div className={`${showFilters ? "flex" : "hidden"} flex-wrap items-center gap-1.5 md:flex`}>
              <ToggleChip on={onlyEligible} onClick={() => setOnlyEligible((v) => !v)}>Critério cumprido</ToggleChip>
              <ToggleChip on={onlySelected} onClick={() => setOnlySelected((v) => !v)}>Só selecionados</ToggleChip>
              {activeFilterCount > 0 && (
                <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground">
                  <X className="h-3 w-3" /> Limpar filtros
                </button>
              )}
            </div>

            {/* Ações em massa sobre a lista filtrada */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">
                {filteredStudents.length} aluno{filteredStudents.length === 1 ? "" : "s"} na lista
              </span>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs"
                  disabled={filteredStudents.length === 0}
                  onClick={() => setSelectedStudents((prev) => new Set([...prev, ...filteredStudents.map((s: any) => s.id)]))}
                >
                  Marcar {activeFilterCount > 0 || search ? "listados" : "todos"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs"
                  disabled={selectedStudents.size === 0}
                  onClick={() => {
                    if (activeFilterCount > 0 || search) {
                      const listed = new Set(filteredStudents.map((s: any) => s.id));
                      setSelectedStudents((prev) => new Set([...prev].filter((id) => !listed.has(id))));
                    } else setSelectedStudents(new Set());
                  }}
                >
                  Desmarcar {activeFilterCount > 0 || search ? "listados" : "todos"}
                </Button>
              </div>
            </div>

            <ScrollList aria-label="Alunos para graduar" className="divide-y divide-border">
              {filteredStudents.map((s: any) => {
                const belts = currentBeltEntries(s);
                const rankedLabel = rankedBelts(s).map((b) => beltLabel(b)).join(" • ");
                const isSelected = selectedStudents.has(s.id);
                const firstBelt = belts.find((b: any) => b?.belt);
                return (
                  <label
                    key={s.id}
                    className={`group flex cursor-pointer flex-col gap-2 p-3 transition-colors sm:flex-row sm:items-center sm:gap-4 sm:p-4 ${
                      isSelected ? "bg-primary/5" : "hover:bg-muted/50"
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleStudent(s.id)}
                        className="h-5 w-5 shrink-0 accent-primary"
                      />
                      <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-bold ring-1 transition-colors ${
                        isSelected ? "bg-primary text-primary-foreground ring-primary/40" : "bg-muted text-foreground ring-border"
                      }`}>
                        {initials(s.full_name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-foreground">{s.full_name}</div>
                        <div className="mt-0.5 truncate text-[10px] uppercase tracking-wider text-muted-foreground">
                          {rankedLabel || "Sem faixa"}
                        </div>
                        {firstBelt && (
                          <div className="mt-1.5 sm:hidden">
                            <BeltAuto belt={firstBelt.belt} degree={firstBelt.degree ?? 0} className="w-40" />
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="min-w-0 flex-1 pl-8 sm:pl-0">
                      {(() => {
                        const p = progressById.get(s.id);
                        if (!p) return null;
                        const badges: Array<{ text: string; ok?: boolean }> = [];
                        const modeLabel =
                          p.criteria_mode === "classes" ? "por aulas"
                          : p.criteria_mode === "time" ? "por tempo"
                          : p.criteria_mode === "evaluation" ? "por avaliação"
                          : "por mérito";
                        badges.push({ text: modeLabel });

                        if (p.criteria_mode === "classes" || p.criteria_mode === "time") {
                          if (p.min_classes != null) {
                            const ok = p.attendance_since >= p.min_classes;
                            badges.push({ text: `${ok ? "✓ " : ""}${p.attendance_since}/${p.min_classes} aulas`, ok });
                          } else {
                            badges.push({ text: `${p.attendance_since} aulas desde a última graduação` });
                          }
                          if (p.min_months != null) {
                            const ok = p.months_since >= p.min_months;
                            badges.push({ text: `${ok ? "✓ " : ""}${p.months_since}/${p.min_months} meses`, ok });
                          } else {
                            badges.push({ text: `${p.months_since} ${p.months_since === 1 ? "mês" : "meses"} de carência` });
                          }
                          if (p.min_classes == null && p.min_months == null) {
                            badges.push({ text: "sem meta definida" });
                          }
                        }
                        return (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {badges.map((b, i) => (
                              <span
                                key={i}
                                className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-mono ${
                                  b.ok === true
                                    ? "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-500/20"
                                    : "bg-muted text-muted-foreground ring-1 ring-border"
                                }`}
                              >
                                {b.text}
                              </span>
                            ))}
                            {p.has_override && (
                              <span className="inline-flex items-center rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-amber-500/20">
                                critério individual
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                    <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                      {belts.filter((b: any) => b?.belt).slice(0, 3).map((b: any, i: number) => (
                        <BeltAuto key={i} belt={b.belt} degree={b.degree ?? 0} className="w-[200px]" />
                      ))}
                    </div>
                  </label>
                );
              })}

              {filteredStudents.length === 0 && (
                <div className="flex flex-col items-center gap-2 p-10 text-center">
                  <Users className="h-8 w-8 text-muted-foreground/50" />
                  <div className="text-sm font-medium text-muted-foreground">Nenhum aluno encontrado.</div>
                  {activeFilterCount > 0 && (
                    <Button variant="outline" size="sm" onClick={clearFilters}>Limpar filtros</Button>
                  )}
                </div>
              )}
            </ScrollList>

            {hiddenStudentsCount > 0 && (
              <p className="text-[11px] text-muted-foreground">
                {hiddenStudentsCount} aluno{hiddenStudentsCount === 1 ? "" : "s"} inativo{hiddenStudentsCount === 1 ? "" : "s"}, trancado{hiddenStudentsCount === 1 ? "" : "s"} ou cancelado{hiddenStudentsCount === 1 ? "" : "s"} não aparece{hiddenStudentsCount === 1 ? "" : "m"}.
              </p>
            )}

            <StickyActions>
              <span className="text-sm">
                <b>{selectedStudents.size}</b> selecionado{selectedStudents.size === 1 ? "" : "s"}
              </span>
              <Button onClick={goToGrad} disabled={selectedStudents.size === 0} className="shadow-md shadow-primary/20">
                Continuar <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            </StickyActions>
          </CardContent>
        </Card>
      )}

      {/* ============ PREÇOS POR FAIXA ============ */}
      {step === "select" && (
        <Card className="overflow-hidden shadow-sm">
          <CardHeader className="border-b bg-muted/30">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <CardTitle className="flex items-center gap-2 text-base">
                  <DollarSign className="h-4 w-4 text-primary" />
                  Preços de graduação por faixa
                </CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  Defina o valor fixo cobrado por faixa para gerar contas no Financeiro.
                </p>
              </div>
              <Button
                size="sm"
                variant={showPricing ? "secondary" : "outline"}
                className="w-full sm:w-auto"
                onClick={() => {
                  const opening = !showPricing;
                  setShowPricing(opening);
                  if (opening) {
                    const draft: Record<string, string> = {};
                    for (const [bid, v] of Object.entries(priceByBelt)) draft[bid] = String(v);
                    setPriceDraft(draft);
                  }
                }}
              >
                {showPricing ? "Fechar" : "Configurar preços"}
              </Button>
            </div>
          </CardHeader>
          {showPricing && (() => {
            // Modalidades do perfil podem estar gravadas como "Judô"/"judô": compara pelo id do catálogo.
            const acadMods = (academyModalities.data ?? []).map((m) => normalizeModality(m));
            const filteredByAcademy = acadMods.length > 0
              ? (belts.data ?? []).filter((b: any) => acadMods.includes(normalizeModality(b.modality ?? "jiu-jitsu")))
              : (belts.data ?? []);
            const modalityOptions = Array.from(new Set(filteredByAcademy.map((b: any) => String(b.modality ?? "jiu-jitsu")))) as string[];
            const beltsToShow = pricingModality === "all"
              ? filteredByAcademy
              : filteredByAcademy.filter((b: any) => String(b.modality ?? "jiu-jitsu") === pricingModality);
            return (
            <CardContent className="p-4 md:p-5 space-y-4">
              {acadMods.length === 0 ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  Nenhuma modalidade definida em <a href="/dojo/app/account?tab=academy" className="font-medium underline">Minha Conta</a>.
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Filtrar:</span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPricingModality("all")}
                      className={`px-3 py-1 rounded-full text-xs border capitalize transition-colors ${pricingModality === "all" ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted"}`}
                    >
                      Todas
                    </button>
                    {modalityOptions.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPricingModality(m)}
                        className={`px-3 py-1 rounded-full text-xs border capitalize transition-colors ${pricingModality === m ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted"}`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3 sm:flex-row sm:items-end">
                <div className="flex-1 min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">Aplicar valor em massa</div>
                  <div className="flex items-center gap-2">
                    <CurrencyInput
                      aria-label="Valor para aplicar em massa"
                      wrapperClassName="flex-1 sm:max-w-[140px]"
                      className="h-9"
                      value={bulkPrice}
                      onValueChange={(v) => setBulkPrice(currencyText(v))}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="whitespace-nowrap"
                      onClick={() => {
                        const v = bulkPrice.trim();
                        if (!v) { toast.error("Digite um valor"); return; }
                        setPriceDraft((prev) => {
                          const next = { ...prev };
                          for (const b of beltsToShow) next[(b as any).id] = v;
                          return next;
                        });
                        toast.success(`Valor aplicado a ${beltsToShow.length} ${beltsToShow.length === 1 ? "faixa" : "faixas"}`);
                      }}
                    >
                      Aplicar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="px-2"
                      onClick={() => {
                        setPriceDraft((prev) => {
                          const next = { ...prev };
                          for (const b of beltsToShow) next[(b as any).id] = "";
                          return next;
                        });
                      }}
                    >
                      Limpar
                    </Button>
                  </div>
                </div>
              </div>
              <div className="max-h-[360px] overflow-y-auto divide-y divide-border rounded-xl border bg-background">
                {beltsToShow.length === 0 && (
                  <div className="p-6 text-center text-sm text-muted-foreground">Nenhuma faixa disponível para as modalidades selecionadas.</div>
                )}
                {beltsToShow.map((b: any) => (
                  <div key={b.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                    <div className="flex flex-1 items-center gap-3 min-w-0">
                      <div className="hidden sm:block">
                        <BeltAuto belt={b} degree={0} className="w-[160px] shrink-0" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-foreground">{b.name}</div>
                        <div className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">{b.modality ?? "jiu-jitsu"}</div>
                        <div className="mt-1 sm:hidden">
                          <BeltAuto belt={b} degree={0} className="w-full" />
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <CurrencyInput
                        aria-label={`Valor da graduação para ${(b as any).name ?? "a faixa"}`}
                        wrapperClassName="flex-1 sm:w-32"
                        className="h-9"
                        value={priceDraft[b.id] ?? ""}
                        onValueChange={(v) => setPriceDraft(prev => ({ ...prev, [b.id]: currencyText(v) }))}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setShowPricing(false)}>Cancelar</Button>
                <Button size="sm" onClick={savePrices} disabled={savingPrices}>
                  <Save className="mr-1.5 h-4 w-4" /> {savingPrices ? "Salvando…" : "Salvar preços"}
                </Button>
              </div>
            </CardContent>
            );
          })()}
        </Card>
      )}

      {/* ============ STEP 2: GRADUAÇÃO ============ */}
      {step === "grad" && (
        <Card className="overflow-clip shadow-sm">
          <CardHeader className="border-b bg-muted/30">
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              <GraduationCap className="h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0 break-words">Nova graduação</span>
              <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                {selectedStudents.size} aluno{selectedStudents.size === 1 ? "" : "s"}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 md:p-6 space-y-6">
            {/* Padrões — aplicar a todos (opcional) */}
            <section className="space-y-4 rounded-xl border border-dashed bg-muted/20 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Padrão (opcional)</div>
                  <p className="text-xs text-muted-foreground">Defina uma faixa e grau para aplicar em massa.</p>
                </div>
                <Button size="sm" variant="outline" className="w-full sm:w-auto" onClick={applyDefaultsToAll} disabled={!beltId}>
                  Aplicar a todos
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Modalidade</label>
                  <select
                    className="h-10 w-full rounded-lg border bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    value={modality}
                    onChange={(e) => { setModality(e.target.value); setBeltId(""); setDegree(0); }}
                  >
                    {modalities.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Faixa padrão</label>
                  <select
                    className="h-10 w-full rounded-lg border bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    value={beltId}
                    onChange={(e) => { setBeltId(e.target.value); setDegree(0); }}
                  >
                    <option value="">Selecione…</option>
                    {visibleBelts.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {isPretaBase ? "Variação" : (degreeUnit(selectedBelt?.modality) === "Dan" ? "Dan" : "Grau")}
                  </label>
                  <select
                    className="h-10 w-full rounded-lg border bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60"
                    value={degree}
                    onChange={(e) => setDegree(Number(e.target.value))}
                    disabled={!selectedBelt || isFixedDegree}
                  >
                    {isFixedDegree ? (
                      <option value={fixedDegreeName as number}>{fixedDegreeName}º {degreeUnit(selectedBelt?.modality)} (obrigatório)</option>
                    ) : (
                      Array.from({ length: maxDeg + 1 }).map((_, i) => (
                        <option key={i} value={i}>{formatDegree(i, selectedBelt?.modality, selectedBelt?.name)}</option>
                      ))
                    )}
                  </select>
                </div>
              </div>
            </section>

            {/* Graduação individual por aluno */}
            <section className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Graduação por aluno
                </div>
                <span className="min-w-0 text-[11px] text-muted-foreground">
                  Cada aluno pode receber uma faixa/grau diferente
                </span>
              </div>
              <ScrollList aria-label="Graduação por aluno" className="divide-y divide-border">
                {selectedRows.map((s: any) => {
                  const entry = perStudent[s.id] ?? { beltId: "", degree: 0 };
                  const chosenBelt = beltById.get(entry.beltId);
                  const current = (s.current_belts && s.current_belts.length > 0)
                    ? s.current_belts
                    : (s.belt ? [{ belt: s.belt, degree: s.current_degree ?? 0 }] : []);
                  // Modalidades em que o aluno já é graduado
                  const studentMods: string[] = Array.from(
                    new Set(current.map((b: any) => String(b.belt?.modality ?? b.modality ?? "jiu-jitsu"))),
                  );
                  const multiMod = studentMods.length > 1;
                  const chosenMod =
                    perStudentMod[s.id] ?? chosenBelt?.modality ?? studentMods[0] ?? modality;
                  const chosenMax = chosenBelt?.max_degrees ?? 4;
                  const chosenFixed = /^vermelha e preta$/i.test(chosenBelt?.name ?? "")
                    ? 7
                    : /^vermelha e branca$/i.test(chosenBelt?.name ?? "")
                    ? 8
                    : /^vermelha$/i.test(chosenBelt?.name ?? "")
                    ? 9
                    : null;
                  const studentAge = computeAge(s.birth_date);
                  const ageCat = ageCategory(studentAge);
                  const beltOptionsRaw = (belts.data ?? []).filter(
                    (b: any) => (b.modality ?? "jiu-jitsu") === chosenMod
                  );
                  const beltOptions = filterBeltsByAge(beltOptionsRaw as any[], studentAge) as any[];
                  // Se a faixa selecionada estiver fora do filtro por idade, mantém no dropdown para não travar o valor.
                  if (entry.beltId && !beltOptions.some((b: any) => b.id === entry.beltId)) {
                    const extra = beltOptionsRaw.find((b: any) => b.id === entry.beltId);
                    if (extra) beltOptions.push(extra);
                  }
                  const currentMatch = current.find((b: any) => (b.belt?.modality ?? "jiu-jitsu") === chosenMod);
                  const nextSuggest = suggestNextBelt({
                    current: currentMatch?.belt ? { belt: currentMatch.belt, degree: currentMatch.degree ?? 0 } : null,
                    belts: (belts.data ?? []) as any[],
                    modality: chosenMod,
                    age: studentAge,
                  });
                  const suggestedBelt = nextSuggest ? beltById.get(nextSuggest.beltId) : null;

                  return (
                    <div
                      key={s.id}
                      className={`flex flex-col gap-4 p-4 md:grid md:items-center md:gap-3 ${
                        multiMod
                          ? "md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1fr)]"
                          : "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1fr)]"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                          {initials(s.full_name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <div className="truncate text-sm font-semibold">{s.full_name}</div>
                            {chosenMod === "jiu-jitsu" && ageCat !== "any" && (
                              <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${ageCat === "kids" ? "bg-amber-100 text-amber-800" : "bg-primary/10 text-primary"}`}>
                                {ageCat === "kids" ? `Infantil${studentAge != null ? ` · ${studentAge}a` : ""}` : `Adulto${studentAge != null ? ` · ${studentAge}a` : ""}`}
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[11px] text-muted-foreground">
                            {currentMatch?.belt?.name
                              ? `Atual: ${formatBeltFull(currentMatch.belt.name, currentMatch.belt?.modality, currentMatch.degree)}`
                              : "Sem faixa nesta modalidade"}
                          </div>
                          {suggestedBelt && (
                            <div className="truncate text-[11px] text-primary/80">
                              <Sparkles className="mr-1 inline h-3 w-3 align-text-bottom" />
                              Sugerida: {formatBeltFull(suggestedBelt.name, suggestedBelt.modality, nextSuggest!.degree)}
                            </div>
                          )}
                        </div>
                      </div>

                      {multiMod && (
                        <div className="space-y-1">
                          <label className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                            Modalidade
                          </label>
                          <select
                            className="h-9 w-full rounded-md border bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                            value={chosenMod}
                            onChange={(e) => setStudentModality(s.id, e.target.value)}
                          >
                            {studentMods.map((m) => (
                              <option key={m} value={m}>{modalityLabel(m)}</option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Faixa</label>
                        <select
                          className="h-9 w-full rounded-md border bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                          value={entry.beltId}
                          onChange={(e) => setStudentBelt(s.id, e.target.value)}
                        >
                          <option value="">Selecione…</option>
                          {beltOptions.map((b: any) => (
                            <option key={b.id} value={b.id}>{b.name}</option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                          {degreeUnit(chosenBelt?.modality) === "Dan" ? "Dan" : "Grau"}
                        </label>
                        <select
                          className="h-9 w-full rounded-md border bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60"
                          value={entry.degree}
                          onChange={(e) => setStudentDegree(s.id, Number(e.target.value))}
                          disabled={!entry.beltId || chosenFixed !== null}
                        >
                          {chosenFixed !== null ? (
                            <option value={chosenFixed}>{chosenFixed}º {degreeUnit(chosenBelt?.modality)}</option>
                          ) : (
                            Array.from({ length: chosenMax + 1 }).map((_, i) => (
                              <option key={i} value={i}>{formatDegree(i, chosenBelt?.modality, chosenBelt?.name)}</option>
                            ))
                          )}
                        </select>
                      </div>


                      <div className="flex items-center justify-end">
                        {chosenBelt ? (
                          <BeltAuto belt={chosenBelt as any} degree={entry.degree} className="w-full max-w-[220px]" />
                        ) : (
                          <span className="text-[11px] text-muted-foreground">Selecione a faixa</span>
                        )}
                      </div>

                    </div>
                  );
                })}
              </ScrollList>
            </section>

            {/* Dados comuns */}
            <section className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Dados da cerimônia</div>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Data</label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                  {date > new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()) ? (
                    <p className="text-[11px] leading-snug text-amber-600">
                      Graduação agendada: a faixa só será alterada no sistema e o aviso de parabéns
                      só será enviado ao aluno em {date.split("-").reverse().join("/")}.
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Avaliador</label>
                  <Input value={evaluator} onChange={(e) => setEvaluator(e.target.value)} placeholder="Ex.: Prof. André Teixeira" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Observações</label>
                  <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opcional" />
                </div>
              </div>
            </section>


            <StickyActions>
              <Button variant="ghost" onClick={() => setStep("select")}>
                <ArrowLeft className="mr-1.5 h-4 w-4" /> Voltar
              </Button>
              <Button onClick={goToPayment} className="shadow-md shadow-primary/20">
                Próximo<span className="hidden sm:inline">: pagamento</span> <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            </StickyActions>
          </CardContent>
        </Card>
      )}

      {/* ============ STEP 3: PAGAMENTO ============ */}
      {step === "payment" && (
        <Card className="overflow-clip shadow-sm">
          <CardHeader className="border-b bg-muted/30">
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              <Award className="h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0 break-words">Confirmação de pagamento</span>
              <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                {selectedRows.length} aluno(s)
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 md:p-6 space-y-5">
            <p className="text-sm text-muted-foreground">
              Ajuste a taxa de graduação de cada aluno e marque como <b>Pago</b> ou deixe como <b>Pendente</b>.
              Um lançamento em <b>Contas a receber</b> será criado automaticamente no financeiro.
            </p>

            <ScrollList aria-label="Taxas por aluno" className="divide-y bg-card">
              {selectedRows.map((s: any) => {
                const entry = perStudent[s.id] ?? { beltId: "", degree: 0, fee: "", paid: false };
                const belt = beltById.get(entry.beltId);
                return (
                  <div
                    key={s.id}
                    className="flex flex-col gap-4 p-4 md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1fr)] md:items-center md:gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                        {initials(s.full_name)}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold">{s.full_name}</div>
                        <div className="truncate text-[11px] text-muted-foreground">
                          {belt
                            ? `Nova: ${formatBeltName(belt.name, belt.modality)}${entry.degree ? ` · ${formatDegree(entry.degree, belt.modality, belt.name)}` : ""}`
                            : "Sem faixa definida"}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Taxa</label>
                      <CurrencyInput
                        aria-label="Taxa da graduação"
                        className="h-9"
                        value={
                          (entry.fee ?? "").toString().trim() !== ""
                            ? (entry.fee ?? "")
                            : entry.beltId && priceByBelt[entry.beltId] != null
                              ? String(priceByBelt[entry.beltId])
                              : ""
                        }
                        onValueChange={(v) => setStudentFee(s.id, currencyText(v))}
                      />
                      {entry.beltId && priceByBelt[entry.beltId] != null && (
                        <div className="text-[10px] text-muted-foreground">
                          padrão R$ {Number(priceByBelt[entry.beltId]).toFixed(2)}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Status</label>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setStudentPaid(s.id, true)}
                          className={`h-9 flex-1 rounded-md border px-2 text-xs font-semibold transition ${
                            entry.paid
                              ? "border-emerald-500 bg-emerald-500/10 text-emerald-700"
                              : "border-border bg-background text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          Pago
                        </button>
                        <button
                          type="button"
                          onClick={() => setStudentPaid(s.id, false)}
                          className={`h-9 flex-1 rounded-md border px-2 text-xs font-semibold transition ${
                            !entry.paid
                              ? "border-amber-500 bg-amber-500/10 text-amber-700"
                              : "border-border bg-background text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          Pendente
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-end text-right">
                      <div>
                        <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Valor</div>
                        <div className="text-lg font-bold tabular-nums">
                          R$ {(() => {
                            const raw = (entry.fee ?? "").toString().replace(",", ".").trim();
                            const fallback = entry.beltId && priceByBelt[entry.beltId] != null ? Number(priceByBelt[entry.beltId]) : 0;
                            return (raw === "" ? fallback : Number(raw) || 0).toFixed(2);
                          })()}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </ScrollList>

            {/* Totais */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border bg-muted/30 p-4 sm:grid-cols-3">
              <div className="flex flex-col sm:block">
                <div className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Total geral</div>
                <div className="text-xl font-black tabular-nums">
                  R$ {paymentTotals.total.toFixed(2)}
                </div>
              </div>
              <div className="flex flex-col sm:block">
                <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Pago</div>
                <div className="text-xl font-black tabular-nums text-emerald-700">
                  R$ {paymentTotals.paid.toFixed(2)}
                </div>
              </div>
              <div className="flex flex-col sm:block">
                <div className="text-[10px] font-bold uppercase tracking-wide text-amber-700">A receber</div>
                <div className="text-xl font-black tabular-nums text-amber-700">
                  R$ {paymentTotals.pending.toFixed(2)}
                </div>
              </div>
            </div>

            <StickyActions>
              <Button variant="ghost" onClick={() => setStep("grad")}>
                <ArrowLeft className="mr-1.5 h-4 w-4" /> Voltar
              </Button>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="lg"
                  onClick={submitPlan}
                  disabled={planning || registering}
                  title="Lança quem vai graduar e as taxas no financeiro. A faixa e os certificados ficam para depois da avaliação."
                >
                  <ClipboardList className="mr-1.5 h-4 w-4" /> Registrar sem certificados
                </Button>
                <Button onClick={submitGrad} size="lg" className="shadow-md shadow-primary/20" disabled={planning || registering}>
                  {registering ? "Registrando…" : "Confirmar e emitir certificados"} <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>
              </div>
            </StickyActions>
          </CardContent>
        </Card>
      )}



      {/* ============ STEP 3: CERTIFICADO ============ */}
      {step === "cert" && (
        <Card className="overflow-clip shadow-sm">
          <CardHeader className="border-b bg-muted/30">
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              <Award className="h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0 break-words">Emissão de certificados</span>
              <span className="shrink-0 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                {issued.size}/{registered.length} emitidos
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 md:p-6 space-y-5">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Modelo de certificado</label>
              <select
                className="h-10 w-full rounded-lg border bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                value={templateId}
                onChange={e => setTemplateId(e.target.value)}
              >
                <option value="">Selecione…</option>
                {(templates.data ?? []).map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              {(templates.data ?? []).length === 0 && (
                <p className="text-xs text-muted-foreground">
                  Nenhum modelo cadastrado. Crie um na aba <strong>Modelo de certificado</strong>.
                </p>
              )}
            </div>

            <ScrollList aria-label="Certificados por aluno" className="divide-y divide-border">
              {registered.map(g => {
                const s = selectedRows.find((x: any) => x.id === g.student_id);
                const done = issued.has(g.student_id);
                return (
                  <div key={g.id} className={`flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-center sm:gap-4 ${done ? "bg-emerald-500/5" : ""}`}>
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-bold ring-1 ${
                        done ? "bg-emerald-500 text-white ring-emerald-500/40" : "bg-muted text-foreground ring-border"
                      }`}>
                        {done ? <CheckCircle2 className="h-5 w-5" /> : initials(s?.full_name ?? "?")}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-foreground">{s?.full_name}</div>
                        <div className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">
                          {(() => {
                            const rg = resolveStudentGrad(g.student_id);
                            return `${rg.belt?.name ?? ""}${degreeSuffix(rg.degree, rg.belt?.modality, " · ", rg.belt?.name)}`;
                          })()}
                        </div>
                      </div>
                    </div>
                    {done ? (
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="hidden items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-500/20 sm:inline-flex">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Emitido
                        </span>
                        <Button size="sm" variant="outline" onClick={() => setPreviewFor(g.student_id)}>
                          <Eye className="mr-1 h-4 w-4" /> Ver
                        </Button>
                      </div>
                    ) : (
                      <Button size="sm" onClick={() => issueOne(g.student_id, g.id)} disabled={!templateId}>
                        Emitir
                      </Button>
                    )}
                  </div>
                );
              })}
            </ScrollList>

            <StickyActions>
              <Button variant="ghost" onClick={reset}>Concluir</Button>
              <div className="flex flex-wrap gap-2">
                {issued.size > 0 && (
                  <Button variant="outline" onClick={printAll}>
                    <Printer className="mr-1.5 h-4 w-4" /> Imprimir / PDF ({issued.size})
                  </Button>
                )}
                <Button onClick={issueAll} disabled={!templateId || issued.size === registered.length} className="shadow-md shadow-primary/20">
                  Emitir todos ({registered.length - issued.size})
                </Button>
              </div>
            </StickyActions>
          </CardContent>
        </Card>
      )}

      <CertificatePreviewDialog
        open={!!previewFor}
        onOpenChange={(v) => { if (!v) setPreviewFor(null); }}
        template={previewFor ? (issued.get(previewFor)?.template ?? null) : null}
        values={previewFor ? (issued.get(previewFor)?.values ?? {}) : {}}
        title={previewFor ? `Certificado — ${issued.get(previewFor)?.studentName ?? ""}` : undefined}
      />

      </>)}

      {/* Progresso da geração de certificados (emissão em lote e impressão/PDF) */}
      <Dialog open={!!issueProgress} onOpenChange={() => { /* bloqueado durante a geração */ }}>
        <DialogContent
          className="sm:max-w-sm"
          hideClose
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Gerando certificados, não feche esta tela</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 py-2">
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={issueProgress?.total ?? 0}
              aria-valuenow={issueProgress?.current ?? 0}
              className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${issueProgress && issueProgress.total > 0 ? Math.round((issueProgress.current / issueProgress.total) * 100) : 0}%` }}
              />
            </div>
            <p className="text-center text-sm text-muted-foreground">
              {issueProgress ? `${issueProgress.current} de ${issueProgress.total} certificados gerados` : ""}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}


/** Filtro em lista nativa (bom no celular), com rótulo pequeno em cima. */
function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`flex h-9 w-full rounded-md border bg-background px-3 text-sm ${value !== "all" ? "border-primary/50 ring-1 ring-primary/20" : "border-input"}`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

function ToggleChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
        on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"
      }`}
    >
      {on && <CheckCircle2 className="h-3 w-3" />}
      {children}
    </button>
  );
}
