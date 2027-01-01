// Páginas de busca por modalidade (/dojo/sistema-para-academia-de-<modalidade>): quem procura "sistema para academia
// de jiu-jitsu" está perto de comprar. Cada página tem texto próprio da modalidade (graduação, rotina, dúvidas), para
// não virar cópia com o nome trocado. Só dados: seo.ts lê esta lista para o sitemap, o llms.txt e o funil.
//
// Regras: as faixas listadas são as que o sistema já traz prontas (dojo_belts com owner_id nulo, conferidas em
// 01/01/2027); o termo do grau segue degree-label.ts (Dan só no judô). Só recursos que existem hoje. Ao mudar um texto,
// atualize `updated` (vai para o lastmod do sitemap).

export type ModalityPage = {
  slug: string;
  /** Nome da modalidade como aparece no texto. */
  name: string;
  path: string;
  seoTitle: string;
  description: string;
  lead: string;
  updated: string;
  /** O que pesa na academia desta modalidade. */
  pains: Array<{ title: string; text: string }>;
  graduation: { title: string; text: string; belts: string[]; points: string[] };
  /** Recursos do sistema, do jeito que importam nesta modalidade. */
  features: string[];
  faqs: Array<{ q: string; a: string }>;
  /** Guias relacionados (slug de guides.ts). */
  guides: string[];
  shot: "graduations" | "checkin" | "competitions" | "evaluations" | "finance" | "students";
};

const path = (slug: string) => `/dojo/sistema-para-academia-de-${slug}`;

export const MODALITY_PAGES: ModalityPage[] = [
  {
    slug: "jiu-jitsu",
    name: "Jiu-Jitsu",
    path: path("jiu-jitsu"),
    seoTitle: "Sistema para academia de Jiu-Jitsu: faixas, graus e mensalidade",
    description:
      "Faixas de adulto e infantis, graus, critério de graduação, campeonatos, check-in e mensalidade no Pix: o sistema para academia de Jiu-Jitsu. Teste grátis.",
    lead: "Na academia de Jiu-Jitsu, a faixa e os graus são o que o aluno mais acompanha, e o infantil tem uma sequência própria de faixas. O AMT Dojo Manager já vem com as faixas do Jiu-Jitsu prontas e controla graduação, presença, campeonatos e mensalidades no mesmo lugar.",
    updated: "2027-01-01",
    pains: [
      {
        title: "Faixas infantis e graus em cada faixa",
        text: "Cinza, amarela, laranja e verde, com as intermediárias de branco e de preto, e os graus em cada faixa. Tudo isso precisa ficar no histórico do aluno, não na memória do professor.",
      },
      {
        title: "Tempo de faixa e regras da federação",
        text: "Tempo mínimo e número de aulas para a próxima faixa mudam de academia para academia e conforme a federação que você segue. O critério precisa estar escrito e ser o mesmo para todos.",
      },
      {
        title: "Equipe de competição",
        text: "Campeonato quase todo mês: inscrição dos atletas, categoria e resultado fazem parte da rotina da equipe, junto com as aulas.",
      },
    ],
    graduation: {
      title: "As faixas do Jiu-Jitsu já vêm prontas.",
      text: "São 20 faixas cadastradas, das infantis à vermelha, e você ajusta nomes e cores para a sua escola. A faixa preta tem o aparador e do 1º ao 6º grau.",
      belts: [
        "Branca",
        "Cinza com Branco",
        "Cinza",
        "Cinza com Preto",
        "Amarela com Branco",
        "Amarela",
        "Amarela com Preto",
        "Laranja com Branco",
        "Laranja",
        "Laranja com Preto",
        "Verde com Branco",
        "Verde",
        "Verde com Preto",
        "Azul",
        "Roxa",
        "Marrom",
        "Preta",
        "Vermelha e Preta",
        "Vermelha e Branca",
        "Vermelha",
      ],
      points: [
        "Critério de cada faixa por tempo, aulas, avaliação ou mérito, com o filtro “Critério cumprido” para ver quem já pode graduar.",
        "Graus de cada aluno registrados com a data, e a linha do tempo das graduações no App do Aluno.",
        "Certificados de graduação em lote, com verificação online.",
      ],
    },
    features: [
      "Check-in pelo QR Code da academia: cada aula conta para o critério da próxima faixa.",
      "Competições com inscrição dos atletas da academia.",
      "Turmas separadas para infantil, adulto e competição, com a agenda da semana.",
      "Mensalidades no Pix, cartão ou boleto, com lembrete no WhatsApp da academia.",
      "Matrícula online com ficha de saúde e, para menores, os dados do responsável.",
      "App do Aluno com a faixa atual, carteirinha, avisos e pagamento, sem custo para o aluno.",
    ],
    faqs: [
      {
        q: "O sistema tem as faixas infantis do Jiu-Jitsu?",
        a: "Tem. Cinza, amarela, laranja e verde vêm com as intermediárias (com branco e com preto), além das faixas de adulto, da preta com aparador e graus, e das faixas vermelha e preta, vermelha e branca e vermelha. Você pode renomear e ajustar as cores.",
      },
      {
        q: "Dá para controlar os graus de cada faixa?",
        a: "Dá. Cada aluno tem a faixa e o grau registrados com a data, e o critério da próxima graduação pode ser por tempo, número de aulas, avaliação ou mérito. O filtro “Critério cumprido” mostra quem já está pronto.",
      },
      {
        q: "Serve para academia com equipe de competição?",
        a: "Serve. As competições ficam no sistema com a inscrição dos atletas da academia, e a presença nos treinos é registrada pelo check-in.",
      },
      {
        q: "O aluno de Jiu-Jitsu vê a própria faixa no celular?",
        a: "Vê. No App do Aluno aparecem a faixa atual de cada modalidade, a linha do tempo das graduações, a carteirinha, os avisos e as mensalidades.",
      },
    ],
    guides: ["graduacao-de-faixas", "frequencia-e-retencao", "evasao-de-alunos"],
    shot: "graduations",
  },
  {
    slug: "judo",
    name: "Judô",
    path: path("judo"),
    seoTitle: "Sistema para academia de Judô: faixas, Dan e exame de faixa",
    description:
      "Faixas infantis com ponta, Dan na faixa preta, exame de faixa, presença e mensalidade: o sistema para academia e escola de Judô. Teste grátis.",
    lead: "No Judô, a graduação tem muitas etapas: as faixas infantis com ponta, o exame de faixa e o Dan na faixa preta. O AMT Dojo Manager já vem com essa sequência pronta, usa o termo Dan em todo o sistema e guarda o histórico de cada judoca.",
    updated: "2027-01-01",
    pains: [
      {
        title: "Muitas faixas no infantil",
        text: "As faixas com ponta (bordô, cinza, azul, amarela) fazem o caminho da criança ter muitas etapas. Cada uma precisa da data e do critério, para o professor e para os pais.",
      },
      {
        title: "Exame de faixa",
        text: "Graduação no Judô passa por exame: técnicas cobradas, avaliação e resultado, com o histórico guardado para a próxima vez.",
      },
      {
        title: "Dan e o termo certo",
        text: "Na faixa preta a contagem é por Dan, e o sistema precisa falar a língua do Judô na ficha, na graduação e no certificado.",
      },
    ],
    graduation: {
      title: "As faixas do Judô já vêm prontas.",
      text: "São 20 faixas cadastradas, das infantis com ponta à vermelha, e você ajusta nomes e cores conforme a sua federação. No Judô o sistema usa Dan, não grau.",
      belts: [
        "Branca",
        "Branca ponta bordô",
        "Branca ponta cinza",
        "Bordô",
        "Bordô ponta cinza",
        "Cinza",
        "Cinza ponta azul",
        "Azul clara",
        "Azul clara ponta azul",
        "Azul escura",
        "Azul escura ponta amarela",
        "Amarela",
        "Amarela ponta laranja",
        "Laranja",
        "Verde",
        "Roxa",
        "Marrom",
        "Preta",
        "Vermelha e Branca",
        "Vermelha",
      ],
      points: [
        "Critério de cada faixa por tempo, aulas, avaliação ou mérito, e o filtro “Critério cumprido” na tela de graduações.",
        "Avaliações técnicas com modelos e biblioteca de técnicas, guardadas no histórico do judoca.",
        "Certificados de graduação em lote, com o Dan escrito do jeito certo e verificação online.",
      ],
    },
    features: [
      "Check-in pelo QR Code da academia e lista de presença por turma, pronta para imprimir.",
      "Turmas por idade, com a agenda da semana.",
      "Competições com inscrição dos atletas da academia.",
      "Mensalidades no Pix, cartão ou boleto, com lembrete no WhatsApp da academia.",
      "Matrícula online com ficha de saúde e, para menores, os dados do responsável.",
      "App do Aluno com a faixa atual, as graduações, a carteirinha e os avisos.",
    ],
    faqs: [
      {
        q: "O sistema usa Dan no Judô?",
        a: "Usa. No Judô a faixa preta é contada em Dan em todo o sistema: no cadastro do aluno, na graduação e no certificado. Nas outras modalidades o termo é grau.",
      },
      {
        q: "Tem as faixas infantis com ponta?",
        a: "Tem. A sequência pronta inclui branca ponta bordô, bordô, cinza ponta azul, azul clara, azul escura ponta amarela, amarela ponta laranja e as demais, até a preta e as faixas vermelha e branca e vermelha. Você pode ajustar conforme a sua federação.",
      },
      {
        q: "Dá para registrar o exame de faixa?",
        a: "Dá. As avaliações técnicas têm modelos, biblioteca de técnicas e o histórico de cada aluno, e o critério da faixa pode exigir a avaliação além do tempo e das aulas.",
      },
      {
        q: "Serve para escola de Judô com muitas crianças?",
        a: "Serve. A matrícula online pede os dados do responsável para menores, as turmas podem ser separadas por idade, e os pais acompanham faixa, avisos e mensalidades pelo App do Aluno.",
      },
    ],
    guides: ["graduacao-de-faixas", "comunicacao-com-alunos", "frequencia-e-retencao"],
    shot: "graduations",
  },
  {
    slug: "karate",
    name: "Karatê",
    path: path("karate"),
    seoTitle: "Sistema para academia de Karatê: faixas, exames e mensalidade",
    description:
      "Faixas ajustáveis ao seu estilo, exame de faixa, presença e mensalidade no Pix: o sistema para academia e dojo de Karatê. Teste grátis.",
    lead: "Cada estilo de Karatê tem a sua sequência de faixas, e o exame é parte central da graduação. O AMT Dojo Manager vem com as faixas do Karatê prontas para você ajustar ao seu estilo e à sua federação, e guarda exames, presença e mensalidades de cada aluno.",
    updated: "2027-01-01",
    pains: [
      {
        title: "Cada estilo, uma sequência de faixas",
        text: "Shotokan, Goju-ryu, Wado-ryu, Kyokushin: as cores e a ordem das faixas mudam de um estilo para outro e de federação para federação. O sistema precisa se adaptar ao seu dojo.",
      },
      {
        title: "Exame com kata e kumite",
        text: "A graduação passa por exame: o que foi cobrado, a avaliação e o resultado precisam ficar registrados para a próxima banca.",
      },
      {
        title: "Disciplina e frequência",
        text: "No Karatê a constância conta para a faixa. A presença precisa ser registrada aula a aula, não estimada no fim do semestre.",
      },
    ],
    graduation: {
      title: "As faixas do Karatê já vêm prontas, e você ajusta ao seu estilo.",
      text: "A sequência pronta tem 9 faixas. Renomeie, troque as cores e inclua as faixas intermediárias do seu estilo.",
      belts: [
        "Branca",
        "Cinza",
        "Amarela",
        "Vermelha",
        "Laranja",
        "Verde",
        "Roxa",
        "Marrom",
        "Preta",
      ],
      points: [
        "Critério de cada faixa por tempo, aulas, avaliação ou mérito, e o filtro “Critério cumprido” para ver quem já pode prestar exame.",
        "Avaliações técnicas com modelos e biblioteca de técnicas (kata, kihon, kumite), guardadas no histórico do aluno.",
        "Certificados de graduação em lote, com verificação online.",
      ],
    },
    features: [
      "Check-in pelo QR Code da academia: cada aula conta para o critério da faixa.",
      "Planos de aula e biblioteca de vídeos para a equipe.",
      "Competições com inscrição dos atletas da academia.",
      "Mensalidades no Pix, cartão ou boleto, com lembrete no WhatsApp da academia.",
      "Matrícula online com ficha de saúde e, para menores, os dados do responsável.",
      "App do Aluno com a faixa atual, as graduações, a carteirinha e os avisos.",
    ],
    faqs: [
      {
        q: "Dá para usar as faixas do meu estilo de Karatê?",
        a: "Dá. O sistema traz uma sequência pronta (branca, cinza, amarela, vermelha, laranja, verde, roxa, marrom e preta) e você renomeia, muda as cores e inclui as faixas do seu estilo e da sua federação.",
      },
      {
        q: "Consigo registrar o exame de faixa?",
        a: "Consegue. As avaliações técnicas têm modelos e biblioteca de técnicas, e o resultado fica no histórico do aluno. O critério da faixa pode exigir a avaliação além do tempo e das aulas.",
      },
      {
        q: "O aluno vê a graduação no celular?",
        a: "Vê. No App do Aluno aparecem a faixa atual, a linha do tempo das graduações, a carteirinha, os avisos e as mensalidades, sem custo para o aluno.",
      },
      {
        q: "Serve para dojo pequeno, com um professor?",
        a: "Serve. O plano Início atende academias com poucos alunos e, se quiser, a implantação assistida é gratuita: a equipe da AMT cadastra planos, turmas e alunos.",
      },
    ],
    guides: ["graduacao-de-faixas", "indicadores-da-academia", "aula-experimental"],
    shot: "evaluations",
  },
  {
    slug: "muay-thai",
    name: "Muay Thai",
    path: path("muay-thai"),
    seoTitle: "Sistema para academia de Muay Thai: graus, presença e Pix",
    description:
      "Graduação por graus, presença pelo QR Code, atletas e alunos de condicionamento, mensalidade no Pix: o sistema para academia e CT de Muay Thai.",
    lead: "Na academia de Muay Thai convivem o aluno que treina pelo condicionamento e o atleta que vai lutar. O AMT Dojo Manager cuida dos dois: graduação por graus, presença, competições e mensalidades, com as cores de grau do Muay Thai já cadastradas.",
    updated: "2027-01-01",
    pains: [
      {
        title: "Graduação por grau",
        text: "No Muay Thai a graduação costuma ser por grau, marcado pela prajied (a braçadeira), com cores que mudam conforme a confederação ou a escola.",
      },
      {
        title: "Turma cheia em janeiro, vazia em março",
        text: "Muita gente chega pelo condicionamento no começo do ano. Sem acompanhar a frequência, a academia só percebe quando o aluno já saiu.",
      },
      {
        title: "Atletas e eventos",
        text: "Quem luta precisa de treino, inscrição e histórico de competição, sem misturar com a turma de iniciantes.",
      },
    ],
    graduation: {
      title: "Os graus do Muay Thai já vêm prontos.",
      text: "A sequência pronta tem 8 graus, e o sistema chama cada nível de grau, como no Muay Thai. Ajuste nomes e cores à sua confederação ou escola.",
      belts: ["Branca", "Amarela", "Verde", "Azul", "Marrom", "Vermelha", "Prata", "Dourada"],
      points: [
        "Critério de cada grau por tempo, aulas, avaliação ou mérito, e o filtro “Critério cumprido” na tela de graduações.",
        "Avaliações técnicas com modelos e histórico do aluno.",
        "Certificados de graduação em lote, com verificação online.",
      ],
    },
    features: [
      "Check-in pelo QR Code da academia e lista de ausências: quem está faltando muito, antes de virar cancelamento.",
      "Radar da Academia: alunos sumidos, atrasos e aulas experimentais no topo do painel.",
      "Competições com inscrição dos atletas da academia.",
      "Mensalidades no Pix, cartão ou boleto, com lembrete no WhatsApp da academia.",
      "Matrícula online, com o link na bio do Instagram.",
      "App do Aluno com carteirinha, check-in, avisos e pagamento, sem custo para o aluno.",
    ],
    faqs: [
      {
        q: "O sistema tem a graduação do Muay Thai?",
        a: "Tem. Vêm prontos 8 graus (branca, amarela, verde, azul, marrom, vermelha, prata e dourada), e o sistema usa o termo grau. Você ajusta nomes e cores conforme a sua confederação ou escola.",
      },
      {
        q: "Serve para academia que não gradua os alunos?",
        a: "Serve. A graduação é opcional: turmas, presença, mensalidades, avisos e o App do Aluno funcionam do mesmo jeito para quem treina só pelo condicionamento.",
      },
      {
        q: "Como o sistema ajuda a não perder aluno?",
        a: "O check-in registra a presença de cada aula, e o Radar da Academia e a lista de ausências mostram quem está sumindo, para você fazer contato antes de o aluno cancelar.",
      },
      {
        q: "Funciona junto com boxe e MMA na mesma academia?",
        a: "Funciona. A academia pode ter várias modalidades, e Boxe e MMA funcionam sem graduação. O mesmo aluno pode treinar mais de uma.",
      },
    ],
    guides: ["evasao-de-alunos", "aula-experimental", "frequencia-e-retencao"],
    shot: "checkin",
  },
  {
    slug: "taekwondo",
    name: "Taekwondo",
    path: path("taekwondo"),
    seoTitle: "Sistema para academia de Taekwondo: faixas, exames e Pix",
    description:
      "Faixas com ponta, exame de faixa, turmas infantis, presença e mensalidade no Pix: o sistema para academia e escola de Taekwondo. Teste grátis.",
    lead: "No Taekwondo, a criança passa por muitas faixas com ponta até a preta, e cada troca tem exame. O AMT Dojo Manager já vem com as faixas do Taekwondo prontas e guarda exames, presença, mensalidades e o contato dos pais no mesmo lugar.",
    updated: "2027-01-01",
    pains: [
      {
        title: "Faixas com ponta",
        text: "Entre uma cor e outra vem a faixa com ponta. São muitas etapas, e cada uma precisa da data e do critério no histórico do aluno.",
      },
      {
        title: "Exame de faixa com poomsae",
        text: "A graduação passa por exame, com poomsae e técnicas cobradas. O resultado precisa ficar registrado para o aluno e para os pais.",
      },
      {
        title: "Muitos alunos crianças",
        text: "Pais querem saber a faixa, o horário e o pagamento. O contato precisa ser com o responsável, sem depender do grupo.",
      },
    ],
    graduation: {
      title: "As faixas do Taekwondo já vêm prontas.",
      text: "A sequência pronta tem 11 faixas, com as pontas entre as cores. Ajuste nomes e cores conforme a sua federação.",
      belts: [
        "Branca",
        "Branca ponta amarela",
        "Amarela",
        "Amarela ponta verde",
        "Verde",
        "Verde ponta azul",
        "Azul",
        "Azul ponta vermelha",
        "Vermelha",
        "Vermelha ponta preta",
        "Preta",
      ],
      points: [
        "Critério de cada faixa por tempo, aulas, avaliação ou mérito, e o filtro “Critério cumprido” para ver quem já pode prestar exame.",
        "Avaliações técnicas com modelos e biblioteca de técnicas, guardadas no histórico do aluno.",
        "Certificados de graduação em lote, com verificação online.",
      ],
    },
    features: [
      "Matrícula online com ficha de saúde e os dados do responsável para menores.",
      "Contratos digitais: o contrato de matrícula assinado no celular, guardado com o cadastro.",
      "Check-in pelo QR Code da academia e lista de presença por turma.",
      "Mensalidades no Pix, cartão ou boleto, com lembrete no WhatsApp da academia.",
      "Quadro de Avisos com notificação no celular, filtrado por turma ou graduação.",
      "App do Aluno com a faixa atual, as graduações, a carteirinha e os avisos.",
    ],
    faqs: [
      {
        q: "Tem as faixas com ponta do Taekwondo?",
        a: "Tem. A sequência pronta é branca, branca ponta amarela, amarela, amarela ponta verde, verde, verde ponta azul, azul, azul ponta vermelha, vermelha, vermelha ponta preta e preta. Você pode ajustar conforme a sua federação.",
      },
      {
        q: "Dá para registrar o exame de faixa?",
        a: "Dá. As avaliações técnicas têm modelos e biblioteca de técnicas, e o resultado fica no histórico do aluno. O critério da faixa pode exigir a avaliação além do tempo e das aulas.",
      },
      {
        q: "Os pais acompanham pelo celular?",
        a: "Acompanham. No App do Aluno aparecem a faixa atual, as graduações, os avisos e as mensalidades, e a matrícula online já pede os dados do responsável para menores.",
      },
      {
        q: "Quanto tempo leva para começar a usar?",
        a: "Você mesmo configura em poucos passos, ou pede a implantação assistida, que é gratuita: a equipe da AMT cadastra planos, turmas e alunos para você.",
      },
    ],
    guides: ["graduacao-de-faixas", "comunicacao-com-alunos", "cobrar-aluno-atrasado"],
    shot: "graduations",
  },
];

export function findModalityPage(slug: string): ModalityPage | undefined {
  return MODALITY_PAGES.find((m) => m.slug === slug);
}
