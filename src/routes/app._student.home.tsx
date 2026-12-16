import { BeltAuto } from "@/components/dojo/BeltSpecVisual";
import { brDate } from "@/lib/format";
import { useMemo } from "react";
import { degreeSuffix, formatBeltName } from "@/lib/dojo/degree-label";
import { modalityLabel } from "@/lib/dojo/modalities";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyCheckinOptions, getMyHome } from "@/lib/student/student.functions";
import { getStudentAppConfig, getActiveAppNews } from "@/lib/student-app/config.functions";
import { listMyAnnouncements } from "@/lib/student/announcements.functions";
import { getMyClassRanking } from "@/lib/student/ranking.functions";
import { DEFAULT_CONFIG, type HomeBlock, type FeatureKey } from "@/lib/student-app/schema";
import { Activity, AlertTriangle, CalendarOff, ChevronRight, Megaphone, Pin, Star, Trophy, Wallet } from "lucide-react";
import { getMyRecessNotice } from "@/lib/dojo/recess.functions";
import { studentAppIcon } from "@/lib/student-app/icons";
import { NextClassCard, useNow } from "@/components/student/NextClassCard";
import { useMyAgenda } from "@/components/student/MyClassesScreen";
import { nextClass } from "@/lib/student/next-class";
import { Card, SectionTitle, brand, brandTint, brl } from "@/components/student/ui";

export const Route = createFileRoute("/app/_student/home")({
  head: () => ({
    meta: [
      { title: "Início — Portal do Aluno" },
      {
        name: "description",
        content:
          "Portal do aluno da sua academia: check-in, agenda de aulas, graduações, vídeos, avisos e financeiro em um só lugar.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: HomePage,
});

const SHORTCUT_META: Record<string, { label: string; icon: string; to: string; feature?: FeatureKey }> = {
  checkin: { label: "Check-in", icon: "QrCode", to: "/app/checkin", feature: "checkin" },
  agenda: { label: "Próximas aulas", icon: "CalendarDays", to: "/app/agenda", feature: "agenda" },
  schedule: { label: "Minhas turmas", icon: "CalendarRange", to: "/app/schedule" },
  videos: { label: "Vídeos", icon: "Film", to: "/app/videos", feature: "videos" },
  graduations: { label: "Graduações", icon: "Award", to: "/app/graduations", feature: "graduations" },
  certificates: { label: "Certificados", icon: "FileBadge", to: "/app/certificates", feature: "certificates" },
  finance: { label: "Financeiro", icon: "Wallet", to: "/app/finance", feature: "finance" },
  competitions: { label: "Competições", icon: "Trophy", to: "/app/competitions", feature: "competitions" },
  profile: { label: "Meu perfil", icon: "User", to: "/app/profile", feature: "profile" },
  documents: { label: "Contratos", icon: "FileText", to: "/app/documents", feature: "documents" },
  ranking: { label: "Ranking", icon: "Trophy", to: "/app/ranking", feature: "ranking" },
  card: { label: "Carteirinha", icon: "IdCard", to: "/app/card" },
  notifications: { label: "Notificações", icon: "Bell", to: "/app/notifications" },
};

function fmtCheckin(iso?: string | null) {
  if (!iso) return "Nenhum ainda";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function HomePage() {
  const homeFn = useServerFn(getMyHome);
  const configFn = useServerFn(getStudentAppConfig);
  const newsFn = useServerFn(getActiveAppNews);
  const annFn = useServerFn(listMyAnnouncements);
  const checkinOptsFn = useServerFn(getMyCheckinOptions);
  const { data: checkinOpts } = useQuery({ queryKey: ["student", "checkin-options"], queryFn: () => checkinOptsFn() });
  const { data: homeData, isLoading } = useQuery({ queryKey: ["student", "home"], queryFn: () => homeFn({}) });
  const { data: cfgData } = useQuery({ queryKey: ["student", "app-config"], queryFn: () => configFn({}), staleTime: 30_000 });
  const { data: news } = useQuery({ queryKey: ["student", "app-news"], queryFn: () => newsFn({}) });
  const { data: annData } = useQuery({
    queryKey: ["student", "announcements", "home"],
    queryFn: () => annFn({ data: { filter: "all" as any } }),
    staleTime: 30_000,
  });
  const agenda = useMyAgenda();
  const now = useNow();
  const next = useMemo(() => nextClass(agenda.data, now), [agenda.data, now]);

  const config = cfgData?.config ?? DEFAULT_CONFIG;
  const student = homeData?.student;
  const belt = homeData?.belt;
  // Uma faixa por modalidade (quem treina jiu-jitsu e muay thai vê as duas).
  const belts: HomeBelt[] = (homeData as any)?.belts?.length
    ? (homeData as any).belts
    : belt
      ? [{ modality: (belt as any).modality ?? "", belt, degree: Number(student?.current_degree ?? 0) }]
      : [];
  const openInvoices = homeData?.openInvoices ?? [];
  const announcements = config.features.announcements !== false ? annData?.items ?? [] : [];

  const blocks = config.home_blocks.filter((b) => b.visible !== false);
  // "Próxima aula" logo depois das boas-vindas, mesmo em configurações salvas antes de o bloco existir.
  const hasNextBlock = config.home_blocks.some((b) => b.type === "next_class");
  const hasWelcome = blocks.some((b) => b.type === "welcome");
  // Botão de check-in só quando a academia liberou alguma forma no app ou no kiosk.
  const checkinEnabled =
    config.features.checkin !== false &&
    !!checkinOpts &&
    (checkinOpts.allowGps || checkinOpts.allowFixedQr || !!checkinOpts.pin || !!checkinOpts.qrToken);
  const nextCard = (
    <NextClassCard next={next} loading={agenda.isLoading} checkinEnabled={checkinEnabled} />
  );

  return (
    <div className="mx-auto grid w-full min-w-0 max-w-2xl grid-cols-1 gap-5">
      <RecessNotice />
      {!hasWelcome && !hasNextBlock && nextCard}
      {blocks.map((block) => (
        <div key={block.id} className="contents">
          {block.type === "next_class" ? (
            nextCard
          ) : (
            <BlockRenderer
              block={block}
              config={config}
              student={student}
              belts={belts}
              openInvoices={openInvoices}
              lastCheckin={homeData?.lastCheckin}
              news={news ?? []}
              isLoading={isLoading}
            />
          )}
          {block.type === "welcome" && !hasNextBlock && nextCard}
          {block.type === "welcome" && <AnnouncementsWidget items={announcements} />}
        </div>
      ))}
      {!hasWelcome && <AnnouncementsWidget items={announcements} />}
      {config.features.ranking !== false && <RankingWidget />}
      <PerformanceLink />
    </div>
  );
}

/** Recesso da academia em andamento ou nos próximos 15 dias (Minha conta › Recesso do dono, regras em recess.ts). */
function RecessNotice() {
  const recessFn = useServerFn(getMyRecessNotice);
  const { data } = useQuery({ queryKey: ["student", "recess"], queryFn: () => recessFn(), staleTime: 10 * 60_000 });
  if (!data) return null;
  return (
    <Card className="flex items-start gap-3 p-4">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white" style={{ background: brand }}>
        <CalendarOff className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <div className="text-[15px] font-bold text-neutral-900">
          {data.active ? `${data.title}: estamos de recesso` : `${data.title}: ${data.range}`}
        </div>
        <div className="mt-0.5 text-[13px] text-neutral-500">{data.summary}</div>
      </div>
    </Card>
  );
}

function PerformanceLink() {
  return (
    <Link to="/app/performance" className="block">
      <Card className="flex items-center gap-3 p-4 transition active:scale-[0.99]">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white" style={{ background: brand }}>
          <Activity className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-bold text-neutral-900">Meu desempenho</div>
          <div className="truncate text-[12.5px] text-neutral-500">Frequência, evolução técnica, graduações e insights</div>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-neutral-300" />
      </Card>
    </Link>
  );
}

function RankingWidget() {
  const fn = useServerFn(getMyClassRanking);
  const { data } = useQuery({
    queryKey: ["student", "home", "ranking"],
    queryFn: () => fn({ data: { period: "month" } }),
    staleTime: 5 * 60_000,
  });
  if (!data || (data.classes ?? []).length === 0) return null;
  const rows = data.classId ? data.rows : data.overall.rows;
  const myRow = rows.find((r) => r.isMe);
  const top = rows.slice(0, 3);
  if (top.length === 0) return null;

  return (
    <section>
      <SectionTitle action={<Link to="/app/ranking" className="text-[12px] font-semibold" style={{ color: brand }}>Ver ranking</Link>}>
        <Trophy className="h-3.5 w-3.5" /> Ranking do mês
      </SectionTitle>
      <Link to="/app/ranking" className="block">
        <Card className="flex items-center gap-3 p-3 transition active:scale-[0.99]">
          <div className="flex w-[68px] shrink-0 flex-col items-center rounded-2xl py-2" style={{ background: brandTint(10) }}>
            <span className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">Você</span>
            <span className="text-[22px] font-black leading-none" style={{ color: brand }}>{myRow ? `${myRow.rank}º` : "—"}</span>
            <span className="mt-0.5 text-[10px] text-neutral-500">{myRow?.count ?? 0} treinos</span>
          </div>
          <ul className="grid min-w-0 flex-1 grid-cols-3 gap-1.5">
            {top.map((r) => (
              <li
                key={r.id}
                className="min-w-0 rounded-xl bg-neutral-50 px-1.5 py-2 text-center"
                style={r.isMe ? { boxShadow: `inset 0 0 0 1px ${brandTint(45)}` } : undefined}
              >
                <div className="text-base leading-none">{r.rank === 1 ? "🥇" : r.rank === 2 ? "🥈" : "🥉"}</div>
                <div className="mt-1 truncate text-[11.5px] font-semibold text-neutral-800">{r.name}</div>
                <div className="text-[10px] text-neutral-500">{r.count}</div>
              </li>
            ))}
          </ul>
        </Card>
      </Link>
    </section>
  );
}

function AnnouncementsWidget({ items }: { items: any[] }) {
  if (items.length === 0) return null;
  const sorted = [...items].sort((a, b) => {
    const score = (x: any) => (x.pinned ? 4 : 0) + (x.featured ? 2 : 0) + (!x.is_read ? 1 : 0) + (x.priority === "urgent" ? 3 : 0);
    return score(b) - score(a);
  });
  const top = sorted.slice(0, 3);
  const unread = items.filter((i) => !i.is_read).length;
  return (
    <section>
      <SectionTitle
        action={
          <Link to="/app/announcements" search={{ open: "", filter: "all" } as any} className="text-[12px] font-semibold" style={{ color: brand }}>
            Ver todos
          </Link>
        }
      >
        <Megaphone className="h-3.5 w-3.5" /> Avisos
        {unread > 0 && <span className="rounded-full px-1.5 text-[10px] font-bold text-white" style={{ background: brand }}>{unread}</span>}
      </SectionTitle>
      <Card className="divide-y divide-neutral-100 overflow-hidden">
        {top.map((a) => (
          <Link key={a.id} to="/app/announcements" search={{ open: a.id } as any} className="flex items-start gap-3 p-3.5 transition active:bg-neutral-50">
            {a.cover_image ? (
              <img src={a.cover_image} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
            ) : (
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl" style={{ background: a.color ? `${a.color}1f` : brandTint(10), color: a.color ?? brand }}>
                <Megaphone className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {!a.is_read && <span className="h-2 w-2 rounded-full" style={{ background: brand }} />}
                {a.pinned && <Pin className="h-3 w-3 text-neutral-400" />}
                {a.featured && <Star className="h-3 w-3 text-amber-500" />}
                {a.priority === "urgent" && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-red-50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-red-700">
                    <AlertTriangle className="h-2.5 w-2.5" /> Urgente
                  </span>
                )}
              </div>
              <p className={`mt-0.5 line-clamp-2 text-[14px] leading-snug ${a.is_read ? "font-medium text-neutral-600" : "font-bold text-neutral-900"}`}>{a.title}</p>
              {a.summary && <p className="mt-0.5 line-clamp-1 text-[12px] text-neutral-500">{a.summary}</p>}
            </div>
          </Link>
        ))}
      </Card>
    </section>
  );
}

type HomeBelt = { modality: string; belt: any; degree: number };

/** "Faixa Azul · 2 graus" (com a modalidade antes quando o aluno tem mais de uma). */
function beltText(e: HomeBelt, withModality: boolean) {
  const mod = e.belt?.modality ?? e.modality;
  return `${withModality ? `${modalityLabel(e.modality)}: ` : ""}${formatBeltName(e.belt?.name, mod)}${degreeSuffix(e.degree, mod, " · ", e.belt?.name)}`;
}

function BlockRenderer({
  block,
  config,
  student,
  belts,
  openInvoices,
  lastCheckin,
  news,
  isLoading,
}: {
  block: HomeBlock;
  config: typeof DEFAULT_CONFIG;
  student: any;
  belts: HomeBelt[];
  openInvoices: any[];
  lastCheckin: any;
  news: any[];
  isLoading: boolean;
}) {
  switch (block.type) {
    case "welcome": {
      const firstName = String(student?.full_name ?? "").trim().split(/\s+/)[0];
      const hour = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date()));
      const greet = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
      return (
        <Card as="section" className="p-4">
          <div className="flex items-center gap-3.5">
            {student?.photo_url ? (
              <img src={student.photo_url} alt="" className="h-16 w-16 shrink-0 rounded-[20px] object-cover shadow-sm" />
            ) : (
              <div className="grid h-16 w-16 shrink-0 place-items-center rounded-[20px] text-xl font-black" style={{ background: brandTint(12), color: brand }}>
                {firstName?.[0] ?? "?"}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-medium text-neutral-500">{greet},</div>
              <div className="truncate text-[20px] font-extrabold leading-tight tracking-tight" style={{ color: "var(--sa-title)" }}>
                {firstName || (isLoading ? "…" : "Aluno")}
              </div>
              {belts.map((e) => (
                <div key={e.modality} className="mt-0.5 truncate text-[12.5px] font-semibold text-neutral-700">
                  {beltText(e, belts.length > 1)}
                </div>
              ))}
            </div>
          </div>
          {belts.length > 0 && (
            <Link to="/app/graduations" className="mt-3 block space-y-2 rounded-2xl bg-neutral-50 px-3 py-2.5">
              {belts.map((e) => (
                <div key={e.modality}>
                  {belts.length > 1 && (
                    <div className="mb-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-neutral-400">{modalityLabel(e.modality)}</div>
                  )}
                  <BeltAuto belt={e.belt} degree={e.degree} className="w-full" />
                </div>
              ))}
            </Link>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Stat label="Último check-in" value={fmtCheckin(lastCheckin?.checked_in_at)} />
            {config.features.finance !== false ? (
              <Link to="/app/finance" className="block">
                <Stat
                  label="Financeiro"
                  value={openInvoices.length ? `${openInvoices.length} em aberto` : "Em dia"}
                  tone={openInvoices.length ? "warn" : "ok"}
                />
              </Link>
            ) : (
              <Stat label="Situação" value="Ativo" tone="ok" />
            )}
          </div>
        </Card>
      );
    }

    case "banner": {
      const banners = news.filter((n) => n.kind === "banner");
      if (banners.length === 0) return null;
      const b = banners[0];
      return (
        <a href={b.cta_link ?? "#"} target={b.cta_link ? "_blank" : undefined} rel="noreferrer" className="block">
          <Card className="overflow-hidden">
            {b.image_url ? (
              <img src={b.image_url} alt={b.title} className="aspect-[16/7] w-full object-cover" />
            ) : (
              <div className="aspect-[16/7] w-full" style={{ background: brand }} />
            )}
            <div className="p-3.5">
              <div className="text-[14px] font-bold" style={{ color: "var(--sa-title)" }}>{b.title}</div>
              {b.body && <div className="mt-0.5 line-clamp-2 text-[12.5px] text-neutral-500">{b.body}</div>}
            </div>
          </Card>
        </a>
      );
    }

    case "open_invoices": {
      if (openInvoices.length === 0 || config.features.finance === false) return null;
      const total = openInvoices.reduce((acc, i) => acc + Number(i.amount ?? 0), 0);
      return (
        <Link to="/app/finance" className="block">
          <section className="flex items-center gap-3 rounded-[22px] bg-amber-50 p-4 ring-1 ring-amber-200/70 transition active:scale-[0.99]">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-700">
              <Wallet className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-bold text-amber-950">
                {openInvoices.length === 1 ? "1 cobrança em aberto" : `${openInvoices.length} cobranças em aberto`} · {brl(total)}
              </div>
              <div className="text-[12.5px] text-amber-800">Vencimento em {brDate(openInvoices[0].due_date)} · toque para pagar com Pix</div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-amber-700" />
          </section>
        </Link>
      );
    }

    case "shortcuts": {
      const saved = block.items ?? Object.keys(SHORTCUT_META);
      // "Minhas turmas" substitui a antiga "Grade de aulas"; atalhos criados depois da configuração salva
      // aparecem sempre que o recurso estiver ativo.
      const keys = Array.from(new Set(["schedule", ...saved, "documents", "ranking"]));
      const items = keys
        .map((k) => ({ key: k, meta: SHORTCUT_META[k] }))
        .filter((x) => x.meta && (!x.meta.feature || config.features[x.meta.feature] !== false));
      if (items.length === 0) return null;
      return (
        <section>
          <SectionTitle>{block.title ?? "Acesso rápido"}</SectionTitle>
          <div className="grid grid-cols-4 gap-2">
            {items.map(({ key, meta }) => {
              const Icon = studentAppIcon(meta.icon);
              return (
                <Link
                  key={key}
                  to={meta.to}
                  className="flex min-w-0 flex-col items-center gap-1.5 rounded-[20px] px-1 py-3 text-center shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] transition active:scale-95"
                  style={{ background: "var(--sa-card, #ffffff)" }}
                >
                  <span className="grid h-10 w-10 place-items-center rounded-2xl" style={{ background: brandTint(12), color: brand }}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-neutral-700">{meta.label}</span>
                </Link>
              );
            })}
          </div>
        </section>
      );
    }

    case "news": {
      const list = news.filter((n) => n.kind !== "banner").slice(0, 4);
      if (list.length === 0 || config.features.news === false) return null;
      return (
        <section>
          <SectionTitle action={<Link to="/app/news" className="text-[12px] font-semibold" style={{ color: brand }}>Ver todas</Link>}>
            {block.title ?? "Novidades"}
          </SectionTitle>
          <Card className="divide-y divide-neutral-100 overflow-hidden">
            {list.map((n) => (
              <div key={n.id} className="flex gap-3 p-3.5">
                {n.image_url && <img src={n.image_url} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />}
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 text-[14px] font-bold leading-snug" style={{ color: "var(--sa-title)" }}>{n.title}</div>
                  {n.body && <div className="mt-0.5 line-clamp-2 text-[12.5px] text-neutral-500">{n.body}</div>}
                  {n.cta_link && (
                    <a href={n.cta_link} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[12px] font-semibold" style={{ color: brand }}>
                      {n.cta_label ?? "Ver mais"}
                    </a>
                  )}
                </div>
              </div>
            ))}
          </Card>
        </section>
      );
    }

    case "graduation":
      if (belts.length === 0) return null;
      return (
        <Link to="/app/graduations" className="block">
          <Card as="section" className="space-y-3 p-4">
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-400">
              {belts.length > 1 ? "Suas faixas" : "Sua faixa"}
            </div>
            {belts.map((e) => (
              <div key={e.modality}>
                <div className="text-[15px] font-bold text-neutral-900">{beltText(e, belts.length > 1)}</div>
                <BeltAuto belt={e.belt} degree={e.degree} className="mt-2 w-full" />
              </div>
            ))}
          </Card>
        </Link>
      );

    default:
      return null;
  }
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "ok" | "warn" }) {
  return (
    <div className="min-w-0 rounded-2xl bg-neutral-50 px-3 py-2.5">
      <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">{label}</div>
      <div className={`mt-0.5 text-[13.5px] font-bold leading-snug ${tone === "warn" ? "text-amber-700" : tone === "ok" ? "text-emerald-700" : "text-neutral-900"}`}>
        {value}
      </div>
    </div>
  );
}
