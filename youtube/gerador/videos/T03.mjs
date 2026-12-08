// T03 · Calculadora de ticket médio grátis (roteiro: youtube/roteiros/T03-calculadora-de-ticket-medio.md).
// Página pública: sem login e sem gravar nada no banco. Valores de exemplo, iguais aos do roteiro.
//
// Cada bloco é um capítulo: `fala` é o texto que o André narra no estúdio, `alvo` a duração sem narração (rascunho),
// `passos` o que o robô faz na tela. As `pausa(n)` crescem para o vídeo acompanhar a narração.

const cartao = (h, rotulo) => h.texto(rotulo).locator("..");

export default {
  codigo: "T03",
  titulo: "Calculadora de ticket médio grátis",
  serie: "Ferramentas grátis",
  url: "https://amtdojomanager.com.br/ferramentas/calculadora-ticket-medio",
  thumbnail: { linhas: ["Quanto", "cobrar?"], captura: "resultadoB" },
  shorts: [
    { id: "S1", bloco: "resultado-a", titulo: "Academia cheia e no vermelho?", rodape: "Calculadora grátis: link no comentário fixado" },
  ],

  async preparar(h) {
    await h.ir(this.url);
  },

  blocos: [
    {
      id: "gancho",
      capitulo: "Quanto cada aluno precisa pagar?",
      alvo: 17,
      fala: "Quanto cada aluno precisa pagar para a sua academia fechar o mês no azul? Essa calculadora responde em dois minutos. É grátis, não precisa de cadastro, e nada do que você digita é salvo ou enviado.",
      async passos(h) {
        await h.pausa(1);
        await h.destacar(h.page.getByRole("heading", { level: 1 }), "");
        await h.pausa(3);
        await h.limpar();
        await h.destacar(h.texto("Ferramenta gratuita"), "Grátis e sem cadastro");
        await h.pausa(3);
        await h.limpar();
      },
    },
    {
      id: "onde-fica",
      capitulo: "Onde fica a calculadora",
      alvo: 13,
      fala: "Ela fica no site do Dojo Manager, em ferramentas, e o link direto está na descrição. São duas partes: o seu ticket médio de hoje e o ticket médio ideal.",
      async passos(h) {
        await h.pausa(2);
        await h.destacar(h.texto("Parte A — Meu ticket médio atual"), "Parte A");
        await h.pausa(2);
        await h.destacar(h.texto("Parte B — Meu ticket médio ideal"), "Parte B");
        await h.pausa(2);
        await h.limpar();
      },
    },
    {
      id: "parte-a",
      capitulo: "Parte A: ticket médio atual",
      alvo: 32,
      fala: "Na parte A, use os números reais do último mês. Aqui vai um exemplo: a academia recebeu onze mil e duzentos reais, tem oitenta alunos pagantes e gastou doze mil no mês, somando aluguel, energia, salários e todo o resto.",
      async passos(h) {
        await h.destacar(h.texto("Use os valores reais do último mês."), "");
        await h.pausa(2);
        await h.limpar();
        await h.digitar(h.campo("Receita mensal recebida"), "1120000");
        await h.pausa(2);
        await h.digitar(h.campo("Alunos pagantes no mês"), "80");
        await h.pausa(2);
        await h.digitar(h.campo("Despesas mensais totais"), "1200000");
        await h.pausa(2);
      },
    },
    {
      id: "resultado-a",
      capitulo: "O resultado da parte A",
      alvo: 25,
      fala: "Olha o resultado. O ticket médio é de cento e quarenta reais, mas para cobrir as despesas cada aluno precisaria pagar cento e cinquenta. A academia parece cheia e fecha o mês oitocentos reais no vermelho. São dez reais por aluno.",
      async passos(h) {
        await h.destacar(cartao(h, "Ticket médio atual"), "Ticket médio");
        await h.pausa(3);
        await h.limpar();
        await h.destacar(cartao(h, "Valor por aluno para cobrir despesas"), "Para empatar");
        await h.pausa(3);
        await h.limpar();
        await h.destacar(cartao(h, "Resultado operacional estimado"), "No vermelho");
        await h.pausa(3);
        await h.limpar();
      },
    },
    {
      id: "parte-b-despesas",
      capitulo: "Parte B: despesas e meta de lucro",
      alvo: 38,
      fala: "Agora a parte B: quanto cobrar para cobrir os custos e ainda sobrar o que você quer. Separe as despesas fixas, nove mil reais no exemplo, das variáveis, três mil. Na meta de lucro, o que você quer que sobre por mês, incluindo o seu pró-labore se ele não estiver nas despesas: três mil. E nas taxas, os impostos e as taxas de pagamento que ainda não entraram nas despesas: quatro por cento.",
      async passos(h) {
        await h.destacar(h.texto("Parte B — Meu ticket médio ideal"), "");
        await h.pausa(2);
        await h.limpar();
        await h.digitar(h.campo("Despesas fixas mensais"), "900000");
        await h.pausa(1);
        await h.digitar(h.campo("Despesas variáveis mensais"), "300000");
        await h.pausa(2);
        await h.digitar(h.campo("Meta de lucro operacional mensal"), "300000");
        await h.pausa(2);
        await h.digitar(h.campo("Taxas sobre o faturamento"), "4");
        await h.pausa(2);
      },
    },
    {
      id: "parte-b-grade",
      capitulo: "Parte B: grade de horários",
      alvo: 22,
      fala: "Depois, a grade: vinte aulas por semana, vinte vagas em média por aula, cada aluno treina três vezes por semana, e hoje são oitenta alunos pagantes.",
      async passos(h) {
        await h.digitar(h.campo("Aulas por semana"), "20");
        await h.pausa(1);
        await h.digitar(h.campo("Vagas médias por aula"), "20");
        await h.pausa(1);
        await h.digitar(h.campo("Aulas frequentadas por aluno/semana"), "3");
        await h.pausa(1);
        await h.digitar(h.campo("Alunos pagantes atuais"), "80");
        await h.pausa(1);
      },
    },
    {
      id: "resultado-b",
      capitulo: "O ticket médio ideal",
      alvo: 38,
      fala: "A grade comporta cento e trinta e três alunos, bem mais do que os oitenta de hoje. Para empatar, cada aluno precisaria pagar cento e cinquenta e seis reais. Para bater a meta, cento e noventa e cinco: cinquenta e cinco reais acima do ticket atual. E repara: quando a grade comporta muito mais gente do que você tem, o problema pode ser encher os horários, e não só o preço.",
      async passos(h) {
        await h.destacar(cartao(h, "Capacidade teórica"), "Cabe na grade");
        await h.pausa(3);
        await h.limpar();
        await h.destacar(cartao(h, "Ticket de equilíbrio"), "Para empatar");
        await h.pausa(2);
        await h.limpar();
        await h.destacar(cartao(h, "Ticket médio ideal"), "Para bater a meta");
        await h.pausa(2);
        await h.limpar();
        await h.destacar(cartao(h, "Diferença vs. ticket atual (Parte A)"), "Acima de hoje");
        await h.pausa(2);
        await h.limpar();
        await h.capturar("resultadoB", cartao(h, "Ticket médio ideal").locator(".."));
        await h.destacar(cartao(h, "Capacidade teórica"), "Encher os horários");
        await h.pausa(3);
        await h.limpar();
      },
    },
    {
      id: "o-que-fazer",
      capitulo: "O que fazer com o resultado",
      alvo: 18,
      fala: "E o que fazer com o resultado? Se a diferença é pequena, um reajuste anual resolve, e tem vídeo sobre isso no canal. Se é grande, vale rever as despesas, encher os horários vazios e oferecer planos trimestrais ou anuais.",
      async passos(h) {
        await h.destacar(h.page.getByText(/ajuste médio necessário/).first(), "");
        await h.pausa(4);
        await h.limpar();
        await h.pausa(2);
      },
    },
    {
      id: "fechamento",
      capitulo: "Teste o Dojo Manager",
      alvo: 20,
      fala: "Essa é uma das ferramentas grátis do Dojo Manager. Se você quiser acompanhar receita, despesas e inadimplência todo mês, sem planilha, o sistema tem catorze dias grátis, sem cartão. Os dois links estão na descrição. E na quinta: os cinco números que todo dono de academia deveria olhar todo mês.",
      async passos(h) {
        await h.destacar(h.texto("Quer profissionalizar a gestão do seu dojo?").locator(".."), "");
        await h.pausa(2);
        await h.limpar();
        await h.moverPara(h.texto("Conhecer o Dojo Manager"));
        await h.pausa(4);
      },
    },
  ],
};
