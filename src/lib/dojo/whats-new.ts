/**
 * Novidades do Dojo Manager para o dono (janela "Novidades", aberta uma vez por pacote e pelo item
 * "Novidades" da sidebar, em Ajuda).
 *
 * Ao lançar recurso que o dono percebe, crie um pacote novo NO TOPO de `WHATS_NEW` com `id` novo (data do
 * lançamento; um segundo pacote no mesmo dia leva sufixo, como `2026-12-10-indicacao`): a janela abre sozinha
 * uma vez para cada dono cuja conta é anterior ao pacote e mostra só o pacote do topo. Só descreva o
 * que já está em produção, com os nomes de tela e botão de hoje (como o Assistente virtual).
 */

export type WhatsNewItem = {
  title: string;
  text: string;
  /** Tela do painel (rota) que o botão "Abrir" leva. */
  to?: string;
  search?: Record<string, string>;
  /** Página pública (abre em nova aba). */
  href?: string;
  /** Destaque "Novo" (o que acabou de sair). */
  fresh?: boolean;
};

export type WhatsNewSection = { title: string; items: WhatsNewItem[] };

export type WhatsNewRelease = {
  /** Identificador do pacote: a data do lançamento (AAAA-MM-DD). */
  id: string;
  title: string;
  intro: string;
  sections: WhatsNewSection[];
};

const DECEMBER: WhatsNewRelease = {
  id: "2026-12-10",
  title: "Novidades de dezembro",
  intro:
    "Reunimos aqui tudo o que mudou no Dojo Manager neste mês. Os itens marcados como “Novo” acabaram de chegar.",
  sections: [
    {
      title: "Financeiro",
      items: [
        {
          title: "Contas a receber reúne todas as cobranças",
          text: "Mensalidades e Cobranças viraram uma tela só. Filtre por tipo (mensalidades, taxas, vendas…), veja por aluno ou em lista e acompanhe Recebido, Em aberto e Vencido do mês.",
          to: "/dojo/app/finance",
          search: { secao: "receivables" },
          fresh: true,
        },
        {
          title: "Formas de pagamento por tipo de cobrança",
          text: "Saíram dos Planos e foram para Financeiro › Formas de pagamento. Escolha o que aceitar em mensalidades, taxa de matrícula, taxa de graduação, vendas e outras cobranças.",
          to: "/dojo/app/finance",
          search: { secao: "formas-de-pagamento" },
          fresh: true,
        },
        {
          title: "Pagamento de contas com detalhes",
          text: "Em Contas a pagar, “Pagar” registra a data, a forma, juros ou multa, desconto, a conta de onde saiu o dinheiro e o comprovante.",
          to: "/dojo/app/finance",
          search: { secao: "payables" },
          fresh: true,
        },
        {
          title: "Alertas de atraso levam às faturas",
          text: "Na página inicial, os avisos de faturas em atraso abrem direto a lista das vencidas.",
          to: "/dojo/app",
          fresh: true,
        },
        {
          title: "Corrigir recebimento e enviar cobrança pelo WhatsApp",
          text: "Troque a forma ou a data de um recebimento registrado à mão. Com o WhatsApp da academia conectado, a cobrança sai pelo número do dojo, já com o link de pagamento.",
          to: "/dojo/app/finance",
          search: { secao: "receivables" },
        },
        {
          title: "Relatórios por período",
          text: "Escolha o período (atalhos ou De/Até) para todos os relatórios. Novo: Receita por plano.",
          to: "/dojo/app/finance",
          search: { secao: "reports" },
        },
      ],
    },
    {
      title: "App do aluno",
      items: [
        {
          title: "Visual novo e mais rápido no celular",
          text: "Início com a próxima aula, Minhas turmas, vídeos no próprio app e telas redesenhadas, sem rolagem para os lados e com o topo fixo.",
          to: "/dojo/app/student-app-qr",
          fresh: true,
        },
        {
          title: "Certificados e avisos",
          text: "O aluno vê e baixa os certificados pelo app, agora bem mais rápido. Abrir um aviso já o marca como lido (menos os que pedem confirmação de leitura).",
          to: "/dojo/app/announcements",
          fresh: true,
        },
        {
          title: "Check-in só pelas formas que você ligou",
          text: "O app mostra apenas as formas de check-in ativas na academia, e agora existe limite diário de check-ins por aluno em Check-in › Configurações.",
          to: "/dojo/app/checkin",
        },
        {
          title: "Mais privacidade",
          text: "Observações internas, rascunhos de contratos e anotações não aparecem para o aluno. O ranking mostra nome abreviado, e a foto só com autorização.",
        },
      ],
    },
    {
      title: "Alunos, planos e graduações",
      items: [
        {
          title: "Perfil do aluno reorganizado",
          text: "Seis seções (Visão geral, Cadastro, Plano e financeiro, Evolução, Frequência e Anotações), com as mensalidades no próprio perfil: receber, corrigir, enviar e cobrança avulsa.",
          to: "/dojo/app/students",
        },
        {
          title: "Planos reformulados",
          text: "Resumo de como o aluno é cobrado, duplicar plano, plano de bolsista e bloqueio por atraso corrigido: com a regra desligada, ninguém é bloqueado.",
          to: "/dojo/app/plans",
        },
        {
          title: "Graduações e avaliações",
          text: "Filtros por turma e por critério cumprido, trava contra graduação duplicada e avaliações com nota por pesos e eliminatórios, com o resultado visível no app do aluno.",
          to: "/dojo/app/graduations",
        },
      ],
    },
    {
      title: "Equipe",
      items: [
        {
          title: "Folha de pagamento completa",
          text: "Holerite com INSS, IRRF e FGTS, ponto, férias, 13º salário e rescisão. Ao fechar a folha, salários e guias entram em Contas a pagar.",
          to: "/dojo/app/team",
        },
        {
          title: "Ficha do colaborador e Portal da Equipe",
          text: "Ficha nova no padrão da ficha do aluno e permissões simples por módulo: Sem acesso, Consultar ou Registrar.",
          to: "/dojo/app/team",
        },
      ],
    },
    {
      title: "Ajuda e ferramentas",
      items: [
        {
          title: "Assistente virtual na barra lateral",
          text: "Tire dúvidas sobre qualquer tela em Ajuda › Assistente virtual, logo abaixo do Tutorial guiado.",
        },
        {
          title: "Ferramentas gratuitas",
          text: "Cronômetro de rounds (com modo TV), gerador de chaves de luta e grade de horários em imagem para story e feed.",
          href: "/ferramentas/cronometro-de-rounds",
        },
        {
          title: "Logo no tema escuro",
          text: "No tema escuro, o logo do Dojo Manager agora tem fundo transparente e letras brancas.",
          fresh: true,
        },
      ],
    },
  ],
};

export const WHATS_NEW: WhatsNewRelease[] = [
  {
    // Mesmo dia do chatbot: a janela mostra só o pacote do topo, então a turma reservada entrou neste pacote (id novo
    // para abrir de novo para quem já tinha visto o do chatbot, que era "2027-01-01-chatbot").
    id: "2027-01-01-turma-reservada",
    title: "Novidades: chatbot da academia e turma reservada",
    intro:
      "Um robô que atende no WhatsApp da academia com o menu que você monta e responde com os dados do sistema. Não usa IA: responde só o que está no fluxo e nos seus dados. E agora você escolhe quais turmas aparecem para o público.",
    sections: [
      {
        title: "Comercial › Chatbot",
        items: [
          {
            title: "Modelo pronto e editor de fluxograma",
            text: "Clique em “Usar o modelo pronto”: o menu já vem com Mensalidade e PIX, Horários das aulas, Graduação e faixa, Planos e valores, Aula experimental e Falar com a equipe. Ajuste os textos arrastando os blocos e publique.",
            to: "/dojo/app/chatbot",
            fresh: true,
          },
          {
            title: "Respostas com os dados de verdade",
            text: "O aluno (ou o responsável) é reconhecido pelo celular da ficha: recebe a mensalidade em aberto com o PIX da sua chave, a grade (no recesso, o aviso da volta e a grade), a faixa e o que falta para a próxima graduação. Os planos de R$ 0, como bolsa, não aparecem. Quem pede aula experimental vira aluno experimental e você recebe o aviso.",
            to: "/dojo/app/chatbot",
            fresh: true,
          },
          {
            title: "Teste antes de ligar",
            text: "No editor, clique em “Testar” e escolha um aluno: o simulador responde como o robô responderia para ele, sem mandar nada.",
            to: "/dojo/app/chatbot",
            fresh: true,
          },
          {
            title: "Você assume quando quiser",
            text: "Respondeu pelo celular da academia ou pela tela Conversas, o robô para naquela conversa (pelo tempo que você escolher) e volta quando você devolve. Ele nunca começa conversa, e as cobranças automáticas continuam como são.",
            to: "/dojo/app/chatbot/conversas",
            fresh: true,
          },
          {
            title: "Incluso no Premium",
            text: "No Premium o robô no WhatsApp vem incluso. No Essencial e no Profissional ele é uma assinatura à parte de R$ 49,90 por mês ou R$ 499 por ano. Montar e testar é livre em todos os planos.",
            to: "/dojo/app/chatbot",
            fresh: true,
          },
        ],
      },
      {
        title: "Turmas",
        items: [
          {
            title: "Turma reservada: fora do site e do chatbot",
            text: "Aula particular com o nome do aluno não precisa aparecer para o público. Edite a turma e desligue “Mostrar no site e no chatbot”: ela sai da grade do Site da academia e dos horários do Chatbot e continua normal na agenda, na presença e no app de quem está nela.",
            to: "/dojo/app/classes",
            fresh: true,
          },
        ],
      },
    ],
  },
  {
    id: "2026-12-31-editor-site",
    title: "Novidade: editor completo do site da academia",
    intro:
      "O Site da academia ganhou um editor no jeito dos construtores de site: várias páginas, colunas, imagens e textos livres e cores por seção.",
    sections: [
      {
        title: "Site da academia",
        items: [
          {
            title: "Várias páginas",
            text: "O site já sai com Início, A academia, Horários, Planos e Contato, cada uma com o seu endereço (como /horarios). Na aba Páginas, crie páginas novas, mude o nome e escolha o que aparece no menu.",
            to: "/dojo/app/site",
            fresh: true,
          },
          {
            title: "Imagens, textos e botões onde quiser",
            text: "Na aba Adicionar, arraste para a prévia um título, texto, imagem, botão, vídeo do YouTube ou Vimeo, lista, citação, número, espaço ou divisor. Monte seções de 1 a 4 colunas.",
            to: "/dojo/app/site",
            fresh: true,
          },
          {
            title: "Cores e fundo por seção",
            text: "Clique numa seção e abra Estilo: fundo com cor, cor principal ou foto, cor do texto e dos títulos, espaço e largura. Cada bloco também tem o seu alinhamento, tamanho e cor.",
            to: "/dojo/app/site",
            fresh: true,
          },
          {
            title: "Escreva direto na prévia e desfaça quando quiser",
            text: "Clique num título ou texto e escreva ali mesmo. Ctrl+Z desfaz e Ctrl+Y refaz. Veja como fica no computador, no tablet e no celular.",
            to: "/dojo/app/site",
            fresh: true,
          },
        ],
      },
    ],
  },
  {
    id: "2026-12-31-site",
    title: "Novidade: o site da sua academia",
    intro:
      "Monte a página da academia na internet em poucos minutos, já com o seu logo, a grade de horários, os planos e o botão de matrícula.",
    sections: [
      {
        title: "Site da academia",
        items: [
          {
            title: "10 modelos prontos com os seus dados",
            text: "Em Comercial › Site da academia, escolha um modelo: ele já vem com o nome, o logo, as cores e as informações da academia. Depois troque à vontade na aba Modelos.",
            to: "/dojo/app/site",
            fresh: true,
          },
          {
            title: "Monte arrastando as seções",
            text: "Na aba Seções, arraste para mudar a ordem, esconda o que não quiser e clique numa seção para trocar textos e fotos. Em Estilo, “Usar as cores do logo” pinta o site com as cores da academia. Veja a prévia no computador e no celular.",
            to: "/dojo/app/site",
            fresh: true,
          },
          {
            title: "Grade, planos e matrícula sempre em dia",
            text: "A grade de horários, os planos, os professores e os contatos vêm do sistema: mudou na Agenda ou nos Planos, o site muda junto. O botão de matrícula leva para a matrícula online.",
            to: "/dojo/app/site",
            fresh: true,
          },
          {
            title: "Endereço próprio na internet",
            text: "O site fica em suaacademia.amtdojomanager.com.br. Montar e ver a prévia é grátis; para publicar, assine o site na aba Publicar (R$ 49,90 por mês ou R$ 499 por ano, no Pix Automático ou no cartão).",
            to: "/dojo/app/site",
            fresh: true,
          },
        ],
      },
    ],
  },
  {
    id: "2026-12-28-assinatura",
    title: "Novidade: assinatura no Pix Automático ou no cartão",
    intro:
      "A mensalidade do Dojo Manager agora tem pagamento próprio da AMT: você autoriza uma vez e ela sai sozinha todo mês.",
    sections: [
      {
        title: "Assinatura",
        items: [
          {
            title: "Pix Automático ou cartão de crédito",
            text: "Em Assinatura, toque em “Assinar” (ou em “Escolher a forma de pagamento”, quando ele aparecer): no Pix Automático você autoriza uma vez no app do banco, sem cartão; no cartão, a cobrança é automática. O valor é sempre o do seu plano.",
            to: "/dojo/app/subscription",
            fresh: true,
          },
          {
            title: "Quem já assina troca na renovação",
            text: "Uma semana antes da sua próxima mensalidade aparece um aviso no topo do painel, com o botão “Ver mensalidade”. É só escolher Pix Automático ou cartão; nada muda no seu acesso.",
            to: "/dojo/app/subscription",
            fresh: true,
          },
          {
            title: "Mês grátis do Indique e ganhe sozinho",
            text: "No plano mensal, cada mês grátis que você ganha indicando outra academia já entra direto: a mensalidade daquele mês vem paga, sem cobrar.",
            to: "/dojo/app/indicacao",
            fresh: true,
          },
        ],
      },
    ],
  },
  {
    id: "2026-12-16-recesso",
    title: "Novidade: recesso da academia",
    intro: "Vai parar nas férias? Cadastre o recesso e o sistema cuida dos avisos e das faltas desses dias.",
    sections: [
      {
        title: "Minha conta",
        items: [
          {
            title: "Recesso",
            text: "Escolha as datas do recesso: os alunos não recebem os lembretes de aula, os avisos de financeiro continuam e as faltas desses dias não contam (na lista de presença o dia vira “R”). O botão “Avisar os alunos” publica o aviso no Quadro de Avisos.",
            to: "/dojo/app/account",
            search: { tab: "recess" },
            fresh: true,
          },
        ],
      },
    ],
  },
  {
    id: "2026-12-15-checkin",
    title: "Novidade: lista de presença em PDF e ausências",
    intro: "O Check-in ganhou a lista de chamada de cada turma, pronta para imprimir, e a lista de quem está faltando muito.",
    sections: [
      {
        title: "Check-in",
        items: [
          {
            title: "Lista de presença",
            text: "Presenças e faltas de cada turma por dia de aula, no dia, na semana, no mês ou no período que você escolher, com o total e a frequência de cada aluno. Clique em “Gerar PDF / imprimir”.",
            to: "/dojo/app/checkin",
            search: { aba: "lista" },
            fresh: true,
          },
          {
            title: "Ausências",
            text: "Quem está sem check-in há 14 dias ou mais (ou o prazo que você escolher) e quem está treinando bem menos que no mês anterior, com a última presença e o atalho para a ficha.",
            to: "/dojo/app/checkin",
            search: { aba: "ausencias" },
            fresh: true,
          },
        ],
      },
    ],
  },
  {
    id: "2026-12-15",
    title: "Novidade: Radar da Academia",
    intro:
      "A página inicial agora mostra, logo no topo, o que pede a sua atenção hoje, com os nomes e o atalho para resolver.",
    sections: [
      {
        title: "Página inicial",
        items: [
          {
            title: "Radar da Academia",
            text: "Mensalidades em atraso, alunos sumidos há 14 dias ou mais, contas a pagar atrasadas e dos próximos 7 dias, comprovantes de PIX a conferir, experimentais para matricular, contratos sem assinatura e os aniversariantes da semana. Toque no nome para abrir a ficha do aluno.",
            to: "/dojo/app",
            fresh: true,
          },
        ],
      },
    ],
  },
  {
    id: "2026-12-14",
    title: "Novidade: baixa automática pelo comprovante do PIX",
    intro:
      "Chega de conferir pagamento um por um: quem paga no PIX da academia manda o comprovante e a mensalidade fica paga sozinha.",
    sections: [
      {
        title: "Cobrança e baixa",
        items: [
          {
            title: "PIX copia e cola no lembrete do WhatsApp",
            text: "Com o WhatsApp da academia conectado e a chave PIX cadastrada, o lembrete de mensalidade leva o PIX copia e cola com o valor, numa mensagem separada para copiar com um toque. Irmãos com o mesmo responsável recebem uma mensagem só, com o total num PIX só.",
            to: "/dojo/app/finance",
            search: { secao: "formas-de-pagamento" },
            fresh: true,
          },
          {
            title: "Comprovante dá baixa sozinho",
            text: "Quem pagou responde o lembrete com o comprovante (ou envia pela página da cobrança ou pelo app do aluno). O sistema confere valor, recebedor e o ID da transação e dá baixa na hora. O que não confere fica em Financeiro › Comprovantes para você aprovar ou recusar com um toque.",
            to: "/dojo/app/finance",
            search: { secao: "comprovantes" },
            fresh: true,
          },
        ],
      },
    ],
  },
  {
    // Segundo pacote do mesmo dia: o sufixo mantém a comparação com a data da conta.
    id: "2026-12-10-indicacao",
    title: "Novidade: Indique e ganhe",
    intro:
      "Agora você ganha 1 mês grátis do Dojo Manager para cada academia que indicar e pagar. Abaixo, também tudo o que mudou em dezembro.",
    sections: [
      {
        title: "Indique e ganhe",
        items: [
          {
            title: "1 mês grátis por academia indicada",
            text: "No menu, abaixo de Painel, está o seu link de indicação. Quem se cadastrar por ele testa grátis por 30 dias (em vez de 14). Quando a academia indicada pagar a primeira mensalidade, você ganha 1 mês grátis, sem limite de indicações.",
            to: "/dojo/app/indicacao",
            fresh: true,
          },
        ],
      },
      ...DECEMBER.sections.map((section) => ({
        ...section,
        items: section.items.map((item) => ({ ...item, fresh: false })),
      })),
    ],
  },
  DECEMBER,
];

/** Pacote mais recente (o que a janela mostra). */
export const LATEST_WHATS_NEW: WhatsNewRelease | undefined = WHATS_NEW[0];
