import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { getActiveAppNews } from "@/lib/student-app/config.functions";
import { Newspaper, Megaphone, CalendarDays, Sparkles, Gift, ExternalLink } from "lucide-react";
import { Card, EmptyState, ListSkeleton, PageHeader } from "@/components/student/ui";

export const Route = createFileRoute("/app/_student/news")({
  head: () => ({ meta: [{ title: "Notícias — Portal do Aluno" }] }),
  component: NewsFeedPage,
});

const KIND_META: Record<string, { label: string; icon: React.ComponentType<{ className?: string }>; tone: string }> = {
  news: { label: "Notícia", icon: Newspaper, tone: "bg-blue-50 text-blue-700 ring-blue-200" },
  announcement: { label: "Comunicado", icon: Megaphone, tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  event: { label: "Evento", icon: CalendarDays, tone: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  promo: { label: "Promoção", icon: Gift, tone: "bg-fuchsia-50 text-fuchsia-800 ring-fuchsia-200" },
  banner: { label: "Destaque", icon: Sparkles, tone: "bg-red-50 text-red-700 ring-red-200" },
};

const FILTERS: { key: string; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "news", label: "Notícias" },
  { key: "announcement", label: "Comunicados" },
  { key: "event", label: "Eventos" },
  { key: "promo", label: "Promoções" },
];

function fmtDate(iso?: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

function NewsFeedPage() {
  const fn = useServerFn(getActiveAppNews);
  const { data, isLoading } = useQuery({ queryKey: ["student", "app-news", "feed"], queryFn: () => fn({}) });
  const [filter, setFilter] = useState<string>("all");

  const items = (data ?? []).filter((n) => filter === "all" || n.kind === filter);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <PageHeader title="Notícias" icon={Newspaper} subtitle="Novidades, eventos e comunicados da academia." />

      <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
        <div className="flex gap-2 whitespace-nowrap">
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={`h-9 rounded-full px-4 text-[12.5px] font-semibold transition ${active ? "text-white" : "bg-white text-neutral-600 ring-1 ring-black/[0.06]"}`}
                style={active ? { background: "#0a0a0a" } : undefined}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <ListSkeleton rows={3} height={120} />
      ) : items.length === 0 ? (
        <EmptyState icon={Newspaper} title="Nenhuma novidade por aqui" description="Quando sua academia publicar algo, aparece aqui." />
      ) : (
        <div className="space-y-3">
          {items.map((n) => {
            const meta = KIND_META[n.kind] ?? KIND_META.news;
            const Icon = meta.icon;
            return (
              <Card as="article" key={n.id} className="overflow-hidden">
                {n.image_url && <img src={n.image_url} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />}
                <div className="p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1 ${meta.tone}`}>
                      <Icon className="h-3 w-3" /> {meta.label}
                    </span>
                    {n.created_at && <span className="text-[11px] text-neutral-400">{fmtDate(n.created_at)}</span>}
                  </div>
                  <h2 className="mt-2 text-[15.5px] font-bold leading-snug" style={{ color: "var(--sa-title, #0a0a0a)" }}>
                    {n.title}
                  </h2>
                  {n.body && <p className="mt-1.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-neutral-600">{n.body}</p>}
                  {n.cta_link && (
                    <a
                      href={n.cta_link}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3.5 inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-[13px] font-bold text-white"
                      style={{ background: "var(--sa-button, var(--sa-primary, #dc2626))" }}
                    >
                      {n.cta_label ?? "Saiba mais"} <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
