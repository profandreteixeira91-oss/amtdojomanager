import { Check, Minus, X } from "lucide-react";
import { Section, FadeIn } from "./Section";
import { SAAS_PLANS } from "@/lib/dojo/saas-plans";

// Comparativo por TIPO de sistema (não por marca): só afirmações gerais que a pesquisa de mercado sustenta.
// Pesquisa (17 sistemas brasileiros, sites oficiais consultados em 06/12/2026):
// "H:/AMT Dojo Manager - Kit de Divulgacao/09-pesquisa-concorrentes.md". Ao mudar um recurso ou preço do Dojo Manager,
// atualize a coluna dele; ao revisar o mercado, atualize as outras e a data do rodapé.

type Cell = { kind: "yes" | "no" | "partial"; text?: string };

const yes = (text?: string): Cell => ({ kind: "yes", text });
const no = (text?: string): Cell => ({ kind: "no", text });
const partial = (text: string): Cell => ({ kind: "partial", text });

/** Recursos liberados a partir do plano Profissional (PRO_FEATURES em saas-plans.ts). */
const PRO = "Profissional e Premium";

const COLUMNS = [
  { key: "dojo", title: "AMT Dojo Manager", hint: "Feito para artes marciais" },
  {
    key: "fitness",
    title: "Sistemas de academia em geral",
    hint: "Pensados para musculação e fitness",
  },
  { key: "fight", title: "Apps simples para lutas", hint: "Cadastro, faixas e mensalidade" },
  { key: "manual", title: "Planilha + WhatsApp", hint: "O controle feito à mão" },
] as const;

type Row = { label: string; cells: [Cell, Cell, Cell, Cell] };

const ROWS: Row[] = [
  {
    label: "Faixas, graus e várias modalidades (kyu, dan, grau)",
    cells: [yes(), partial("Pouco comum"), yes(), partial("À mão")],
  },
  {
    label: "Exames e avaliações de faixa",
    cells: [yes(PRO), partial("Avaliação física"), partial("Alguns"), no()],
  },
  {
    label: "Certificados de graduação com editor próprio",
    cells: [yes(PRO), no(), partial("Alguns"), partial("Em outro programa")],
  },
  {
    label: "Competições e inscrições de atletas",
    cells: [yes(PRO), no(), partial("Raro"), no()],
  },
  {
    label: "Planos de aula e biblioteca de vídeos",
    cells: [yes(PRO), partial("Ficha de treino"), partial("Alguns"), no()],
  },
  {
    label: "App do aluno com check-in por QR Code",
    cells: [yes(), yes("Comum"), partial("Varia"), no()],
  },
  {
    label: "Cobrança recorrente por Pix, cartão e boleto",
    cells: [yes(), yes("Comum"), partial("Muitos só Pix ou baixa manual"), no()],
  },
  {
    label: "Contratos digitais assinados pelo aluno",
    cells: [yes(PRO), partial("Alguns"), partial("Alguns"), no()],
  },
  {
    label: "Equipe: folha, holerite, férias e 13º",
    cells: [yes(PRO), partial("Comissões, em geral"), no("Não costuma ter"), no()],
  },
  {
    label: "Alunos Wellhub (Gympass) e TotalPass",
    cells: [yes("Plano Premium"), yes("Comum"), partial("Raro"), no()],
  },
  {
    label: "Várias unidades com visão da rede",
    cells: [yes("Plano Premium"), yes("Comum"), partial("Planos maiores"), no()],
  },
  {
    label: "Pedido de faixas, kimonos e patches no sistema",
    cells: [yes("AMT Fight Wear"), no(), no(), no()],
  },
  {
    label: "Implantação",
    cells: [
      yes("Assistida e grátis"),
      partial("Muitos cobram à parte"),
      partial("Varia"),
      no("Você faz tudo"),
    ],
  },
  {
    label: "Teste antes de assinar",
    cells: [
      yes("14 dias, sem cartão"),
      partial("Muitos só com demonstração"),
      partial("De 7 dias a plano limitado"),
      no("—"),
    ],
  },
  {
    label: "Fidelidade e multa",
    cells: [yes("Sem fidelidade"), partial("Varia"), partial("Geralmente sem"), no("—")],
  },
];

const priceBRL = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const PRICE_ROW: [string, string, string, string] = [
  `A partir de ${priceBRL(SAAS_PLANS.essencial.price)}/mês`,
  "De cerca de R$ 80 a mais de R$ 600/mês, ou só sob consulta",
  "De grátis (com limite de alunos) a cerca de R$ 350/mês",
  "Grátis, mas custa horas de trabalho",
];

function CellView({ cell, highlight }: { cell: Cell; highlight: boolean }) {
  const icon =
    cell.kind === "yes" ? (
      <Check
        className={`h-5 w-5 shrink-0 ${highlight ? "text-[#C1121F]" : "text-emerald-600"}`}
        strokeWidth={2.6}
        aria-hidden="true"
      />
    ) : cell.kind === "no" ? (
      <X className="h-5 w-5 shrink-0 text-[#111111]/30" strokeWidth={2.4} aria-hidden="true" />
    ) : (
      <Minus className="h-5 w-5 shrink-0 text-amber-500" strokeWidth={2.6} aria-hidden="true" />
    );
  const label = cell.kind === "yes" ? "Sim" : cell.kind === "no" ? "Não" : "Parcial";
  return (
    <div className="flex items-start gap-2">
      {icon}
      <span
        className={`text-sm leading-snug ${cell.kind === "no" ? "text-[#111111]/45" : "text-[#111111]/75"} ${highlight ? "font-semibold text-[#111111]" : ""}`}
      >
        <span className="sr-only">
          {label}
          {cell.text ? ": " : ""}
        </span>
        {cell.text ?? ""}
      </span>
    </div>
  );
}

/** Seção "Comparativo" da landing: o Dojo Manager frente aos tipos de sistema usados hoje pelas academias. */
export function Comparison() {
  return (
    <Section
      id="comparativo"
      eyebrow="Comparativo"
      title="Por que academias de luta escolhem o Dojo Manager."
      description="Sistemas de academia comuns foram feitos para a musculação. Apps simples resolvem só o cadastro. A planilha toma o seu tempo. Veja a diferença."
    >
      <FadeIn>
        <div className="overflow-x-auto rounded-3xl border border-black/10 bg-white shadow-sm">
          <table className="w-full min-w-[56rem] border-collapse text-left">
            <caption className="sr-only">
              Comparativo entre o AMT Dojo Manager e outros tipos de sistema para academias
            </caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-10 w-[26%] bg-white px-5 py-5 align-bottom text-sm font-semibold text-[#111111]/55"
                >
                  Recurso
                </th>
                {COLUMNS.map((column) => {
                  const highlight = column.key === "dojo";
                  return (
                    <th
                      key={column.key}
                      scope="col"
                      className={`px-5 py-5 align-bottom ${highlight ? "bg-[#C1121F] text-white" : "text-[#111111]"}`}
                    >
                      <span className="block text-base font-bold leading-tight">
                        {column.title}
                      </span>
                      <span
                        className={`mt-1 block text-xs font-medium ${highlight ? "text-white/80" : "text-[#111111]/50"}`}
                      >
                        {column.hint}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.label} className="border-t border-black/5">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-white px-5 py-3.5 text-sm font-medium text-[#111111]"
                  >
                    {row.label}
                  </th>
                  {row.cells.map((cell, index) => (
                    <td
                      key={index}
                      className={`px-5 py-3.5 align-top ${index === 0 ? "bg-[#C1121F]/[0.04]" : ""}`}
                    >
                      <CellView cell={cell} highlight={index === 0} />
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t border-black/10">
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-white px-5 py-4 text-sm font-semibold text-[#111111]"
                >
                  Preço
                </th>
                {PRICE_ROW.map((price, index) => (
                  <td
                    key={index}
                    className={`px-5 py-4 align-top text-sm ${index === 0 ? "bg-[#C1121F]/[0.04] font-bold text-[#C1121F]" : "text-[#111111]/70"}`}
                  >
                    {price}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mx-auto mt-4 max-w-4xl text-center text-xs leading-relaxed text-[#111111]/50">
          Comparação por tipo de sistema, feita a partir dos sites oficiais de 17 sistemas de gestão
          para academias e lutas vendidos no Brasil, consultados em dezembro de 2026. Recursos e
          preços de cada empresa podem variar e mudar: confirme com o fornecedor. Recursos do Dojo
          Manager conforme o plano escolhido.
        </p>
      </FadeIn>
    </Section>
  );
}
