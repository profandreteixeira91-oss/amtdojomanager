import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Loader2, MessageCircle, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DojoLogo } from "@/components/dojo/DojoLogo";
import { MadeByAmt } from "@/components/common/MadeByAmt";
import {
  getPartnerPortal,
  requestPartnerLoginCode,
  verifyPartnerLoginCode,
} from "@/lib/dojo/partner-portal.functions";

// Entrada da área do parceiro (Parceiros AMT): WhatsApp -> código de 6 números -> sessão própria (cookie httpOnly).
// A resposta do 1º passo é a mesma para qualquer número, para a página não revelar quem é parceiro.

export const Route = createFileRoute("/parceiro/entrar")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Entrar | Área do parceiro AMT" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PartnerLogin,
});

function formatPhone(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}

function PartnerLogin() {
  const navigate = useNavigate();
  const portalFn = useServerFn(getPartnerPortal);
  const requestFn = useServerFn(requestPartnerLoginCode);
  const verifyFn = useServerFn(verifyPartnerLoginCode);

  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<{ codeId: string; masked: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  // Já tem sessão: vai direto para a área.
  useEffect(() => {
    portalFn()
      .then((p) => {
        if (p) void navigate({ to: "/parceiro", replace: true });
      })
      .catch(() => {});
  }, [portalFn, navigate]);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const r = await requestFn({ data: { phone } });
      setStep({ codeId: r.codeId, masked: r.phoneMasked });
      setCode("");
      setWait(60);
    } catch (err) {
      setError((err as Error).message || "Não foi possível enviar o código.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm(e: FormEvent) {
    e.preventDefault();
    if (!step) return;
    setError(null);
    setBusy(true);
    try {
      await verifyFn({ data: { codeId: step.codeId, code } });
      await navigate({ to: "/parceiro", replace: true });
    } catch (err) {
      setError((err as Error).message || "Código inválido.");
      setBusy(false);
    }
  }

  return (
    <div className="dojo-theme flex min-h-screen flex-col bg-[#f6f6f7] text-[#111111]">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4 md:px-6">
        <Link to="/dojo" aria-label="AMT Dojo Manager">
          <DojoLogo className="h-9 w-auto md:h-10" />
        </Link>
        <Button asChild variant="ghost" size="sm" className="text-[#111111] hover:bg-black/5">
          <Link to="/dojo/parceiros">
            <ArrowLeft className="mr-1 h-4 w-4" /> Parceiros AMT
          </Link>
        </Button>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md rounded-3xl border border-black/5 bg-white p-7 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.35)] md:p-9">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#C1121F]/10 text-[#C1121F]">
            {step ? <ShieldCheck className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
          </span>
          <h1 className="mt-5 text-2xl font-black tracking-tight">Área do parceiro</h1>

          {!step ? (
            <form onSubmit={sendCode} className="mt-2 space-y-5">
              <p className="text-sm leading-relaxed text-[#111111]/60">
                Acompanhe suas indicações, o extrato e os repasses, e pegue o material de divulgação
                com o seu link. Informe o WhatsApp cadastrado no programa.
              </p>
              <div className="space-y-2">
                <Label htmlFor="partner-phone">WhatsApp</Label>
                <Input
                  id="partner-phone"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="(11) 91234-5678"
                  value={phone}
                  onChange={(e) => setPhone(formatPhone(e.target.value))}
                  className="h-12 bg-white text-base text-[#111111]"
                  required
                />
              </div>
              {error ? <p className="text-sm font-medium text-[#C1121F]">{error}</p> : null}
              <Button
                type="submit"
                disabled={busy || phone.replace(/\D/g, "").length < 10}
                className="h-12 w-full rounded-full bg-[#C1121F] text-base font-bold text-white hover:bg-[#a50f1a]"
              >
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Receber código no WhatsApp
              </Button>
              <p className="text-center text-xs text-[#111111]/50">
                Ainda não é parceiro?{" "}
                <Link
                  to="/dojo/parceiros"
                  hash="quero-ser-parceiro"
                  className="font-semibold text-[#C1121F]"
                >
                  Peça para participar
                </Link>
              </p>
            </form>
          ) : (
            <form onSubmit={confirm} className="mt-2 space-y-5">
              <p className="text-sm leading-relaxed text-[#111111]/60">
                Se o número {step.masked} for de um parceiro ativo, o código de 6 números chega no
                WhatsApp em instantes. Ele vale por 10 minutos.
              </p>
              <div className="space-y-2">
                <Label htmlFor="partner-code">Código</Label>
                <Input
                  id="partner-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="h-14 bg-white text-center font-mono text-2xl tracking-[0.5em] text-[#111111]"
                  autoFocus
                  required
                />
              </div>
              {error ? <p className="text-sm font-medium text-[#C1121F]">{error}</p> : null}
              <Button
                type="submit"
                disabled={busy || code.length !== 6}
                className="h-12 w-full rounded-full bg-[#C1121F] text-base font-bold text-white hover:bg-[#a50f1a]"
              >
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Entrar
              </Button>
              <div className="flex items-center justify-between text-sm">
                <button
                  type="button"
                  className="font-medium text-[#111111]/60 hover:text-[#111111]"
                  onClick={() => {
                    setStep(null);
                    setError(null);
                  }}
                >
                  Trocar número
                </button>
                <button
                  type="button"
                  disabled={wait > 0 || busy}
                  className="font-semibold text-[#C1121F] disabled:text-[#111111]/35"
                  onClick={() => void sendCode()}
                >
                  {wait > 0 ? `Reenviar em ${wait}s` : "Reenviar código"}
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
      <footer className="flex justify-center pb-6">
        <MadeByAmt source="dojo-parceiro" />
      </footer>
    </div>
  );
}
