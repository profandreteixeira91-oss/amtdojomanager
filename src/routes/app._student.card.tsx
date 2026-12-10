import { formatDegree, degreeSuffix, degreeUnit } from "@/lib/dojo/degree-label";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { qrToDataURL } from "@/lib/qrcode-lazy";
import { QrCode, Hash, Award, Calendar, IdCard, MapPin } from "lucide-react";
import { getMyCheckinOptions, getMyDigitalCard } from "@/lib/student/student.functions";
import { getStudentAppConfig } from "@/lib/student-app/config.functions";
import { DEFAULT_CONFIG } from "@/lib/student-app/schema";
import { Card, PageHeader } from "@/components/student/ui";
import { modalityLabel } from "@/lib/dojo/modalities";

export const Route = createFileRoute("/app/_student/card")({
  head: () => ({ meta: [{ title: "Carteirinha Digital — Portal do Aluno" }] }),
  component: DigitalCardPage,
});

function fmtDate(d?: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function DigitalCardPage() {
  const cardFn = useServerFn(getMyDigitalCard);
  const cfgFn = useServerFn(getStudentAppConfig);
  const optsFn = useServerFn(getMyCheckinOptions);

  const { data, isLoading } = useQuery({ queryKey: ["student", "digital-card"], queryFn: () => cardFn({}) });
  const { data: cfgData } = useQuery({ queryKey: ["student", "app-config"], queryFn: () => cfgFn({}), staleTime: 30_000 });
  // QR e PIN só aparecem se a academia usa esse check-in no kiosk (Check-in › Configurações).
  const { data: opts } = useQuery({ queryKey: ["student", "checkin-options"], queryFn: () => optsFn() });

  const config = cfgData?.config ?? DEFAULT_CONFIG;
  const dc = config.digital_card;
  const showQr = dc.show_qr && !!opts?.allowQr;
  const showPin = dc.show_pin && !!opts?.allowPin;

  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const flipRef = useRef<HTMLDivElement>(null);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    const token = data?.student?.qr_token;
    if (!token) return setQrUrl(null);
    qrToDataURL(token, {
      width: 512,
      margin: 1,
      color: { dark: "#0a0a0a", light: "#ffffff" },
    }).then(setQrUrl);
  }, [data?.student?.qr_token]);

  if (isLoading || !data) {
    return (
      <div className="mx-auto w-full max-w-md space-y-4">
        <PageHeader title="Carteirinha" icon={IdCard} />
        <div className="aspect-[1.586] w-full animate-pulse rounded-2xl bg-neutral-200/60" />
      </div>
    );
  }

  const s = data.student;
  // Uma faixa por modalidade (quem treina jiu-jitsu e muay thai mostra as duas na carteirinha).
  const cardBelts: Array<{ modality: string; belt: any; degree: number }> = (data as any).belts?.length
    ? (data as any).belts
    : [{ modality: data.belt?.modality ?? "", belt: data.belt, degree: Number(s.current_degree ?? 0) }];
  const academyName = data.academy?.trade_name || data.academy?.legal_name || "Academia";
  const logoUrl = data.academy?.logo_url ?? config.appearance.logo_url;

  const bg =
    dc.background_style === "image" && dc.background_url
      ? { backgroundImage: `url(${dc.background_url})`, backgroundSize: "cover", backgroundPosition: "center" }
      : dc.background_style === "solid"
        ? { background: dc.background_color }
        : { background: `linear-gradient(135deg, ${dc.background_color}, ${dc.accent_color})` };

  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <PageHeader title="Carteirinha" icon={IdCard} subtitle="Sua identificação digital na academia." />

      <div
        ref={flipRef}
        onClick={() => setFlipped((f) => !f)}
        className="relative mx-auto aspect-[1.586] w-full max-w-md cursor-pointer select-none overflow-hidden rounded-2xl text-white shadow-2xl"
        style={{ ...bg, color: dc.text_color, perspective: "1000px" }}
      >
        {dc.background_style === "image" && <div className="absolute inset-0 bg-black/50" />}

        {/* Frente */}
        <div
          className={`absolute inset-0 flex flex-col justify-between p-5 transition-opacity duration-300 ${flipped ? "opacity-0" : "opacity-100"}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wider opacity-80">{dc.title}</div>
              {dc.subtitle && <div className="text-[11px] opacity-70">{dc.subtitle}</div>}
            </div>
            {dc.show_academy_logo && logoUrl && (
              <img src={logoUrl} alt="" className="h-9 w-9 shrink-0 rounded-md bg-white/95 object-contain p-0.5" />
            )}
          </div>

          <div className="flex items-end gap-3">
            {dc.show_photo && (
              <div
                className="h-24 w-20 shrink-0 overflow-hidden rounded-lg ring-2"
                style={{ borderColor: dc.accent_color, boxShadow: `0 0 0 2px ${dc.accent_color}` }}
              >
                {s.photo_url ? (
                  <img src={s.photo_url} alt={s.full_name} className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full w-full place-items-center bg-white/10 text-2xl font-bold">
                    {s.full_name?.[0]?.toUpperCase() ?? "?"}
                  </div>
                )}
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-[10px] uppercase tracking-wider opacity-70">Aluno</div>
              <div className="text-base font-bold leading-tight">{s.full_name}</div>
              {dc.show_belt && (
                <div className="space-y-0.5">
                  {cardBelts.map((e) => (
                    <div key={e.modality || "faixa"} className="flex items-center gap-2">
                      <BeltBadge color={e.belt?.color_hex ?? "#000000"} stripe={e.belt?.stripe_hex ?? null} />
                      <span className="min-w-0 truncate text-[11px]">
                        {cardBelts.length > 1 ? `${modalityLabel(e.modality)}: ` : ""}
                        {e.belt?.name ?? "Sem faixa"}{" "}
                        {e.degree ? `· ${e.degree}º ${degreeUnit(e.belt?.modality ?? e.modality)}` : ""}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {dc.show_unit_name && (data.unit?.name || data.academy) && (
                <div className="flex items-center gap-1 text-[10px] opacity-80">
                  <MapPin className="h-3 w-3" /> {data.unit?.name ?? academyName}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="space-y-0.5">
              {dc.show_registration_number && (
                <Meta label="Matrícula" value={data.registration_number} icon={<Hash className="h-3 w-3" />} />
              )}
              {dc.show_enrollment_date && (
                <Meta label="Desde" value={fmtDate(data.enrollment_date)} icon={<Calendar className="h-3 w-3" />} />
              )}
              {showPin && s.checkin_pin && (
                <Meta label="PIN" value={s.checkin_pin} icon={<Award className="h-3 w-3" />} mono />
              )}
            </div>
            {showQr && qrUrl && (
              <div className="rounded-md bg-white p-1.5">
                <img src={qrUrl} alt="QR Code" className="h-20 w-20" />
              </div>
            )}
          </div>
        </div>

        {/* Verso */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center transition-opacity duration-300 ${flipped ? "opacity-100" : "opacity-0"}`}
        >
          <div className="text-xs font-semibold uppercase tracking-widest opacity-80">{academyName}</div>
          {showQr && qrUrl && (
            <div className="rounded-lg bg-white p-3">
              <img src={qrUrl} alt="QR Code" className="h-40 w-40" />
            </div>
          )}
          {showPin && s.checkin_pin && (
            <div>
              <div className="text-[10px] uppercase tracking-wider opacity-70">PIN de check-in</div>
              <div className="font-mono text-3xl font-bold tracking-widest">{s.checkin_pin}</div>
            </div>
          )}
          {dc.footer_text && <div className="mt-1 text-[10px] opacity-70">{dc.footer_text}</div>}
        </div>
      </div>

      <p className="text-center text-[11px] text-neutral-500">Toque na carteirinha para virar</p>

      <Card className="p-4">
        <div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-400">
          <QrCode className="h-3.5 w-3.5" /> Como usar
        </div>
        <ul className="space-y-1.5 text-[13.5px] text-neutral-700">
          {showQr && <li>• Apresente o QR Code no kiosk da academia para registrar sua presença.</li>}
          {showPin && <li>• {showQr ? "Use o PIN se não puder mostrar o QR Code." : "Digite o PIN no kiosk da academia para registrar sua presença."}</li>}
          {!showQr && !showPin && <li>• Apresente a carteirinha quando a academia pedir sua identificação.</li>}
          <li>• Sua carteirinha é pessoal e intransferível.</li>
        </ul>
      </Card>
    </div>
  );
}

function Meta({ label, value, icon, mono }: { label: string; value: string; icon?: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-center gap-1.5 text-[11px]">
      {icon && <span className="opacity-70">{icon}</span>}
      <span className="opacity-70">{label}:</span>
      <span className={mono ? "font-mono font-bold tracking-wider" : "font-semibold"}>{value}</span>
    </div>
  );
}

function BeltBadge({ color, stripe }: { color: string; stripe: string | null }) {
  return (
    <span
      className="inline-block h-3 w-8 rounded-sm ring-1 ring-white/40"
      style={{
        background: stripe ? `linear-gradient(90deg, ${color} 70%, ${stripe} 70%)` : color,
      }}
    />
  );
}
