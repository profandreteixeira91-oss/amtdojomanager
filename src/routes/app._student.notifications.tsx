import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Bell, BellOff, BellRing, CheckCheck, ChevronRight, Inbox } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getVapidPublicKey, subscribeMyPush, unsubscribeMyPush } from "@/lib/student/push.functions";
import { getMyNotifications, markAllMyNotificationsRead, markNotificationRead } from "@/lib/student/student.functions";
import { getCurrentSubscription, isPushSupported, subscribePush, subscriptionToPayload } from "@/lib/pwa/push-client";
import { Card, EmptyState, ListSkeleton, PageHeader, SectionTitle, brand, brandTint } from "@/components/student/ui";

export const Route = createFileRoute("/app/_student/notifications")({
  head: () => ({ meta: [{ title: "Notificações — Portal do Aluno" }] }),
  component: NotificationsPage,
});

type Notif = { id: string; title: string; message: string | null; link: string | null; read_at: string | null; created_at: string; type: string };

function when(iso: string) {
  const d = new Date(iso);
  const diffMin = Math.round((Date.now() - d.getTime()) / 60_000);
  if (diffMin < 1) return "agora";
  if (diffMin < 60) return `há ${diffMin} min`;
  if (diffMin < 24 * 60) return `há ${Math.floor(diffMin / 60)} h`;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

/** Caixa de notificações da academia + ativação do push neste aparelho. */
function NotificationsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const listFn = useServerFn(getMyNotifications);
  const readFn = useServerFn(markNotificationRead);
  const readAllFn = useServerFn(markAllMyNotificationsRead);
  const { data, isLoading } = useQuery({ queryKey: ["student", "notifications"], queryFn: () => listFn({}) as Promise<Notif[]> });
  const items = data ?? [];
  const unread = items.filter((n) => !n.read_at).length;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["student", "notifications"] });
    qc.invalidateQueries({ queryKey: ["student", "home"] });
  };

  async function open(n: Notif) {
    if (!n.read_at) {
      readFn({ data: { id: n.id } }).then(refresh, () => {});
    }
    if (!n.link) return;
    if (n.link.startsWith("/app")) navigate({ to: n.link as never });
    else window.open(n.link, "_blank", "noopener");
  }

  async function readAll() {
    try {
      await readAllFn({});
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível marcar como lidas");
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <PageHeader
        title="Notificações"
        icon={Bell}
        subtitle={unread ? `${unread} não ${unread === 1 ? "lida" : "lidas"}` : "Avisos da sua academia para você."}
        action={
          unread > 0 ? (
            <button type="button" onClick={readAll} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-semibold" style={{ background: brandTint(10), color: brand }}>
              <CheckCheck className="h-4 w-4" /> Ler todas
            </button>
          ) : undefined
        }
      />

      <PushCard />

      <section>
        <SectionTitle>Recentes</SectionTitle>
        {isLoading ? (
          <ListSkeleton rows={4} height={68} />
        ) : items.length === 0 ? (
          <EmptyState icon={Inbox} title="Nenhuma notificação" description="Mudanças de horário, cobranças e avisos da academia aparecem aqui." />
        ) : (
          <Card className="divide-y divide-neutral-100 overflow-hidden">
            {items.map((n) => (
              <button key={n.id} type="button" onClick={() => open(n)} className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition active:bg-neutral-50">
                <span
                  className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl"
                  style={n.read_at ? { background: "#f4f4f5", color: "#a3a3a3" } : { background: brandTint(12), color: brand }}
                >
                  <BellRing className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className={`line-clamp-2 text-[14px] leading-snug ${n.read_at ? "font-medium text-neutral-600" : "font-bold text-neutral-900"}`}>{n.title}</span>
                    <span className="shrink-0 text-[11px] text-neutral-400">{when(n.created_at)}</span>
                  </div>
                  {n.message && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-neutral-500">{n.message}</p>}
                </div>
                {n.link && <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-neutral-300" />}
              </button>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}

/** Ativa/desativa o push neste aparelho (mesma lógica de antes, em formato compacto). */
function PushCard() {
  const getKey = useServerFn(getVapidPublicKey);
  const sub = useServerFn(subscribeMyPush);
  const unsub = useServerFn(unsubscribeMyPush);
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unknown">("unknown");

  useEffect(() => {
    if (!isPushSupported()) return;
    setSupported(true);
    if (typeof Notification !== "undefined") setPermission(Notification.permission);
    void getCurrentSubscription().then((s) => setActive(!!s));
  }, []);

  async function enable() {
    setBusy(true);
    try {
      const { key: publicKey } = await getKey({});
      if (!publicKey) {
        toast.error("Notificações push ainda não configuradas.");
        return;
      }
      const s = await subscribePush(publicKey);
      if (!s) {
        toast.error("Não foi possível ativar as notificações.");
        return;
      }
      await sub({ data: subscriptionToPayload(s) });
      setActive(true);
      if (typeof Notification !== "undefined") setPermission(Notification.permission);
      toast.success("Notificações ativadas");
    } catch (e: any) {
      toast.error(e?.message ?? "Falha ao ativar notificações");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const s = await getCurrentSubscription();
      if (s) {
        await unsub({ data: { endpoint: s.endpoint } });
        await s.unsubscribe();
      }
      setActive(false);
      toast.success("Notificações desativadas");
    } catch (e: any) {
      toast.error(e?.message ?? "Falha ao desativar");
    } finally {
      setBusy(false);
    }
  }

  const blocked = permission === "denied";

  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${active ? "bg-emerald-50 text-emerald-600" : "bg-neutral-100 text-neutral-400"}`}>
          {active ? <BellRing className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-bold text-neutral-900">{active ? "Push ativo neste celular" : "Push desativado"}</div>
          <div className="text-[12px] text-neutral-500">{active ? "Você recebe os avisos mesmo com o app fechado." : "Ative para receber avisos com o app fechado."}</div>
        </div>
        {active ? (
          <button type="button" onClick={disable} disabled={busy} className="h-9 shrink-0 rounded-xl bg-neutral-100 px-3 text-[12.5px] font-semibold text-neutral-700 disabled:opacity-60">
            {busy ? "…" : "Desativar"}
          </button>
        ) : (
          <button
            type="button"
            onClick={enable}
            disabled={busy || !supported || blocked}
            className="h-9 shrink-0 rounded-xl px-3 text-[12.5px] font-semibold text-white disabled:opacity-50"
            style={{ background: "var(--sa-button, var(--sa-primary, #dc2626))" }}
          >
            {busy ? "…" : "Ativar"}
          </button>
        )}
      </div>
      {(!supported || blocked) && (
        <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-[12px] text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {!supported
              ? "Este navegador não recebe push. Instale o app na tela inicial (no iPhone é obrigatório) e abra pelo ícone."
              : "As notificações foram bloqueadas. Libere nas configurações do site e tente de novo."}
          </span>
        </div>
      )}
    </Card>
  );
}
