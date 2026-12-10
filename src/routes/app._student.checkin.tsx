import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyAttendance, getMyCheckinOptions, selfCheckin } from "@/lib/student/student.functions";
import { checkinByUnitQr } from "@/lib/student/unit-qr-checkin.functions";
import { CheckCircle2, ChevronRight, Clock, History, Loader2, MapPin, MonitorSmartphone, ScanLine, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { FixedQrScanner } from "@/components/student/FixedQrScanner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { enumLabel, CHECKIN_METHOD_LABEL } from "@/lib/dojo/enum-labels";
import { qrToDataURL } from "@/lib/qrcode-lazy";
import { Card, EmptyState, ListSkeleton, PageHeader, SectionTitle, brand, brandTint } from "@/components/student/ui";

const searchSchema = z.object({
  auto: z.enum(["fixed_qr"]).optional(),
  t: z.string().trim().min(16).max(128).regex(/^[a-f0-9]+$/i).optional(),
});

export const Route = createFileRoute("/app/_student/checkin")({
  head: () => ({ meta: [{ title: "Check-in — Portal do Aluno" }] }),
  validateSearch: (s) => searchSchema.parse(s),
  component: CheckinPage,
});

type Method = "app" | "fixed_qr";
type ClassOption = { id: string; name: string; modality?: string | null };

function extractTokenFromRaw(raw: string): string | null {
  const rx = /^[a-f0-9]{32,128}$/i;
  try {
    const t = new URL(raw).searchParams.get("t");
    if (t && rx.test(t)) return t;
  } catch {
    // não é URL — pode ser token puro
  }
  const trimmed = raw.trim();
  return rx.test(trimmed) ? trimmed : null;
}

async function getPosition(): Promise<GeolocationPosition | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    });
  });
}

/**
 * Check-in do aluno. Mostra só as formas que a academia ligou em Check-in › Configurações:
 * - pelo app: GPS e QR fixo da parede (registram a presença);
 * - no kiosk: QR pessoal e PIN (só exibidos aqui; quem registra é o kiosk da academia).
 */
function CheckinPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const search = useSearch({ from: "/app/_student/checkin" });
  const listFn = useServerFn(getMyAttendance);
  const optionsFn = useServerFn(getMyCheckinOptions);
  const checkinFn = useServerFn(selfCheckin);
  const unitQrCheckinFn = useServerFn(checkinByUnitQr);

  const { data: opts, isLoading: loadingOpts } = useQuery({
    queryKey: ["student", "checkin-options"],
    queryFn: () => optionsFn(),
  });
  const { data: history, isLoading } = useQuery({ queryKey: ["student", "attendance"], queryFn: () => listFn({}) });

  const [submitting, setSubmitting] = useState<Method | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [multiple, setMultiple] = useState<{ classes: ClassOption[]; method: Method; token?: string } | null>(null);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);

  function done() {
    toast.success("Check-in registrado!");
    qc.invalidateQueries({ queryKey: ["student"] });
    setMultiple(null);
    setSelectedClassId(null);
  }

  async function gpsCheckin(classId?: string | null) {
    if (submitting) return;
    setSubmitting("app");
    try {
      const pos = await getPosition();
      if (!pos && opts?.geoRequired) {
        toast.error("Não foi possível obter sua localização", {
          description: "Ative o GPS e permita o acesso à localização no navegador.",
        });
        return;
      }
      const res = await checkinFn({
        data: {
          method: "app",
          lat: pos?.coords.latitude ?? null,
          lng: pos?.coords.longitude ?? null,
          accuracy: pos?.coords.accuracy ?? null,
          classId: classId ?? null,
        },
      });
      if (res && (res as any).error === "MULTIPLE_CLASSES") {
        setMultiple({ classes: (res as any).availableClasses ?? [], method: "app" });
        return;
      }
      done();
    } catch (e) {
      toast.error("Falha no check-in", { description: (e as Error).message });
    } finally {
      setSubmitting(null);
    }
  }

  async function unitQrCheckin(token: string, classId?: string | null) {
    if (submitting) return;
    setSubmitting("fixed_qr");
    try {
      const res = await unitQrCheckinFn({ data: { token, classId: classId ?? null } });
      if (res && (res as any).error === "MULTIPLE_CLASSES") {
        setMultiple({ classes: (res as any).availableClasses ?? [], method: "fixed_qr", token });
        return;
      }
      done();
    } catch (e) {
      toast.error("Falha no check-in", { description: (e as Error).message });
    } finally {
      setSubmitting(null);
    }
  }

  // Check-in automático ao abrir pelo QR fixo da academia (URL com token). O token sai do endereço assim
  // que o check-in é disparado: senão, ao reabrir o app a tela montava de novo e refazia o check-in sozinha
  // (origem dos check-ins duplicados no fim da aula). Escanear o QR outra vez continua funcionando.
  const autoTriggered = useMemo(() => ({ done: false }), []);
  useEffect(() => {
    if (search.auto !== "fixed_qr" || !search.t || autoTriggered.done || !opts) return;
    autoTriggered.done = true;
    const token = search.t;
    void navigate({ to: "/app/checkin", search: {}, replace: true });
    if (opts.allowFixedQr) void unitQrCheckin(token);
    else toast.error("Check-in pelo QR da academia está desativado", { description: "Use uma das formas abaixo." });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.auto, search.t, opts]);

  const appMethods = !!opts && (opts.allowGps || opts.allowFixedQr);
  const kioskMethods = !!opts && (!!opts.pin || !!opts.qrToken);
  const last = history?.[0];
  const total30 = (history ?? []).filter((a) => Date.now() - new Date(a.checked_in_at).getTime() < 30 * 86400000).length;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <PageHeader title="Check-in" icon={ScanLine} subtitle="Registre sua presença na aula." />

      {loadingOpts ? (
        <ListSkeleton rows={2} height={84} />
      ) : !appMethods && !kioskMethods ? (
        <EmptyState
          icon={ShieldOff}
          title="Check-in feito pela academia"
          description="Sua academia não liberou check-in pelo app. A presença é registrada pelo professor ou na recepção."
        />
      ) : (
        <>
          {appMethods && (
            <section>
              <SectionTitle>Registrar pelo app</SectionTitle>
              <div className="space-y-2.5">
                {opts!.allowGps && (
                  <ActionCard
                    icon={MapPin}
                    title="Estou na academia"
                    desc={opts!.geoRequired ? "Confirma pela sua localização" : "Registra a presença na aula deste horário"}
                    busy={submitting === "app"}
                    disabled={submitting !== null}
                    onClick={() => gpsCheckin()}
                  />
                )}
                {opts!.allowFixedQr && (
                  <ActionCard
                    icon={ScanLine}
                    title="Escanear QR da academia"
                    desc="Aponte a câmera para o QR Code da parede"
                    busy={submitting === "fixed_qr"}
                    disabled={submitting !== null}
                    onClick={() => setScannerOpen(true)}
                  />
                )}
              </div>
            </section>
          )}

          {kioskMethods && <KioskCodes pin={opts!.pin} qrToken={opts!.qrToken} />}
        </>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <Stat label="Última presença" value={last ? new Date(last.checked_in_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) : "—"} />
        <Stat label="Últimos 30 dias" value={String(total30)} />
      </div>

      <section>
        <SectionTitle>
          <History className="h-3.5 w-3.5" /> Histórico
        </SectionTitle>
        {isLoading ? (
          <ListSkeleton rows={3} height={60} />
        ) : !history?.length ? (
          <EmptyState icon={History} title="Nenhuma presença ainda" description="Seus check-ins aparecem aqui." />
        ) : (
          <Card className="divide-y divide-neutral-100 overflow-hidden">
            {history.slice(0, 30).map((a) => {
              const d = new Date(a.checked_in_at);
              const className = (a as { class?: { name?: string | null } | null }).class?.name;
              return (
                <div key={a.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-semibold capitalize text-neutral-900">
                      {d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" })}
                      <span className="font-normal text-neutral-400"> · {d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    {className && <div className="truncate text-[12px] text-neutral-500">{className}</div>}
                  </div>
                  <span className="shrink-0 text-[10.5px] font-semibold uppercase tracking-wide text-neutral-400">
                    {enumLabel(CHECKIN_METHOD_LABEL, a.method)}
                  </span>
                </div>
              );
            })}
          </Card>
        )}
      </section>

      <Dialog open={!!multiple} onOpenChange={(open) => !open && setMultiple(null)}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Qual aula?</DialogTitle>
            <DialogDescription>Você está no horário de mais de uma turma. Escolha em qual quer confirmar a presença.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2" role="radiogroup">
            {multiple?.classes.map((cls) => {
              const active = selectedClassId === cls.id;
              return (
                <button
                  key={cls.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedClassId(cls.id)}
                  className="flex w-full items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition"
                  style={active ? { borderColor: brand, background: brandTint(6) } : { borderColor: "#f4f4f5" }}
                >
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-neutral-100 text-neutral-600">
                    <Clock className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{cls.name}</span>
                    {cls.modality && <span className="block text-[10px] uppercase tracking-wider text-neutral-400">{cls.modality}</span>}
                  </span>
                  {active && <CheckCircle2 className="h-5 w-5" style={{ color: brand }} />}
                </button>
              );
            })}
          </div>
          <DialogFooter>
            <Button
              disabled={!selectedClassId || submitting !== null}
              onClick={() => {
                if (!multiple) return;
                if (multiple.method === "fixed_qr") void unitQrCheckin(multiple.token!, selectedClassId);
                else void gpsCheckin(selectedClassId);
              }}
              className="h-12 w-full rounded-2xl font-bold"
              style={{ background: "var(--sa-button, var(--sa-primary, #dc2626))" }}
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirmar presença"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <FixedQrScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDecoded={(raw) => {
          setScannerOpen(false);
          const token = extractTokenFromRaw(raw);
          if (!token) {
            toast.error("QR inválido", { description: "Este código não é um QR de check-in desta academia." });
            return;
          }
          void unitQrCheckin(token);
        }}
      />
    </div>
  );
}

function ActionCard({
  icon: Icon,
  title,
  desc,
  busy,
  disabled,
  onClick,
}: {
  icon: typeof MapPin;
  title: string;
  desc: string;
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="block w-full text-left transition active:scale-[0.99] disabled:opacity-60">
      <Card className="flex items-center gap-3.5 p-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white" style={{ background: "var(--sa-button, var(--sa-primary, #dc2626))" }}>
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Icon className="h-5 w-5" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold text-neutral-900">{title}</span>
          <span className="block text-[12.5px] leading-snug text-neutral-500">{desc}</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-neutral-300" />
      </Card>
    </button>
  );
}

/** QR pessoal e PIN para o kiosk da academia: só mostra, quem registra a presença é o kiosk. */
function KioskCodes({ pin, qrToken }: { pin: string | null; qrToken: string | null }) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!qrToken) return setQrUrl(null);
    let alive = true;
    qrToDataURL(qrToken, { width: 480, margin: 1, color: { dark: "#0a0a0a", light: "#ffffff" } }).then((u) => alive && setQrUrl(u));
    return () => {
      alive = false;
    };
  }, [qrToken]);

  const what = qrToken && pin ? "o QR Code ou digite o PIN" : qrToken ? "o QR Code" : "o PIN";
  return (
    <section>
      <SectionTitle>
        <MonitorSmartphone className="h-3.5 w-3.5" /> No kiosk da academia
      </SectionTitle>
      <Card className="p-5 text-center">
        <p className="mx-auto max-w-xs text-[13px] text-neutral-500">Mostre {what} no kiosk da recepção para registrar sua presença.</p>
        {qrToken && (
          <div className="mx-auto mt-4 grid h-52 w-52 place-items-center rounded-2xl bg-white p-2 ring-1 ring-neutral-200">
            {qrUrl ? <img src={qrUrl} alt="Seu QR Code pessoal" className="h-full w-full" /> : <Loader2 className="h-6 w-6 animate-spin text-neutral-300" />}
          </div>
        )}
        {pin && (
          <div className="mt-4">
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-400">Seu PIN</div>
            <div className="mt-0.5 font-mono text-[34px] font-extrabold tabular-nums tracking-[0.3em] text-neutral-900">{pin}</div>
          </div>
        )}
        <p className="mt-3 text-[11px] text-neutral-400">Pessoal e intransferível.</p>
      </Card>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-3.5">
      <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-neutral-400">{label}</div>
      <div className="mt-1 text-[20px] font-extrabold capitalize tracking-tight text-neutral-900">{value}</div>
    </Card>
  );
}
