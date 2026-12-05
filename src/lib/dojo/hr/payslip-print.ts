/**
 * Documentos da folha para imprimir ou salvar em PDF, no padrão de documento da academia: holerite, recibo de
 * bolsa/RPA, aviso e recibo de férias, recibo de 13º e termo de rescisão. Usa a cópia gravada no fechamento
 * (snapshot), então a reimpressão sai igual à original mesmo se o cadastro mudar depois.
 */
import { escapeHtml, openBrandedPrintDocument, type PrintBranding } from "@/lib/dojo/print-document";
import { employmentLabel, type CalcResult } from "./payroll-calc";

const brl = (n: number) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const num = (n: number) => Number(n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const br = (d?: string | null) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—");
const monthName = (m: string) =>
  new Date(`${m}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const ROLE: Record<string, string> = {
  teacher: "Professor", instructor: "Instrutor", assistant: "Auxiliar", receptionist: "Recepção",
  finance: "Financeiro", admin: "Administrador", manager: "Gerente", other: "Colaborador",
};

export type PayslipDoc = {
  preview: boolean;
  kind?: string;
  period_start?: string | null;
  period_end?: string | null;
  competence: string;
  pay_date: string | null;
  paid_at: string | null;
  calc: CalcResult;
  snapshot: any;
};

export function printPayslip(doc: PayslipDoc, branding?: PrintBranding) {
  const s = doc.snapshot ?? {};
  const m = s.member ?? {};
  const co = s.company ?? {};
  const cfg = s.config ?? {};
  const c = doc.calc;
  const isRecibo = c.document === "recibo";
  const kind = doc.kind ?? "monthly";
  const title = s.title ?? "Recibo de pagamento";
  const ref = kind === "vacation" ? `Gozo: <b>${escapeHtml(br(doc.period_start))} a ${escapeHtml(br(doc.period_end))}</b>`
    : kind.startsWith("thirteenth") ? `Ano: <b>${escapeHtml(doc.competence.slice(0, 4))}</b>`
      : kind === "termination" ? `Afastamento: <b>${escapeHtml(br(doc.period_end))}</b>`
        : `Competência: <b>${escapeHtml(monthName(doc.competence))}</b>`;
  const info = Array.isArray(c.info) ? c.info : [];
  const infoBox = info.length ? `
    <div class="box grid">
      ${info.map(([k, v]) => `<div class="${String(v).length > 28 ? "wide" : ""}"><div class="lbl">${escapeHtml(k)}</div><div class="val">${escapeHtml(v)}</div></div>`).join("")}
    </div>` : "";
  const declaration = kind === "vacation"
    ? "Recebi o aviso de férias e a importância líquida discriminada neste recibo, referente às férias acima."
    : kind === "termination"
      ? "Recebi as verbas rescisórias discriminadas neste termo. A quitação vale só para as parcelas e valores aqui especificados (art. 477, §2º, da CLT)."
      : "Declaro ter recebido a importância líquida discriminada neste recibo.";
  const fine = Number(c.employer?.fine || 0);
  const e = (v: unknown) => escapeHtml(v == null || v === "" ? "—" : String(v));

  const address = [
    [co.address, co.address_number].filter(Boolean).join(", "), co.address_complement, co.neighborhood,
    [co.city, co.state].filter(Boolean).join("/"), co.zip ? `CEP ${co.zip}` : null,
  ].filter(Boolean).join(" · ");

  const rows = c.items.map((i) => `
    <tr>
      <td class="c">${e(i.code)}</td>
      <td>${e(i.label)}</td>
      <td class="r">${e(i.ref ?? "")}</td>
      <td class="r">${i.type === "earning" ? num(i.amount) : ""}</td>
      <td class="r">${i.type === "deduction" ? num(i.amount) : ""}</td>
    </tr>`).join("");

  const pay = cfg.pix_key
    ? `PIX ${e(cfg.pix_key)}`
    : [cfg.bank_name, cfg.bank_agency ? `ag. ${cfg.bank_agency}` : null, cfg.bank_account ? `cc ${cfg.bank_account}` : null].filter(Boolean).map((x) => escapeHtml(String(x))).join(" · ") || "—";

  const bases = c.withholds ? `
    <table class="bases">
      <tr>
        <th>Base INSS</th><th>INSS</th><th>Base FGTS</th><th>${kind === "termination" ? "FGTS da rescisão" : kind === "monthly" ? "FGTS do mês" : "FGTS"}</th><th>Base IRRF</th><th>Faixa IRRF</th>${fine ? "<th>Multa do FGTS</th>" : ""}
      </tr>
      <tr>
        <td>${num(c.baseInss)}</td><td>${num(c.inss)}</td><td>${num(c.baseFgts)}</td><td>${num(c.fgts)}</td>
        <td>${num(c.baseIrrf)}</td><td>${c.irrfRate ? `${String(c.irrfRate).replace(".", ",")}%` : "Isento"}${c.irrfMethod === "simplified" ? " (desc. simplificado)" : ""}</td>${fine ? `<td>${num(fine)}</td>` : ""}
      </tr>
    </table>` : "";

  const body = `
  <style>
    .hl { font-size: 11.5px; color: #111; }
    .hl .box { border: 1px solid #222; border-radius: 4px; padding: 8px 10px; margin-bottom: 8px; }
    .hl .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px 12px; }
    .hl .grid .wide { grid-column: span 2; }
    .hl .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .06em; color: #555; }
    .hl .val { font-weight: 600; }
    .hl .head { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
    .hl .head h2 { margin: 0; font-size: 14px; }
    .hl table.items { width: 100%; border-collapse: collapse; }
    .hl table.items th, .hl table.items td { border: 1px solid #222; padding: 4px 6px; }
    .hl table.items th { background: #f2f2f2; font-size: 10px; text-transform: uppercase; }
    .hl table.items td.c { text-align: center; width: 44px; }
    .hl td.r, .hl th.r { text-align: right; white-space: nowrap; }
    .hl table.items tbody tr { height: 20px; }
    .hl .tot td { font-weight: 700; background: #fafafa; }
    .hl .net { display: flex; justify-content: flex-end; gap: 16px; align-items: center; margin-top: 6px; }
    .hl .net .v { font-size: 16px; font-weight: 800; border: 2px solid #111; padding: 4px 12px; border-radius: 4px; }
    .hl table.bases { width: 100%; border-collapse: collapse; margin-top: 8px; }
    .hl table.bases th, .hl table.bases td { border: 1px solid #222; padding: 3px 6px; text-align: center; font-size: 10.5px; }
    .hl table.bases th { background: #f2f2f2; font-size: 9px; text-transform: uppercase; }
    .hl .sign { display: flex; gap: 24px; margin-top: 28px; }
    .hl .sign div { flex: 1; border-top: 1px solid #111; padding-top: 4px; font-size: 10px; text-align: center; }
    .hl .preview { border: 2px dashed #c00; color: #c00; text-align: center; font-weight: 700; padding: 6px; margin-bottom: 8px; letter-spacing: .08em; }
  </style>
  <div class="hl">
    ${doc.preview ? `<div class="preview">PRÉVIA — DOCUMENTO AINDA NÃO FECHADO, NÃO VALE COMO RECIBO</div>` : ""}
    <div class="box head">
      <div>
        <div class="lbl">Empregador</div>
        <div class="val">${e(co.legal_name || co.trade_name)}</div>
        <div>CNPJ ${e(co.cnpj)}</div>
        <div>${escapeHtml(address || "—")}</div>
      </div>
      <div style="text-align:right">
        <h2>${escapeHtml(title)}</h2>
        <div>${ref}</div>
        <div>Vínculo: ${escapeHtml(employmentLabel(cfg.employment_type))}</div>
      </div>
    </div>
    <div class="box grid">
      <div class="wide"><div class="lbl">${isRecibo ? "Favorecido" : "Colaborador"}</div><div class="val">${e(m.full_name)}</div></div>
      <div><div class="lbl">CPF</div><div class="val">${e(m.cpf || cfg.tax_id)}</div></div>
      <div><div class="lbl">Cargo</div><div class="val">${e(ROLE[m.role] ?? m.role)}</div></div>
      ${isRecibo ? "" : `
      <div><div class="lbl">CBO</div><div class="val">${e(m.cbo)}</div></div>
      <div><div class="lbl">PIS/PASEP</div><div class="val">${e(m.pis_pasep)}</div></div>
      <div><div class="lbl">CTPS</div><div class="val">${e([m.ctps_number, m.ctps_series].filter(Boolean).join(" / "))}</div></div>
      <div><div class="lbl">Admissão</div><div class="val">${e(br(m.admission_date))}</div></div>`}
    </div>
    ${infoBox}
    <table class="items">
      <thead><tr><th>Cód.</th><th style="text-align:left">Descrição</th><th class="r">Referência</th><th class="r">Vencimentos</th><th class="r">Descontos</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot>
        <tr class="tot"><td colspan="3" class="r">Totais</td><td class="r">${num(c.gross)}</td><td class="r">${num(c.totalDeductions)}</td></tr>
      </tfoot>
    </table>
    <div class="net"><span>Valor líquido a receber</span><span class="v">${brl(c.net)}</span></div>
    ${bases}
    <div class="box grid" style="margin-top:8px">
      <div><div class="lbl">Data de pagamento</div><div class="val">${e(br(doc.paid_at ?? doc.pay_date))}${doc.paid_at ? " (pago)" : ""}</div></div>
      <div class="wide"><div class="lbl">Forma de pagamento</div><div class="val">${pay}</div></div>
      <div><div class="lbl">Jornada</div><div class="val">${cfg.weekly_hours ? `${e(cfg.weekly_hours)} h/semana` : "—"}</div></div>
    </div>
    <p style="margin-top:14px">${escapeHtml(declaration)}</p>
    <div class="sign">
      <div>Data</div>
      ${kind === "termination" || kind === "vacation" ? `<div>${e(co.legal_name || co.trade_name)}<br/>Empregador</div>` : ""}
      <div>${e(m.full_name)}<br/>Assinatura</div>
    </div>
  </div>`;

  openBrandedPrintDocument({
    branding,
    title: kind === "monthly"
      ? `${isRecibo ? "Recibo" : "Holerite"} — ${m.full_name ?? ""} — ${doc.competence.slice(5, 7)}/${doc.competence.slice(0, 4)}`
      : `${title} — ${m.full_name ?? ""}`,
    subtitle: kind === "monthly" ? `${title} · ${monthName(doc.competence)}` : title,
    bodyHtml: body,
    footerLeft: doc.preview ? "Prévia" : "Documento da folha de pagamento",
    marginMm: 12,
    showPageNumbers: false,
  });
}
