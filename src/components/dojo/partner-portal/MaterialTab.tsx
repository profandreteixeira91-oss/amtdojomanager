import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, Download, ExternalLink, FileText, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { listPartnerMaterials } from "@/lib/dojo/partner-portal.functions";
import { materialTexts, partnerLinkFor } from "@/lib/dojo/partner-portal/shared";
import { REFERRAL_TRIAL_DAYS } from "@/lib/dojo/referral";
import { PROMO_SIZES, downloadCanvas, drawPromo, type PromoFormat } from "./promo-images";

export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  async function copy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(id);
    setTimeout(() => setCopied((c) => (c === id ? null : c)), 1800);
  }
  return { copied, copy };
}

function bytes(n: number | null): string {
  if (!n) return "";
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function MaterialTab({ code, name }: { code: string; name: string }) {
  const { copied, copy } = useCopy();
  const firstName = name.trim().split(/\s+/)[0] || name;
  const texts = useMemo(
    () => materialTexts({ code, firstName, trialDays: REFERRAL_TRIAL_DAYS }),
    [code, firstName],
  );
  const materialsFn = useServerFn(listPartnerMaterials);
  const materials = useQuery({
    queryKey: ["partner-materials"],
    queryFn: () => materialsFn(),
    staleTime: 30 * 60 * 1000,
    retry: 1,
  });

  return (
    <div className="space-y-10">
      <section>
        <h2 className="text-lg font-black tracking-tight">Imagens com o seu QR</h2>
        <p className="mt-1 text-sm text-[#111111]/60">
          Geradas na hora, com o seu link. Quem aponta a câmera cai no cadastro já ligado a você.
        </p>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <PromoCard format="story" code={code} />
          <PromoCard format="post" code={code} />
        </div>
      </section>

      <section>
        <h2 className="text-lg font-black tracking-tight">Textos prontos</h2>
        <p className="mt-1 text-sm text-[#111111]/60">
          Copie, ajuste do seu jeito e mande. O link de cada texto já leva o seu código.
        </p>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          {texts.map((t) => (
            <article
              key={t.id}
              className="flex flex-col rounded-2xl border border-black/5 bg-white p-5"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#C1121F]">
                    {t.channel}
                  </span>
                  <h3 className="font-bold">{t.title}</h3>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0 border-black/10 bg-white text-[#111111] hover:bg-black/5 hover:text-[#111111]"
                  onClick={() => void copy(t.id, t.text)}
                >
                  {copied === t.id ? (
                    <Check className="mr-1.5 h-4 w-4 text-green-600" />
                  ) : (
                    <Copy className="mr-1.5 h-4 w-4" />
                  )}
                  {copied === t.id ? "Copiado" : "Copiar"}
                </Button>
              </div>
              <pre className="mt-3 max-h-64 flex-1 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-[#f6f6f7] p-4 font-sans text-sm leading-relaxed text-[#111111]/80">
                {t.text}
              </pre>
            </article>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-black tracking-tight">Material da equipe AMT</h2>
        <p className="mt-1 text-sm text-[#111111]/60">
          Vídeos, apresentações e artes que a equipe AMT prepara para os parceiros.
        </p>
        <div className="mt-5">
          {materials.isLoading ? (
            <p className="flex items-center gap-2 text-sm text-[#111111]/60">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
            </p>
          ) : materials.isError ? (
            <p className="text-sm text-[#C1121F]">Não foi possível carregar o material agora.</p>
          ) : !materials.data?.length ? (
            <p className="rounded-2xl border border-dashed border-black/10 bg-white p-6 text-center text-sm text-[#111111]/55">
              Ainda não há material extra. Quando a equipe publicar, ele aparece aqui.
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {materials.data.map((m) => (
                <article key={m.id} className="rounded-2xl border border-black/5 bg-white p-5">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C1121F]/10 text-[#C1121F]">
                      <FileText className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold">{m.title}</h3>
                      {m.description ? (
                        <p className="mt-0.5 text-sm text-[#111111]/60">{m.description}</p>
                      ) : null}
                      {m.kind === "texto" && m.body ? (
                        <>
                          <pre className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-[#f6f6f7] p-3 font-sans text-sm text-[#111111]/80">
                            {m.body.replaceAll("{link}", partnerLinkFor(code, "material"))}
                          </pre>
                          <Button
                            size="sm"
                            variant="outline"
                            className="mt-3 border-black/10 bg-white text-[#111111] hover:bg-black/5 hover:text-[#111111]"
                            onClick={() =>
                              void copy(
                                m.id,
                                m.body!.replaceAll("{link}", partnerLinkFor(code, "material")),
                              )
                            }
                          >
                            <Copy className="mr-1.5 h-4 w-4" />
                            {copied === m.id ? "Copiado" : "Copiar"}
                          </Button>
                        </>
                      ) : m.url ? (
                        <Button
                          asChild
                          size="sm"
                          className="mt-3 bg-[#111111] text-white hover:bg-black"
                        >
                          <a href={m.url} target="_blank" rel="noopener noreferrer">
                            {m.kind === "arquivo" ? (
                              <Download className="mr-1.5 h-4 w-4" />
                            ) : (
                              <ExternalLink className="mr-1.5 h-4 w-4" />
                            )}
                            {m.kind === "arquivo"
                              ? `Baixar${m.size_bytes ? ` (${bytes(m.size_bytes)})` : ""}`
                              : "Abrir"}
                          </a>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function PromoCard({ format, code }: { format: PromoFormat; code: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState(false);
  const link = partnerLinkFor(code, format === "story" ? "story" : "post");

  useEffect(() => {
    let alive = true;
    drawPromo(format, { code, link, trialDays: REFERRAL_TRIAL_DAYS })
      .then((c) => {
        if (!alive) return;
        setCanvas(c);
        setSrc(c.toDataURL("image/jpeg", 0.8));
      })
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [format, code, link]);

  const size = PROMO_SIZES[format];
  return (
    <div className="rounded-2xl border border-black/5 bg-white p-4">
      <div
        className="mx-auto overflow-hidden rounded-xl bg-[#0e0e10]"
        style={{ aspectRatio: `${size.w} / ${size.h}`, maxHeight: 420 }}
      >
        {src ? (
          <img
            src={src}
            alt={`Arte de divulgação, ${size.label}`}
            className="h-full w-full object-contain"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-white/60">
            {error ? "Não foi possível gerar." : <Loader2 className="h-5 w-5 animate-spin" />}
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-sm font-semibold">{size.label}</span>
        <Button
          size="sm"
          disabled={!canvas}
          className="bg-[#C1121F] text-white hover:bg-[#a50f1a]"
          onClick={() =>
            canvas && void downloadCanvas(canvas, `amt-dojo-manager-${format}-${code}.png`)
          }
        >
          <Download className="mr-1.5 h-4 w-4" /> Baixar
        </Button>
      </div>
    </div>
  );
}
