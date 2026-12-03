/**
 * Mecanismo do Assistente virtual: encontra no banco de respostas (answers.ts) a entrada da pergunta do dono.
 * Sem IA e sem servidor: busca por termos com peso (IDF), sinônimos, correção de erros de digitação e
 * comparação com as variações de pergunta de cada entrada. Funções puras.
 *
 * Resultado:
 *  - "answer": certeza suficiente → mostra a resposta;
 *  - "choose": dois ou mais assuntos empatados → "Você quis dizer…?";
 *  - "none": nada parecido → sugestões e Suporte;
 *  - "smalltalk": saudação, agradecimento, "quem é você".
 */

import { ANSWERS, answerById, type AnswerEntry } from "./answers";

export type AssistantReply =
  | { kind: "answer"; entry: AnswerEntry }
  | { kind: "choose"; options: AnswerEntry[] }
  /** `near`: as sugestões são assuntos parecidos com a pergunta (senão, sugestões gerais da tela). */
  | { kind: "none"; suggestions: AnswerEntry[]; near: boolean }
  | { kind: "smalltalk"; text: string };

// ───────────────────────── Texto ─────────────────────────

const STOPWORDS = new Set(
  (
    "a o e de da do das dos em no na nos nas num numa um uma uns umas para pra pro por pelo pela com sem que se eu " +
    "meu minha meus minhas seu sua seus suas ao aos as os ou mas como onde quando qual quais quem porque por que " +
    "sobre isso esse essa este esta ele ela eles elas voce voces me te lhe nao sim ja tem ter ser estar sao foi vai " +
    "fazer faco faz feito posso pode podem consigo conseguir quero queria gostaria preciso precisa tenho la aqui ai " +
    "mais muito muita tudo todo todos toda todas outro outra cada ola oi bom boa dia tarde noite obrigado obrigada " +
    "favor dojo manager amt academia tipo coisa entao agora ja jeito forma dar da dou"
  ).split(" "),
);

/** Palavra (sem acento) → palavra que aparece no banco. */
const SYNONYMS: Record<string, string> = {
  diploma: "certificado",
  diplomas: "certificado",
  salario: "folha",
  salarios: "folha",
  holerite: "folha",
  faltou: "substituir",
  luz: "despesa",
  agua: "despesa",
  aluguel: "despesa",
  gasto: "despesa",
  gastos: "despesa",
  fornecedor: "despesa",
  devendo: "inadimplentes",
  devedor: "inadimplentes",
  devedores: "inadimplentes",
  inadimplente: "inadimplentes",
  caloteiro: "inadimplentes",
  checkin: "check",
  chekin: "check",
  cheking: "check",
  checking: "check",
  chequin: "check",
  chek: "check",
  zap: "whatsapp",
  zapzap: "whatsapp",
  wpp: "whatsapp",
  whats: "whatsapp",
  whatsap: "whatsapp",
  watsapp: "whatsapp",
  watzap: "whatsapp",
  gympas: "gympass",
  gimpass: "gympass",
  quimono: "kimono",
  quimonos: "kimono",
  kimonos: "kimono",
  aplicativo: "app",
  aplicativos: "app",
  prof: "professor",
  instrutor: "professor",
  sensei: "professor",
  mestre: "professor",
  deletar: "excluir",
  logar: "entrar",
  logotipo: "logo",
  logomarca: "logo",
  frequencia: "presenca",
  dashboard: "painel",
};

/** Minúsculas, sem acentos e sem pontuação. */
export function foldText(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Radical simples: 5 primeiras letras (aluno/alunos, mensalidade/mensalidades, cadastro/cadastrar). */
function stem(w: string) {
  return w.length > 5 ? w.slice(0, 5) : w;
}

function words(s: string): string[] {
  return foldText(s)
    .split(" ")
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w))
    .map((w) => SYNONYMS[w] ?? w);
}

function levenshtein(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

// ───────────────────────── Índice ─────────────────────────

type Indexed = {
  entry: AnswerEntry;
  /** Termos de cada variação de pergunta. */
  questions: Set<string>[];
  allQuestions: Set<string>;
  tema: Set<string>;
  answer: Map<string, number>;
};

type Index = { docs: Indexed[]; idf: Map<string, number>; vocab: Map<string, number> };

let cached: Index | null = null;

function buildIndex(): Index {
  if (cached) return cached;
  const vocab = new Map<string, number>();
  const addVocab = (text: string) => {
    for (const w of words(text)) vocab.set(w, (vocab.get(w) ?? 0) + 1);
  };
  const docs: Indexed[] = ANSWERS.map((entry) => {
    entry.perguntas.forEach(addVocab);
    addVocab(entry.resposta);
    const questions = entry.perguntas.map((q) => new Set(words(q).map(stem)));
    const answer = new Map<string, number>();
    for (const t of words(entry.resposta).map(stem)) answer.set(t, (answer.get(t) ?? 0) + 1);
    return {
      entry,
      questions,
      allQuestions: new Set(questions.flatMap((q) => [...q])),
      tema: new Set(words(entry.tema).map(stem)),
      answer,
    };
  });
  const df = new Map<string, number>();
  for (const d of docs) {
    for (const t of new Set([...d.allQuestions, ...d.tema, ...d.answer.keys()])) df.set(t, (df.get(t) ?? 0) + 1);
  }
  const idf = new Map<string, number>();
  for (const [t, n] of df) idf.set(t, Math.log(1 + docs.length / n));
  cached = { docs, idf, vocab };
  return cached;
}

/** Corrige palavras que não existem no banco pela mais parecida (erro de digitação). */
function correct(word: string, vocab: Map<string, number>) {
  if (vocab.has(word) || word.length < 4 || /\d/.test(word)) return word;
  const max = word.length >= 7 ? 2 : 1;
  let best = word;
  let bestDist = max + 1;
  let bestFreq = 0;
  for (const [v, freq] of vocab) {
    if (v.length < 3) continue;
    const d = levenshtein(word, v, max);
    if (d < bestDist || (d === bestDist && freq > bestFreq)) {
      best = v;
      bestDist = d;
      bestFreq = freq;
    }
  }
  return bestDist <= max ? best : word;
}

function queryTerms(text: string, idx: Index) {
  return Array.from(new Set(words(text).map((w) => stem(correct(w, idx.vocab)))));
}

type Scored = { entry: AnswerEntry; score: number };

function rank(text: string): { hits: Scored[]; weight: number } {
  const idx = buildIndex();
  const q = queryTerms(text, idx).filter((t) => idx.idf.has(t));
  const weight = q.reduce((n, t) => n + (idx.idf.get(t) ?? 0), 0);
  if (!q.length) return { hits: [], weight: 0 };
  const hits: Scored[] = [];
  for (const d of idx.docs) {
    let s = 0;
    for (const t of q) {
      const w = idx.idf.get(t) ?? 0;
      if (d.allQuestions.has(t)) s += 3 * w;
      else if (d.tema.has(t)) s += 1.5 * w;
      const n = d.answer.get(t) ?? 0;
      if (n) s += w * Math.min(1 + Math.log(n), 2);
    }
    if (s <= 0) continue;
    // Quão perto a pergunta está de uma das variações (Jaccard com peso IDF).
    let best = 0;
    for (const P of d.questions) {
      let inter = 0;
      let pw = 0;
      for (const t of P) pw += idx.idf.get(t) ?? 0;
      for (const t of q) if (P.has(t)) inter += idx.idf.get(t) ?? 0;
      const j = inter / (weight + pw - inter || 1);
      if (j > best) best = j;
    }
    hits.push({ entry: d.entry, score: s * (0.6 + best) });
  }
  hits.sort((a, b) => b.score - a.score);
  return { hits, weight };
}

// ───────────────────────── Resposta ─────────────────────────

const GREETING = /^(oi+|ola|opa|e ai|eai|bom dia|boa tarde|boa noite|hey|hello|tudo bem|tudo bom)\b/;
const THANKS = /\b(obrigad[oa]|valeu|vlw|brigad[oa]|agradeco|show|perfeito|otimo|beleza|blz|entendi|ok)\b/;
const WHO = /\b(quem e voce|quem voce e|voce e (um )?(robo|humano|ia|bot|pessoa)|e uma ia|e um robo|seu nome)\b/;
const HERE = /\b(tela|aqui|pagina|isso|esta tela|nessa tela|nesta tela)\b/;

/** Limiares calibrados com os casos de teste (H:/temp/assistente/avaliacao.ts). */
const MIN_SCORE = 9;
const MIN_COVER = 1.6;
const TIE = 0.82;

function decide(text: string): Extract<AssistantReply, { kind: "answer" | "choose" }> | null {
  const { hits, weight } = rank(text);
  const top = hits[0];
  if (!top || top.score < MIN_SCORE || top.score / Math.max(weight, 1) < MIN_COVER) return null;
  const close = hits.filter((h, i) => i > 0 && h.score >= top.score * TIE).slice(0, 2);
  if (close.length === 0) return { kind: "answer", entry: top.entry };
  return { kind: "choose", options: [top.entry, ...close.map((h) => h.entry)] };
}

/** Entradas cuja tela é a aberta agora (rota mais específica primeiro). */
export function entriesForRoute(route: string, limit = 4): AnswerEntry[] {
  const matches = ANSWERS.filter(
    (e) => e.tela && e.tela !== "/dojo/app" && (route === e.tela || route.startsWith(e.tela + "/")),
  );
  matches.sort((a, b) => (b.tela?.length ?? 0) - (a.tela?.length ?? 0));
  return matches.slice(0, limit);
}

const GENERAL = ["cadastrar-aluno", "dar-baixa", "checkin-config", "app-acesso", "comecar"];

/** Perguntas sugeridas ao abrir o chat: as da tela aberta primeiro, depois as gerais. */
export function suggestionsFor(route: string, limit = 4): AnswerEntry[] {
  const list = [...entriesForRoute(route, limit), ...GENERAL.map(answerById).filter((e): e is AnswerEntry => !!e)];
  return Array.from(new Map(list.map((e) => [e.id, e])).values()).slice(0, limit);
}

/**
 * Responde uma pergunta. `previous` é a pergunta anterior do dono: se a atual sozinha não basta
 * ("e para menor de idade?"), tenta de novo com as duas juntas.
 */
export function reply(question: string, opts: { route?: string; previous?: string } = {}): AssistantReply {
  const folded = foldText(question);
  const route = opts.route ?? "";
  const short = folded.split(" ").length <= 5;

  if (WHO.test(folded)) {
    return {
      kind: "smalltalk",
      text: "Sou o assistente do AMT Dojo Manager. Respondo dúvidas sobre como usar o sistema com um banco de respostas preparado pela equipe AMT (não sou uma pessoa nem uma IA). Para falar com alguém da AMT, abra um chamado em [Suporte](/dojo/app/support).",
    };
  }

  const direct = decide(question);
  if (direct?.kind === "answer") return direct;

  if (short && !direct) {
    if (GREETING.test(folded)) {
      return { kind: "smalltalk", text: "Olá! Em que posso ajudar? Pergunte, por exemplo, “como cadastro um aluno?” ou “como dou baixa numa mensalidade?”." };
    }
    if (THANKS.test(folded)) {
      return { kind: "smalltalk", text: "Por nada! Se surgir outra dúvida sobre o sistema, é só perguntar." };
    }
  }

  if (opts.previous) {
    const combined = decide(`${opts.previous} ${question}`);
    if (combined?.kind === "answer" && (!direct || direct.options.some((o) => o.id === combined.entry.id))) {
      return combined;
    }
  }

  if (direct) return direct;

  if (route && HERE.test(folded)) {
    const here = entriesForRoute(route);
    if (here.length === 1) return { kind: "answer", entry: here[0] };
    if (here.length > 1) return { kind: "choose", options: here.slice(0, 4) };
  }

  // Sem certeza: oferece o que chegou mais perto (se houver) e as sugestões da tela.
  const { hits } = rank(question);
  const near = hits.slice(0, 3).filter((h) => h.score >= MIN_SCORE / 2).map((h) => h.entry);
  return near.length
    ? { kind: "none", suggestions: near, near: true }
    : { kind: "none", suggestions: suggestionsFor(route, 3), near: false };
}

export { answerById };
