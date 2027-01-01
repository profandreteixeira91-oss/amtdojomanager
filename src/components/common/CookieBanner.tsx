import { useEffect, useState } from "react";
import { Cookie } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { COOKIE_SETTINGS_EVENT, readConsent, saveConsent } from "@/lib/cookie-consent";

/**
 * Banner de cookies: Aceitar e Rejeitar com o mesmo peso (guia da ANPD) e Configurar, que abre as categorias.
 * `showBanner` falso (painel, App do Aluno, site da academia) não mostra o banner, mas o link do rodapé continua
 * abrindo as preferências.
 */
export function CookieBanner({
  showBanner,
  privacyHref,
}: {
  showBanner: boolean;
  privacyHref: string;
}) {
  const [pending, setPending] = useState(false);
  const [settings, setSettings] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    setPending(readConsent() === null);
    const open = () => {
      setMarketing(readConsent()?.marketing ?? false);
      setSettings(true);
    };
    window.addEventListener(COOKIE_SETTINGS_EVENT, open);
    return () => window.removeEventListener(COOKIE_SETTINGS_EVENT, open);
  }, []);

  function choose(value: boolean) {
    setPending(false);
    setSettings(false);
    saveConsent(value);
  }

  return (
    <>
      {pending && showBanner && !settings && (
        <div
          role="region"
          aria-label="Aviso de cookies"
          className="fixed inset-x-3 bottom-3 z-[60] rounded-2xl border border-black/10 bg-white p-4 text-[#111111] shadow-[0_18px_50px_-12px_rgba(0,0,0,0.35)] sm:inset-x-auto sm:left-4 sm:bottom-4 sm:max-w-md sm:p-5"
        >
          <div className="flex items-start gap-3">
            <Cookie className="mt-0.5 h-5 w-5 shrink-0 text-[#C1121F]" aria-hidden="true" />
            <p className="text-sm leading-relaxed text-[#111111]/75">
              Usamos cookies essenciais para o site funcionar e, se você permitir, cookies de
              marketing (Pixel da Meta) para medir os anúncios. Saiba mais na{" "}
              <a
                href={privacyHref}
                className="font-medium text-[#111111] underline underline-offset-2"
              >
                Política de Privacidade
              </a>
              .
            </p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => choose(false)}
              className="min-h-11 rounded-xl border border-[#111111] px-4 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#111111]/5"
            >
              Rejeitar
            </button>
            <button
              type="button"
              onClick={() => choose(true)}
              className="min-h-11 rounded-xl bg-[#111111] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#111111]/85"
            >
              Aceitar
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setMarketing(false);
              setSettings(true);
            }}
            className="mt-2 min-h-11 w-full rounded-xl text-sm font-medium text-[#111111]/70 underline-offset-2 hover:text-[#111111] hover:underline"
          >
            Configurar
          </button>
        </div>
      )}

      <Dialog open={settings} onOpenChange={setSettings}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Preferências de cookies</DialogTitle>
            <DialogDescription>
              Escolha o que pode ser usado neste navegador. Você muda quando quiser pelo rodapé do
              site.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-4 rounded-xl border p-4">
              <div>
                <p className="text-sm font-semibold">Essenciais</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Login, segurança e preferências. Sem eles o site não funciona.
                </p>
              </div>
              <Switch checked disabled aria-label="Cookies essenciais, sempre ligados" />
            </div>
            <div className="flex items-start justify-between gap-4 rounded-xl border p-4">
              <div>
                <p className="text-sm font-semibold">Marketing</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Pixel da Meta: mede quem chegou pelos anúncios do Facebook e do Instagram.
                </p>
              </div>
              <Switch
                checked={marketing}
                onCheckedChange={setMarketing}
                aria-label="Cookies de marketing"
              />
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => choose(false)}
              className="min-h-11 rounded-xl border border-[#111111] px-4 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#111111]/5 dark:border-white dark:text-white"
            >
              Rejeitar todos
            </button>
            <button
              type="button"
              onClick={() => choose(marketing)}
              className="min-h-11 rounded-xl bg-[#111111] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#111111]/85 dark:bg-white dark:text-[#111111]"
            >
              Salvar escolha
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
