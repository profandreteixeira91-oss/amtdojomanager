import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";
import { toast } from "sonner";
import { Globe, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteEditor } from "@/components/dojo/site/editor/SiteEditor";
import { getMySiteEditor } from "@/lib/dojo/site/site.functions";

export const Route = createFileRoute("/dojo/app/site")({
  validateSearch: (s: Record<string, unknown>) => ({
    pagamento: typeof s.pagamento === "string" ? s.pagamento : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Site da academia — AMT Dojo Manager" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SitePage,
});

function SitePage() {
  const { pagamento } = Route.useSearch();
  const fetchEditor = useServerFn(getMySiteEditor);
  const q = useQuery({
    queryKey: ["dojo", "site"],
    queryFn: () => fetchEditor(),
    staleTime: 30_000,
  });

  // Volta do checkout: o aviso do pagamento pode chegar uns segundos depois.
  useEffect(() => {
    if (pagamento !== "ok") return;
    toast.success("Pagamento recebido. Assim que for confirmado, o site pode ser publicado.");
    const t = setTimeout(() => void q.refetch(), 4000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagamento]);

  if (q.isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Carregando o editor do site…
      </div>
    );
  }
  if (q.error) {
    return (
      <p className="p-6 text-sm text-destructive">
        {(q.error as Error).message || "Não foi possível abrir o editor."}
      </p>
    );
  }
  const state = q.data!;
  if (!state.data) {
    return (
      <div className="mx-auto max-w-lg space-y-3 rounded-xl border bg-card p-6 text-center">
        <Globe className="mx-auto h-8 w-8 text-primary" />
        <h2 className="text-lg font-semibold">Falta o endereço da academia</h2>
        <p className="text-sm text-muted-foreground">
          O site usa o endereço público da academia (o mesmo da matrícula online). Preencha os dados
          da academia em Minha conta e volte aqui.
        </p>
        <Button asChild>
          <Link to="/dojo/app/account" search={{ tab: "academy" } as never}>
            Abrir Dados da academia
          </Link>
        </Button>
      </div>
    );
  }
  // A chave remonta o editor quando outra aba muda o rascunho (raro) sem perder o que está sendo digitado.
  return (
    <SiteEditor
      key={state.draft ? "com-rascunho" : "novo"}
      state={state as typeof state & { data: NonNullable<typeof state.data> }}
    />
  );
}
