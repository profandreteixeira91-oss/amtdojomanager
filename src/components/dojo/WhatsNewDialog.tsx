import { useEffect, useState } from "react";
import { isDemoUser } from "@/lib/dojo/demo";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ExternalLink, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getMySubscription } from "@/lib/dojo/subscription.functions";
import { LATEST_WHATS_NEW, type WhatsNewItem } from "@/lib/dojo/whats-new";
import { useDojoPermissions } from "./DojoPermissionsProvider";

const OPEN_EVENT = "dojo:open-whats-new";
const seenKey = (releaseId: string, userId: string) => `dojo:whats-new:${releaseId}:${userId}`;

/** Abre a janela de novidades (item "Novidades" da sidebar). */
export function openWhatsNew() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OPEN_EVENT));
}

/**
 * Janela "Novidades do Dojo Manager" (conteúdo em `@/lib/dojo/whats-new`). Abre sozinha uma vez por pacote
 * para o dono (não para usuários do sistema), se a conta já existia quando o pacote saiu e o teste não expirou.
 * Depois, só pelo item "Novidades" da sidebar.
 */
export function WhatsNewDialog({ pathname }: { pathname: string }) {
  const release = LATEST_WHATS_NEW;
  const { isOwner, loading } = useDojoPermissions();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const subFn = useServerFn(getMySubscription);
  const { data: sub } = useQuery({
    queryKey: ["dojo", "my-subscription"],
    queryFn: () => subFn({}),
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  // Abertura automática: uma vez por pacote e por conta, neste aparelho.
  useEffect(() => {
    if (!release || loading || !isOwner || !sub) return;
    if (pathname.startsWith("/dojo/app/subscription") || pathname.startsWith("/dojo/app/implantacao")) return;
    const s = sub as { status?: string; trial_ends_at?: string | null };
    const trialEnd = s.trial_ends_at ? new Date(s.trial_ends_at).getTime() : null;
    const expired = s.status === "expired" || (s.status === "trialing" && trialEnd !== null && trialEnd <= Date.now());
    if (expired) return;
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      const user = data.user;
      if (cancelled || !user) return;
      setUserId(user.id);
      try {
        if (window.localStorage.getItem(seenKey(release.id, user.id))) return;
        // Conta criada depois do pacote: já conheceu o sistema assim, não há novidade a mostrar.
        // Demonstração aberta: o visitante não é dono e a conta é recriada todo dia.
        if (isDemoUser(user)) return;
        // id = data do pacote (um segundo pacote no mesmo dia leva sufixo: compara só a data).
        if (user.created_at && user.created_at.slice(0, 10) >= release.id.slice(0, 10)) {
          window.localStorage.setItem(seenKey(release.id, user.id), "new-account");
          return;
        }
      } catch {
        return;
      }
      setOpen(true);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [release?.id, loading, isOwner, sub]);

  if (!release) return null;

  const close = () => {
    setOpen(false);
    if (userId) {
      try {
        window.localStorage.setItem(seenKey(release.id, userId), new Date().toISOString());
      } catch {
        /* sem localStorage: a janela pode voltar a abrir */
      }
    }
  };

  const go = (item: WhatsNewItem) => {
    if (item.href) {
      window.open(item.href, "_blank", "noopener");
      return;
    }
    if (!item.to) return;
    close();
    navigate({ to: item.to as never, search: (item.search ?? {}) as never });
  };

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : close())}>
      <DialogContent
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="flex max-h-[88vh] w-[calc(100vw-1rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0"
      >
        <DialogHeader className="shrink-0 border-b border-[color:var(--dojo-border)] bg-gradient-to-br from-red-50 to-white px-5 pb-4 pt-5 text-left dark:from-red-950/30 dark:to-transparent">
          <div className="mb-2 inline-flex w-fit items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-white">
            <Sparkles className="h-3 w-3" /> Novidades do Dojo Manager
          </div>
          <DialogTitle className="font-display text-xl">{release.title}</DialogTitle>
          <DialogDescription className="text-sm">{release.intro}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {release.sections.map((section) => (
            <section key={section.title}>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">{section.title}</h3>
              <ul className="space-y-2">
                {section.items.map((item) => (
                  <li
                    key={item.title}
                    className="rounded-xl border border-[color:var(--dojo-border)] bg-[color:var(--dojo-surface,white)] p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{item.title}</span>
                      {item.fresh && (
                        <span className="rounded-full bg-red-100 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-red-700">
                          Novo
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.text}</p>
                    {(item.to || item.href) && (
                      <button
                        type="button"
                        onClick={() => go(item)}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline"
                      >
                        {item.href ? (
                          <>
                            Conhecer <ExternalLink className="h-3 w-3" />
                          </>
                        ) : (
                          <>
                            Abrir <ArrowRight className="h-3 w-3" />
                          </>
                        )}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="text-[11px] text-muted-foreground">
            Para rever esta lista depois, use <strong>Ajuda › Novidades</strong> na barra lateral.
          </p>
        </div>

        <DialogFooter className="shrink-0 border-t border-[color:var(--dojo-border)] px-5 py-3">
          <Button onClick={close} className="w-full sm:w-auto">
            Entendi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
