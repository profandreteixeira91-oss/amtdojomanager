/**
 * Comprovante de PIX enviado pelo aluno ou responsável (WhatsApp, página da
 * cobrança ou app do aluno): leitura do texto e conferência com as cobranças
 * em aberto. Funções puras, sem dependências — o servidor
 * (`payment-proofs.server.ts`) só transcreve o arquivo e grava o resultado.
 *
 * O que confere a baixa automática:
 *  - ID da transação (end-to-end, "E" + ISPB + data/hora + 11 caracteres) no
 *    formato do Banco Central, com a data batendo com a do comprovante, e
 *    nunca usado antes na academia;
 *  - recebedor: nome do titular ou chave PIX da academia no comprovante;
 *  - valor: igual a uma cobrança em aberto ou à soma de algumas (irmãos);
 *  - data: de até 60 dias atrás, nunca no futuro.
 * Faltou qualquer item: o comprovante vai para "A conferir" e o dono decide.
 */

export type ParsedProof = {
  /** Parece um comprovante de PIX (tem "pix" e um valor). */
  looksLikePix: boolean;
  amount: number | null;
  /** Data do pagamento (AAAA-MM-DD), do texto ou do ID da transação. */
  paidDate: string | null;
  /** Hora do pagamento (HH:MM), quando o comprovante traz. */
  paidTime: string | null;
  e2eId: string | null;
};

export type ProofInvoice = {
  id: string;
  amount: number;
  due_date: string;
};

export type ProofAcademy = {
  holderName: string | null;
  pixKey: string | null;
};

export type ProofChecks = {
  e2e_found: boolean;
  e2e_date_matches: boolean;
  e2e_unused: boolean;
  receiver_matches: boolean;
  amount_matches: boolean;
  date_ok: boolean;
};

export type ProofEvaluation = {
  invoiceIds: string[];
  checks: ProofChecks;
  /** Todos os itens conferem: pode dar baixa sem o dono. */
  allOk: boolean;
  /** Motivo, em português, quando algo não confere (vai para o dono). */
  reason: string | null;
};

const MONTHS: Record<string, number> = {
  jan: 1,
  fev: 2,
  mar: 3,
  abr: 4,
  mai: 5,
  jun: 6,
  jul: 7,
  ago: 8,
  set: 9,
  out: 10,
  nov: 11,
  dez: 12,
};

/** Minúsculas, sem acento e sem pontuação repetida: base das comparações. */
export function foldText(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function money(raw: string): number | null {
  const n = Number(raw.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

function iso(y: number, m: number, d: number): string | null {
  if (!(y >= 2020 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** ID end-to-end do PIX: E + ISPB (8 dígitos) + AAAAMMDDHHMM + 11 caracteres. */
const E2E_RE = /E\d{8}(20\d{6})(\d{4})[A-Za-z0-9]{11}/;

export function findE2eId(text: string): string | null {
  const direct = text.match(new RegExp(`\\b${E2E_RE.source}\\b`));
  if (direct) return direct[0];
  // Comprovantes quebram o ID em linhas ou com espaços.
  const compact = text.replace(/[\s\-.]+/g, "");
  const m = compact.match(E2E_RE);
  return m ? m[0] : null;
}

/** Data (AAAA-MM-DD) gravada no ID end-to-end. */
export function e2eDate(e2e: string): string | null {
  const m = e2e.match(E2E_RE);
  if (!m) return null;
  const d = m[1];
  return iso(Number(d.slice(0, 4)), Number(d.slice(4, 6)), Number(d.slice(6, 8)));
}

function findAmount(text: string): number | null {
  const lines = text.split(/\n/);
  const valueRe = /R\$\s*([\d.]+,\d{2})/g;
  // 1º: linha que fala de valor (e não de tarifa, saldo ou limite).
  for (const line of lines) {
    const f = foldText(line);
    if (
      !/valor|total|pago|transferid|enviad/.test(f) ||
      /tarifa|saldo|limite|desconto|juros/.test(f)
    )
      continue;
    const m = [...line.matchAll(valueRe)];
    if (m.length) {
      const v = money(m[0][1]);
      if (v) return v;
    }
    // "Valor" numa linha e o número na seguinte.
  }
  for (let i = 0; i < lines.length - 1; i++) {
    const f = foldText(lines[i]).trim();
    if (/^valor( (pago|da transferencia|do pix|transferido|enviado))?:?$/.test(f)) {
      const m = lines[i + 1].match(/(?:R\$\s*)?([\d.]+,\d{2})/);
      if (m) {
        const v = money(m[1]);
        if (v) return v;
      }
    }
  }
  // 2º: o maior valor em R$ do comprovante.
  let best: number | null = null;
  for (const m of text.matchAll(valueRe)) {
    const v = money(m[1]);
    if (v && (best == null || v > best)) best = v;
  }
  return best;
}

function findDate(text: string): { date: string | null; time: string | null } {
  let date: string | null = null;
  const num = text.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/);
  if (num) {
    const y = num[3].length === 2 ? 2000 + Number(num[3]) : Number(num[3]);
    date = iso(y, Number(num[2]), Number(num[1]));
  }
  if (!date) {
    const f = foldText(text);
    const named = f.match(
      /\b(\d{1,2})\s*(?:de\s*)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?\s*(?:de\s*)?(\d{4})\b/,
    );
    if (named) date = iso(Number(named[3]), MONTHS[named[2]], Number(named[1]));
  }
  const t = text.match(/\b([01]\d|2[0-3])[:h]([0-5]\d)(?::[0-5]\d)?\b/);
  return { date, time: t ? `${t[1]}:${t[2]}` : null };
}

export function parseProofText(text: string): ParsedProof {
  const clean = String(text ?? "").replace(/\r/g, "");
  const e2eId = findE2eId(clean);
  const amount = findAmount(clean);
  const { date, time } = findDate(clean);
  const fromE2e = e2eId ? e2eDate(e2eId) : null;
  const folded = foldText(clean);
  return {
    looksLikePix: /\bpix\b/.test(folded) && amount != null,
    amount,
    paidDate: date ?? fromE2e,
    paidTime: time,
    e2eId,
  };
}

/** Palavras do nome que identificam alguém (sem "da", "de", "ltda"...). */
function nameTokens(name: string): string[] {
  const stop = new Set([
    "da",
    "de",
    "do",
    "das",
    "dos",
    "e",
    "ltda",
    "me",
    "eireli",
    "epp",
    "sa",
    "s",
  ]);
  return foldText(name)
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !stop.has(t));
}

/**
 * O comprovante mostra a academia como recebedora: a chave PIX completa, ou o
 * nome do titular (bancos abreviam o meio do nome, então basta o primeiro e o
 * último nome, ou 2/3 das palavras).
 */
export function receiverMatches(text: string, academy: ProofAcademy): boolean {
  const folded = foldText(text).replace(/[^a-z0-9@. ]/g, " ");
  const key = String(academy.pixKey ?? "").trim();
  if (key) {
    const digits = key.replace(/\D/g, "");
    const keyFolded = foldText(key);
    if (key.includes("@") && folded.includes(keyFolded)) return true;
    if (
      /^[0-9a-f-]{32,36}$/i.test(key) &&
      folded.replace(/\s/g, "").includes(keyFolded.replace(/-/g, ""))
    )
      return true;
    if (digits.length >= 11 && folded.replace(/\D/g, "").includes(digits)) return true;
  }
  const tokens = nameTokens(String(academy.holderName ?? ""));
  if (tokens.length === 0) return false;
  const words = new Set(folded.split(/\s+/));
  const hits = tokens.filter((t) => words.has(t)).length;
  if (tokens.length === 1) return hits === 1;
  const firstLast = words.has(tokens[0]) && words.has(tokens[tokens.length - 1]);
  return firstLast || hits / tokens.length >= 2 / 3;
}

const cents = (v: number) => Math.round(v * 100);

/**
 * Cobranças pagas pelo valor do comprovante: uma (a de vencimento mais antigo
 * com esse valor), todas em aberto juntas, ou a menor combinação de até 4
 * (irmãos). Nada bate: lista vazia.
 */
export function matchInvoicesByAmount(amount: number, invoices: ProofInvoice[]): string[] {
  const target = cents(amount);
  const sorted = [...invoices].sort((a, b) => a.due_date.localeCompare(b.due_date));
  const single = sorted.find((i) => cents(i.amount) === target);
  if (single) return [single.id];
  if (sorted.length > 1 && sorted.reduce((s, i) => s + cents(i.amount), 0) === target)
    return sorted.map((i) => i.id);
  const pool = sorted.slice(0, 12);
  for (let size = 2; size <= Math.min(4, pool.length); size++) {
    const pick: number[] = [];
    const found = (function search(start: number, sum: number): boolean {
      if (pick.length === size) return sum === target;
      for (let i = start; i < pool.length; i++) {
        pick.push(i);
        if (search(i + 1, sum + cents(pool[i].amount))) return true;
        pick.pop();
      }
      return false;
    })(0, 0);
    if (found) return pick.map((i) => pool[i].id);
  }
  return [];
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function evaluateProof(opts: {
  text: string;
  parsed: ParsedProof;
  invoices: ProofInvoice[];
  academy: ProofAcademy;
  /** O ID da transação já foi usado em outro comprovante da academia. */
  e2eAlreadyUsed: boolean;
  today: string;
}): ProofEvaluation {
  const { parsed } = opts;
  const invoiceIds =
    parsed.amount != null ? matchInvoicesByAmount(parsed.amount, opts.invoices) : [];
  const e2eDay = parsed.e2eId ? e2eDate(parsed.e2eId) : null;
  const paid = parsed.paidDate;
  const checks: ProofChecks = {
    e2e_found: !!parsed.e2eId && !!e2eDay,
    // O ID usa o horário de Brasília ou UTC, conforme o banco: aceita 1 dia de diferença.
    e2e_date_matches:
      !!e2eDay && !!paid && e2eDay >= addDays(paid, -1) && e2eDay <= addDays(paid, 1),
    e2e_unused: !!parsed.e2eId && !opts.e2eAlreadyUsed,
    receiver_matches: receiverMatches(opts.text, opts.academy),
    amount_matches: invoiceIds.length > 0,
    date_ok: !!paid && paid <= addDays(opts.today, 1) && paid >= addDays(opts.today, -60),
  };
  let reason: string | null = null;
  if (!parsed.looksLikePix) reason = "Não parece um comprovante de PIX.";
  else if (opts.e2eAlreadyUsed)
    reason = "Este comprovante (mesmo ID da transação) já foi enviado antes.";
  else if (!checks.amount_matches)
    reason =
      parsed.amount != null
        ? `O valor do comprovante (R$ ${parsed.amount.toFixed(2).replace(".", ",")}) não bate com as cobranças em aberto.`
        : "Não foi possível ler o valor do comprovante.";
  else if (!checks.receiver_matches)
    reason = "O recebedor do comprovante não é a chave PIX ou o titular cadastrado da academia.";
  else if (!checks.e2e_found) reason = "O comprovante não mostra o ID da transação do PIX.";
  else if (!checks.e2e_date_matches)
    reason = "A data do comprovante não bate com o ID da transação.";
  else if (!checks.date_ok) reason = "A data do pagamento está fora do período esperado.";
  const allOk = parsed.looksLikePix && Object.values(checks).every(Boolean);
  return { invoiceIds, checks, allOk, reason: allOk ? null : reason };
}
