import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Download, ImagePlus, Pencil, Plus, Share2, Trash2, X } from "lucide-react";

import {
  IMAGE_FORMATS,
  SCHEDULE_LIMITS,
  WEEK_DAYS,
  cleanClass,
  fileSlug,
  fitSchedule,
  formatRange,
  groupByDay,
  validateClass,
  type ClassDraft,
  type ImageFormat,
  type ScheduleClass,
} from "@/lib/dojo/schedule-image-calculator";
import { drawSchedule, type ScheduleLogo } from "@/components/dojo/tools/schedule-image-draw";

// Gerador de Grade de Horários (ferramenta pública): a arte é desenhada num canvas no navegador. Nada é salvo nem
// enviado; a logo escolhida fica só na memória da página.

const ACCENTS = [
  { label: "Vermelho", value: "#C1121F" },
  { label: "Azul", value: "#1D4ED8" },
  { label: "Verde", value: "#15803D" },
  { label: "Dourado", value: "#B7791F" },
  { label: "Roxo", value: "#7C3AED" },
  { label: "Laranja", value: "#EA580C" },
];

const TITLE_SUGGESTIONS = [
  "Jiu-jitsu adulto",
  "Jiu-jitsu kids",
  "Jiu-jitsu iniciantes",
  "No-gi",
  "Muay thai",
  "Boxe",
  "MMA",
  "Judô",
  "Karatê",
  "Taekwondo",
  "Open mat",
  "Treino de competição",
  "Funcional",
];

let nextId = 0;
const newId = () => `aula-${(nextId += 1)}`;

const EXAMPLE: ScheduleClass[] = [
  {
    id: newId(),
    days: [0, 2, 4],
    start: "07:00",
    end: "08:00",
    title: "Jiu-jitsu manhã",
    teacher: "",
  },
  {
    id: newId(),
    days: [0, 2, 4],
    start: "18:00",
    end: "19:00",
    title: "Jiu-jitsu kids",
    teacher: "",
  },
  {
    id: newId(),
    days: [0, 2, 4],
    start: "19:30",
    end: "21:00",
    title: "Jiu-jitsu adulto",
    teacher: "",
  },
  { id: newId(), days: [1, 3], start: "19:00", end: "20:00", title: "Muay thai", teacher: "" },
  { id: newId(), days: [1, 3], start: "20:00", end: "21:00", title: "No-gi", teacher: "" },
  { id: newId(), days: [5], start: "10:00", end: "12:00", title: "Open mat", teacher: "" },
];

const EMPTY_DRAFT: ClassDraft = { days: [], start: "", end: "", title: "", teacher: "" };

type Logo = ScheduleLogo;

export function ScheduleImageGenerator() {
  const [academy, setAcademy] = useState("Sua Academia");
  const [subtitle, setSubtitle] = useState("Grade de horários");
  const [contact, setContact] = useState("");
  const [accent, setAccent] = useState(ACCENTS[0].value);
  const [dark, setDark] = useState(true);
  const [formatId, setFormatId] = useState<ImageFormat["id"]>("story");
  const [classes, setClasses] = useState<ScheduleClass[]>(EXAMPLE);
  const [draft, setDraft] = useState<ClassDraft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [logo, setLogo] = useState<Logo | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const format = IMAGE_FORMATS.find((item) => item.id === formatId) ?? IMAGE_FORMATS[0];
  const groups = useMemo(() => groupByDay(classes), [classes]);
  const fit = useMemo(() => fitSchedule(groups, format), [groups, format]);

  // O canvas só usa a Inter depois que ela carrega; antes, desenha com a fonte do sistema e redesenha depois.
  useEffect(() => {
    let active = true;
    // Navegadores sem a API de fontes desenham direto com a fonte que tiverem.
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    Promise.all(
      fonts ? ["400", "600", "700", "800"].map((weight) => fonts.load(`${weight} 32px Inter`)) : [],
    )
      .catch(() => undefined)
      .finally(() => {
        if (active) setFontsReady(true);
      });
    try {
      const probe = new File([new Blob(["x"], { type: "image/png" })], "grade.png", {
        type: "image/png",
      });
      setCanShare(Boolean(navigator.canShare?.({ files: [probe] })));
    } catch {
      setCanShare(false);
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.width = format.width;
    canvas.height = format.height;
    drawSchedule(ctx, { format, fit, academy, subtitle, contact, accent, dark, logo });
  }, [format, fit, academy, subtitle, contact, accent, dark, logo, fontsReady]);

  const submitClass = () => {
    const cleaned = cleanClass(draft);
    const problem = validateClass(cleaned);
    if (problem) {
      setError(problem);
      return;
    }
    if (!editingId && classes.length >= SCHEDULE_LIMITS.maxClasses) {
      setError(`Limite de ${SCHEDULE_LIMITS.maxClasses} aulas.`);
      return;
    }
    setError("");
    setClasses((current) =>
      editingId
        ? current.map((item) => (item.id === editingId ? { ...cleaned, id: editingId } : item))
        : [...current, { ...cleaned, id: newId() }],
    );
    setEditingId(null);
    setDraft({ ...EMPTY_DRAFT, days: cleaned.days });
  };

  const editClass = (item: ScheduleClass) => {
    setEditingId(item.id);
    setDraft({
      days: item.days,
      start: item.start,
      end: item.end,
      title: item.title,
      teacher: item.teacher,
    });
    setError("");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setError("");
  };

  const onLogo = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 8 * 1024 * 1024) {
      setError("A logo precisa ser uma imagem de até 8 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => setLogo({ image, name: file.name });
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const fileName = `grade-${fileSlug(academy)}-${format.id}.png`;

  const toBlob = () =>
    new Promise<Blob | null>((resolve) => {
      const canvas = canvasRef.current;
      if (!canvas) resolve(null);
      else canvas.toBlob(resolve, "image/png");
    });

  const download = async () => {
    const blob = await toBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const share = async () => {
    const blob = await toBlob();
    if (!blob) return;
    const file = new File([blob], fileName, { type: "image/png" });
    try {
      await navigator.share({ files: [file], title: `${academy} · ${subtitle}` });
    } catch {
      // compartilhamento cancelado
    }
  };

  const toggleDay = (day: number) =>
    setDraft((current) => ({
      ...current,
      days: current.days.includes(day)
        ? current.days.filter((d) => d !== day)
        : [...current.days, day],
    }));

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-8">
        <Panel title="1. Academia">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              id="sched-academy"
              label="Nome da academia"
              value={academy}
              onChange={setAcademy}
              maxLength={40}
            />
            <TextField
              id="sched-subtitle"
              label="Título da arte"
              value={subtitle}
              onChange={setSubtitle}
              maxLength={40}
            />
            <div className="sm:col-span-2">
              <TextField
                id="sched-contact"
                label="Contato no rodapé (opcional)"
                value={contact}
                onChange={setContact}
                maxLength={60}
                placeholder="Ex.: @suaacademia · (11) 99999-9999"
              />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-black/15 bg-white px-4 text-sm font-semibold hover:border-[#C1121F]/50 focus-within:ring-2 focus-within:ring-[#C1121F]/40">
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              {logo ? "Trocar a logo" : "Adicionar a logo"}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => onLogo(event.target.files?.[0])}
              />
            </label>
            {logo && (
              <button
                type="button"
                onClick={() => setLogo(null)}
                className="inline-flex items-center gap-1 text-sm text-[#111111]/60 hover:text-[#C1121F]"
              >
                <X className="h-4 w-4" aria-hidden="true" /> Tirar a logo
              </button>
            )}
            <span className="text-xs text-[#111111]/50">
              A logo fica só no seu navegador: não é enviada para lugar nenhum.
            </span>
          </div>
        </Panel>

        <Panel title={editingId ? "2. Editar aula" : "2. Aulas da semana"}>
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium">Dias</p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Dias da aula">
                {WEEK_DAYS.map((day, index) => (
                  <button
                    key={day.short}
                    type="button"
                    onClick={() => toggleDay(index)}
                    aria-pressed={draft.days.includes(index)}
                    className={`min-h-10 min-w-12 rounded-full border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C1121F]/40 ${
                      draft.days.includes(index)
                        ? "border-[#C1121F] bg-[#C1121F] text-white"
                        : "border-black/15 bg-white hover:border-[#C1121F]/50"
                    }`}
                  >
                    {day.short}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <TextField
                id="sched-start"
                label="Início"
                type="time"
                value={draft.start}
                onChange={(start) => setDraft((d) => ({ ...d, start }))}
              />
              <TextField
                id="sched-end"
                label="Término (opcional)"
                type="time"
                value={draft.end}
                onChange={(end) => setDraft((d) => ({ ...d, end }))}
              />
              <TextField
                id="sched-title"
                label="Aula"
                value={draft.title}
                onChange={(title) => setDraft((d) => ({ ...d, title }))}
                maxLength={SCHEDULE_LIMITS.titleMax}
                placeholder="Ex.: Jiu-jitsu adulto"
                list="sched-title-suggestions"
              />
              <TextField
                id="sched-teacher"
                label="Professor (opcional)"
                value={draft.teacher}
                onChange={(teacher) => setDraft((d) => ({ ...d, teacher }))}
                maxLength={SCHEDULE_LIMITS.teacherMax}
                placeholder="Ex.: Prof. Ana"
              />
              <datalist id="sched-title-suggestions">
                {TITLE_SUGGESTIONS.map((title) => (
                  <option key={title} value={title} />
                ))}
              </datalist>
            </div>
            {error && <p className="text-sm font-medium text-[#C1121F]">{error}</p>}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={submitClass}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#C1121F] px-5 font-bold text-white hover:bg-[#a30f1a] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#C1121F]/30"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {editingId ? "Salvar alteração" : "Adicionar aula"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="min-h-11 rounded-full border border-black/15 px-5 text-sm font-semibold hover:border-[#C1121F]/50"
                >
                  Cancelar
                </button>
              )}
            </div>
          </div>

          <div className="mt-6 border-t border-black/10 pt-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">
                {classes.length} aula{classes.length === 1 ? "" : "s"} na grade
              </p>
              {classes.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("Apagar todas as aulas da grade?")) {
                      setClasses([]);
                      cancelEdit();
                    }
                  }}
                  className="text-sm text-[#111111]/60 hover:text-[#C1121F]"
                >
                  Apagar todas
                </button>
              )}
            </div>
            {classes.length === 0 ? (
              <p className="mt-3 text-sm text-[#111111]/55">
                Nenhuma aula ainda. Escolha os dias, o horário e o nome e toque em Adicionar aula.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-black/5 rounded-2xl border border-black/10 bg-white">
                {[...classes]
                  .sort(
                    (a, b) => (a.days[0] ?? 0) - (b.days[0] ?? 0) || a.start.localeCompare(b.start),
                  )
                  .map((item) => (
                    <li
                      key={item.id}
                      className={`flex items-center gap-3 px-4 py-3 ${editingId === item.id ? "bg-[#C1121F]/5" : ""}`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          {item.title}
                          {item.teacher && (
                            <span className="font-normal text-[#111111]/55"> · {item.teacher}</span>
                          )}
                        </p>
                        <p className="text-xs text-[#111111]/55">
                          {item.days.map((day) => WEEK_DAYS[day].short).join(" · ")} ·{" "}
                          {formatRange(item.start, item.end)}
                        </p>
                      </div>
                      <IconButton label={`Editar ${item.title}`} onClick={() => editClass(item)}>
                        <Pencil className="h-4 w-4" />
                      </IconButton>
                      <IconButton
                        label={`Apagar ${item.title}`}
                        onClick={() => {
                          setClasses((current) => current.filter((other) => other.id !== item.id));
                          if (editingId === item.id) cancelEdit();
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </IconButton>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        </Panel>

        <Panel title="3. Visual">
          <div className="space-y-5">
            <div>
              <p className="text-sm font-medium">Formato</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {IMAGE_FORMATS.map((item) => (
                  <Chip
                    key={item.id}
                    active={formatId === item.id}
                    onClick={() => setFormatId(item.id)}
                  >
                    {item.label}
                  </Chip>
                ))}
              </div>
            </div>
            <div>
              <p className="text-sm font-medium">Fundo</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Chip active={dark} onClick={() => setDark(true)}>
                  Escuro
                </Chip>
                <Chip active={!dark} onClick={() => setDark(false)}>
                  Claro
                </Chip>
              </div>
            </div>
            <div>
              <p className="text-sm font-medium">Cor de destaque</p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Cor de destaque">
                {ACCENTS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setAccent(item.value)}
                    aria-pressed={accent === item.value}
                    aria-label={item.label}
                    title={item.label}
                    className={`h-10 w-10 rounded-full border-4 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]/40 ${
                      accent === item.value
                        ? "scale-110 border-white ring-2 ring-[#111111]/70"
                        : "border-white shadow"
                    }`}
                    style={{ backgroundColor: item.value }}
                  />
                ))}
              </div>
            </div>
          </div>
        </Panel>
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start" aria-label="Prévia da arte">
        <div className="rounded-3xl border border-black/10 bg-[#FAFAFA] p-4">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={`Prévia da grade de horários de ${academy} no formato ${format.label}`}
            className="mx-auto block h-auto w-full max-w-[360px] rounded-xl shadow-lg"
          />
          {fit.tooSmall && (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              Muitas aulas para este formato: o texto ficou pequeno. Use o Story ou divida a grade
              em duas artes.
            </p>
          )}
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={download}
              disabled={classes.length === 0}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#C1121F] px-6 font-bold text-white hover:bg-[#a30f1a] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#C1121F]/30 disabled:opacity-40"
            >
              <Download className="h-5 w-5" aria-hidden="true" /> Baixar imagem (PNG)
            </button>
            {canShare && (
              <button
                type="button"
                onClick={share}
                disabled={classes.length === 0}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-black/15 bg-white px-6 font-bold hover:border-[#C1121F]/50 disabled:opacity-40"
              >
                <Share2 className="h-5 w-5" aria-hidden="true" /> Compartilhar
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Peças do formulário

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-black/10 bg-[#FAFAFA] p-5 md:p-7">
      <h2 className="text-lg font-bold tracking-tight md:text-xl">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function TextField({
  id,
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  type = "text",
  list,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  type?: "text" | "time";
  list?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        list={list}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full min-w-0 rounded-xl border border-black/15 bg-white px-3 text-base outline-none focus:ring-2 focus:ring-[#C1121F]/40"
      />
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-10 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C1121F]/40 ${
        active
          ? "border-[#C1121F] bg-[#C1121F] text-white"
          : "border-black/15 bg-white hover:border-[#C1121F]/50"
      }`}
    >
      {children}
    </button>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#111111]/60 hover:bg-[#C1121F]/10 hover:text-[#C1121F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C1121F]/40"
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}
