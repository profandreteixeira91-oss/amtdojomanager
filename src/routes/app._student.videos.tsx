import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { ExternalLink, Film, Play, Search, User, X } from "lucide-react";
import { getMyVideos } from "@/lib/student/student.functions";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Card, EmptyState, ListSkeleton, PageHeader } from "@/components/student/ui";

export const Route = createFileRoute("/app/_student/videos")({
  head: () => ({ meta: [{ title: "Vídeos — Portal do Aluno" }] }),
  component: VideosPage,
});

type Video = Awaited<ReturnType<typeof getMyVideos>>[number];

function fmtDuration(sec: number | null | undefined) {
  if (!sec) return null;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

/** Endereço de player embutido (YouTube/Vimeo/Bunny) ou arquivo de vídeo direto. */
function playable(v: Video): { kind: "iframe" | "video" | "link"; src: string } | null {
  const url = (v.video_url ?? "").trim();
  if (!url) return null;
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/i);
  if (yt) return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&playsinline=1` };
  const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vm) return { kind: "iframe", src: `https://player.vimeo.com/video/${vm[1]}` };
  if (/mediadelivery\.net\/(embed|play)\//i.test(url)) return { kind: "iframe", src: url.replace("/play/", "/embed/") };
  if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(url) || ["upload", "s3", "r2"].includes(v.video_source)) return { kind: "video", src: url };
  return { kind: "link", src: url };
}

function VideosPage() {
  const fn = useServerFn(getMyVideos);
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [playing, setPlaying] = useState<Video | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setQ(input.trim()), 300);
    return () => clearTimeout(t);
  }, [input]);
  const { data, isLoading } = useQuery({
    queryKey: ["student", "videos", q],
    queryFn: () => fn({ data: { q: q || undefined } }),
    staleTime: 60_000,
  });

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <PageHeader title="Vídeos" icon={Film} subtitle="Aulas e conteúdos liberados pela sua academia." />

      <label className="flex h-12 items-center gap-2 rounded-2xl bg-white px-4 shadow-sm ring-1 ring-black/[0.06] focus-within:ring-2" style={{ ["--tw-ring-color" as string]: "color-mix(in oklab, var(--sa-primary, #dc2626) 40%, transparent)" }}>
        <Search className="h-4 w-4 shrink-0 text-neutral-400" />
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Buscar vídeo"
          enterKeyHint="search"
          className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-neutral-400"
        />
        {input && (
          <button type="button" onClick={() => setInput("")} aria-label="Limpar busca" className="grid h-8 w-8 place-items-center rounded-full text-neutral-400">
            <X className="h-4 w-4" />
          </button>
        )}
      </label>

      {isLoading ? (
        <ListSkeleton rows={2} height={240} />
      ) : (data?.length ?? 0) === 0 ? (
        <EmptyState icon={Film} title={q ? "Nenhum vídeo encontrado" : "Nenhum vídeo disponível"} description={q ? "Tente outra palavra." : "Quando a academia publicar vídeos para você, eles aparecem aqui."} />
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {(data ?? []).map((v) => (
            <li key={v.id}>
              <button type="button" onClick={() => setPlaying(v)} className="block w-full text-left transition active:scale-[0.99]">
                <Card className="overflow-hidden">
                  <div className="relative aspect-video bg-neutral-900">
                    {v.thumbnail_url ? (
                      <img src={v.thumbnail_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <div className="grid h-full place-items-center text-neutral-600">
                        <Film className="h-10 w-10" />
                      </div>
                    )}
                    <div className="absolute inset-0 grid place-items-center bg-gradient-to-t from-black/45 via-black/5 to-transparent">
                      <span className="grid h-14 w-14 place-items-center rounded-full bg-white/95 shadow-xl">
                        <Play className="ml-0.5 h-6 w-6 text-neutral-900" fill="currentColor" />
                      </span>
                    </div>
                    {fmtDuration(v.duration_seconds) && (
                      <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                        {fmtDuration(v.duration_seconds)}
                      </span>
                    )}
                  </div>
                  <div className="p-3.5">
                    <div className="line-clamp-2 text-[14.5px] font-bold leading-snug text-neutral-900">{v.title}</div>
                    {v.teacher_name && (
                      <div className="mt-1 flex items-center gap-1 text-[12px] text-neutral-500">
                        <User className="h-3 w-3" /> {v.teacher_name}
                      </div>
                    )}
                  </div>
                </Card>
              </button>
            </li>
          ))}
        </ul>
      )}

      <VideoPlayer video={playing} onClose={() => setPlaying(null)} />
    </div>
  );
}

function VideoPlayer({ video, onClose }: { video: Video | null; onClose: () => void }) {
  const p = video ? playable(video) : null;
  return (
    <Dialog open={!!video} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-3xl gap-0 overflow-hidden rounded-[22px] border-0 bg-white p-0 [&>button]:hidden">
        <div className="relative aspect-video w-full bg-black">
          {p?.kind === "iframe" && (
            <iframe
              src={p.src}
              title={video?.title ?? "Vídeo"}
              className="absolute inset-0 h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
            />
          )}
          {p?.kind === "video" && (
            <video src={p.src} controls playsInline autoPlay poster={video?.thumbnail_url ?? undefined} className="absolute inset-0 h-full w-full" />
          )}
          {(!p || p.kind === "link") && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center text-white/80">
              <div>
                <Film className="mx-auto h-10 w-10 text-white/40" />
                <p className="mt-3 text-sm">{p ? "Este vídeo abre no site de origem." : "Vídeo sem endereço cadastrado. Fale com a academia."}</p>
                {p && (
                  <a href={p.src} target="_blank" rel="noreferrer" className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-neutral-900">
                    <ExternalLink className="h-4 w-4" /> Abrir vídeo
                  </a>
                )}
              </div>
            </div>
          )}
          <button type="button" onClick={onClose} aria-label="Fechar" className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[35vh] overflow-y-auto p-4">
          <DialogTitle className="text-[16px] font-bold leading-snug text-neutral-900">{video?.title}</DialogTitle>
          {video?.teacher_name && <p className="mt-0.5 text-[12.5px] text-neutral-500">{video.teacher_name}</p>}
          {video?.description && <p className="mt-2 whitespace-pre-line text-[13.5px] leading-relaxed text-neutral-700">{video.description}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
