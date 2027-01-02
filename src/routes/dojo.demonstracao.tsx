import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Eye, Loader2, LogOut } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { DojoLogo } from "@/components/dojo/DojoLogo";
import { Button } from "@/components/ui/button";
import { isDemoUser } from "@/lib/dojo/demo";

/**
 * Entrada da conta de demonstração do painel do dono (academia fictícia, só para olhar; nada é salvo). Desde
 * 02/01/2027 não é mais aberta ao público (decisão do dono: o site oferece só o teste grátis e o contato com a
 * equipe): só entra quem tem a chave em `localStorage` (o gerador de vídeos do YouTube, youtube/gerador/lib/demo.mjs).
 * Sem a chave, a página manda para /dojo/planos. Quem já está logado na própria conta escolhe se quer sair dela antes.
 */
const DEMO_KEY_STORAGE = "amt-dojo-demo-chave";

function storedDemoKey(): string | null {
  try {
    return localStorage.getItem(DEMO_KEY_STORAGE);
  } catch {
    return null;
  }
}
export const Route = createFileRoute("/dojo/demonstracao")({
  head: () => ({
    meta: [
      { title: "Demonstração do painel — AMT Dojo Manager" },
      {
        name: "description",
        content:
          "Veja por dentro o painel do AMT Dojo Manager com uma academia de exemplo, sem cadastro.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  ssr: false,
  component: DemoEntryPage,
});

type State =
  | { kind: "loading" }
  | { kind: "own-account"; email: string | null }
  | { kind: "error"; message: string };

// Uma entrada por vez nesta aba (o efeito pode rodar duas vezes).
let entering: Promise<string | null> | null = null;
function enterDemo(): Promise<string | null> {
  entering ??= openSession().finally(() => {
    entering = null;
  });
  return entering;
}

async function openSession(): Promise<string | null> {
  const res = await fetch("/api/public/dojo/demonstracao", {
    method: "POST",
    headers: { "x-demo-key": storedDemoKey() ?? "" },
  });
  if (res.status === 404) {
    window.location.replace("/dojo/planos");
    return null;
  }
  const body = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    error?: string;
  };
  if (!res.ok || !body.access_token || !body.refresh_token) {
    return body.error ?? "A demonstração está indisponível agora. Tente de novo em instantes.";
  }
  const { error } = await supabase.auth.setSession({
    access_token: body.access_token,
    refresh_token: body.refresh_token,
  });
  if (error) return "Não foi possível abrir a demonstração neste navegador. Tente de novo.";
  // Recarrega a página do painel do zero: nada da sessão anterior fica em memória.
  window.location.replace("/dojo/app");
  return null;
}

function DemoEntryPage() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    if (!storedDemoKey()) {
      window.location.replace("/dojo/planos");
      return;
    }
    (async () => {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (user && !isDemoUser(user)) {
        if (!cancelled) setState({ kind: "own-account", email: user.email ?? null });
        return;
      }
      if (user && isDemoUser(user)) {
        window.location.replace("/dojo/app");
        return;
      }
      const error = await enterDemo();
      if (error && !cancelled) setState({ kind: "error", message: error });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function leaveAndEnter() {
    setState({ kind: "loading" });
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    const error = await enterDemo();
    if (error) setState({ kind: "error", message: error });
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 px-4 py-10 text-neutral-900">
      <Link to="/dojo" aria-label="AMT Dojo Manager" className="mb-8">
        <DojoLogo className="h-12 w-auto" />
      </Link>
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 text-center shadow-sm">
        {state.kind === "loading" && (
          <>
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-red-600" />
            <h1 className="mt-4 text-lg font-semibold">Abrindo a demonstração…</h1>
            <p className="mt-2 text-sm text-neutral-600">
              Você vai ver o painel de uma academia de exemplo. Navegue à vontade: nada do que você
              fizer é salvo.
            </p>
          </>
        )}
        {state.kind === "own-account" && (
          <>
            <Eye className="mx-auto h-8 w-8 text-red-600" />
            <h1 className="mt-4 text-lg font-semibold">Você já está na sua conta</h1>
            <p className="mt-2 text-sm text-neutral-600">
              {state.email ? `Este navegador está conectado como ${state.email}. ` : ""}Para ver a
              demonstração, saia da sua conta neste navegador (os seus dados continuam guardados).
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button
                asChild
                variant="outline"
                className="border-neutral-300 bg-white text-neutral-900 hover:bg-neutral-100 hover:text-neutral-900"
              >
                <Link to="/dojo/app">Voltar ao meu painel</Link>
              </Button>
              <Button
                onClick={() => void leaveAndEnter()}
                className="bg-red-600 text-white hover:bg-red-700"
              >
                <LogOut className="mr-2 h-4 w-4" />
                Sair e ver a demonstração
              </Button>
            </div>
          </>
        )}
        {state.kind === "error" && (
          <>
            <h1 className="text-lg font-semibold">Demonstração indisponível</h1>
            <p className="mt-2 text-sm text-neutral-600">{state.message}</p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button
                variant="outline"
                className="border-neutral-300 bg-white text-neutral-900 hover:bg-neutral-100 hover:text-neutral-900"
                onClick={() => window.location.reload()}
              >
                Tentar de novo
              </Button>
              <Button asChild className="bg-red-600 text-white hover:bg-red-700">
                <Link to="/dojo/planos">Começar o teste grátis</Link>
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
