// Chatbot da academia — modelo pronto de atendimento para academia de luta (funciona ao ligar; o dono ajusta no
// editor). Menu com as Consultas ao sistema (mensalidade e PIX, horários, graduação, planos), a aula experimental
// (3 perguntas e o pedido registrado) e "falar com a equipe". Função pura.
import { organizar, type Bloco, type Fluxo } from "@amtsistemas/atendimento";

const MAIS = "mais";
const MENU = "menu";
const EQUIPE = "equipe";

function consulta(id: string, fonte: string): Bloco {
  return { id, tipo: "consulta", fonte, proximo: MAIS, vazio: MAIS, semCadastro: MAIS };
}

export function fluxoModeloAcademia(): Fluxo {
  const blocos: Bloco[] = [
    { id: "inicio", tipo: "inicio", gatilho: "qualquer", palavras: [], proximo: "boas_vindas" },
    {
      id: "boas_vindas",
      tipo: "mensagem",
      texto: "Olá, {nome}! Aqui é o atendimento da {empresa} 🥋",
      proximo: MENU,
    },
    {
      id: MENU,
      tipo: "menu",
      titulo: "Menu principal",
      texto: "Como posso ajudar? Responda com o número:",
      opcoes: [
        { id: "o_mens", rotulo: "Mensalidade e PIX", palavras: ["mensalidade", "pagar", "pix", "boleto"], proximo: "c_mensalidade" },
        { id: "o_hor", rotulo: "Horários das aulas", palavras: ["horario", "horarios", "grade"], proximo: "c_horarios" },
        { id: "o_grad", rotulo: "Graduação e faixa", palavras: ["graduacao", "faixa", "grau"], proximo: "c_graduacao" },
        { id: "o_planos", rotulo: "Planos e valores", palavras: ["valor", "valores", "preco", "plano", "planos"], proximo: "c_planos" },
        { id: "o_exp", rotulo: "Aula experimental", palavras: ["experimental", "conhecer", "primeira aula"], proximo: "p_nome" },
        { id: "o_equipe", rotulo: "Falar com a equipe", palavras: ["atendente", "pessoa", "professor"], proximo: EQUIPE },
      ],
      textoInvalido: "Não entendi 🙂 Responda com o número de uma das opções:",
      tentativas: 3,
    },
    consulta("c_mensalidade", "mensalidade"),
    consulta("c_horarios", "horarios"),
    consulta("c_graduacao", "graduacao"),
    consulta("c_planos", "planos"),
    {
      id: "p_nome",
      tipo: "pergunta",
      titulo: "Experimental: nome",
      texto: "Que ótimo! Qual é o nome completo de quem vai treinar?",
      variavel: "nome_completo",
      validacao: "texto",
      tentativas: 3,
      proximo: "p_idade",
    },
    {
      id: "p_idade",
      tipo: "pergunta",
      titulo: "Experimental: idade",
      texto: "E qual a idade?",
      variavel: "idade",
      validacao: "numero",
      tentativas: 3,
      proximo: "p_dia",
    },
    {
      id: "p_dia",
      tipo: "pergunta",
      titulo: "Experimental: dia",
      texto: "Qual dia e período você prefere? Ex.: segunda à noite",
      variavel: "dia_aula",
      validacao: "texto",
      tentativas: 3,
      proximo: "c_experimental",
    },
    { id: "c_experimental", tipo: "consulta", fonte: "experimental", proximo: "fim_experimental" },
    { id: "fim_experimental", tipo: "encerrar", texto: "Até breve! 👊" },
    {
      id: MAIS,
      tipo: "menu",
      titulo: "Mais alguma coisa?",
      texto: "Posso ajudar em mais alguma coisa?",
      opcoes: [
        { id: "m_menu", rotulo: "Voltar ao menu", palavras: ["menu", "voltar"], proximo: MENU },
        { id: "m_equipe", rotulo: "Falar com a equipe", palavras: ["atendente", "pessoa", "professor"], proximo: EQUIPE },
        { id: "m_fim", rotulo: "Não, obrigado", palavras: ["nao", "so isso", "obrigado"], proximo: "fim" },
      ],
      textoInvalido: "Não entendi 🙂 Responda com o número de uma das opções:",
      tentativas: 2,
      proximoInvalido: "fim",
    },
    {
      id: EQUIPE,
      tipo: "transferir",
      texto: "Já chamei alguém da equipe da {empresa}. Aguarde um pouquinho 🙂",
    },
    { id: "fim", tipo: "encerrar", texto: "Obrigado pelo contato! Bons treinos 👊" },
  ];
  return organizar({ versao: 1, blocos });
}

/** Fluxo em branco no jeito do Dojo: Início → boas-vindas → menu com "Falar com a equipe". */
export function fluxoEmBrancoAcademia(): Fluxo {
  const blocos: Bloco[] = [
    { id: "inicio", tipo: "inicio", gatilho: "qualquer", palavras: [], proximo: "boas_vindas" },
    { id: "boas_vindas", tipo: "mensagem", texto: "Olá, {nome}! Aqui é o atendimento da {empresa} 🥋", proximo: MENU },
    {
      id: MENU,
      tipo: "menu",
      texto: "Como posso ajudar? Responda com o número:",
      opcoes: [{ id: "o_equipe", rotulo: "Falar com a equipe", palavras: [], proximo: EQUIPE }],
      textoInvalido: "Não entendi 🙂 Responda com o número de uma das opções:",
      tentativas: 3,
    },
    { id: EQUIPE, tipo: "transferir", texto: "Já chamei alguém da equipe da {empresa}. Aguarde um pouquinho 🙂" },
  ];
  return organizar({ versao: 1, blocos });
}
