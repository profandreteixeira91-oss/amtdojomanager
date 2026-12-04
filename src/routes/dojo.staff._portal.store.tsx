import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Info, Loader2, PackageOpen, Search } from "lucide-react";

import { listStaffStoreProducts } from "@/lib/dojo/staff-data.functions";
import { useStaffLevel } from "@/components/dojo/staff/staff-context";
import { StaffEmpty, StaffError, StaffLoading, StaffNoAccess, StaffPageHeader } from "@/components/dojo/staff/StaffShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SUBNAV_CLS, SUBNAV_ROW_CLS, subnavButtonClass } from "@/components/dojo/DojoPageHero";
import { brl } from "@/lib/format";

export const Route = createFileRoute("/dojo/staff/_portal/store")({
  head: () => ({
    meta: [
      { title: "AMT Store — Portal da Equipe" },
      { name: "description", content: "Catálogo da AMT Store para consulta da equipe do dojo." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffStore,
});

function StaffStore() {
  const level = useStaffLevel("store");
  const listFn = useServerFn(listStaffStoreProducts);
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [cat, setCat] = useState("");
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setDq(q);
      setOffset(0);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["staff-store", dq, cat, offset],
    queryFn: () => listFn({ data: { search: dq || undefined, categorySlug: cat || undefined, offset } }),
    enabled: level !== "none",
    placeholderData: keepPreviousData,
  });

  if (level === "none") return <StaffNoAccess label="AMT Store" />;

  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-4">
      <StaffPageHeader moduleKey="store" title="AMT Store" subtitle="Catálogo de produtos da AMT para consulta." readOnly />

      <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Os pedidos à AMT Store são feitos pelo dono do dojo. Aqui você consulta produtos, preços e disponibilidade.
      </div>

      <Card className="space-y-3 border-[color:var(--dojo-border)] p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar produto" className="pl-8" aria-label="Buscar produto" />
          {isFetching && !isLoading && <Loader2 className="absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
        </div>
        {(data?.categories ?? []).length > 0 && (
          <div className={SUBNAV_CLS}>
            <div className={SUBNAV_ROW_CLS} role="group" aria-label="Categorias">
              <button type="button" className={subnavButtonClass(!cat)} aria-pressed={!cat} onClick={() => { setCat(""); setOffset(0); }}>
                Todas
              </button>
              {data!.categories.map((c) => (
                <button key={c.slug} type="button" className={subnavButtonClass(cat === c.slug)} aria-pressed={cat === c.slug} onClick={() => { setCat(c.slug); setOffset(0); }}>
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>

      {isLoading ? (
        <StaffLoading />
      ) : error ? (
        <StaffError error={error} onRetry={() => refetch()} />
      ) : items.length === 0 ? (
        <StaffEmpty icon={PackageOpen} message="Nenhum produto encontrado." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {items.map((p) => (
              <Card key={p.id} className="flex flex-col overflow-hidden border-[color:var(--dojo-border)]">
                <div className="aspect-square bg-neutral-50">
                  {p.image_url ? (
                    <img src={p.image_url} alt={p.name} className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-neutral-300">
                      <PackageOpen className="h-8 w-8" />
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-1 p-3">
                  {p.category_name && <div className="truncate text-[10px] font-semibold uppercase tracking-wide text-neutral-400">{p.category_name}</div>}
                  <div className="line-clamp-2 text-sm font-semibold text-neutral-950">{p.name}</div>
                  <div className="mt-auto flex items-end justify-between gap-2 pt-1">
                    <div>
                      {p.compare_at_price && p.compare_at_price > p.price && (
                        <div className="text-[11px] text-neutral-400 line-through">{brl(p.compare_at_price)}</div>
                      )}
                      <div className="text-sm font-bold text-neutral-950">{brl(p.price)}</div>
                    </div>
                    <span className={p.stock > 0 ? "text-[10px] font-semibold text-emerald-700" : "text-[10px] font-semibold text-neutral-400"}>
                      {p.stock > 0 ? "Disponível" : "Esgotado"}
                    </span>
                  </div>
                </div>
              </Card>
            ))}
          </div>
          {total > items.length && (
            <div className="flex items-center justify-center gap-2 text-xs text-neutral-500">
              <Button variant="outline" size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 48))}>
                Anteriores
              </Button>
              <span>
                {offset + 1}–{offset + items.length} de {total}
              </span>
              <Button variant="outline" size="sm" disabled={offset + items.length >= total} onClick={() => setOffset(offset + 48)}>
                Próximos
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
