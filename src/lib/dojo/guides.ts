// Guias para donos de academia (/guias e /guias/<slug>): conteúdo de busca ("como cobrar aluno atrasado", "reajuste
// de mensalidade"...) feito a partir dos roteiros das dicas de gestão do YouTube (youtube/roteiros/G*.md), com o vídeo
// da dica dentro da página. Só dados, sem importar nada do site: seo.ts lê esta lista para o sitemap, o llms.txt e o
// funil de visitas.
//
// Regras: a parte "Como o AMT Dojo Manager ajuda" cita só recursos que existem hoje (nome igual ao do painel); ao
// mudar um texto, atualize `updated`. Vídeo novo entra em `videos` com a data em que fica público (`publishedAt`,
// AAAA-MM-DD): antes dela a página não mostra o vídeo, então dá para cadastrar um vídeo agendado.

export type GuideBlock =
  | { p: string }
  | { ul: string[] }
  | { ol: string[] }
  | { quote: string; label: string }
  | { tip: string }
  | { see: string }
  | { tool: { label: string; href: string; text: string } };

export type GuideVideo = {
  id: string;
  title: string;
  /** Dia em que o vídeo fica público no YouTube (AAAA-MM-DD). */
  publishedAt: string;
  /** Duração ISO 8601 (schema.org VideoObject). */
  duration: string;
};

export type Guide = {
  slug: string;
  /** Título da página (h1). */
  title: string;
  /** <title> da página, até ~60 caracteres (a marca entra no fim). */
  seoTitle: string;
  description: string;
  lead: string;
  published: string;
  updated: string;
  readMinutes: number;
  videos: GuideVideo[];
  sections: Array<{ id: string; title: string; blocks: GuideBlock[] }>;
  system: { text: string[]; links: Array<{ label: string; href: string }> };
  faqs: Array<{ q: string; a: string }>;
  related: string[];
};

const CALCULADORA = {
  label: "Calculadora de ticket médio grátis",
  href: "/ferramentas/calculadora-ticket-medio",
  text: "Descubra quanto cada aluno precisa pagar para a academia fechar no azul. Funciona sem cadastro, e nada do que você digita sai do seu navegador.",
};

const DEMO = { label: "Ver o painel por dentro", href: "/dojo/demonstracao" };
const SISTEMA = {
  label: "Sistema para academia de artes marciais",
  href: "/dojo/sistema-para-academia-de-artes-marciais",
};

export const GUIDES: Guide[] = [
  {
    slug: "graduacao-de-faixas",
    title: "Graduação de faixas sem correria: o checklist do professor",
    seoTitle: "Graduação de faixas na academia: checklist do professor",
    description:
      "Critério, lista de aptos, conversa com quem não vai graduar, taxa, certificados e o dia da cerimônia: o checklist para a graduação de faixas sem correria.",
    lead: "A semana antes da graduação costuma ser a mais corrida do ano: faixa que não chegou, certificado impresso de madrugada, pai perguntando por que o filho não vai trocar de faixa. Com um checklist e um pouco de antecedência, a cerimônia volta a ser só o que ela é: o dia mais bonito do ano no tatame.",
    published: "2027-01-01",
    updated: "2027-01-01",
    readMinutes: 6,
    videos: [
      {
        id: "CXcCiRiJ5QQ",
        title: "Graduação de fim de ano sem correria: o checklist do professor",
        publishedAt: "2026-12-23",
        duration: "PT6M16S",
      },
      {
        id: "XWULu6RoRkI",
        title: "Graduação de faixas: quem está apto e certificados em lote",
        publishedAt: "2027-01-05",
        duration: "PT2M19S",
      },
    ],
    sections: [
      {
        id: "criterio",
        title: "1. Defina o critério antes da lista",
        blocks: [
          {
            p: "Decida como alguém fica apto antes de decidir quem vai graduar. Os critérios mais usados são quatro, e podem ser combinados:",
          },
          {
            ul: [
              "Tempo mínimo na faixa atual.",
              "Número de aulas desde a última graduação.",
              "Avaliação técnica: exame, banca ou observação do professor.",
              "Mérito: a decisão do professor, para o que não cabe em número.",
            ],
          },
          {
            p: "Escreva o critério e conte para os alunos no começo do ano, não na semana da cerimônia. Um formato simples: “da faixa branca para a azul, no mínimo X meses e Y aulas, mais a avaliação”, com os números da sua academia e as regras da federação que você segue.",
          },
          {
            tip: "Critério escrito não tira a sua palavra de professor. Só evita que ela pareça injusta.",
          },
        ],
      },
      {
        id: "lista-de-aptos",
        title: "2. Monte a lista de aptos com 4 a 6 semanas de antecedência",
        blocks: [
          {
            p: "Use a frequência real de cada aluno, não a impressão que você tem da turma. Separe três grupos:",
          },
          {
            ul: [
              "Vai graduar: cumpriu o critério.",
              "Está perto: precisa de mais algumas aulas ou de acertar um ponto técnico.",
              "Ainda não: fica para a próxima graduação.",
            ],
          },
          {
            p: "Quem está perto ganha uma meta clara e com data: “faltam 8 aulas até o dia 20”. Muita gente acelera quando vê o número.",
          },
        ],
      },
      {
        id: "quem-nao-vai-graduar",
        title: "3. Converse antes com quem não vai graduar",
        blocks: [
          {
            p: "A conversa é individual, antes de a lista sair, e nunca em público. No infantil, com os pais. Diga o que falta e quando é a próxima oportunidade.",
          },
          {
            tip: "Graduação adiada com um plano não vira desistência. Adiada sem explicação, muitas vezes vira.",
          },
          { see: "evasao-de-alunos" },
        ],
      },
      {
        id: "data-taxa-convite",
        title: "4. Data, taxa e convite com um mês de antecedência",
        blocks: [
          {
            ul: [
              "Marque data e horário com pelo menos um mês de antecedência.",
              "Faça o infantil primeiro e o adulto depois: criança não aguenta três horas sentada.",
              "Se houver taxa de graduação, diga por escrito o valor, o que ela inclui (faixa, certificado) e o prazo.",
              "Convide as famílias: é o dia em que os pais veem o valor do que pagam o ano inteiro.",
            ],
          },
        ],
      },
      {
        id: "faixas-e-certificados",
        title: "5. Encomende faixas e certificados cedo",
        blocks: [
          {
            p: "Conte as faixas por cor e tamanho a partir da lista de aptos e encomende com folga de prazo. No certificado, confira o nome completo com o cadastro do aluno, a data da graduação e a assinatura.",
          },
        ],
      },
      {
        id: "no-dia",
        title: "6. No dia da cerimônia",
        blocks: [
          {
            ul: [
              "Ordem da cerimônia impressa, com a sequência de chamada.",
              "Uma pessoa da equipe cuidando das faixas e dos certificados na mesma ordem.",
              "Fotos só de quem autorizou o uso de imagem. Para menores, a autorização é do responsável.",
            ],
          },
        ],
      },
      {
        id: "depois",
        title: "7. Depois da graduação",
        blocks: [
          {
            p: "Registre a faixa nova de cada aluno no mesmo dia: o critério da próxima faixa começa a contar dali. Mande os parabéns com a foto e um recado para a família.",
          },
        ],
      },
    ],
    system: {
      text: [
        "O critério de cada faixa fica configurado no sistema: tempo, aulas, avaliação ou mérito. A tela de graduações mostra o progresso de cada aluno e tem o filtro “Critério cumprido”, que lista só quem já atingiu as metas.",
        "Você marca os alunos, registra a faixa nova de todos de uma vez e emite os certificados em lote, com verificação online. A faixa nova aparece no App do Aluno.",
      ],
      links: [SISTEMA, DEMO],
    },
    faqs: [
      {
        q: "Com quanto tempo de antecedência preparar a graduação de faixas?",
        a: "Monte a lista de aptos de 4 a 6 semanas antes e divulgue data, taxa e convite com pelo menos um mês de antecedência. Encomende faixas e certificados logo depois da lista, para não depender de prazo apertado.",
      },
      {
        q: "Qual o melhor critério para graduar um aluno?",
        a: "Não existe um só. As academias combinam tempo mínimo na faixa, número de aulas, avaliação técnica e mérito, respeitando as regras da federação. O importante é que o critério esteja escrito e seja conhecido pelos alunos desde o começo do ano.",
      },
      {
        q: "Como falar com o aluno que não vai graduar?",
        a: "Em particular, antes de a lista ser divulgada, e com os pais no caso das crianças. Explique o que falta e quando será a próxima oportunidade, com uma meta concreta.",
      },
    ],
    related: ["frequencia-e-retencao", "evasao-de-alunos", "indicadores-da-academia"],
  },
  {
    slug: "reajuste-de-mensalidade",
    title: "Reajuste de mensalidade: quanto e como avisar sem perder aluno",
    seoTitle: "Reajuste de mensalidade da academia: quanto e como avisar",
    description:
      "Como calcular o reajuste da mensalidade da academia pelo custo, quando aplicar e um modelo de aviso para os alunos, sem perder aluno.",
    lead: "Muito professor passa dois ou três anos sem mexer na mensalidade, com medo de perder aluno. Enquanto isso, aluguel, energia e o salário da equipe sobem todo ano. Este guia mostra como descobrir quanto reajustar, quando fazer e como avisar sem criar clima ruim.",
    published: "2027-01-01",
    updated: "2027-01-01",
    readMinutes: 5,
    videos: [
      {
        id: "8ji5JXHxI6E",
        title: "Reajuste de mensalidade: quanto e como avisar sem perder aluno",
        publishedAt: "2026-12-30",
        duration: "PT6M12S",
      },
      {
        id: "5is80_HE3g8",
        title: "Quanto cobrar de mensalidade? Calculadora de ticket médio grátis",
        publishedAt: "2026-12-29",
        duration: "PT2M31S",
      },
    ],
    sections: [
      {
        id: "mensalidade-parada",
        title: "Mensalidade parada também custa",
        blocks: [
          {
            p: "A mensalidade que fica parada perde valor todo ano. A diferença sai do seu bolso ou da qualidade da aula: tatame que não é trocado, menos professor, você dando aula cansado.",
          },
          { tip: "Reajustar não é ganância. É manter a academia de pé." },
        ],
      },
      {
        id: "quanto",
        title: "Quanto reajustar: comece pelo custo",
        blocks: [
          {
            ol: [
              "Some as despesas do mês: aluguel, energia, água, salários, manutenção, sistema e impostos.",
              "Divida pelo número de alunos pagantes. Esse é o valor mínimo por aluno só para empatar.",
              "Compare com o seu ticket médio: a receita recebida no mês dividida pelos alunos pagantes.",
            ],
          },
          {
            p: "Um exemplo com números inventados: 80 alunos pagantes e R$ 12 mil de despesas dão R$ 150 por aluno só para empatar. Se o ticket médio está abaixo disso, a academia está no vermelho, mesmo cheia.",
          },
          {
            p: "O preço do concorrente é referência, não regra: a sua estrutura, os seus custos e a sua equipe são outros.",
          },
          { tool: CALCULADORA },
        ],
      },
      {
        id: "todo-ano",
        title: "Reajuste pequeno todo ano dói menos",
        blocks: [
          {
            p: "Um reajuste anual, perto da inflação do período, vira rotina e quase ninguém estranha. Um salto grande depois de três anos parado assusta, mesmo quando é justo.",
          },
        ],
      },
      {
        id: "como-avisar",
        title: "Quando e como avisar os alunos",
        blocks: [
          {
            ul: [
              "Avise com pelo menos 30 dias de antecedência.",
              "Por escrito e também pessoalmente, no fim da aula.",
              "Diga o que mudou nos custos e o que melhorou ou vai melhorar: tatame novo, horário novo, mais um professor.",
              "Quem tem contrato com valor fechado mantém o valor até o fim do contrato.",
            ],
          },
          {
            label: "Modelo de aviso",
            quote:
              "Pessoal, a partir de 1º de fevereiro a mensalidade passa de R$ 150 para R$ 165. É o primeiro reajuste desde 2025 e cobre o aumento do aluguel e da energia. Quem preferir travar o valor atual pode fechar o plano semestral até o dia 31. Qualquer dúvida, fala comigo no fim do treino.",
          },
        ],
      },
      {
        id: "saida",
        title: "Dê uma saída inteligente",
        blocks: [
          {
            p: "Ofereça travar o valor antigo num plano trimestral, semestral ou anual pago antes do reajuste: o aluno economiza e você ganha previsibilidade de caixa.",
          },
          {
            p: "Família com mais de um aluno, bolsistas e casos especiais: decida antes e trate individualmente, nunca no grupo.",
          },
        ],
      },
    ],
    system: {
      text: [
        "No AMT Dojo Manager você acompanha a receita do mês e quem está pagando no painel. O aviso do reajuste pode ser agendado no Quadro de Avisos para sair no dia certo, com notificação no celular de cada aluno.",
        "Os planos trimestral, semestral e anual ficam cadastrados com o valor de cada ciclo, e as mensalidades são geradas sozinhas no dia de vencimento de cada aluno.",
      ],
      links: [SISTEMA, DEMO],
    },
    faqs: [
      {
        q: "Quanto reajustar a mensalidade da academia?",
        a: "Comece pelo custo: some as despesas do mês e divida pelos alunos pagantes para saber o mínimo por aluno. Compare com o ticket médio atual. Reajustes anuais perto da inflação costumam ser mais bem aceitos do que um aumento grande depois de anos parado.",
      },
      {
        q: "Com quanto tempo de antecedência avisar o reajuste?",
        a: "Pelo menos 30 dias antes, por escrito e pessoalmente. Quem tem contrato com valor fechado mantém o valor até o fim do contrato.",
      },
      {
        q: "Como reajustar sem perder alunos?",
        a: "Explique o motivo, avise cedo e ofereça uma saída, como travar o valor antigo num plano mais longo pago antes do reajuste. Casos especiais devem ser tratados individualmente.",
      },
    ],
    related: ["indicadores-da-academia", "cobrar-aluno-atrasado", "comunicacao-com-alunos"],
  },
  {
    slug: "indicadores-da-academia",
    title: "5 números que todo dono de academia deveria olhar todo mês",
    seoTitle: "5 números que todo dono de academia deve olhar todo mês",
    description:
      "Alunos ativos, cancelamentos, inadimplência, ticket médio e frequência: como calcular os 5 indicadores da academia e o sinal de alerta de cada um.",
    lead: "Dá para cuidar de uma academia no feeling: tatame cheio, parece que está tudo bem. O problema é que o feeling não avisa quando o dinheiro começa a faltar ou quando os alunos começam a sumir. Cinco números, uma vez por mês, em 15 minutos, resolvem isso.",
    published: "2027-01-01",
    updated: "2027-01-01",
    readMinutes: 5,
    videos: [
      {
        id: "54JsQs9A1D4",
        title: "5 números que todo dono de academia deveria olhar todo mês",
        publishedAt: "2027-01-07",
        duration: "PT6M19S",
      },
    ],
    sections: [
      {
        id: "alunos-ativos",
        title: "1. Alunos ativos",
        blocks: [
          {
            p: "Conte quem pagou ou está em dia no mês, não quem está na lista de chamada. Olhe o saldo: quantos entraram e quantos saíram. Crescer é entrar mais gente do que sai.",
          },
          { tip: "Sinal de alerta: três meses seguidos com mais saídas do que entradas." },
        ],
      },
      {
        id: "cancelamentos",
        title: "2. Cancelamentos do mês",
        blocks: [
          {
            p: "Divida quantos saíram pelos alunos ativos no começo do mês. E anote o motivo de cada saída: mudança, horário, preço, lesão ou sumiu sem falar nada. O motivo diz o que dá para resolver.",
          },
          {
            tip: "Sinal de alerta: muita saída “sem motivo”. Quase sempre é aluno que foi parando de vir.",
          },
          { see: "evasao-de-alunos" },
        ],
      },
      {
        id: "inadimplencia",
        title: "3. Inadimplência",
        blocks: [
          {
            p: "Some o valor vencido e não pago e quantos alunos estão nessa situação. Inadimplência não é só quem não paga: é também quem paga sempre atrasado e trava o seu caixa.",
          },
          {
            tip: "Sinal de alerta: o mesmo aluno atrasando todo mês, ou o valor vencido crescendo de um mês para o outro.",
          },
          { see: "cobrar-aluno-atrasado" },
        ],
      },
      {
        id: "ticket-medio",
        title: "4. Ticket médio e resultado",
        blocks: [
          {
            p: "Ticket médio é a receita recebida dividida pelos alunos pagantes. Resultado é a receita menos as despesas. Se o ticket médio cai, normalmente tem desconto demais, bolsista demais ou plano antigo sem reajuste.",
          },
          { tool: CALCULADORA },
          { see: "reajuste-de-mensalidade" },
        ],
      },
      {
        id: "frequencia",
        title: "5. Frequência",
        blocks: [
          {
            p: "Calcule a média de treinos por aluno por semana e olhe quem não aparece há duas semanas. A frequência cai antes do cancelamento: é o único desses números que avisa com antecedência.",
          },
          { see: "frequencia-e-retencao" },
        ],
      },
      {
        id: "rotina",
        title: "A rotina de 15 minutos",
        blocks: [
          {
            p: "No primeiro dia útil do mês, separe 15 minutos e use sempre a mesma folha (ou o mesmo sistema). Compare com o mês anterior, não com a academia do vizinho.",
          },
        ],
      },
    ],
    system: {
      text: [
        "No AMT Dojo Manager esses números aparecem sozinhos: o painel inicial mostra recebimentos, inadimplência, check-ins por dia e os alunos que mais treinaram no mês. O Radar da Academia, no topo do painel, avisa atrasos e alunos sumidos.",
        "O financeiro tem fluxo de caixa e relatórios por período, e o check-in mostra a frequência de cada aluno.",
      ],
      links: [SISTEMA, DEMO],
    },
    faqs: [
      {
        q: "Quais indicadores uma academia de artes marciais deve acompanhar?",
        a: "Cinco números mensais já mostram a saúde da academia: alunos ativos, cancelamentos, inadimplência, ticket médio com o resultado do mês e frequência dos alunos.",
      },
      {
        q: "Como calcular a taxa de cancelamento da academia?",
        a: "Divida o número de alunos que saíram no mês pelo número de alunos ativos no começo do mês. Anote também o motivo de cada saída.",
      },
      {
        q: "Qual indicador avisa antes que o aluno vai sair?",
        a: "A frequência. O aluno costuma treinar cada vez menos antes de cancelar, então quem some por duas semanas merece um contato.",
      },
    ],
    related: ["reajuste-de-mensalidade", "cobrar-aluno-atrasado", "evasao-de-alunos"],
  },
  {
    slug: "aula-experimental",
    title: "Aula experimental que vira matrícula: antes, durante e depois",
    seoTitle: "Aula experimental que vira matrícula: antes, durante e depois",
    description:
      "O roteiro para a aula experimental da academia virar matrícula: o que fazer antes, durante e depois, com a mensagem do dia seguinte pronta.",
    lead: "Janeiro é o mês em que mais gente aparece para a aula experimental. Muita gente treina, adora, diz “semana que vem eu volto”… e nunca volta. Quase nunca é o treino que falha: é o que acontece antes e depois dele.",
    published: "2027-01-01",
    updated: "2027-01-01",
    readMinutes: 5,
    videos: [],
    sections: [
      {
        id: "antes",
        title: "Antes da aula",
        blocks: [
          {
            ul: [
              "Responda rápido quem pergunta no Instagram ou no WhatsApp: horário, endereço e o que levar (roupa, chinelo, água).",
              "Marque dia e horário e anote nome e telefone. Visitante sem contato é visitante perdido.",
              "Escolha a turma certa: iniciante numa turma de avançados tem a pior aula da vida.",
            ],
          },
          {
            label: "Confirmação no dia anterior",
            quote: "Te espero amanhã às 19h. Chega 10 minutos antes que eu te apresento a turma.",
          },
        ],
      },
      {
        id: "durante",
        title: "Durante a aula",
        blocks: [
          {
            ul: [
              "Alguém recebe na porta, mostra o vestiário e apresenta o professor e um aluno que vai ser o padrinho.",
              "Treino adaptado: o objetivo é ele sair querendo voltar, não exausto nem machucado.",
              "No fim, três minutos de conversa: o que achou, qual o objetivo (defesa pessoal, condicionamento, o filho) e os horários que encaixam.",
            ],
          },
          {
            p: "Faça a proposta ali mesmo, com clareza: planos, valores e o próximo treino já marcado.",
          },
          {
            label: "A proposta",
            quote: "Quer garantir o horário de terça e quinta? Eu já deixo a sua matrícula pronta.",
          },
        ],
      },
      {
        id: "depois",
        title: "Depois: a mensagem do dia seguinte",
        blocks: [
          { p: "No dia seguinte, mande uma mensagem curta e pessoal:" },
          {
            label: "Mensagem do dia seguinte",
            quote:
              "Fala, Carlos! Gostei muito de treinar com você ontem. Como está o corpo? Te espero quinta às 19h.",
          },
          {
            ul: [
              "Sem resposta, mais um contato em 3 ou 4 dias, e pare por aí.",
              "Facilite a decisão: um link de matrícula que ele preenche no celular, com a primeira mensalidade paga na hora.",
            ],
          },
        ],
      },
      {
        id: "medir",
        title: "Meça o que funciona",
        blocks: [
          {
            p: "Conte quantos vieram para a aula experimental no mês e quantos fecharam. Se fecha pouco, descubra se o problema está no antes, no durante ou no depois, e ajuste uma coisa de cada vez.",
          },
        ],
      },
    ],
    system: {
      text: [
        "No AMT Dojo Manager a aula experimental fica registrada, e o Radar da Academia, no topo do painel, mostra as experimentais para você fazer o contato no tempo certo.",
        "Se o visitante fechar, você manda o link da matrícula online: ele preenche os dados e a ficha de saúde no celular, escolhe o plano, e você recebe a matrícula para aprovar.",
      ],
      links: [SISTEMA, DEMO],
    },
    faqs: [
      {
        q: "Como fazer a aula experimental virar matrícula?",
        a: "Prepare o antes (resposta rápida, turma certa, confirmação na véspera), cuide do durante (recepção, treino adaptado e proposta clara no fim) e faça o depois (mensagem pessoal no dia seguinte e um segundo contato). Facilitar a matrícula pelo celular também ajuda.",
      },
      {
        q: "O que mandar para o aluno depois da aula experimental?",
        a: "Uma mensagem curta e pessoal no dia seguinte, perguntando como ele está e já convidando para o próximo treino, com dia e horário. Sem resposta, um segundo contato em 3 ou 4 dias.",
      },
    ],
    related: ["frequencia-e-retencao", "comunicacao-com-alunos", "indicadores-da-academia"],
  },
  {
    slug: "cobrar-aluno-atrasado",
    title: "Como cobrar aluno atrasado sem constranger ninguém",
    seoTitle: "Como cobrar aluno atrasado na academia sem constranger",
    description:
      "Como cobrar mensalidade atrasada sem constranger o aluno: regra combinada, lembrete antes do vencimento, mensagem dos primeiros dias e a conversa certa.",
    lead: "Cobrar mensalidade é a parte que todo professor odeia. O aluno é seu amigo, treina com você há anos, e você fica sem jeito de lembrar que ele está devendo. Aí passa um mês, dois… Este guia mostra como montar uma cobrança que funciona sozinha e o que dizer quando precisar falar pessoalmente.",
    published: "2027-01-01",
    updated: "2027-01-01",
    readMinutes: 5,
    videos: [],
    sections: [
      {
        id: "combinado",
        title: "1. Cobrança é combinado, não favor",
        blocks: [
          {
            p: "O aluno sabe o valor e o dia do vencimento desde a matrícula. Lembrar o combinado não é falta de educação.",
          },
          {
            p: "Regras escritas (vencimento, multa se houver, o que acontece com o atraso) tiram o peso pessoal: quem cobra é a regra da academia, não o professor.",
          },
          { tip: "Quem tem regra clara cobra menos, porque atrasa menos gente." },
        ],
      },
      {
        id: "lembrete",
        title: "2. Previna: o lembrete antes do vencimento",
        blocks: [
          {
            ul: [
              "A maior parte do atraso é esquecimento, não falta de dinheiro.",
              "Mande o lembrete 2 ou 3 dias antes, com o valor e a forma de pagar na própria mensagem.",
              "Facilite: Pix, cartão com recorrência ou boleto. Quanto menos passos, menos atraso.",
            ],
          },
        ],
      },
      {
        id: "primeiros-dias",
        title: "3. Os primeiros dias de atraso",
        blocks: [
          {
            p: "Mensagem neutra, automática ou da recepção, sempre no privado, nunca no grupo da turma:",
          },
          {
            label: "Mensagem dos primeiros dias",
            quote:
              "Oi, Carlos! A mensalidade de janeiro venceu no dia 10. Segue o link para pagar. Se já pagou, desconsidere 😉",
          },
          {
            p: "Sem ironia, sem “de novo?” e sem exposição. Nunca comente atraso na frente da turma.",
          },
        ],
      },
      {
        id: "atraso-repetido",
        title: "4. Atraso que se repete ou passa de 30 dias",
        blocks: [
          {
            ul: [
              "Converse em particular, fora do treino, e pergunte antes de cobrar: “Está tudo bem? Vi que ficou janeiro em aberto.”",
              "Se a pessoa está passando aperto, proponha algo possível: dividir, mudar de plano ou trancar por um tempo. É melhor do que perder o aluno e o dinheiro.",
              "Se é hábito, aplique a regra combinada, avisando antes.",
            ],
          },
        ],
      },
      {
        id: "organizacao",
        title: "5. Organização do seu lado",
        blocks: [
          {
            p: "Saiba exatamente quem deve e desde quando: cobrar quem já pagou é o pior constrangimento. Dê baixa no mesmo dia em que receber por fora, em dinheiro ou Pix direto.",
          },
        ],
      },
    ],
    system: {
      text: [
        "No AMT Dojo Manager as mensalidades são geradas sozinhas todo mês, no dia de vencimento de cada aluno. O lembrete de vencimento e o de atraso saem no WhatsApp da academia, e o aluno paga por Pix, cartão ou boleto.",
        "Em Contas a receber você vê quem deve e desde quando, e o comprovante de Pix enviado pelo aluno é conferido pelo sistema antes da baixa.",
      ],
      links: [SISTEMA, DEMO],
    },
    faqs: [
      {
        q: "Como cobrar um aluno atrasado sem constranger?",
        a: "Tenha a regra de cobrança escrita desde a matrícula, mande um lembrete antes do vencimento e, no atraso, uma mensagem neutra no privado com o link de pagamento. Atraso repetido pede uma conversa individual, fora do treino.",
      },
      {
        q: "Pode cobrar mensalidade atrasada no grupo da turma?",
        a: "Não. Cobrança é sempre individual. Expor o atraso no grupo constrange o aluno e costuma custar a matrícula.",
      },
      {
        q: "O que fazer quando o aluno atrasa por falta de dinheiro?",
        a: "Proponha algo possível: dividir o valor, mudar de plano ou trancar a matrícula por um tempo. Manter o aluno costuma valer mais do que insistir na cobrança integral.",
      },
    ],
    related: ["indicadores-da-academia", "reajuste-de-mensalidade", "comunicacao-com-alunos"],
  },
  {
    slug: "evasao-de-alunos",
    title: "Por que o aluno some? Como perceber a desistência antes",
    seoTitle: "Por que o aluno some da academia e como evitar",
    description:
      "Os motivos da desistência na academia, os sinais que aparecem antes e o que fazer em cada um, com a mensagem para o aluno que sumiu há duas semanas.",
    lead: "Quase nenhum aluno chega e diz “professor, vou parar”. Ele vai faltando: uma semana, duas, para de responder, e um dia você percebe que ele saiu há três meses. A boa notícia é que a desistência dá sinais antes.",
    published: "2027-01-01",
    updated: "2027-01-01",
    readMinutes: 5,
    videos: [],
    sections: [
      {
        id: "motivos",
        title: "Os motivos mais comuns",
        blocks: [
          {
            ul: [
              "Não vê evolução: “faz um ano que estou na mesma faixa”.",
              "Não se encaixou na turma, não tem com quem treinar.",
              "Mudou o horário do trabalho ou da escola.",
              "Lesão, e medo de voltar.",
              "Dinheiro apertado.",
              "Só perdeu o hábito.",
            ],
          },
          { tip: "A maioria desses motivos tem solução, se você souber a tempo." },
        ],
      },
      {
        id: "sinais",
        title: "Os sinais que vêm antes",
        blocks: [
          {
            ul: [
              "Frequência caindo: quem vinha três vezes por semana passou para uma.",
              "Duas semanas sem aparecer.",
              "Atraso na mensalidade de quem nunca atrasava.",
              "Some do grupo e não responde aos avisos.",
            ],
          },
          { p: "Desses, a frequência é o sinal mais confiável e o que aparece mais cedo." },
        ],
      },
      {
        id: "o-que-fazer",
        title: "O que fazer em cada sinal",
        blocks: [
          {
            ul: [
              "Frequência caindo: uma conversa de um minuto no treino. “Senti sua falta na terça, está tudo certo?”",
              "Lesão: ofereça uma volta adaptada. Trancar a matrícula por um tempo é melhor do que perder o aluno.",
              "Horário: mostre as outras turmas.",
              "Dinheiro: um plano mais longo com desconto, ou trancar e voltar depois.",
            ],
          },
          {
            label: "Duas semanas fora: mensagem do professor, não da recepção",
            quote:
              "Fala, Carlos! Faz duas semanas que não te vejo no tatame. Está tudo bem? A turma de quinta está com saudade.",
          },
        ],
      },
      {
        id: "prevenir",
        title: "Prevenir: evolução visível",
        blocks: [
          {
            p: "Dê uma meta clara para o próximo grau ou a próxima faixa e elogie a constância, não só o talento. Aluno novo com um padrinho nas primeiras semanas fica mais: quem faz amigo no tatame não sai.",
          },
          { see: "frequencia-e-retencao" },
        ],
      },
      {
        id: "quando-sair",
        title: "Quando ele sair mesmo",
        blocks: [
          {
            p: "Faça uma despedida boa, deixe a porta aberta e pergunte o motivo. Anote: é o dado mais valioso para não perder os próximos.",
          },
        ],
      },
    ],
    system: {
      text: [
        "No AMT Dojo Manager o Radar da Academia, no topo do painel, mostra os alunos sumidos, e a lista de Ausências do check-in aponta quem está faltando muito, com a mesma regra. Os dias de recesso da academia não contam como falta.",
        "Se o aluno precisar parar um tempo, dá para trancar a matrícula sem bagunçar a cobrança nem a frequência.",
      ],
      links: [SISTEMA, DEMO],
    },
    faqs: [
      {
        q: "Por que os alunos desistem da academia?",
        a: "Os motivos mais comuns são não ver evolução, não se encaixar na turma, mudança de horário, lesão, dinheiro apertado e perda do hábito. A maioria tem solução quando é percebida cedo.",
      },
      {
        q: "Como saber que um aluno vai desistir?",
        a: "O sinal mais confiável é a frequência caindo. Duas semanas sem aparecer, atraso de quem nunca atrasava e sumiço do grupo também são alertas.",
      },
      {
        q: "O que mandar para o aluno que sumiu?",
        a: "Uma mensagem pessoal do professor, curta, dizendo que sentiu falta e perguntando se está tudo bem, sem cobrar nada.",
      },
    ],
    related: ["frequencia-e-retencao", "indicadores-da-academia", "aula-experimental"],
  },
  {
    slug: "frequencia-e-retencao",
    title: "Frequência é retenção: como fazer o aluno vir mais vezes",
    seoTitle: "Como fazer o aluno treinar mais vezes na academia",
    description:
      "Frequência é retenção: cinco ideias para o aluno vir mais vezes, de dias fixos na matrícula a metas curtas, reconhecimento e pertencimento.",
    lead: "Aluno que treina uma vez por semana evolui devagar, desanima e um dia para. Aluno que vem três vezes vê evolução, faz amigos e fica. A pergunta não é só como trazer aluno novo: é como fazer quem já está vir mais.",
    published: "2027-01-01",
    updated: "2027-01-01",
    readMinutes: 4,
    videos: [],
    sections: [
      {
        id: "habito",
        title: "1. Hábito: dia e horário fixos",
        blocks: [
          {
            p: "Na matrícula, combine os dias: “Você vai treinar terça e quinta às 19h?”. O combinado vira rotina. E a turma ganha cara de compromisso quando o professor sabe quem costuma vir e sente a falta.",
          },
        ],
      },
      {
        id: "metas",
        title: "2. Metas curtas e visíveis",
        blocks: [
          {
            p: "Próximo grau, próxima faixa, uma técnica nova por mês. Mostre o caminho em número: “faltam 12 aulas para o seu critério”.",
          },
          { see: "graduacao-de-faixas" },
        ],
      },
      {
        id: "reconhecimento",
        title: "3. Reconheça a constância",
        blocks: [
          {
            ul: [
              "Ranking de presença por turma: no infantil funciona muito bem; no adulto, com leveza.",
              "Elogio em público para quem não falta, não só para quem ganha campeonato.",
              "Aluno do mês por frequência, com foto (se autorizada).",
            ],
          },
        ],
      },
      {
        id: "pertencimento",
        title: "4. Pertencimento",
        blocks: [
          {
            p: "Padrinho para o aluno novo, treino aberto no sábado, resenha depois do treino, graduação com as famílias.",
          },
          { tip: "O aluno vem pela luta e fica pelas pessoas." },
        ],
      },
      {
        id: "lembrar",
        title: "5. Lembre sem encher",
        blocks: [
          {
            p: "Lembrete da aula para quem quer receber e aviso de mudança de horário com antecedência. Mensagem no grupo todo dia ninguém lê.",
          },
          { see: "comunicacao-com-alunos" },
        ],
      },
    ],
    system: {
      text: [
        "No AMT Dojo Manager o check-in conta as aulas de cada aluno e o ranking da turma aparece no App do Aluno. O critério de graduação por aulas mostra quanto falta para a próxima faixa.",
        "O lembrete de aula chega no celular do aluno antes do horário, e no recesso da academia ele não sai.",
      ],
      links: [SISTEMA, DEMO],
    },
    faqs: [
      {
        q: "Como aumentar a frequência dos alunos na academia?",
        a: "Combine dias fixos na matrícula, dê metas curtas e visíveis, reconheça quem não falta e crie pertencimento com padrinhos e eventos da turma. Lembretes de aula ajudam, desde que sem excesso.",
      },
      {
        q: "Ranking de presença funciona?",
        a: "Funciona muito bem com crianças e, com leveza, no adulto. O reconhecimento deve valorizar a constância, não só o desempenho em campeonato.",
      },
    ],
    related: ["evasao-de-alunos", "graduacao-de-faixas", "comunicacao-com-alunos"],
  },
  {
    slug: "comunicacao-com-alunos",
    title: "Comunicação com os alunos sem virar spam",
    seoTitle: "Comunicação com os alunos da academia sem virar spam",
    description:
      "O que vai no grupo, no aviso oficial e na conversa individual: como se comunicar com os alunos da academia sem virar spam, com modelo de aviso.",
    lead: "O grupo da academia tem centenas de mensagens por dia: meme, vídeo de luta, bom dia… e no meio disso, o aviso de que não vai ter aula no sábado. Ninguém viu. O problema não é o aluno que não lê: é usar o mesmo canal para tudo.",
    published: "2027-01-01",
    updated: "2027-01-01",
    readMinutes: 4,
    videos: [],
    sections: [
      {
        id: "tres-tipos",
        title: "Três tipos de mensagem",
        blocks: [
          {
            ul: [
              "Oficial: horário, feriado, graduação, reajuste, regra. Precisa chegar em todo mundo e ficar registrada.",
              "Pessoal: cobrança, falta, parabéns, conversa sobre evolução. Para uma pessoa só, nunca no grupo.",
              "Comunidade: fotos, resenha, campeonato, brincadeiras. Esse é o lugar do grupo.",
            ],
          },
        ],
      },
      {
        id: "grupo",
        title: "O grupo é da comunidade",
        blocks: [
          {
            p: "O grupo pode existir e ser ótimo, mas não é o canal oficial. Se for usá-lo para avisos, a regra é simples: um grupo só de avisos, onde só a academia posta.",
          },
          { p: "No grupo, nunca: cobrança, exposição de atraso ou bronca em público." },
        ],
      },
      {
        id: "aviso-bom",
        title: "Como escrever um aviso que todo mundo lê",
        blocks: [
          {
            p: "Curto, com data, e com o que o aluno precisa fazer. Mande com antecedência e, se for importante, lembre na véspera.",
          },
          {
            label: "Em vez de",
            quote: "Pessoal, atenção, recado importante sobre o feriado, por favor leiam…",
          },
          {
            label: "Escreva",
            quote: "Carnaval: sem aula de 06 a 09/02. Voltamos na quarta, 10/02, às 19h.",
          },
        ],
      },
      {
        id: "frequencia-certa",
        title: "A frequência certa",
        blocks: [
          {
            ul: [
              "Poucos avisos, todos importantes: assim os alunos continuam lendo.",
              "Agrupe: um aviso semanal com a agenda vale mais do que cinco soltos.",
              "Respeite quem pede para não receber avisos gerais.",
            ],
          },
        ],
      },
      {
        id: "conversa",
        title: "A conversa individual",
        blocks: [
          {
            p: "É ela que mais segura aluno: o parabéns pelo grau, o “senti sua falta”, o recado para os pais da turma infantil.",
          },
          { tip: "Aviso informa. Conversa fideliza." },
          { see: "evasao-de-alunos" },
        ],
      },
    ],
    system: {
      text: [
        "No AMT Dojo Manager os avisos oficiais ficam no Quadro de Avisos do App do Aluno: chegam como notificação e podem ser agendados e enviados só para uma turma ou graduação. Lembretes de aula e de mensalidade saem sozinhos, pelo app ou pelo WhatsApp da academia, e quem responde SAIR deixa de receber os avisos gerais.",
        "Assim o grupo fica livre para o que ele faz de melhor: a comunidade.",
      ],
      links: [SISTEMA, DEMO],
    },
    faqs: [
      {
        q: "Como avisar os alunos da academia sem que o aviso se perca no grupo?",
        a: "Separe os canais: aviso oficial num canal próprio (grupo só de avisos ou notificação do app), conversa pessoal no privado e o grupo para a comunidade. O aviso deve ser curto, com data e com o que o aluno precisa fazer.",
      },
      {
        q: "Quantos avisos mandar por semana?",
        a: "Poucos e importantes. Um resumo semanal com a agenda funciona melhor do que várias mensagens soltas, e mantém os alunos lendo.",
      },
    ],
    related: ["frequencia-e-retencao", "cobrar-aluno-atrasado", "aula-experimental"],
  },
];

export const GUIDES_PATH = "/guias";

export function guidePath(slug: string): string {
  return `${GUIDES_PATH}/${slug}`;
}

export function findGuide(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}

/** Vídeos do guia já públicos no dia `today` (AAAA-MM-DD, horário de Brasília). */
export function publicVideos(guide: Guide, today: string): GuideVideo[] {
  return guide.videos.filter((v) => v.publishedAt <= today);
}

/** Hoje em Brasília (AAAA-MM-DD), para liberar o vídeo agendado no dia certo. */
export function todayInBrazil(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
}
