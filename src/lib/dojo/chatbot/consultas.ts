// Chatbot da academia — as respostas das Consultas (bloco "Consulta ao sistema" do fluxo), montadas com os dados
// de verdade já carregados pelo servidor (chatbot.server.ts). Função pura, a mesma no simulador do editor (navegador)
// e no WhatsApp da academia: o motor (@amtsistemas/atendimento) chama o resolvedor e continua o fluxo.
//
// Regras (docs/chatbot/escopo.md): aluno ou responsável reconhecido pelo celular vê só os próprios dados (responsável
// vê os filhos); nunca CPF, RG, endereço nem dado de outro aluno. Aluno com acesso bloqueado (cancelado ou trancado,
// a regra dos helpers de identidade) é tratado como interessado, menos na mensalidade em aberto. Os números saem das
// mesmas regras do sistema: grade (weeklyGrade), preço do plano (planPriceLabel), graduação
// (graduation-progress.ts), recesso (recess.ts). Nada aqui inventa valor.
import type { Acao, RespostaConsulta, ResolverConsulta, TipoChave } from "@amtsistemas/atendimento";
import type { FonteConsulta } from "@amtsistemas/atendimento/react";
import {
  planPriceLabel,
  reais,
  weeklyGrade,
  type SiteClass,
  type SitePlan,
  type SiteUnit,
} from "@/lib/dojo/site/site-data";

export const FONTES_CHATBOT: readonly FonteConsulta[] = [
  {
    fonte: "mensalidade",
    nome: "Mensalidade e PIX",
    ajuda:
      "Mensalidades em aberto do aluno (ou dos filhos do responsável), com o PIX da academia no valor certo. Número sem cadastro segue por Sem cadastro; tudo pago, por Nada encontrado.",
  },
  {
    fonte: "horarios",
    nome: "Horários e turmas",
    ajuda: "A grade das turmas ativas, dia a dia. No recesso, avisa o recesso no lugar da grade.",
  },
  {
    fonte: "graduacao",
    nome: "Graduação",
    ajuda:
      "Faixa, grau e quanto falta para a próxima graduação, pela mesma regra da tela de Graduações. Sem faixa registrada segue por Nada encontrado.",
  },
  {
    fonte: "planos",
    nome: "Planos e valores",
    ajuda: "Os planos ativos com o valor e a taxa de matrícula. Sem plano cadastrado segue por Nada encontrado.",
  },
  {
    fonte: "experimental",
    nome: "Pedir aula experimental",
    ajuda:
      "Registra o pedido de aula experimental com as respostas {nome_completo}, {idade} e {dia_aula} das Perguntas antes deste bloco e avisa a academia.",
  },
];

export const FONTES_IDS: readonly string[] = FONTES_CHATBOT.map((f) => f.fonte);

export type FaturaChatbot = {
  id: string;
  /** Reais. */
  valor: number;
  /** AAAA-MM-DD. */
  vencimento: string;
  descricao: string | null;
  /** Página da cobrança (/dojo/pay/<id>). */
  link: string;
  /** Entra no PIX da academia (a forma de pagamento do tipo aceita PIX e não é cobrança do Asaas). */
  noPix: boolean;
};

export type GraduacaoChatbot = {
  faixa: string;
  grau: number;
  criterio: string;
  minAulas: number | null;
  minMeses: number | null;
  aulas: number;
  meses: number;
  apto: boolean;
};

export type AlunoChatbot = {
  id: string;
  nome: string;
  /** Cancelado ou trancado: só a mensalidade em aberto. */
  bloqueado: boolean;
  faturas: FaturaChatbot[];
  graduacao: GraduacaoChatbot | null;
};

export type PixChatbot = {
  copiaECola: string;
  chave: string;
  tipoChave: TipoChave;
  valorCentavos: number;
  /** A baixa sai sozinha quando o comprovante confere (extras.native_billing.proof_auto_approve). */
  baixaAutomatica: boolean;
};

export type DadosChatbot = {
  academia: { nome: string };
  turmas: SiteClass[];
  unidades: SiteUnit[];
  planos: SitePlan[];
  /** Recesso em andamento ou o próximo em até 15 dias (recess.ts). */
  recesso: { titulo: string; inicio: string; fim: string; ativo: boolean } | null;
  /** null = número sem cadastro na academia. */
  contato: { alunos: AlunoChatbot[]; pix: PixChatbot | null } | null;
};

const dia = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const primeiro = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;
const texto = (t: string): Acao => ({ tipo: "texto", texto: t });
const SEM_CADASTRO =
  "Não encontrei um cadastro com este número de WhatsApp. Se você é aluno(a) ou responsável, peça para a academia conferir o celular na ficha 🙂";

function proximoDia(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function mensalidade(d: DadosChatbot, hoje: string): RespostaConsulta {
  if (!d.contato || !d.contato.alunos.length) return { situacao: "sem_cadastro", acoes: [texto(SEM_CADASTRO)] };
  const varios = d.contato.alunos.length > 1;
  const linhas: string[] = [];
  let total = 0;
  const foraDoPix: FaturaChatbot[] = [];
  for (const a of d.contato.alunos) {
    for (const f of [...a.faturas].sort((x, y) => x.vencimento.localeCompare(y.vencimento))) {
      total += f.valor;
      const quando = f.vencimento < hoje ? `venceu ${dia(f.vencimento)} (em atraso)` : `vence ${dia(f.vencimento)}`;
      const oque = [varios ? primeiro(a.nome) : null, f.descricao || "Mensalidade"].filter(Boolean).join(" — ");
      linhas.push(`• ${oque}: ${reais(f.valor)}, ${quando}`);
      if (!f.noPix) foraDoPix.push(f);
    }
  }
  if (!linhas.length) {
    const quem = varios ? "Nenhuma mensalidade em aberto" : `${primeiro(d.contato.alunos[0].nome)} não tem mensalidade em aberto`;
    return { situacao: "vazio", acoes: [texto(`Tudo em dia por aqui: ${quem} 🙌`)] };
  }
  const acoes: Acao[] = [
    texto(`${linhas.length > 1 ? "Mensalidades em aberto" : "Mensalidade em aberto"}:\n${linhas.join("\n")}${linhas.length > 1 ? `\nTotal: ${reais(total)}` : ""}`),
  ];
  const pix = d.contato.pix;
  if (pix) {
    acoes.push(texto(`Para pagar ${reais(pix.valorCentavos / 100)}, é só usar o PIX abaixo 👇`));
    acoes.push({
      tipo: "pix",
      copiaECola: pix.copiaECola,
      chave: pix.chave,
      tipoChave: pix.tipoChave,
      valorCentavos: pix.valorCentavos,
      enviarQr: true,
      enviarCopiaECola: true,
      enviarChave: false,
    });
    acoes.push(
      texto(
        pix.baixaAutomatica
          ? "Depois de pagar, mande o comprovante aqui que a baixa sai na hora."
          : "Depois de pagar, mande o comprovante aqui para a academia confirmar.",
      ),
    );
  }
  for (const f of foraDoPix) acoes.push(texto(`Para pagar ${f.descricao || "a cobrança"} de ${reais(f.valor)}: ${f.link}`));
  return { situacao: "ok", acoes, variaveis: { total_aberto: reais(total) } };
}

function horarios(d: DadosChatbot): RespostaConsulta {
  const avisoRecesso = d.recesso?.ativo
    ? `A academia está em recesso (${d.recesso.titulo}) até ${dia(d.recesso.fim)}. As aulas voltam em ${dia(proximoDia(d.recesso.fim))} 🙂`
    : null;
  const porUnidade =
    d.unidades.length > 1
      ? d.unidades.map((u) => ({ titulo: u.name, grade: weeklyGrade(d.turmas, u.id) }))
      : [{ titulo: null as string | null, grade: weeklyGrade(d.turmas) }];
  const blocos = porUnidade
    .filter((u) => u.grade.length)
    .map((u) => {
      const dias = u.grade.map(
        (g) =>
          `*${g.label}*\n${g.items.map((i) => `${i.start}–${i.end} ${i.name}${i.name === i.modalityLabel ? "" : ` (${i.modalityLabel})`}`).join("\n")}`,
      );
      return [u.titulo ? `📍 ${u.titulo}` : null, ...dias].filter(Boolean).join("\n\n");
    });
  // No recesso: o aviso e, logo depois, a grade que vale na volta.
  if (avisoRecesso)
    return {
      situacao: "ok",
      acoes: blocos.length
        ? [texto(avisoRecesso), texto(`Horários das aulas na volta:\n\n${blocos.join("\n\n")}`)]
        : [texto(avisoRecesso)],
    };
  if (!blocos.length)
    return { situacao: "vazio", acoes: [texto("A grade de horários ainda não foi cadastrada. A equipe te passa os horários.")] };
  const acoes: Acao[] = [texto(`Horários das aulas:\n\n${blocos.join("\n\n")}`)];
  if (d.recesso && !d.recesso.ativo)
    acoes.push(
      texto(`Atenção: recesso (${d.recesso.titulo}) de ${dia(d.recesso.inicio)} a ${dia(d.recesso.fim)}, sem aulas nesses dias.`),
    );
  return { situacao: "ok", acoes };
}

function linhaGraduacao(a: AlunoChatbot, g: GraduacaoChatbot): string {
  // Sempre com o nome: quem escreve muitas vezes é o responsável, e irmãos vêm na mesma resposta.
  const faixa = `*${primeiro(a.nome)}* está na faixa ${g.faixa}${g.grau > 0 ? `, ${g.grau}º grau` : ""}.`;
  if (g.criterio !== "classes" && g.criterio !== "time")
    return `${faixa}\nA próxima graduação é ${g.criterio === "evaluation" ? "por avaliação" : "por mérito"}: quem decide é o professor.`;
  if (g.minAulas == null && g.minMeses == null)
    return `${faixa}\nDesde a última graduação: ${g.aulas} aulas. A academia ainda não definiu a meta para a próxima.`;
  const desde = `Desde a última graduação: ${g.aulas} ${g.aulas === 1 ? "aula" : "aulas"} e ${g.meses} ${g.meses === 1 ? "mês" : "meses"}.`;
  if (g.apto) return `${faixa}\n${desde}\nJá cumpriu o que a academia pede para a próxima 🥋 A data da graduação é a academia que marca.`;
  const faltam = [
    g.minAulas != null && g.aulas < g.minAulas ? `${g.minAulas - g.aulas} ${g.minAulas - g.aulas === 1 ? "aula" : "aulas"}` : null,
    g.minMeses != null && g.meses < g.minMeses ? `${g.minMeses - g.meses} ${g.minMeses - g.meses === 1 ? "mês" : "meses"}` : null,
  ].filter(Boolean);
  return `${faixa}\n${desde}\nPara a próxima: faltam ${faltam.join(" e ")}.`;
}

function graduacao(d: DadosChatbot): RespostaConsulta {
  const alunos = d.contato?.alunos.filter((a) => !a.bloqueado) ?? [];
  if (!alunos.length) return { situacao: "sem_cadastro", acoes: [texto(SEM_CADASTRO)] };
  const comFaixa = alunos.filter((a) => a.graduacao);
  if (!comFaixa.length)
    return {
      situacao: "vazio",
      acoes: [texto("Ainda não há faixa registrada no cadastro. A equipe confere para você 🙂")],
    };
  return {
    situacao: "ok",
    acoes: [texto(comFaixa.map((a) => linhaGraduacao(a, a.graduacao!)).join("\n\n"))],
    variaveis: comFaixa.length === 1 ? { faixa: comFaixa[0].graduacao!.faixa } : undefined,
  };
}

function planos(d: DadosChatbot): RespostaConsulta {
  if (!d.planos.length)
    return { situacao: "vazio", acoes: [texto("Os valores a equipe passa para você em seguida 🙂")] };
  const linhas = d.planos.map((p) => {
    const { price, period } = planPriceLabel(p);
    const taxa = p.enrollmentFee ? ` + matrícula de ${reais(p.enrollmentFee)}` : "";
    return `• *${p.name}*: ${price} ${period}${taxa}${p.description ? `\n  ${p.description.slice(0, 160)}` : ""}`;
  });
  return { situacao: "ok", acoes: [texto(`Planos da ${d.academia.nome}:\n${linhas.join("\n")}`)] };
}

function experimental(d: DadosChatbot, v: Readonly<Record<string, string>>): RespostaConsulta {
  const nome = (v.nome_completo ?? "").trim();
  const dados: Record<string, string> = {};
  if (nome) dados.nome = nome.slice(0, 200);
  if (v.idade?.trim()) dados.idade = v.idade.trim().slice(0, 20);
  if (v.dia_aula?.trim()) dados.dia = v.dia_aula.trim().slice(0, 80);
  const quando = dados.dia ? ` para ${dados.dia}` : "";
  return {
    situacao: "ok",
    acoes: [
      texto(
        `Pronto${nome ? `, ${primeiro(nome)}` : ""}! Sua aula experimental${quando} ficou pedida. A ${d.academia.nome} confirma o horário por aqui 🥋`,
      ),
      { tipo: "sistema", fonte: "experimental", dados },
    ],
  };
}

/** Resposta de uma fonte; null = fonte que este sistema não conhece (o motor chama a equipe). */
export function responderConsulta(
  d: DadosChatbot,
  fonte: string,
  variaveis: Readonly<Record<string, string>>,
  hoje: string,
): RespostaConsulta | null {
  switch (fonte) {
    case "mensalidade":
      return mensalidade(d, hoje);
    case "horarios":
      return horarios(d);
    case "graduacao":
      return graduacao(d);
    case "planos":
      return planos(d);
    case "experimental":
      return experimental(d, variaveis);
    default:
      return null;
  }
}

/** Resolvedor síncrono para o motor, com os dados já carregados. `hoje` = AAAA-MM-DD em Brasília. */
export function criarResolver(d: DadosChatbot, hoje: string): ResolverConsulta {
  return (fonte, variaveis) => responderConsulta(d, fonte, variaveis, hoje);
}
