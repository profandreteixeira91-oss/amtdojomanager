/**
 * Banco de respostas do Assistente virtual do painel do dono (/dojo/app).
 *
 * O assistente não usa IA: procura a pergunta do dono neste banco (src/lib/dojo/assistant/engine.ts) e mostra a
 * resposta escrita aqui. Tudo roda no navegador; nada é enviado para fora.
 *
 * Como escrever uma entrada:
 *  - `perguntas`: 4 a 10 jeitos diferentes de perguntar a mesma coisa, como o dono escreveria (informal, sem
 *    termos técnicos). A primeira é a "oficial", mostrada nos botões de sugestão e no "Você quis dizer".
 *  - `resposta`: curta e prática (passos numerados para "como faço"). Nomes de menus, abas e botões exatamente
 *    como na tela, entre “ ”. Links para telas em markdown: [Alunos](/dojo/app/students).
 *  - `tela`: rota da tela principal (botão "Abrir"); `tutorial`: id da trilha do Tutorial guiado
 *    (botão "Me mostre na tela"); `relacionadas`: ids de outras entradas (botões de próxima pergunta).
 *  - Ao mudar uma tela (nome de botão, aba, regra), atualize as entradas dela. Nunca descreva recurso que não existe.
 *  - Para conferir se a busca acha a entrada certa: casos de teste em H:/temp/assistente/avaliacao.ts (fora do Git).
 */

import { TUTORIAL_TRACKS } from "@/lib/dojo/tutorial/tracks";
import { PLAN_FEATURE_LABELS, SAAS_PLANS, SAAS_PLAN_ORDER } from "@/lib/dojo/saas-plans";

export type AnswerEntry = {
  id: string;
  /** Assunto (grupo do menu), mostrado acima da resposta. */
  tema: string;
  perguntas: string[];
  resposta: string;
  tela?: string;
  tutorial?: string;
  relacionadas?: string[];
};

const FIN_PIN = "Se a tela pedir um PIN, digite o PIN de 6 dígitos do dojo.";

const ENTRIES: AnswerEntry[] = [
  // ───────────────────────── Primeiros passos ─────────────────────────
  {
    id: "comecar",
    tema: "Primeiros passos",
    perguntas: [
      "Por onde eu começo a usar o sistema?",
      "como configurar o sistema do zero",
      "primeiros passos no dojo manager",
      "o que preciso cadastrar primeiro",
      "acabei de assinar, e agora?",
      "ordem para configurar a academia",
    ],
    resposta: `Siga esta ordem:
1. [Minha conta](/dojo/app/account) › aba “Academia” e “Identidade Visual”: dados e logo do dojo.
2. [Modalidades e Faixas](/dojo/app/belts): modalidades e faixas.
3. [Planos](/dojo/app/plans): valores das mensalidades.
4. [Turmas](/dojo/app/classes): turmas e horários.
5. [Alunos](/dojo/app/students): cadastro e matrícula.
6. [QR do App](/dojo/app/student-app-qr): divulgue o App do Aluno.

Prefere que a AMT faça isso por você? Peça a implantação assistida gratuita.`,
    tela: "/dojo/app",
    relacionadas: ["implantacao-assistida", "dados-academia", "tutorial-guiado"],
  },
  {
    id: "implantacao-assistida",
    tema: "Primeiros passos",
    perguntas: [
      "A AMT pode cadastrar tudo para mim?",
      "implantação assistida gratuita",
      "quero que a amt configure minha academia",
      "importar alunos de uma planilha",
      "tenho uma planilha com meus alunos",
      "migrar alunos de outro sistema",
    ],
    resposta: `Sim, de graça. Abra [Implantação assistida](/dojo/app/implantacao) e preencha:
- dados da academia, modalidades e logo;
- planos de mensalidade e formas de pagamento;
- turmas e horários;
- os alunos (envie a planilha ou adicione pelo nome).

Envie para a AMT: a equipe confere, cadastra tudo e você recebe um aviso quando estiver pronto. Se você pedir, o teste grátis fica guardado durante a implantação e os 14 dias começam a contar quando ela termina.`,
    tela: "/dojo/app/implantacao",
    relacionadas: ["comecar", "cadastrar-aluno"],
  },
  {
    id: "visao-geral",
    tema: "Sobre o sistema",
    perguntas: [
      "O que o sistema faz?",
      "quais as funcionalidades do dojo manager",
      "quais módulos o sistema tem",
      "o que tem no menu",
      "me explica o sistema",
    ],
    resposta: `O AMT Dojo Manager tem três áreas:
- **Painel do dono** (aqui): Pessoas (alunos e equipe), Rotina (agenda, turmas, check-in, ranking, avisos), Ensino & Graduação (faixas, graduações, avaliações, certificados, planos de aula, vídeos), Competições, Comercial (AMT Store e vendas avulsas), Financeiro (planos, financeiro, AMT Pay), Contratos, Estrutura (unidades, benefícios, usuários) e App do Aluno.
- **Portal da Equipe**: login dos professores e da recepção, só com o que você liberar.
- **App do Aluno**: check-in, agenda, faturas, graduações, avisos e vídeos no celular do aluno.`,
    relacionadas: ["comecar", "app-aluno-recursos", "busca-rapida"],
  },
  {
    id: "radar",
    tema: "Sobre o sistema",
    perguntas: [
      "O que é o Radar da Academia?",
      "onde vejo tudo o que está pendente na academia",
      "aluno faltando muito nos treinos",
      "quem parou de treinar",
      "como vejo os alunos sumidos",
      "quais contas vencem esta semana",
      "quem faz aniversário esta semana",
      "o que preciso resolver hoje na academia",
      "alertas da página inicial",
    ],
    resposta: `O **Radar da Academia** fica no topo da [página inicial](/dojo/app), logo abaixo da saudação, e mostra o que pede atenção hoje:
- **Mensalidades em atraso**: alunos com fatura vencida antes de hoje, com o valor e há quantos dias.
- **Contas a pagar atrasadas** e **nos próximos 7 dias**.
- **Alunos sumidos**: alunos ativos há 14 dias ou mais sem check-in (só aparece se a academia usa o check-in; quem se matriculou há menos de 14 dias não entra).
- **Comprovantes de PIX a conferir**, **mensalidades vencendo** nos próximos 3 dias, **experimentais para matricular** (há 3 dias ou mais), **contratos sem assinatura**, quem **volta do trancamento** e os **aniversariantes da semana**.

Toque no nome do aluno para abrir a ficha, ou em “Ver” para ir à tela que resolve. Com uma unidade escolhida no topo, o radar mostra só essa unidade. Quando não há nada pendente, aparece “Tudo em dia”. A lista completa de quem está faltando, com outros prazos, fica em Check-in › “Ausências”.`,
    tela: "/dojo/app",
    relacionadas: ["inadimplencia", "ausencias", "visao-geral"],
  },
  {
    id: "busca-rapida",
    tema: "Sobre o sistema",
    perguntas: [
      "Como acho uma tela rápido?",
      "atalho para buscar no sistema",
      "ctrl k",
      "não acho a tela",
      "onde fica cada coisa",
    ],
    resposta: `Aperte **Ctrl+K** (ou ⌘K no Mac) em qualquer tela do painel e digite o nome do que procura: a busca rápida leva direto para a tela. O menu lateral também está dividido por assunto (Pessoas, Rotina, Financeiro…).`,
    relacionadas: ["visao-geral", "tutorial-guiado"],
  },
  {
    id: "tema-escuro",
    tema: "Sobre o sistema",
    perguntas: [
      "Como deixo o painel no modo escuro?",
      "tema escuro",
      "a tela ficou preta",
      "mudar para modo claro",
      "o painel escurece à noite",
    ],
    resposta: `Use o botão de tema na barra superior: **claro**, **escuro** ou **automático**. No automático, o painel fica escuro das 18h às 6h.`,
  },
  {
    id: "dados-academia",
    tema: "Primeiros passos",
    perguntas: [
      "Como coloco o nome, a logo e os dados do meu dojo?",
      "trocar a logo da academia",
      "mudar o nome da academia",
      "cadastrar cnpj e endereço da academia",
      "cores da academia",
      "identidade visual",
    ],
    resposta: `Em [Minha conta](/dojo/app/account):
1. Aba “Academia”: razão social, nome fantasia, CPF ou CNPJ e contato (o CEP preenche o endereço). Clique em “Salvar academia”.
2. Aba “Identidade Visual”: “Enviar logo” e escolha a imagem (PNG com fundo transparente fica melhor).
3. Clique em “Salvar identidade visual”.`,
    tela: "/dojo/app/account",
    tutorial: "configurar-academia",
    relacionadas: ["comecar", "trocar-senha"],
  },
  {
    id: "trocar-senha",
    tema: "Minha conta",
    perguntas: [
      "Como troco a minha senha?",
      "mudar minha senha de acesso",
      "alterar senha do dono",
      "esqueci minha senha do painel",
    ],
    resposta: `Logado, vá em [Minha conta](/dojo/app/account) › aba “Segurança” para trocar a senha.
Se esqueceu a senha, use a opção de recuperar senha na tela de login do painel.`,
    tela: "/dojo/app/account",
    relacionadas: ["trocar-email", "sessoes"],
  },
  {
    id: "trocar-email",
    tema: "Minha conta",
    perguntas: [
      "Posso trocar o e-mail de login?",
      "mudar meu email de acesso",
      "alterar email da conta",
    ],
    resposta: `O e-mail usado no login não pode ser alterado pela tela. Se precisar trocar, abra um chamado em [Suporte](/dojo/app/support).`,
    relacionadas: ["trocar-senha", "suporte"],
  },
  {
    id: "sessoes",
    tema: "Minha conta",
    perguntas: [
      "Onde vejo onde minha conta está conectada?",
      "sessões ativas",
      "sair de outros computadores",
      "alguém está usando minha conta",
    ],
    resposta: `Em [Minha conta](/dojo/app/account) › aba “Sessões Ativas” você vê os aparelhos conectados à sua conta. Se desconfiar de acesso indevido, troque a senha na aba “Segurança”.`,
    tela: "/dojo/app/account",
    relacionadas: ["trocar-senha"],
  },
  {
    id: "instalar-painel",
    tema: "Sobre o sistema",
    perguntas: [
      "Como instalo o Dojo Manager no meu celular?",
      "aplicativo para o dono",
      "instalar o painel no computador",
      "receber notificações no meu celular",
    ],
    resposta: `Abra [App & Notificações](/dojo/app/notifications) e siga “Instale o Dojo Manager”: o painel vira um app no celular ou no computador, sem loja. Na mesma tela você ativa as notificações push para o dono.`,
    tela: "/dojo/app/notifications",
  },

  // ───────────────────────── Alunos ─────────────────────────
  {
    id: "cadastrar-aluno",
    tema: "Alunos",
    perguntas: [
      "Como cadastro um novo aluno?",
      "adicionar aluno",
      "onde coloco aluno novo",
      "matricular aluno novo",
      "incluir aluno no sistema",
      "cadastro de aluno",
    ],
    resposta: `1. Em [Alunos](/dojo/app/students), clique em “Novo aluno”.
2. Avance as etapas com “Continuar”: nome e nascimento, endereço (o CEP preenche sozinho), telefone ou e-mail (o e-mail é o login do app), unidade e modalidade com a faixa atual, plano e dia de vencimento.
3. Marque as autorizações (LGPD, biometria e termo de responsabilidade) e escolha o contrato ou “Não gerar contrato agora”.
4. Clique em “Cadastrar aluno”: ele já sai matriculado, com a 1ª mensalidade gerada.

Tenha pelo menos um plano criado antes.`,
    tela: "/dojo/app/students",
    tutorial: "cadastrar-aluno",
    relacionadas: ["aluno-menor", "auto-matricula", "criar-plano"],
  },
  {
    id: "aluno-menor",
    tema: "Alunos",
    perguntas: [
      "Como cadastro um aluno menor de idade?",
      "cadastrar criança",
      "aluno kids responsável",
      "dados do responsável do aluno",
      "pai ou mãe do aluno",
    ],
    resposta: `É o mesmo cadastro em “Novo aluno” ([Alunos](/dojo/app/students)). Para menores de 18 anos, o bloco **Responsável legal** é obrigatório: nome, RG, CPF e telefone do responsável.
Pai e filho podem usar o mesmo e-mail no app: o app mostra um seletor de aluno.`,
    tela: "/dojo/app/students",
    tutorial: "cadastrar-aluno",
    relacionadas: ["cadastrar-aluno", "mesmo-email"],
  },
  {
    id: "matricular-plano",
    tema: "Alunos",
    perguntas: [
      "Como coloco um aluno já cadastrado em um plano?",
      "matricular aluno em um plano",
      "aluno sem plano",
      "vincular plano ao aluno",
      "gerar mensalidade do aluno",
    ],
    resposta: `1. Em [Alunos](/dojo/app/students), busque o aluno e clique em “Abrir”.
2. No perfil, abra “Plano e financeiro” › “Plano” e clique em “Cadastrar plano”.
3. Escolha o plano, o dia de vencimento e a data de início (o valor é opcional; em branco usa o do plano, 0,00 = bolsista).
4. Clique em “Cadastrar”.

As mensalidades passam a ser geradas sozinhas (Financeiro › Contas a receber).`,
    tela: "/dojo/app/students",
    tutorial: "matricular-plano",
    relacionadas: ["trocar-plano", "criar-plano"],
  },
  {
    id: "trocar-plano",
    tema: "Alunos",
    perguntas: [
      "Como mudo o aluno de plano?",
      "trocar plano do aluno",
      "aluno quer mudar de mensal para trimestral",
      "mudar valor da mensalidade de um aluno",
      "mudar dia de vencimento do aluno",
    ],
    resposta: `Abra o perfil do aluno em [Alunos](/dojo/app/students) › “Plano e financeiro” › “Plano” e clique em “Trocar plano”. Escolha o novo plano, o valor (opcional), o dia de vencimento e o início da nova vigência. O novo valor entra na próxima cobrança.
Para só mudar o valor ou o dia de vencimento do plano atual, use “Editar” no mesmo cartão. O dia novo vale já para a próxima mensalidade, e as mensalidades em aberto que ainda não venceram mudam para ele no mesmo mês (se o dia novo deste mês já passou, a deste mês fica na data atual). Faturas lançadas à mão não mudam: ajuste em Contas a receber.`,
    tela: "/dojo/app/students",
    relacionadas: ["matricular-plano", "criar-plano"],
  },
  {
    id: "auto-matricula",
    tema: "Alunos",
    perguntas: [
      "Como deixo o próprio aluno se matricular pelo celular?",
      "link de matrícula",
      "aluno se cadastrar sozinho",
      "matrícula online",
      "página de matrícula da academia",
      "link para colocar no instagram",
    ],
    resposta: `1. Em [Alunos](/dojo/app/students), clique em “Página de matrícula”.
2. Copie o link da academia (ou “Abrir” para ver como fica).
3. Envie por WhatsApp, coloque na bio do Instagram ou num QR na recepção.

O aluno preenche os dados, escolhe o plano e já recebe a cobrança da 1ª mensalidade. Você é avisado e ele aparece na lista. Se o link não aparecer, complete [Minha conta](/dojo/app/account) › “Academia”.`,
    tela: "/dojo/app/students",
    tutorial: "auto-matricula",
    relacionadas: ["cadastrar-aluno", "app-acesso"],
  },
  {
    id: "trancar-matricula",
    tema: "Alunos",
    perguntas: [
      "Como tranco a matrícula de um aluno?",
      "congelar matrícula",
      "pausar aluno",
      "aluno vai viajar e quer parar um tempo",
      "aluno machucado vai ficar parado",
      "suspender mensalidade",
    ],
    resposta: `1. Abra o perfil do aluno em [Alunos](/dojo/app/students).
2. Clique em “Mais ações” › **“Trancar matrícula”**.
3. Se quiser, preencha “Reativar automaticamente em” (em branco = tempo indeterminado) e confirme.

Trancar suspende as mensalidades que ainda não venceram e os lembretes; o aluno continua cadastrado e pode ser reativado a qualquer momento.`,
    tela: "/dojo/app/students",
    relacionadas: ["cancelar-aluno", "reativar-aluno"],
  },
  {
    id: "cancelar-aluno",
    tema: "Alunos",
    perguntas: [
      "Como removo um aluno que saiu da academia?",
      "excluir aluno",
      "apagar aluno",
      "aluno saiu como tiro ele",
      "cancelar matrícula definitivamente",
      "desmatricular aluno",
    ],
    resposta: `No perfil do aluno ([Alunos](/dojo/app/students)), clique em “Mais ações” › “Cancelar matrícula”. Há duas opções:
- **“Trancar matrícula”**: pausa as cobranças e pode ser revertida. Na dúvida, prefira esta.
- **“Cancelar definitivamente”**: encerra a matrícula e **apaga todos os registros** do aluno (presenças, mensalidades, contratos, graduações, avaliações, fotos) e o acesso ao app. Não tem volta.`,
    tela: "/dojo/app/students",
    tutorial: "inativar-aluno",
    relacionadas: ["trancar-matricula", "reativar-aluno"],
  },
  {
    id: "reativar-aluno",
    tema: "Alunos",
    perguntas: [
      "Como reativo um aluno trancado?",
      "aluno voltou a treinar",
      "destrancar matrícula",
      "reativar matrícula",
    ],
    resposta: `Abra o perfil do aluno em [Alunos](/dojo/app/students) e clique em “Reativar matrícula” (no topo ou no aviso de matrícula trancada). Se você definiu uma data em “Reativar automaticamente em”, a reativação acontece sozinha nesse dia.
Aluno com matrícula cancelada definitivamente não pode ser reativado: cadastre de novo.`,
    tela: "/dojo/app/students",
    relacionadas: ["trancar-matricula"],
  },
  {
    id: "ficha-aluno",
    tema: "Alunos",
    perguntas: [
      "Onde vejo todas as informações de um aluno?",
      "ficha do aluno",
      "histórico do aluno",
      "editar dados do aluno",
      "corrigir telefone do aluno",
    ],
    resposta: `Em [Alunos](/dojo/app/students), clique em “Abrir” na linha do aluno. O perfil abre na **Visão geral** (plano, financeiro, frequência, faixa, contato, turmas e atividade recente), com avisos do que precisa de atenção (cobrança vencida, aluno sem plano, sem telefone). As outras seções:
- **Cadastro**: Dados pessoais, Saúde, Termos e LGPD, App e check-in (PIN, QR e código de senha) e Benefícios.
- **Plano e financeiro**: Plano, Mensalidades (receber, corrigir, enviar e cobrança avulsa) e Contratos.
- **Evolução**: Graduações, Certificados e Competições.
- **Frequência**: Presenças e Turmas.
- **Anotações**: anotações da equipe e o histórico do aluno.
Para corrigir dados, clique em “Editar dados” no topo (ou em “Editar” no bloco). Faixas, turmas e unidade ficam em “Mais ações” › “Cadastro completo”.`,
    tela: "/dojo/app/students",
    relacionadas: ["analise-atleta", "anamnese"],
  },
  {
    id: "analise-atleta",
    tema: "Alunos",
    perguntas: [
      "Como vejo o desempenho de um aluno?",
      "análise individual do atleta",
      "evolução do aluno",
      "relatório do aluno",
      "frequência do aluno no ano",
    ],
    resposta: `No perfil do aluno, clique em “Desempenho” para abrir a **Análise Individual do Atleta**: índice de performance, check-ins dos últimos 365 dias, maior sequência, frequência mensal e por dia da semana, mapa de calor anual, avaliações, graduações, medalhas e alertas automáticos.`,
    tela: "/dojo/app/students",
    relacionadas: ["ficha-aluno", "aplicar-avaliacao"],
  },
  {
    id: "anamnese",
    tema: "Alunos",
    perguntas: [
      "Onde fica a ficha de saúde do aluno?",
      "anamnese",
      "problema de saúde do aluno",
      "tipo sanguíneo e plano de saúde",
      "lesão do aluno",
    ],
    resposta: `A saúde básica (tipo sanguíneo e plano de saúde) é preenchida no cadastro, e a ficha completa fica no perfil do aluno ([Alunos](/dojo/app/students)) › “Cadastro” › “Saúde”, onde dá para editar direto em “Editar”.`,
    tela: "/dojo/app/students",
    relacionadas: ["ficha-aluno", "lgpd"],
  },
  {
    id: "lgpd",
    tema: "Alunos",
    perguntas: [
      "Onde ficam as autorizações de LGPD do aluno?",
      "termo de uso de imagem",
      "autorização de biometria",
      "termo de responsabilidade",
      "consentimento lgpd",
    ],
    resposta: `As autorizações são marcadas na etapa final do cadastro: LGPD, biometria facial e termo de responsabilidade são obrigatórias; o uso de imagem é opcional. Depois, consulte no perfil do aluno › “Cadastro” › “Termos e LGPD”.`,
    tela: "/dojo/app/students",
    relacionadas: ["cadastrar-aluno", "contrato-matricula"],
  },
  {
    id: "limite-alunos",
    tema: "Alunos",
    perguntas: [
      "Quantos alunos posso cadastrar?",
      "limite de alunos do plano",
      "não consigo cadastrar mais alunos",
      "atingi o limite de alunos",
    ],
    resposta: `O limite é de alunos **ativos**: Início até 40, Essencial até 100, Profissional até 300 e Premium ilimitado. Alunos trancados ou cancelados não contam. Para aumentar, mude de plano em [Assinatura](/dojo/app/subscription).`,
    tela: "/dojo/app/subscription",
    relacionadas: ["planos-sistema", "trancar-matricula"],
  },

  // ───────────────────────── Equipe ─────────────────────────
  {
    id: "cadastrar-professor",
    tema: "Equipe",
    perguntas: [
      "Como cadastro um professor?",
      "adicionar colaborador",
      "cadastrar funcionário",
      "cadastrar recepcionista",
      "incluir instrutor",
    ],
    resposta: `Em [Equipe](/dojo/app/team), clique em “Novo Colaborador”, preencha nome completo e e-mail (o e-mail é necessário para criar o login depois) e clique em “Cadastrar colaborador”. A ficha dele abre em seguida, no mesmo formato da ficha do aluno: a Visão geral mostra remuneração, pagamentos, próximas aulas, contato e acesso ao portal, com avisos do que falta (login, remuneração, telefone). As seções são Cadastro (dados pessoais e profissionais), Acesso ao portal (login e permissões), Agenda (próximas aulas e turmas), Remuneração e pagamentos, Documentos (arquivos e contratos) e Histórico. “Editar dados” e “Mais ações” › “Dados profissionais” abrem a edição numa janela, sem sair da ficha. Para trocar a foto, clique nela; a situação (Ativo, Férias, Afastado, Inativo) e “Desligar colaborador” ficam em “Mais ações”. “Mais ações” também gera a ficha em PDF.`,
    tela: "/dojo/app/team",
    tutorial: "convidar-equipe",
    relacionadas: ["acesso-professor", "folha"],
  },
  {
    id: "acesso-professor",
    tema: "Equipe",
    perguntas: [
      "Como dou acesso ao sistema para meus professores?",
      "criar login para professor",
      "professor entrar no sistema",
      "portal do professor",
      "link do portal da equipe",
    ],
    resposta: `1. Cadastre a pessoa em [Equipe](/dojo/app/team) com e-mail.
2. Em [Usuários do Sistema](/dojo/app/system-users), clique no nome dela e em “Criar login”, definindo uma senha (ou na ficha do colaborador, seção “Acesso ao portal”, que também copia o link do portal e envia o acesso pelo WhatsApp). A senha precisa ter pelo menos 8 caracteres.
3. Em cada módulo, escolha “Sem acesso”, “Consultar” ou “Consultar e registrar” e clique em “Salvar permissões”. Enquanto você não salvar, vale o padrão do cargo.

Professores e recepção entram pelo **Portal da Equipe**: copie o endereço no botão “Link do Portal da Equipe”, na tela da Equipe. Só quem está com situação **Ativo** entra; em Férias, Afastado, Inativo ou Desligado o acesso fica suspenso.
Se o e-mail já tiver conta no sistema (por exemplo, no app do aluno), o login é só vinculado e a senha dessa conta não muda: o colaborador entra com a senha que já usa.`,
    tela: "/dojo/app/system-users",
    tutorial: "convidar-equipe",
    relacionadas: ["permissoes", "senha-professor"],
  },
  {
    id: "permissoes",
    tema: "Equipe",
    perguntas: [
      "Como mudo as permissões de um professor ou da recepção?",
      "professor ver só alunos e check-in",
      "esconder o financeiro do professor",
      "limitar o que a recepção vê",
      "permissão de acesso",
      "professor só consultar sem editar",
      "recepção registrar venda",
      "diferença entre consultar e registrar",
    ],
    resposta: `Em [Usuários do Sistema](/dojo/app/system-users), clique no nome do colaborador (ou na ficha dele em [Equipe](/dojo/app/team) › seção “Acesso ao portal”). Em cada módulo do Portal da Equipe, escolha:
- **Sem acesso**: o módulo não aparece para ele.
- **Consultar**: ele só vê (ex.: a ficha dos alunos, as turmas, o histórico de graduações).
- **Consultar e registrar**: ele também registra. Existe em Frequência (registrar e desfazer presença de hoje), Graduações (registrar faixa ou grau), Avisos (publicar para os alunos) e Vendas (venda paga na hora).

Abaixo de cada módulo aparece o que a pessoa passa a fazer. Clique em “Salvar permissões”: vale na hora, sem ela precisar sair. Os botões “Padrão do cargo”, “Tudo: consultar”, “Tudo liberado” e “Bloquear tudo” ajudam a começar.
Financeiro, Planos, Equipe, Unidades, AMT Pay e as configurações ficam só com você: a equipe nunca acessa esses módulos.`,
    tela: "/dojo/app/system-users",
    tutorial: "usuarios-permissoes",
    relacionadas: ["acesso-professor", "revogar-acesso"],
  },
  {
    id: "senha-professor",
    tema: "Equipe",
    perguntas: [
      "O professor esqueceu a senha, e agora?",
      "trocar senha do professor",
      "redefinir senha da recepção",
    ],
    resposta: `Em [Usuários do Sistema](/dojo/app/system-users), abra o cartão do colaborador e clique em “Trocar senha” para definir uma senha nova (ou na ficha dele em [Equipe](/dojo/app/team) › seção “Acesso ao portal” › “Trocar senha”; mínimo de 8 caracteres). Se o login foi vinculado a uma conta que já existia (ex.: app do aluno), a senha não pode ser trocada por aqui: o colaborador usa “Esqueci minha senha” na tela de login.`,
    tela: "/dojo/app/system-users",
    relacionadas: ["revogar-acesso", "permissoes"],
  },
  {
    id: "revogar-acesso",
    tema: "Equipe",
    perguntas: [
      "Como tiro o acesso de um professor que saiu?",
      "bloquear login de funcionário",
      "remover acesso da equipe",
      "professor saiu da academia",
    ],
    resposta: `Na ficha dele em [Equipe](/dojo/app/team), clique em “Desligar” (ou mude a situação para “Desligado”): o acesso ao painel e ao Portal da Equipe é revogado na hora e a data de desligamento é registrada; o histórico fica guardado. Para só tirar o login e manter o cadastro ativo, use “Revogar acesso” em [Usuários do Sistema](/dojo/app/system-users) (ou “Desvincular” na aba “Acesso” da ficha).`,
    tela: "/dojo/app/system-users",
    relacionadas: ["senha-professor"],
  },
  {
    id: "limite-usuarios",
    tema: "Equipe",
    perguntas: [
      "Quantos usuários da equipe posso ter?",
      "limite de logins",
      "não consigo criar mais um login",
    ],
    resposta: `Usuários do sistema por plano: Início 1, Essencial 2, Profissional 5 e Premium ilimitado. Para mais logins, mude de plano em [Assinatura](/dojo/app/subscription).`,
    tela: "/dojo/app/subscription",
    relacionadas: ["planos-sistema"],
  },
  {
    id: "folha",
    tema: "Equipe",
    perguntas: [
      "Como pago os professores pela folha?",
      "folha de pagamento",
      "salário do professor",
      "pagar por aula dada",
      "comissão e bônus do professor",
      "adiantamento do funcionário",
    ],
    resposta: `1. Na ficha do colaborador em [Equipe](/dojo/app/team) › “Remuneração e pagamentos” › “Remuneração”, clique em “Editar” (ou “Configurar”) e escolha o tipo de vínculo (CLT, estágio, aprendiz, autônomo/RPA, MEI ou PJ), como ele recebe (salário fixo, hora/aula, por aula…), os valores e a data de pagamento.
2. Em [Folha de Pagamento](/dojo/app/team/payroll), aba “Holerites do mês”, cada colaborador aparece com proventos, descontos e líquido já calculados: INSS, IRRF, FGTS, DSR e vale-transporte conforme o vínculo, e as aulas da agenda para quem recebe por hora ou por aula (substituições contam para quem deu a aula). Em “Variáveis” você informa faltas, atrasos, horas extras, horas noturnas e proventos ou descontos só daquele mês.
3. Marque os colaboradores e clique em “Fechar”. O líquido entra em Financeiro › Contas a pagar vencendo na data de pagamento de cada um, e as guias do mês (FGTS e INSS/IRRF) entram vencendo no dia 20 do mês seguinte.
4. Adiantamento, bônus, comissão, hora extra, reembolso ou desconto: “Lançamento avulso”. Para quem tem retenção (CLT, estágio, aprendiz, RPA), bônus, comissão e hora extra lançados entram no holerite e pagam imposto; adiantamento e desconto reduzem o líquido; reembolso é pago à parte.

Use “Pagar” na aba “Lançamentos do mês” quando pagar. O holerite sai em “Mais ações” › “Imprimir holerite” na linha do colaborador, ou na ficha dele, em “Holerites”.`,
    tela: "/dojo/app/team/payroll",
    relacionadas: ["holerite", "data-pagamento-salario", "encargos-folha", "ponto-equipe", "ferias-colaborador", "decimo-terceiro", "rescisao", "substituir-professor"],
  },
  {
    id: "holerite",
    tema: "Equipe",
    perguntas: [
      "Como emito o holerite do professor?",
      "contracheque",
      "recibo de salário",
      "imprimir holerite",
      "RPA do autônomo",
      "reabrir holerite",
    ],
    resposta: `Em [Folha de Pagamento](/dojo/app/team/payroll), aba “Holerites do mês”, abra “Mais ações” (os três pontos) na linha do colaborador:
- “Prévia do holerite”: antes de fechar, sai com a marca de prévia (não vale como recibo).
- “Imprimir holerite”: depois de fechar, sai o documento definitivo para imprimir ou salvar em PDF, com assinatura do colaborador.

O documento muda conforme o vínculo: holerite (CLT e aprendiz), recibo de bolsa (estágio), RPA (autônomo) ou recibo (MEI e PJ). Ele usa os dados guardados no fechamento, então reimprimir depois sai igual.
Os holerites também ficam na ficha do colaborador › “Remuneração e pagamentos” › “Holerites”.
Para corrigir um holerite fechado, use “Reabrir holerite”: o salário sai de Contas a pagar e o holerite volta a rascunho. Só dá para reabrir enquanto o salário não foi pago.
CPF, PIS/PASEP, CTPS e CBO do holerite são preenchidos na ficha › “Mais ações” › “Dados profissionais”; o CNPJ e o endereço vêm do cadastro da academia.`,
    tela: "/dojo/app/team/payroll",
    relacionadas: ["folha", "encargos-folha"],
  },
  {
    id: "data-pagamento-salario",
    tema: "Equipe",
    perguntas: [
      "Como defino o dia de pagamento do salário?",
      "quinto dia útil",
      "data de pagamento do professor",
      "pagar todo dia 30",
    ],
    resposta: `Na ficha do colaborador em [Equipe](/dojo/app/team) › “Remuneração e pagamentos” › “Remuneração”, clique em “Editar” e escolha em “Data de pagamento”:
- “Dia útil do mês seguinte” (padrão: 5º, o prazo da CLT; sábado conta como dia útil);
- “Dia fixo do mês seguinte”;
- “Dia fixo do próprio mês” (ex.: todo dia 30).

Dia que cai em domingo ou feriado nacional é antecipado. Ao fechar a folha, o salário entra em Contas a pagar vencendo nessa data. A próxima data aparece na ficha, na Visão geral.`,
    tela: "/dojo/app/team",
    relacionadas: ["folha", "holerite"],
  },
  {
    id: "encargos-folha",
    tema: "Equipe",
    perguntas: [
      "Como o sistema calcula INSS, IRRF e FGTS?",
      "tabela do INSS",
      "tabela do imposto de renda",
      "INSS patronal",
      "guia do FGTS",
      "salário-família",
      "vale-transporte desconto",
    ],
    resposta: `O cálculo usa as tabelas oficiais do ano, já preenchidas: INSS progressivo até o teto, IRRF com a dedução mais vantajosa (dependentes ou desconto simplificado) e a redução da Lei 15.270 (imposto zerado até R$ 5.000), FGTS de 8% (aprendiz 2%), salário-família e vale-transporte de até 6% do salário-base. Estágio não tem INSS nem FGTS; o autônomo (RPA) tem INSS de 11% e, se você configurar, ISS. MEI e PJ não têm retenção.

Em [Folha de Pagamento](/dojo/app/team/payroll) › “Tabelas e encargos” você:
- informa o INSS patronal (0% no Simples Nacional, em que ele vai no DAS);
- liga ou desliga as guias automáticas em Contas a pagar (FGTS e INSS/IRRF, vencendo no dia 20 do mês seguinte);
- confere ou ajusta as tabelas, caso o governo mude algo no meio do ano (“Restaurar tabelas oficiais” desfaz o ajuste).

O sistema calcula e emite os holerites. O envio de eSocial, FGTS Digital e DCTFWeb continua com seu contador.`,
    tela: "/dojo/app/team/payroll",
    relacionadas: ["folha", "holerite"],
  },
  {
    id: "ferias-colaborador",
    tema: "Equipe",
    perguntas: [
      "Como dou férias para o professor?",
      "férias do funcionário",
      "recibo de férias",
      "vender férias abono pecuniário",
      "férias vencidas",
      "período aquisitivo",
    ],
    resposta: `Férias com recibo valem para CLT e aprendiz e dependem da data de admissão (ficha › “Mais ações” › “Dados profissionais”).
1. Na ficha do colaborador › “Remuneração e pagamentos” › “Férias e 13º” aparecem os períodos aquisitivos: direito, dias gozados, saldo e o prazo para conceder. Em [Folha de Pagamento](/dojo/app/team/payroll), aba “Férias”, você vê a equipe toda, com alerta quando o prazo está perto ou já venceu (depois dele, a lei manda pagar em dobro).
2. Clique em “Programar férias”: escolha o período, o início, os dias de gozo, se o colaborador vende 1/3 (abono pecuniário) e a data do aviso. O recibo aparece ao lado, já calculado: salário + média das variáveis dos últimos 12 meses, 1/3, INSS e IRRF.
3. “Programar” guarda como programada; “Fechar recibo” lança o líquido em Contas a pagar vencendo 2 dias antes do início e soma FGTS e INSS/IRRF às guias do mês.
4. No mês das férias, o holerite paga só os dias trabalhados e acerta o INSS com o que o recibo já reteve.

As faltas sem justificativa registradas nos holerites reduzem o direito (30, 24, 18 ou 12 dias). Férias pagas antes de usar o sistema podem ser registradas com “Já foram pagas fora do sistema”, para o saldo ficar certo. Enquanto o pagamento não for feito, dá para reabrir ou descartar em “Mais ações” (os três pontos).`,
    tela: "/dojo/app/team/payroll",
    relacionadas: ["decimo-terceiro", "folha", "holerite"],
  },
  {
    id: "decimo-terceiro",
    tema: "Equipe",
    perguntas: [
      "Como pago o 13º salário?",
      "décimo terceiro",
      "primeira parcela do 13º",
      "segunda parcela do 13º",
      "avos do 13º",
    ],
    resposta: `Em [Folha de Pagamento](/dojo/app/team/payroll), aba “13º salário”, ficam os colaboradores CLT e aprendiz do ano (o ano segue o mês escolhido no topo da página):
- escolha “1ª parcela” (metade, sem INSS e sem IRRF, até 30/11) ou “2ª parcela” (13º inteiro com INSS e IRRF, menos a 1ª parcela, até 20/12);
- marque os colaboradores e clique em “Fechar”, informando a data de pagamento. O líquido vai para Contas a pagar e cada um ganha o recibo para imprimir.

Avos: cada mês do ano com 15 dias ou mais de contrato. A base é o salário + a média das variáveis de janeiro a novembro. O FGTS entra na guia do mês do pagamento; o INSS e o IRRF da 2ª parcela, numa guia própria que vence em 20/12. Para desfazer uma parcela ainda não paga, use a ficha do colaborador › “Férias e 13º”. Quem foi desligado no ano recebe o 13º proporcional na rescisão.`,
    tela: "/dojo/app/team/payroll",
    relacionadas: ["ferias-colaborador", "rescisao", "encargos-folha"],
  },
  {
    id: "rescisao",
    tema: "Equipe",
    perguntas: [
      "Como faço a rescisão do professor?",
      "demitir funcionário",
      "pedido de demissão",
      "termo de rescisão TRCT",
      "aviso prévio",
      "multa do FGTS 40%",
      "acordo 484-A",
    ],
    resposta: `Para CLT e aprendiz: na ficha do colaborador, “Mais ações” › “Calcular rescisão e desligar” (ou “Férias e 13º” › “Calcular rescisão”).
1. Escolha o tipo: dispensa sem justa causa, pedido de demissão, acordo (art. 484-A), fim do contrato por prazo (experiência) ou justa causa.
2. Escolha o aviso prévio (trabalhado, indenizado, dispensado ou não cumprido, conforme o tipo) e o último dia trabalhado. Na dispensa e no acordo, informe o saldo do FGTS do extrato para a multa; em branco, o sistema estima pelos documentos fechados.
3. O termo aparece calculado: saldo de salário, aviso prévio proporcional (30 dias + 3 por ano), 13º proporcional, férias vencidas (em dobro se passou o prazo) e proporcionais com 1/3, INSS e IRRF, e a multa de 40% (ou 20% no acordo).
4. “Fechar rescisão” lança o líquido em Contas a pagar com vencimento em 10 dias, cria a guia do FGTS rescisório com a multa, muda o colaborador para Desligado e revoga o acesso ao Portal da Equipe. O termo sai em “Holerites” ou em “Férias e 13º”.

Se o holerite do mês já foi fechado, reabra-o antes: o saldo de salário entra na rescisão. Enquanto nada for pago, “Desfazer rescisão” volta tudo. Seguro-desemprego, chave do FGTS e o envio ao eSocial ficam com o contador. Para estágio, autônomo, MEI e PJ use só “Desligar colaborador”.`,
    tela: "/dojo/app/team",
    relacionadas: ["decimo-terceiro", "ferias-colaborador", "folha"],
  },
  {
    id: "ponto-equipe",
    tema: "Equipe",
    perguntas: [
      "Como controlo o ponto dos professores?",
      "folha de ponto",
      "espelho de ponto",
      "registrar falta do funcionário",
      "banco de horas hora extra",
      "jornada de trabalho",
    ],
    resposta: `Em [Folha de Pagamento](/dojo/app/team/payroll), aba “Ponto”, escolha o colaborador; o mês é o do topo da página.
- O registro é por exceção: dia útil sem marcação conta como jornada cumprida. Lance só o que foge da jornada: “Falta”, “Falta justificada”, “Afastado”, “Feriado local”, “Folga compensada” ou os horários de entrada e saída (até dois períodos por dia). Cada linha salva ao sair dela.
- O resumo mostra horas previstas e trabalhadas, extras 50% (dia útil ou folga) e 100% (domingo e feriado), horas noturnas (22h às 5h), atrasos, faltas e descansos semanais perdidos. A tolerância é de 10 minutos por dia.
- “Levar para o holerite” copia faltas, atrasos e horas extras e noturnas para as variáveis do holerite do mês.
- “Jornada” define as horas previstas por dia da semana (até 44 h semanais); sem ajuste, vale o padrão pelas horas semanais da remuneração.
- “Espelho” imprime o mês para o colaborador assinar.

Avisos aparecem quando falta intervalo de 1 h, quando há menos de 11 h entre jornadas ou mais de 2 h extras no dia. A marcação pelo próprio colaborador (relógio ou aplicativo de ponto) exige equipamento homologado e não é feita aqui.`,
    tela: "/dojo/app/team/payroll",
    relacionadas: ["folha", "holerite"],
  },
  {
    id: "substituir-professor",
    tema: "Equipe",
    perguntas: [
      "O professor faltou, como coloco outro na aula?",
      "substituir professor",
      "trocar professor da aula",
      "professor de férias",
      "escala dos professores",
    ],
    resposta: `Em [Escalas](/dojo/app/team/schedules), clique em “Substituir Professor”, escolha o novo professor e o motivo. Use “Aplicar em período” para cobrir vários dias (férias, por exemplo). As abas “Hoje”, “Semana” e “Histórico” mostram a escala.`,
    tela: "/dojo/app/team/schedules",
    relacionadas: ["folha", "editar-turma"],
  },

  // ───────────────────────── Rotina ─────────────────────────
  {
    id: "criar-turma",
    tema: "Turmas e agenda",
    perguntas: [
      "Como crio uma turma e coloco na agenda?",
      "criar turma",
      "nova turma",
      "cadastrar horário de aula",
      "montar a grade de horários",
    ],
    resposta: `1. Em [Turmas](/dojo/app/classes), clique em “Nova turma”.
2. Nome, modalidade, unidade e professor principal (nível, limite de alunos e cor são opcionais).
3. Em “Adicionar horário”, escolha o dia da semana e o início e o fim (pode ter vários).
4. Clique em “Salvar turma”: ela aparece sozinha na [Agenda](/dojo/app/schedule).`,
    tela: "/dojo/app/classes",
    tutorial: "criar-turma",
    relacionadas: ["alunos-turma", "editar-turma", "agenda"],
  },
  {
    id: "editar-turma",
    tema: "Turmas e agenda",
    perguntas: [
      "Como mudo o horário de uma aula?",
      "alterar horário da turma",
      "trocar professor da turma",
      "editar turma",
      "cancelar uma turma",
    ],
    resposta: `Em [Turmas](/dojo/app/classes), abra a turma e altere horários, professor ou dados; ou, na [Agenda](/dojo/app/schedule), clique na aula e em “Editar” (a mudança vale para a turma). Para tirar a turma da agenda, marque-a como inativa ou use “Remover turma”.`,
    tela: "/dojo/app/classes",
    relacionadas: ["criar-turma", "substituir-professor"],
  },
  {
    id: "alunos-turma",
    tema: "Turmas e agenda",
    perguntas: [
      "Como coloco alunos em uma turma?",
      "matricular aluno na turma",
      "tirar aluno da turma",
      "lista de alunos da turma",
    ],
    resposta: `Em [Turmas](/dojo/app/classes), use “Gerenciar alunos da turma” na turma desejada. Também dá para ver as turmas de cada aluno no perfil dele › “Frequência” › “Turmas”.`,
    tela: "/dojo/app/classes",
    relacionadas: ["criar-turma", "limite-turma"],
  },
  {
    id: "limite-turma",
    tema: "Turmas e agenda",
    perguntas: [
      "Como limito a quantidade de alunos por turma?",
      "lotação máxima da turma",
      "turma lotada",
      "vagas da turma",
    ],
    resposta: `Edite a turma em [Turmas](/dojo/app/classes) e preencha “Máx. alunos”. A [Agenda](/dojo/app/schedule) mostra a taxa de ocupação.`,
    tela: "/dojo/app/classes",
    relacionadas: ["alunos-turma"],
  },
  {
    id: "turma-reservada",
    tema: "Turmas e agenda",
    perguntas: [
      "Como tiro uma turma do site e do chatbot?",
      "esconder aula particular do site",
      "turma particular aparece no site",
      "não mostrar turma no chatbot",
      "turma reservada",
    ],
    resposta: `Edite a turma em [Turmas](/dojo/app/classes) e desligue “Mostrar no site e no chatbot”. Use em turma reservada, como aula particular com o nome do aluno: ela sai da grade do [Site da academia](/dojo/app/site) e dos horários que o [Chatbot](/dojo/app/chatbot) responde. Na agenda, na presença e no App do Aluno de quem está nela, nada muda. Na lista de Turmas, ela aparece com o aviso “Reservada: fora do site e do chatbot”.`,
    tela: "/dojo/app/classes",
    relacionadas: ["editar-turma", "site-academia", "chatbot"],
  },
  {
    id: "agenda",
    tema: "Turmas e agenda",
    perguntas: [
      "Como acompanho os horários da semana?",
      "agenda de aulas",
      "ver as aulas de hoje",
      "calendário de aulas",
      "aulas do mês",
    ],
    resposta: `Na [Agenda](/dojo/app/schedule), alterne entre “Dia”, “Semana” e “Mês” e use as setas e “Hoje”. Filtre por modalidade, espaço, unidade, status ou professor. Clique em uma aula para ver horários, alunos e ações.`,
    tela: "/dojo/app/schedule",
    tutorial: "usar-agenda",
    relacionadas: ["criar-turma", "espacos"],
  },
  {
    id: "espacos",
    tema: "Turmas e agenda",
    perguntas: [
      "Como cadastro as salas e tatames?",
      "espaços da academia",
      "duas aulas no mesmo horário em salas diferentes",
      "cadastrar sala",
    ],
    resposta: `Na [Agenda](/dojo/app/schedule), abra a aba “Espaços” e cadastre as salas ou tatames. Depois escolha o espaço em cada turma; a agenda filtra por espaço.`,
    tela: "/dojo/app/schedule",
    relacionadas: ["agenda", "criar-turma"],
  },
  {
    id: "checkin-config",
    tema: "Check-in",
    perguntas: [
      "Como funciona o check-in dos alunos?",
      "configurar check-in",
      "formas de check-in",
      "como o aluno marca presença",
      "check-in por gps",
      "raio da localização do check-in",
    ],
    resposta: `O check-in registra a presença e alimenta o ranking e a graduação por aulas.
1. Em [Check-in](/dojo/app/checkin), abra a aba “Configurações”.
2. Ative as formas que quer: GPS pelo app, QR fixo na parede, PIN ou QR pessoal no kiosk, ou foto.
3. Em “Validação por localização (GPS)”, defina o raio em metros (padrão 50 m).
4. Clique em “Salvar”, no fim da página.

O app do aluno mostra só as formas ativadas: “Estou na academia” (GPS) e “Escanear QR da academia” registram pelo celular; o QR pessoal e o PIN aparecem apenas para ele mostrar no kiosk. Com todas desligadas, o app avisa que a presença é registrada pela academia.`,
    tela: "/dojo/app/checkin",
    tutorial: "checkin-qr",
    relacionadas: ["qr-parede", "kiosk", "checkin-manual"],
  },
  {
    id: "limite-checkin-dia",
    tema: "Check-in",
    perguntas: [
      "Como limito a quantidade de check-ins por aluno por dia?",
      "limite diário de check-in",
      "aluno fazendo dois check-ins no mesmo dia",
      "só um check-in por dia",
      "impedir check-in duplicado",
    ],
    resposta: `Em [Check-in](/dojo/app/checkin) › aba “Configurações”, preencha “Limite de check-ins por aluno por dia” (em branco = sem limite) e clique em “Salvar”.
- O limite renova à meia-noite.
- Vale para todas as formas: app, kiosk, check-in manual e retroativo, Portal da Equipe, foto da turma e Gympass/TotalPass.
- “Impedir check-ins duplicados para a mesma aula” evita duas presenças na mesma aula.`,
    tela: "/dojo/app/checkin",
    relacionadas: ["checkin-config", "checkin-manual"],
  },
  {
    id: "qr-parede",
    tema: "Check-in",
    perguntas: [
      "Como imprimo o QR Code do check-in?",
      "qr code da parede",
      "qr fixo na entrada",
      "aluno escanear qr para presença",
    ],
    resposta: `Em [Check-in](/dojo/app/checkin) › “Configurações”, ative o QR fixo, clique em “Gerar QR” na unidade e depois em “Imprimir”. Cole na entrada: o aluno escaneia pelo app e a presença é registrada.`,
    tela: "/dojo/app/checkin",
    tutorial: "checkin-qr",
    relacionadas: ["checkin-config", "kiosk"],
  },
  {
    id: "kiosk",
    tema: "Check-in",
    perguntas: [
      "Como deixo um tablet de check-in na recepção?",
      "kiosk",
      "totem de check-in",
      "check-in por pin",
      "aluno sem celular fazer check-in",
    ],
    resposta: `Abra [Check-in](/dojo/app/checkin) › aba “Kiosk” num tablet ou computador da recepção. O aluno se identifica com o PIN ou o QR pessoal dele (aba “PIN/QR”). Ative essas formas na aba “Configurações”.`,
    tela: "/dojo/app/checkin",
    relacionadas: ["checkin-config", "checkin-manual", "pin-qr-aluno"],
  },
  {
    id: "pin-qr-aluno",
    tema: "Check-in",
    perguntas: [
      "Onde vejo o PIN e o QR Code do aluno?",
      "pin do aluno",
      "qr code do aluno",
      "aluno esqueceu o pin",
      "gerar novo pin",
      "imprimir qr do aluno",
    ],
    resposta: `No perfil do aluno ([Alunos](/dojo/app/students)) › “Cadastro” › “App e check-in”, o bloco “Check-in” mostra o PIN e o QR Code pessoal. Use “Novo PIN” ou “Novo QR” para trocar (o código anterior deixa de funcionar) e “Baixar QR” para imprimir. O QR é o mesmo da carteirinha do app.`,
    tela: "/dojo/app/students",
    relacionadas: ["kiosk", "senha-aluno"],
  },
  {
    id: "checkin-manual",
    tema: "Check-in",
    perguntas: [
      "Como lanço a presença de quem esqueceu de fazer check-in?",
      "check-in retroativo",
      "presença manual",
      "marcar presença pelo professor",
      "aluno esqueceu de marcar presença",
    ],
    resposta: `Em [Check-in](/dojo/app/checkin), use “Check-in retroativo”: busque o aluno (nome, CPF, telefone, e-mail ou PIN), informe data, hora, turma e uma observação, e confirme.`,
    tela: "/dojo/app/checkin",
    relacionadas: ["presencas", "visitante"],
  },
  {
    id: "visitante",
    tema: "Check-in",
    perguntas: [
      "Como registro uma aula experimental?",
      "visitante",
      "aluno experimental",
      "pessoa veio conhecer a academia",
    ],
    resposta: `Em [Check-in](/dojo/app/checkin), use “Visitante” para registrar quem veio fazer aula experimental. Se a pessoa fechar, cadastre como aluno ou mande o link da [página de matrícula](/dojo/app/students).`,
    tela: "/dojo/app/checkin",
    relacionadas: ["auto-matricula", "checkin-manual"],
  },
  {
    id: "presencas",
    tema: "Check-in",
    perguntas: [
      "Como vejo quem veio treinar hoje?",
      "histórico de check-ins",
      "relatório de frequência",
      "quantos alunos vieram no mês",
    ],
    resposta: `Em [Check-in](/dojo/app/checkin):
- “Painel”: presentes agora, check-ins de hoje, média diária e horário de pico.
- “Presentes”: quem está no dojo.
- “Histórico” e “Relatórios”: presenças por período (o relatório agrupa por dia, aluno ou método e exporta CSV).
- “Lista de presença”: a chamada de cada turma com presenças e faltas, em PDF.
- “Ausências”: quem está faltando muito.
A frequência de cada aluno fica no perfil dele › “Frequência” (calendário das últimas 12 semanas e histórico de check-ins).`,
    tela: "/dojo/app/checkin",
    relacionadas: ["lista-presenca", "ausencias", "ranking"],
  },
  {
    id: "lista-presenca",
    tema: "Check-in",
    perguntas: [
      "Como imprimo a lista de presença?",
      "lista de presença da turma em PDF",
      "lista de chamada",
      "presenças e faltas do mês",
      "relatório de faltas por turma",
      "folha de frequência para imprimir",
    ],
    resposta: `Em [Check-in](/dojo/app/checkin) › “Lista de presença”:
1. Escolha o período: “Dia”, “Semana”, “Mês” ou “Período personalizado” (até 93 dias).
2. Escolha a turma ou deixe “Todas as turmas” (cada turma sai na própria página).
3. Clique em “Gerar PDF / imprimir” e, na janela que abrir, em “Imprimir / PDF” (para salvar, escolha “Salvar como PDF”).

Cada coluna é um dia de aula da turma (os dias da semana dos horários dela): **P** = presente, **F** = falta, **R** = recesso da academia (não conta como falta nem entra na frequência), **–** = antes de o aluno entrar na turma, em branco = aula de hoje (enquanto não há presença) ou futura (dá para imprimir antes e marcar à mão). No fim de cada linha ficam as presenças, as faltas e a frequência em %. Check-in sem turma conta para as turmas do aluno que têm aula no dia; quem treinou sem estar na turma aparece como “avulso”. A lista respeita a unidade escolhida no topo.`,
    tela: "/dojo/app/checkin",
    relacionadas: ["presencas", "ausencias", "checkin-manual"],
  },
  {
    id: "ausencias",
    tema: "Check-in",
    perguntas: [
      "Quais alunos estão faltando muito?",
      "alunos sem check-in há muitos dias",
      "aluno que parou de vir",
      "quem está treinando menos",
      "relatório de ausências",
    ],
    resposta: `Em [Check-in](/dojo/app/checkin) › “Ausências”:
- **Alunos faltando muito**: alunos ativos sem check-in há 14 dias ou mais (dá para trocar para 7, 21 ou 30 dias). É a mesma regra dos “Alunos sumidos” do [Radar da Academia](/dojo/app); quem entrou há menos tempo que o prazo não aparece.
- **Treinando bem menos**: quem ainda vem, mas fez metade ou menos das aulas do mês anterior (com pelo menos 4 aulas antes).

Os dias de [recesso](/dojo/app/account?tab=recess) não contam como dias sem treinar, e o “treinando bem menos” compara o ritmo dos dias sem recesso.

Cada nome abre a ficha do aluno, e o botão “PDF” imprime as duas listas. A análise só aparece se a academia usou o check-in nos últimos 60 dias.`,
    tela: "/dojo/app/checkin",
    relacionadas: ["radar", "lista-presenca", "presencas", "recesso"],
  },
  {
    id: "recesso",
    tema: "Minha conta",
    perguntas: [
      "Como configuro o recesso da academia?",
      "férias de fim de ano",
      "academia fechada por alguns dias",
      "parar os lembretes de aula nas férias",
      "não contar falta no recesso",
      "avisar os alunos do recesso",
    ],
    resposta: `Em [Minha conta](/dojo/app/account?tab=recess) › aba “Recesso”: dê um nome (ex.: Recesso de fim de ano), escolha as datas “De” e “Até” e clique em “Cadastrar recesso”. Vale para a academia toda, e dá para cadastrar vários períodos (um de cada vez nas mesmas datas).

Durante o recesso:
- os alunos **não recebem** os avisos automáticos de aula: lembrete de aula, mudança de grade e confirmação de presença (no app e no WhatsApp);
- os avisos de **financeiro continuam** (vencimento, atraso, pagamento recebido) e as mensalidades não param; para parar a cobrança de um aluno, use o trancamento;
- **faltas não contam**: na [lista de presença](/dojo/app/checkin?aba=lista) o dia aparece como **R**, e o Radar e as Ausências não contam esses dias. Quem treinar no recesso ganha a presença normalmente.

O botão “Avisar os alunos” publica um aviso fixado no Quadro de Avisos (“Não teremos aulas de … a …. Voltamos na …”) e notifica os alunos; ele sai do quadro no dia da volta. No app do aluno, um cartão na página inicial mostra o recesso desde 15 dias antes até o fim.`,
    tela: "/dojo/app/account",
    relacionadas: ["ausencias", "lista-presenca", "radar"],
  },
  {
    id: "ranking",
    tema: "Rotina",
    perguntas: [
      "Como funciona o ranking de check-ins?",
      "ranking dos alunos",
      "aluno mais frequente",
      "classificação por presença",
    ],
    resposta: `O [Ranking](/dojo/app/ranking) ordena os alunos de cada turma pela quantidade de check-ins. Escolha a turma e alterne entre “Total”, “Ano”, “Mês” e “Semana”. No app, o aluno vê o top 10 e a própria posição, com nome abreviado (ex.: “Maria L.”) e foto só de quem autorizou o uso de imagem, o que estimula a frequência.`,
    tela: "/dojo/app/ranking",
    tutorial: "ranking-checkins",
    relacionadas: ["presencas"],
  },
  {
    id: "avisos",
    tema: "Rotina",
    perguntas: [
      "Como envio um recado para todos os alunos?",
      "mandar aviso para os alunos",
      "avisar que não vai ter aula no feriado",
      "comunicado para uma turma",
      "quadro de avisos",
      "mural da academia",
    ],
    resposta: `1. Em [Quadro de Avisos](/dojo/app/announcements), clique em “Novo aviso”.
2. Preencha título e conteúdo (imagem e vídeo são opcionais).
3. Em “Público-alvo”, escolha todos os alunos ou filtre por turma, filial ou graduação.
4. Deixe “Enviar notificação” ligado para o aviso chegar no celular.
5. Clique em “Publicar” (“Salvar rascunho” guarda sem mostrar).

No app, o aviso fica marcado como lido quando o aluno o abre. Se você ligar “Confirmar leitura” no aviso, ele só conta como lido quando o aluno toca em “Confirmar leitura”. Quem leu aparece em “Leituras”, no card do aviso.`,
    tela: "/dojo/app/announcements",
    tutorial: "quadro-avisos",
    relacionadas: ["aviso-agendado", "notificacoes-aluno", "whatsapp"],
  },
  {
    id: "aviso-agendado",
    tema: "Rotina",
    perguntas: [
      "Posso agendar um aviso?",
      "aviso com data para sair",
      "aviso expira",
      "destacar aviso",
    ],
    resposta: `Sim. No aviso, preencha “Publicar em” com a data futura e, se quiser, “Expira em”. Marque “Destaque” para ele ficar em evidência no app. A tela mostra agendados, expirados, visualizações e leituras.`,
    tela: "/dojo/app/announcements",
    relacionadas: ["avisos"],
  },

  // ───────────────────────── Ensino & Graduação ─────────────────────────
  {
    id: "faixas",
    tema: "Faixas e graduações",
    perguntas: [
      "Como configuro as faixas e modalidades do meu dojo?",
      "cadastrar faixas",
      "criar modalidade",
      "adicionar modalidade nova",
      "ordem das faixas",
      "graus da faixa",
    ],
    resposta: `Em [Modalidades e Faixas](/dojo/app/belts):
1. Clique na modalidade (não achou? digite em “Nova modalidade” e clique em “Criar modalidade e faixa”).
2. Clique em “Nova faixa”: nome, cor, ordem e máximo de graus.
3. Clique em “Salvar” e repita para as outras.

Faixas “global AMT” já vêm prontas e não podem ser editadas; as suas ficam só para o seu dojo.`,
    tela: "/dojo/app/belts",
    tutorial: "criar-faixas",
    relacionadas: ["criterios-graduacao", "graduar-aluno"],
  },
  {
    id: "criterios-graduacao",
    tema: "Faixas e graduações",
    perguntas: [
      "Como configuro o tempo e as aulas necessárias para graduar?",
      "quantas aulas precisa para trocar de faixa",
      "tempo mínimo na faixa",
      "critério de graduação",
      "requisito para graduar",
    ],
    resposta: `1. Em [Modalidades e Faixas](/dojo/app/belts), clique no lápis da faixa.
2. Em “Critério para próxima graduação”, escolha o modo: tempo mínimo, mínimo de aulas (check-ins), mediante avaliação ou mérito (decisão do instrutor).
3. Preencha meses e/ou aulas mínimas e clique em “Salvar”.

Em [Graduações](/dojo/app/graduations) cada aluno mostra o progresso. No perfil do aluno › “Evolução” › “Graduações” dá para mudar o critério só para ele.`,
    tela: "/dojo/app/belts",
    tutorial: "criterios-graduacao",
    relacionadas: ["graduar-aluno", "faixas"],
  },
  {
    id: "graduar-aluno",
    tema: "Faixas e graduações",
    perguntas: [
      "Como registro a graduação de um aluno?",
      "trocar a faixa do aluno",
      "aluno passou de faixa",
      "exame de faixa",
      "cerimônia de graduação",
      "dar grau para o aluno",
    ],
    resposta: `1. Em [Graduações](/dojo/app/graduations), marque os alunos e clique em “Continuar” (o botão fica sempre no rodapé). Com muitos alunos, filtre por turma, modalidade ou graduação atual e use “Marcar listados”; no celular os filtros ficam em “Filtros”.
2. Escolha a nova faixa e o grau; preencha data, avaliador e observações.
3. Clique em “Próximo: pagamento”, confira a taxa de cada aluno e clique em “Confirmar e emitir certificados”.
4. Escolha o modelo e clique em “Emitir todos”.

A nova faixa já aparece no app do aluno. Graduação com data futura fica agendada até o dia.`,
    tela: "/dojo/app/graduations",
    tutorial: "graduar-aluno",
    relacionadas: ["emitir-certificado", "criterios-graduacao"],
  },
  {
    id: "aptos-graduar",
    tema: "Faixas e graduações",
    perguntas: [
      "Como sei quais alunos estão prontos para graduar?",
      "alunos aptos",
      "quem pode trocar de faixa",
      "progresso para a próxima faixa",
      "filtrar alunos por turma na graduação",
    ],
    resposta: `Em [Graduações](/dojo/app/graduations), cada aluno mostra o progresso em relação ao critério da faixa (tempo, aulas, avaliação ou mérito). Clique em “Critério cumprido” para listar só quem já atingiu as metas de aulas e tempo, e combine com os filtros de turma, modalidade e graduação atual.`,
    tela: "/dojo/app/graduations",
    relacionadas: ["criterios-graduacao", "graduar-aluno"],
  },
  {
    id: "faixas-varias-modalidades",
    tema: "Faixas e graduações",
    perguntas: [
      "Aluno que treina duas modalidades tem duas faixas?",
      "faixa de jiu-jitsu e de muay thai",
      "graduação em mais de uma modalidade",
      "app do aluno mostra só uma faixa",
      "duas faixas na carteirinha",
    ],
    resposta: `Sim. Cada modalidade tem a própria faixa: a atual de cada uma é a da última graduação registrada nela. Gradue o aluno normalmente em [Graduações](/dojo/app/graduations), escolhendo a faixa da modalidade. O perfil do aluno mostra todas, e o app do aluno também: no Início, em Graduações (“Faixas atuais”, uma por modalidade, e a linha do tempo com a modalidade de cada graduação), na Carteirinha e em Desempenho.`,
    tela: "/dojo/app/graduations",
    relacionadas: ["graduar-aluno", "aptos-graduar"],
  },
  {
    id: "emitir-certificado",
    tema: "Certificados",
    perguntas: [
      "Como emito o certificado de faixa?",
      "gerar certificado",
      "diploma da faixa",
      "imprimir certificado",
      "certificado para os alunos",
    ],
    resposta: `Em [Certificados](/dojo/app/certificates), clique em “Emitir certificado”, escolha o modelo, marque os alunos e clique em “Emitir”. Na graduação, “Confirmar e emitir certificados” já faz isso. Os certificados aparecem no app do aluno, em Certificados, onde ele toca em “Visualizar” para ver e em “Baixar PDF” para salvar o arquivo. No painel, podem ser exportados em PNG ou JPG, ou impressos.`,
    tela: "/dojo/app/certificates",
    tutorial: "emitir-certificado",
    relacionadas: ["modelo-certificado", "graduar-aluno"],
  },
  {
    id: "modelo-certificado",
    tema: "Certificados",
    perguntas: [
      "Como crio um modelo de certificado?",
      "personalizar certificado",
      "colocar minha assinatura no certificado",
      "certificado de seminário ou curso",
      "fundo do certificado",
    ],
    resposta: `Em [Certificados](/dojo/app/certificates), clique em “Novo modelo” (ou comece de um modelo pronto). O editor abre em tela cheia: use “Elementos” e “Variáveis” (nome, faixa, data), adicione a assinatura e a imagem de fundo e clique em “Salvar”. Tipos: Graduação, Seminário, Curso, Participação, Evento ou Personalizado.`,
    tela: "/dojo/app/certificates",
    relacionadas: ["emitir-certificado"],
  },
  {
    id: "plano-aula",
    tema: "Ensino",
    perguntas: [
      "Como planejo o conteúdo das minhas aulas?",
      "plano de aula",
      "planejamento das aulas",
      "cronograma de técnicas",
      "modelo de aula pronto",
    ],
    resposta: `1. Em [Planos de Aula](/dojo/app/lesson-plans), clique em “Novo” (ou “Modelo” para partir de um pronto).
2. Título, turma, data e horário.
3. Escreva os objetivos e monte a aula em blocos (aquecimento, técnica, treino…), com duração e técnicas.

O plano é salvo sozinho. Para reaproveitar, use “Salvar como modelo”.`,
    tela: "/dojo/app/lesson-plans",
    tutorial: "criar-plano-aula",
    relacionadas: ["aplicar-avaliacao", "videos"],
  },
  {
    id: "aplicar-avaliacao",
    tema: "Ensino",
    perguntas: [
      "Como avalio o desempenho técnico de um aluno?",
      "fazer avaliação do aluno",
      "prova de faixa",
      "dar nota para o aluno",
      "avaliação técnica",
    ],
    resposta: `1. Em [Avaliações](/dojo/app/evaluations), clique em “Nova avaliação”.
2. Escolha o modelo, marque o aluno (ou vários, num dia de exame) e escolha “Aplicar agora” ou agende a data.
3. Dê a nota de cada critério: a nota final aparece na hora, com os pesos, e tudo é salvo sozinho.
4. Clique em “Concluir avaliação”: confira o resultado sugerido, escreva o retorno ao aluno (aparece no app) e, se o modelo tiver faixa de destino, registre a graduação.

Precisa de um modelo: em Avaliações › Modelos use um pronto da AMT ou crie o seu.`,
    tela: "/dojo/app/evaluations",
    tutorial: "aplicar-avaliacao",
    relacionadas: ["modelo-avaliacao", "analise-atleta"],
  },
  {
    id: "modelo-avaliacao",
    tema: "Ensino",
    perguntas: [
      "Como crio um modelo de avaliação?",
      "critérios da avaliação",
      "montar prova teórica e prática",
      "categorias e técnicas da avaliação",
    ],
    resposta: `Em [Modelos](/dojo/app/evaluations/templates) clique em “Criar do zero” ou, em “Prontos da AMT”, em “Usar este modelo”.
- Escolha a modalidade, a faixa de quem faz e a de destino, e como o professor dá a nota (número, checklist, escala 1–5, conceito A–D…).
- Monte as categorias e os critérios, com pontos, peso, obrigatório e eliminatório. O [banco de técnicas](/dojo/app/evaluations/techniques) agiliza.
- Defina a nota mínima: o sistema sugere aprovado ou reprovado ao concluir.`,
    tela: "/dojo/app/evaluations/templates",
    relacionadas: ["aplicar-avaliacao"],
  },
  {
    id: "videos",
    tema: "Ensino",
    perguntas: [
      "Como envio vídeos de técnicas para os alunos?",
      "publicar vídeo",
      "vídeo do youtube para os alunos",
      "biblioteca de vídeos",
      "aulas gravadas",
    ],
    resposta: `1. Em [Vídeos](/dojo/app/videos), clique em “Novo Vídeo”.
2. Título e categoria.
3. Origem: envio do arquivo, YouTube, Vimeo ou URL externa.
4. Clique em “Publicar” (“Salvar rascunho” guarda sem mostrar aos alunos).

Os vídeos publicados aparecem no app do aluno, que assiste dentro do próprio app. Rascunhos e vídeos arquivados não aparecem.`,
    tela: "/dojo/app/videos",
    tutorial: "biblioteca-videos",
    relacionadas: ["plano-aula", "app-aluno-recursos"],
  },
  {
    id: "competicoes",
    tema: "Competições",
    perguntas: [
      "Como registro campeonatos, atletas e resultados?",
      "inscrever aluno em campeonato",
      "competição",
      "medalhas dos alunos",
      "calendário de campeonatos",
      "resultado do campeonato",
    ],
    resposta: `1. Em [Competições](/dojo/app/competitions) › “Biblioteca”, ache o campeonato (ou “Nova competição”) e clique em “Adicionar”.
2. Em “Meu Calendário”, clique em “Gerenciar”.
3. Aba “Atletas” › “Novo atleta” para inscrever os alunos.
4. Depois do evento, aba “Resultados” › “Registrar resultado”.

Também há abas para comissão técnica, financeiro, hospedagem, transporte e documentos.

No app, o aluno vê o calendário, a hospedagem e o transporte, e marca “Tenho interesse” ou “Vou competir”. Depois que a academia o inscreve, ele não muda mais pelo app. As observações da academia e o pagamento do atleta não aparecem para ele.`,
    tela: "/dojo/app/competitions",
    tutorial: "gerenciar-competicoes",
    relacionadas: ["analise-atleta"],
  },

  // ───────────────────────── Comercial ─────────────────────────
  {
    id: "site-academia",
    tema: "Comercial",
    perguntas: [
      "Como faço o site da minha academia?",
      "site da academia",
      "página da academia na internet",
      "criar site",
      "montar minha página",
      "site com grade de horários",
      "modelos de site",
      "editor do site",
      "quanto custa o site",
      "publicar o site",
    ],
    resposta: `Em [Site da academia](/dojo/app/site) (menu Comercial) você monta o site da academia na internet:
1. Escolha um dos **10 modelos**. O site já sai com as páginas Início, A academia, Horários, Planos e Contato, o nome, o logo, as cores (do cadastro ou lidas do logo), as modalidades, a grade, os planos, os contatos e as fotos das unidades.
2. Clique em qualquer seção ou bloco na prévia para editar: o painel da esquerda mostra **Conteúdo** e **Estilo** (cores, fundo, espaço, alinhamento). Títulos e textos também se escrevem direto na prévia.
3. Na aba **Adicionar**, arraste blocos (título, texto, imagem, botão, vídeo, lista, citação, número, espaço, divisor) para uma coluna da prévia, crie uma **seção em colunas** ou coloque uma seção pronta (grade, planos, professores…).
4. Em **Páginas**, crie páginas novas, mude o nome, o endereço e o que aparece no menu. Em **Estilo**, as cores, as fontes e os cantos do site todo.
5. Veja no computador, no tablet e no celular pelos botões acima da prévia. Ctrl+Z desfaz. O rascunho salva sozinho.
6. Clique em **Publicar**. O site fica em seuendereco.amtdojomanager.com.br.

A grade, os planos, os professores e os contatos vêm do sistema: mudou na Agenda, nos Planos ou em Dados da academia, o site muda junto. Plano de R$ 0 (bolsa, gratuidade) não aparece no site, nem a turma com “Mostrar no site e no chatbot” desligado (aula particular, por exemplo). O botão de matrícula leva para a matrícula online.

Montar e ver a prévia é livre. Para colocar no ar, ative a **assinatura do site** na aba Publicar: R$ 49,90 por mês ou R$ 499,00 por ano, separada do plano do sistema, no Pix Automático ou no cartão.`,
    tela: "/dojo/app/site",
    relacionadas: ["site-editor", "site-dominio"],
  },
  {
    id: "site-editor",
    tema: "Comercial",
    perguntas: [
      "Como coloco uma imagem ou um texto no site?",
      "arrastar bloco no site",
      "mudar a cor de uma seção do site",
      "criar página nova no site",
      "colocar vídeo no site",
      "botão no site",
      "colunas no site",
      "desfazer no editor do site",
    ],
    resposta: `No [Site da academia](/dojo/app/site):
- **Imagem, texto, botão, vídeo…**: aba **Adicionar** › arraste o bloco para uma coluna da prévia (ou clique nele para colocar na coluna escolhida). Para começar uma área nova, escolha uma **Seção em colunas** (1 a 4 colunas).
- **Editar um bloco**: clique nele na prévia. Em **Conteúdo** ficam o texto, a foto, o link do botão (matrícula, WhatsApp, outra página ou um endereço); em **Estilo**, alinhamento, tamanho, cor e fundo. Os botões em cima do bloco sobem, descem, duplicam e apagam; a alça arrasta para outra coluna.
- **Cor de uma seção**: clique na seção › **Estilo** › **Fundo** (cor, cor principal, cor de apoio ou imagem), cor do texto, espaço e largura.
- **Página nova**: aba **Páginas** › digite o nome › **Criar página**. O endereço sai do nome (ex.: /kids) e dá para mudar no lápis.
- **Vídeo**: bloco Vídeo › cole o link do YouTube ou do Vimeo.
- Errou? **Ctrl+Z** desfaz e **Ctrl+Y** refaz (ou as setas acima da prévia).`,
    tela: "/dojo/app/site",
    relacionadas: ["site-academia", "site-dominio"],
  },
  {
    id: "site-dominio",
    tema: "Comercial",
    perguntas: [
      "Como ligo o meu domínio no site da academia?",
      "domínio próprio",
      "usar www da minha academia",
      "apontar domínio",
      "cname do site",
      "tirar o site do ar",
      "cancelar a assinatura do site",
    ],
    resposta: `Com a assinatura do site ativa, abra [Site da academia](/dojo/app/site) › aba **Publicar** › **Domínio próprio**:
1. Digite o endereço com www (ex.: www.suaacademia.com.br) e clique em **Ligar**.
2. No painel onde o domínio foi registrado (Registro.br, GoDaddy, Hostinger…), crie o registro **CNAME** que a tela mostra, apontando para sites.amtdojomanager.com.br.
3. A mudança pode levar algumas horas. Clique em **Conferir agora** para ver se já está ativo. O https é feito sozinho.

Na mesma aba você tira o site do ar (o rascunho fica salvo) ou cancela a assinatura do site: cancelada, o site continua no ar até o fim do período já pago.`,
    tela: "/dojo/app/site",
    relacionadas: ["site-academia"],
  },
  {
    id: "chatbot",
    tema: "Comercial",
    perguntas: [
      "Como monto o chatbot da academia?",
      "chatbot",
      "robô de atendimento",
      "atendimento automático no WhatsApp",
      "responder os alunos sozinho",
      "fluxo de atendimento",
      "menu automático para os alunos",
      "o aluno pergunta a mensalidade sozinho",
      "testar o chatbot",
    ],
    resposta: `Em [Chatbot](/dojo/app/chatbot) (menu Comercial) você monta o atendimento automático da academia. Ele não usa IA: segue o caminho que você desenhar e responde com os dados do sistema.
1. Clique em **Usar o modelo pronto**: o fluxo já vem com o menu (mensalidade e PIX, horários das aulas, graduação e faixa, planos e valores, aula experimental e falar com a equipe). Ou comece em branco.
2. Clique em **Editar**. Arraste blocos da coluna **Blocos** (mensagem, menu, pergunta, condição, transferir, encerrar) e ligue as saídas. O rascunho salva sozinho; **Organizar** arruma o desenho.
3. O bloco **Consulta ao sistema** responde com os dados da academia: mensalidade em aberto com o PIX (QR e copia e cola, da chave de Financeiro › Formas de pagamento), a grade de horários (sem as turmas reservadas; no recesso, avisa a volta e mostra a grade), a graduação do aluno (faixa, aulas e meses desde a última e o que falta), os planos (menos os de R$ 0, como bolsa) e o pedido de aula experimental. Ele tem três saídas: respondeu, nada encontrado e sem cadastro.
4. Clique em **Testar** e, no alto do simulador, troque “Contato sem cadastro (interessado)” por um aluno: o simulador responde com os dados de verdade dele, sem gravar nada e sem mandar mensagem. O aluno é reconhecido pelo celular da ficha (ou do responsável).
5. Clique em **Publicar**. Se faltar algo (uma saída sem ligar, uma consulta sem escolher), o sistema mostra as pendências.
6. Ligue o robô em **Robô no WhatsApp da academia**, na mesma tela.

Montar e testar é livre em todos os planos. O robô no WhatsApp vem incluso no Premium; no Essencial e no Profissional é uma assinatura à parte.`,
    tela: "/dojo/app/chatbot",
    relacionadas: ["chatbot-whatsapp", "chatbot-conversas"],
  },
  {
    id: "chatbot-whatsapp",
    tema: "Comercial",
    perguntas: [
      "Como ligo o chatbot no WhatsApp da academia?",
      "ligar o robô no whatsapp",
      "desligar o chatbot",
      "quanto custa o chatbot",
      "chatbot está incluso no meu plano",
      "assinatura do chatbot",
      "o robô não está respondendo",
      "cancelar o chatbot",
    ],
    resposta: `Em [Chatbot](/dojo/app/chatbot), no quadro **Robô no WhatsApp da academia**:
1. Conecte o WhatsApp da academia em [WhatsApp](/dojo/app/whatsapp), se ainda não estiver conectado.
2. Tenha pelo menos um fluxo **ativo e publicado** (o quadro mostra quantos).
3. Ligue a chave **Ligado**. A partir daí o robô responde quem escrever para o número da academia. Ele nunca começa conversa, e os lembretes e cobranças automáticos continuam como são.
4. Escolha por quanto tempo o robô para quando a academia assume uma conversa (2, 6, 12 ou 24 horas, ou “Até eu devolver ao robô”).

Quanto custa: no **Premium** vem incluso. No **Essencial** e no **Profissional**, é uma assinatura à parte de R$ 49,90 por mês ou R$ 499 por ano (botões “Assinar”, no Pix Automático ou no cartão); sem pagamento, o robô para 5 dias depois do vencimento e os fluxos ficam guardados. O plano **Início** não tem o WhatsApp da academia: é preciso subir de plano.

O robô também para se a assinatura do sistema estiver bloqueada. Ele só entende texto: áudio e foto (que não seja comprovante de PIX) ficam para a academia responder.`,
    tela: "/dojo/app/chatbot",
    relacionadas: ["chatbot", "chatbot-conversas", "whatsapp"],
  },
  {
    id: "chatbot-conversas",
    tema: "Comercial",
    perguntas: [
      "Onde vejo as conversas do chatbot?",
      "conversas do robô",
      "assumir a conversa do chatbot",
      "devolver ao robô",
      "responder pelo painel",
      "o aluno pediu para falar com a equipe",
      "parar o robô numa conversa",
    ],
    resposta: `Em [Conversas](/dojo/app/chatbot/conversas) (botão **Conversas** na tela do Chatbot) ficam todas as conversas de quem escreveu para o WhatsApp da academia com o robô ligado.
1. Clique numa conversa para ver as mensagens do contato, do robô e da academia. Se o número é de um aluno (ou do responsável), o nome aparece com o link para a ficha.
2. Escreva a resposta e clique em enviar: ela sai pelo WhatsApp da academia e a conversa passa para você (o robô para).
3. **Assumir** para o robô sem responder. **Devolver ao robô** faz a próxima mensagem do contato começar do início do fluxo.

A conversa também passa para a academia quando alguém responde pelo próprio celular do número e quando o robô encaminha para a equipe (“Falar com a equipe”). Quando o robô encaminha, e quando alguém pede aula experimental, o dono recebe uma notificação no celular (categoria Matrículas & Alunos, se as notificações do painel estiverem ligadas). Quem pede aula experimental vira aluno com status experimental em [Alunos](/dojo/app/students).`,
    tela: "/dojo/app/chatbot/conversas",
    relacionadas: ["chatbot", "chatbot-whatsapp"],
  },
  {
    id: "loja",
    tema: "Comercial",
    perguntas: [
      "Como compro kimonos e produtos para revender aos alunos?",
      "amt store",
      "comprar kimono",
      "loja da amt",
      "fazer pedido de produtos",
      "acompanhar meu pedido",
    ],
    resposta: `1. Na [AMT Store](/dojo/app/store), navegue pelas categorias e adicione ao carrinho (preço de parceiro).
2. Clique em “Carrinho”, confira e finalize: o pagamento abre em nova janela (libere pop-ups se nada abrir).
3. Acompanhe o status no ícone de pedidos, no topo da loja.

Ao entregar ao aluno, registre a venda em [Vendas avulsas](/dojo/app/sales).`,
    tela: "/dojo/app/store",
    tutorial: "amt-store",
    relacionadas: ["venda-avulsa"],
  },
  {
    id: "venda-avulsa",
    tema: "Comercial",
    perguntas: [
      "Como cobro algo que não é mensalidade (kimono, exame de faixa)?",
      "vender kimono para o aluno",
      "cobrar taxa de exame",
      "venda avulsa",
      "cobrar evento ou seminário",
      "vender produto",
    ],
    resposta: `1. Em [Vendas avulsas](/dojo/app/sales), clique em “Nova venda”.
2. Escolha o aluno (ou cliente avulso) e adicione os itens (do catálogo ou digitando descrição e preço).
3. Forma de pagamento e vencimento (dinheiro e PIX manual já entram como pagos).
4. Clique em “Registrar venda”.

A venda entra em Financeiro › Contas a receber. Mensalidades continuam vindo dos planos.`,
    tela: "/dojo/app/sales",
    tutorial: "cobranca-avulsa",
    relacionadas: ["catalogo-produtos", "link-pagamento"],
  },
  {
    id: "catalogo-produtos",
    tema: "Comercial",
    perguntas: [
      "Como cadastro os produtos que eu vendo?",
      "catálogo de produtos e serviços",
      "preço dos produtos",
      "cadastrar item para venda",
    ],
    resposta: `Em [Vendas avulsas](/dojo/app/sales), abra a aba “Produtos & Serviços” e cadastre os itens com preço. Na “Nova venda” é só escolher do catálogo.`,
    tela: "/dojo/app/sales",
    relacionadas: ["venda-avulsa"],
  },
  {
    id: "link-pagamento",
    tema: "Financeiro",
    perguntas: [
      "Como mando o link de pagamento para o aluno?",
      "enviar cobrança por whatsapp",
      "link de pagamento",
      "compartilhar boleto ou pix",
      "reenviar cobrança",
    ],
    resposta: `Com o AMT Pay ativo, cada cobrança tem link de pagamento:
- Mensalidades: em [Financeiro](/dojo/app/finance) › “Contas a receber”, use o botão de compartilhar da cobrança (WhatsApp, e-mail ou copiar link).
- Vendas: em [Vendas avulsas](/dojo/app/sales), “Abrir link de pagamento” ou “Copiar link”.`,
    tela: "/dojo/app/finance",
    relacionadas: ["amt-pay", "inadimplencia"],
  },

  // ───────────────────────── Financeiro ─────────────────────────
  {
    id: "criar-plano",
    tema: "Financeiro",
    perguntas: [
      "Como cadastro os planos e valores das mensalidades?",
      "criar plano de mensalidade",
      "plano mensal trimestral semestral anual",
      "valor da mensalidade",
      "taxa de matrícula",
      "plano kids",
    ],
    resposta: `1. Em [Planos](/dojo/app/plans), clique em “Novo plano”.
2. Dê um nome, escolha o ciclo (mensal, trimestral, anual…) e informe o valor. Nos ciclos maiores que um mês, o valor é o total do ciclo e dá para dividir em cobranças (ex.: anual em 12 de R$ 150). Taxa de matrícula é opcional; valor 0 é plano de bolsista, sem cobrança.
3. Confira o quadro “Como o aluno é cobrado”.
4. Se quiser, ajuste “Atraso e bloqueio” (suspender check-in, bloquear o app, pagamento antecipado).
5. Clique em “Salvar”.

As formas de pagamento não ficam no plano: elas valem para todos os planos e são escolhidas em [Financeiro › Formas de pagamento](/dojo/app/finance?secao=formas-de-pagamento). O dia de vencimento é escolhido em cada aluno, na matrícula. A ordem da lista (setas ao passar o mouse) é a ordem em que os planos aparecem na matrícula.`,
    tela: "/dojo/app/plans",
    tutorial: "criar-planos",
    relacionadas: ["formas-pagamento", "pix-sem-amtpay", "matricular-plano"],
  },
  {
    id: "formas-pagamento",
    tema: "Financeiro",
    perguntas: [
      "Onde escolho as formas de pagamento?",
      "formas de pagamento aceitas",
      "aceitar cartão na mensalidade",
      "não aceitar dinheiro",
      "forma de pagamento da taxa de graduação",
      "forma de pagamento das vendas",
      "pagamento por tipo de cobrança",
    ],
    resposta: `Em [Financeiro › Formas de pagamento](/dojo/app/finance?secao=formas-de-pagamento), no quadro “Formas aceitas por tipo de cobrança”, ligue ou desligue Dinheiro, PIX, Maquininha e Link (cartão e boleto) para cada tipo: Mensalidades, Taxa de matrícula, Taxa de graduação, Vendas avulsas e Outras cobranças. Clique em “Salvar”.

Vale para a página da cobrança, a fatura no app do aluno, a matrícula (mensalidades) e a tela de Vendas. Cada tipo precisa de pelo menos uma forma ligada. Dar baixa manual em Financeiro continua aceitando qualquer forma. As mensalidades seguem a mesma regra em todos os planos.`,
    tela: "/dojo/app/finance",
    relacionadas: ["pix-sem-amtpay", "criar-plano", "amt-pay"],
  },
  {
    id: "pix-sem-amtpay",
    tema: "Financeiro",
    perguntas: [
      "Posso receber no meu Pix sem o AMT Pay?",
      "chave pix da academia para o aluno",
      "cobrança sem amt pay",
      "receber na minha conta direto",
      "link de pagamento próprio",
    ],
    resposta: `Sim. Em [Financeiro › Formas de pagamento](/dojo/app/finance?secao=formas-de-pagamento), ligue a **“Chave PIX da academia”** (tipo, chave e titular) e/ou o **“Link fixo de pagamento”**, escreva as instruções para o aluno e clique em “Salvar”. Aparece nas cobranças cujo tipo aceita PIX ou link (quadro “Formas aceitas por tipo de cobrança”, na mesma tela). Nesse caso a baixa é manual: veja “Como marco uma mensalidade como paga?”.`,
    tela: "/dojo/app/finance",
    relacionadas: ["dar-baixa", "amt-pay"],
  },
  {
    id: "novidades",
    tema: "Primeiros passos",
    perguntas: [
      "O que mudou no sistema?",
      "novidades do dojo manager",
      "atualizações do sistema",
      "o que tem de novo",
      "onde vejo as novidades",
      "janela de novidades sumiu",
    ],
    resposta: `Na barra lateral, em **Ajuda › Novidades**, fica a lista do que mudou no Dojo Manager, separada por área (Financeiro, App do aluno, Alunos, Equipe…), com o botão “Abrir” para ir direto à tela. A janela abre sozinha uma vez quando sai um pacote novo; depois de clicar em “Entendi”, ela só volta pelo item Novidades.`,
    relacionadas: ["contas-a-receber"],
  },
  {
    id: "indique-e-ganhe",
    tema: "Assinatura",
    perguntas: [
      "Como funciona o indique e ganhe?",
      "como ganho mês grátis",
      "programa de indicação",
      "indicar outra academia",
      "onde está meu link de indicação",
      "meu código de indicação",
      "quando ganho o mês grátis da indicação",
      "academia que indiquei tem quantos dias de teste",
    ],
    resposta: `Na barra lateral, logo abaixo de **Painel**, fica **Indique e ganhe**. Lá está o seu link (com o seu código), com os botões **Copiar link** e **Enviar no WhatsApp**.

- Quem se cadastrar pelo seu link testa grátis por **30 dias** (em vez de 14), sem cartão.
- Quando a academia indicada pagar a **primeira mensalidade**, você ganha **1 mês grátis**. Não tem limite: cada academia que pagar vale um mês.
- O mês grátis entra sozinho na próxima mensalidade, no Pix Automático ou no cartão: nada é cobrado nesse mês e o histórico mostra “Mês grátis (Indique e ganhe)”. No plano anual, a AMT acerta o mês grátis com você.
- A mesma tela mostra as academias que você indicou (em teste, pagou) e os seus meses grátis, disponíveis e já usados.

Indicar a própria academia não vale.`,
    relacionadas: ["novidades"],
  },
  {
    id: "parceiros-amt",
    tema: "Assinatura",
    perguntas: [
      "programa de parceiros",
      "quero ser parceiro",
      "ganhar comissão indicando academias",
      "sou professor e quero indicar o sistema",
      "afiliado do dojo manager",
      "comissão por indicação",
      "área do parceiro",
      "extrato do parceiro",
    ],
    resposta: `O **Indique e ganhe** (barra lateral, abaixo de **Painel**) é para quem já tem academia no sistema: cada academia indicada que pagar vale **1 mês grátis**.

Para quem quer indicar o sistema e receber em dinheiro (professores, contadores, federações, lojas de artigos de luta), existe o **Parceiros AMT**, na página [amtdojomanager.com.br/dojo/parceiros](/dojo/parceiros):
- o parceiro recebe **25%** do que cada academia indicada pagar nos primeiros **12 meses**, por Pix, uma vez por mês, com o extrato;
- a academia que chega pelo link do parceiro testa **30 dias** grátis, com a implantação gratuita;
- o pedido é feito no formulário da página; a equipe AMT confere e, na aprovação, o link e o código chegam no WhatsApp.
- o parceiro acompanha tudo na **área do parceiro**, [amtdojomanager.com.br/parceiro](/parceiro): entra com o WhatsApp cadastrado (o código chega no WhatsApp), vê as academias indicadas, o extrato do mês, os repasses com o demonstrativo, atualiza a chave Pix e pega o material de divulgação (textos, story e post com o QR dele e os arquivos da equipe AMT).

Uma academia fica ligada a um programa só: ou ao Indique e ganhe, ou a um parceiro.`,
    relacionadas: ["indique-e-ganhe"],
  },
  {
    id: "contas-a-receber",
    tema: "Financeiro",
    perguntas: [
      "Onde vejo as mensalidades e cobranças?",
      "cadê a aba mensalidades",
      "cadê a aba cobranças",
      "contas a receber",
      "ver só mensalidades",
      "ver só vendas ou taxas de graduação",
      "mensalidades agrupadas por aluno",
      "quanto recebi no mês",
    ],
    resposta: `Tudo o que a academia tem a receber fica em [Financeiro › Contas a receber](/dojo/app/finance?secao=receivables): mensalidades, taxas de matrícula e de graduação, vendas, outras cobranças e filiais. As antigas abas “Mensalidades” e “Cobranças” viraram essa tela. ${FIN_PIN}
- **Tipo**: o filtro “Todos os tipos” mostra só Mensalidades, Taxas de graduação, Vendas etc.
- **Lista / Por aluno**: “Por aluno” agrupa as cobranças de cada aluno, com a próxima em aberto e o histórico.
- **Mês**: o seletor de mês do topo filtra pelo **vencimento**. Os quadros Recebido, Em aberto e Vencido somam o que está na tela.
- “Antecipar mensalidade” aparece quando algum plano permite pagamento antecipado.

O Fluxo de caixa e o Painel continuam contando o recebido no dia do pagamento.`,
    tela: "/dojo/app/finance",
    relacionadas: ["dar-baixa", "inadimplencia", "fluxo-caixa"],
  },
  {
    id: "dar-baixa",
    tema: "Financeiro",
    perguntas: [
      "Como marco uma mensalidade como paga?",
      "dar baixa na mensalidade",
      "aluno pagou em dinheiro",
      "registrar pagamento",
      "aluno pagou por pix direto",
      "receber mensalidade",
    ],
    resposta: `1. Em [Financeiro](/dojo/app/finance), clique em “Contas a receber”. ${FIN_PIN}
2. Busque pelo nome do aluno, descrição ou valor.
3. Na linha da cobrança, clique em “Receber”.
4. Informe a data e a forma de pagamento e clique em “Confirmar recebimento”.

Pagamentos pelo AMT Pay dão baixa sozinhos. PIX na chave da academia dá baixa sozinho quando o aluno ou responsável manda o comprovante (veja “comprovante do PIX”).`,
    tela: "/dojo/app/finance",
    tutorial: "baixar-pagamento",
    relacionadas: ["comprovante-pix", "inadimplencia", "pin-financeiro"],
  },
  {
    id: "comprovante-pix",
    tema: "Financeiro",
    perguntas: [
      "Como funciona a baixa pelo comprovante do PIX?",
      "aluno mandou comprovante no whatsapp",
      "baixa automática do pix",
      "conferir comprovante",
      "pai mandou comprovante",
      "pix copia e cola no lembrete",
      "comprovante a conferir",
    ],
    resposta: `Com a chave PIX da academia cadastrada em [Financeiro › Formas de pagamento](/dojo/app/finance?secao=formas-de-pagamento) › “Chave PIX da academia”:

1. O lembrete de mensalidade no WhatsApp (com o WhatsApp da academia conectado) leva o PIX copia e cola com o valor, numa mensagem separada. Irmãos com o mesmo responsável recebem uma mensagem só, com o total.
2. Quem pagou responde a mensagem com o comprovante (foto ou PDF), ou usa “Já paguei: enviar comprovante” na página da cobrança ou no app do aluno.
3. O sistema confere o valor (uma cobrança em aberto ou a soma das de irmãos), o recebedor (sua chave ou o titular), o ID da transação (que não pode ser repetido) e a data. Tudo certo: a cobrança fica paga, com a etiqueta “Comprovante”, e quem pagou recebe a confirmação.
4. O que não confere vai para [Financeiro › Comprovantes](/dojo/app/finance?secao=comprovantes) › “A conferir”: veja a imagem, marque as cobranças e clique em “Aprovar e dar baixa”, “Recusar” (quem mandou pelo WhatsApp é avisado) ou “Não é comprovante”.

Para conferir tudo você mesmo, desligue “Baixa automática pelo comprovante” no mesmo cartão da chave PIX.`,
    tela: "/dojo/app/finance",
    relacionadas: ["dar-baixa", "inadimplencia"],
  },
  {
    id: "inadimplencia",
    tema: "Financeiro",
    perguntas: [
      "Como vejo quem está devendo?",
      "lista de inadimplentes",
      "alunos atrasados",
      "mensalidades vencidas",
      "quem não pagou",
      "cobrar aluno atrasado",
    ],
    resposta: `1. Em [Financeiro](/dojo/app/finance) › “Contas a receber”, clique na aba “Vencidas”.
2. Use o botão de compartilhar da cobrança para enviar por WhatsApp, e-mail ou link. Recebeu por fora? Clique em “Receber”.
3. Para avisar automaticamente, ligue “Cobrança vencida” em [Notificações do App do Aluno](/dojo/app/student-notifications-config) e clique em “Salvar preferências”.`,
    tela: "/dojo/app/finance",
    tutorial: "inadimplencia",
    relacionadas: ["notificacoes-aluno", "dar-baixa", "bloqueio-atraso"],
  },
  {
    id: "bloqueio-atraso",
    tema: "Financeiro",
    perguntas: [
      "Dá para bloquear o aluno que está atrasado?",
      "bloqueio por inadimplência",
      "aluno devendo não fazer check-in",
    ],
    resposta: `Sim, por plano: em [Planos](/dojo/app/plans), abra o plano e, em **“Atraso e bloqueio”**, ligue “Suspender o check-in de quem está atrasado” e/ou “Bloquear o app do aluno”, informando a partir de quantos dias de atraso. Depois clique em “Salvar”.`,
    tela: "/dojo/app/plans",
    relacionadas: ["inadimplencia", "criar-plano"],
  },
  {
    id: "despesa",
    tema: "Financeiro",
    perguntas: [
      "Como lanço uma despesa da academia?",
      "contas a pagar",
      "lançar conta de luz aluguel água",
      "registrar gasto",
      "pagar fornecedor",
    ],
    resposta: `Em [Financeiro](/dojo/app/finance) › “Contas a pagar”, clique em “Nova conta a pagar”. ${FIN_PIN} Lançar as despesas deixa o fluxo de caixa e os relatórios reais. Use “Categorias e centros” para organizar.`,
    tela: "/dojo/app/finance",
    relacionadas: ["pagar-despesa", "fluxo-caixa", "folha"],
  },
  {
    id: "pagar-despesa",
    tema: "Financeiro",
    perguntas: [
      "Como dou baixa em uma conta a pagar?",
      "marcar despesa como paga",
      "registrar pagamento de conta",
      "forma de pagamento da despesa",
      "paguei com juros ou multa",
      "desconto no pagamento da conta",
      "onde vejo o comprovante da conta paga",
    ],
    resposta: `Em [Financeiro](/dojo/app/finance) › “Contas a pagar”, clique em “Pagar” na linha da conta. Na janela, informe:
- **Data do pagamento** (não pode ser futura) e **Forma de pagamento** (PIX, boleto, transferência, cartão de débito ou crédito, dinheiro, débito automático, cheque ou outra);
- **Juros / multa** e **Desconto**, se houver: o **Valor pago** é calculado na hora (previsto + juros − desconto) e é ele que entra no fluxo de caixa e nos relatórios;
- se quiser, **Conta / origem do dinheiro**, **Nº do documento / comprovante** (linha digitável, ID do PIX, nº do cheque…) e **Observações**.

Clique em “Confirmar pagamento”. Depois, o ícone de olho da conta mostra a forma, a conta, o comprovante e a composição do valor (previsto, juros, desconto e pago). Conta da folha de pagamento paga aqui também fica paga em Equipe › Folha de Pagamento.`,
    tela: "/dojo/app/finance",
    relacionadas: ["despesa", "fluxo-caixa"],
  },
  {
    id: "fluxo-caixa",
    tema: "Financeiro",
    perguntas: [
      "Como vejo o fluxo de caixa e exporto os dados?",
      "relatório financeiro",
      "exportar para o contador",
      "quanto entrou e saiu no mês",
      "lucro da academia",
      "planilha do financeiro",
      "relatório por período",
      "exportar relatório do ano",
    ],
    resposta: `Em [Financeiro](/dojo/app/finance):
- “Painel”: recebimentos, projeção e últimos 12 meses.
- “Fluxo de caixa”: entradas, saídas e saldo do período.
- “Relatórios”: escolha o período no topo (este mês, mês passado, últimos 3 meses, este ano, ano passado ou “Personalizado”, com as datas De e Até) e, em cada relatório, clique em “PDF” ou “CSV”. O período vale para todos; “PDF completo” gera o resumo executivo do período. O CSV abre no Excel (formato para o contador).`,
    tela: "/dojo/app/finance",
    tutorial: "relatorios-financeiros",
    relacionadas: ["despesa", "painel"],
  },
  {
    id: "pin-financeiro",
    tema: "Financeiro",
    perguntas: [
      "Por que o Financeiro pede um PIN?",
      "pin do financeiro",
      "criar pin",
      "esqueci o pin",
      "senha do financeiro",
    ],
    resposta: `O Financeiro e a Central de Contratos são protegidos por um **PIN de 6 dígitos**, criado no primeiro acesso (“Novo PIN” e “Confirme o PIN”). Depois de validado, o acesso fica liberado por 24 horas ou até você sair da conta. Esqueceu o PIN? Abra um chamado em [Suporte](/dojo/app/support).`,
    tela: "/dojo/app/finance",
    relacionadas: ["dar-baixa", "suporte"],
  },
  {
    id: "mensalidades-geradas",
    tema: "Financeiro",
    perguntas: [
      "Como as mensalidades são geradas?",
      "mensalidade não apareceu",
      "gerar cobrança do mês",
      "mensalidades automáticas",
    ],
    resposta: `As mensalidades são geradas sozinhas a partir da matrícula do aluno no plano (dia de vencimento e data de início escolhidos na matrícula). Se um aluno não tem cobranças, confira no perfil dele › “Plano e financeiro” › “Plano” se há matrícula ativa (o perfil também avisa “Aluno sem plano ativo”). Acompanhe em [Financeiro](/dojo/app/finance?secao=receivables&tipo=tuition) › “Contas a receber”, com o filtro de tipo em “Mensalidades”.`,
    tela: "/dojo/app/finance",
    relacionadas: ["matricular-plano", "dar-baixa"],
  },
  {
    id: "amt-pay",
    tema: "AMT Pay",
    perguntas: [
      "Como recebo pagamentos online (Pix, boleto e cartão)?",
      "ativar amt pay",
      "cobrança automática no cartão",
      "receber por pix e boleto",
      "recorrência no cartão de crédito",
      "pagamento online",
    ],
    resposta: `Com o [AMT Pay](/dojo/app/integrations) o aluno paga por Pix, boleto ou cartão (com recorrência) e a baixa é automática. É opcional.
1. Clique em “Ativar AMT Pay”.
2. Preencha os dados do responsável, da academia e o endereço.
3. Informe a chave Pix onde quer receber, envie os documentos e aceite os termos.
4. Clique em “Concluir ativação do AMT Pay”.`,
    tela: "/dojo/app/integrations",
    tutorial: "amt-pay",
    relacionadas: ["taxa-amtpay", "saque", "pix-sem-amtpay"],
  },
  {
    id: "taxa-amtpay",
    tema: "AMT Pay",
    perguntas: [
      "Quanto custa o AMT Pay?",
      "taxa do amt pay",
      "taxa por cobrança",
      "porcentagem cobrada",
    ],
    resposta: `A AMT cobra **2% por cobrança** paga, além da taxa do meio de pagamento (Pix, boleto ou cartão). As taxas aparecem nos termos antes de você ativar e no “Painel” do [Financeiro](/dojo/app/finance).`,
    tela: "/dojo/app/integrations",
    relacionadas: ["amt-pay", "saque"],
  },
  {
    id: "saque",
    tema: "AMT Pay",
    perguntas: [
      "Como saco o dinheiro do AMT Pay?",
      "transferir saldo para minha conta",
      "saldo disponível",
      "dinheiro a liberar",
      "solicitar saque",
    ],
    resposta: `No [AMT Pay](/dojo/app/integrations), acompanhe o saldo em “Carteira” (disponível, a liberar e bloqueado) e peça a transferência na aba “Saques”, em “Solicitar saque”.`,
    tela: "/dojo/app/integrations",
    relacionadas: ["amt-pay", "taxa-amtpay"],
  },

  // ───────────────────────── Contratos ─────────────────────────
  {
    id: "contrato-matricula",
    tema: "Contratos",
    perguntas: [
      "Como gero o contrato de matrícula do aluno?",
      "contrato do aluno",
      "modelo de contrato",
      "termo de matrícula",
      "contrato com os dados do aluno",
    ],
    resposta: `1. Em [Modelos](/dojo/app/contracts/templates), clique em “Novo modelo”.
2. Escreva as cláusulas e insira as variáveis do aluno (nome, CPF, plano…) pelo painel “Variáveis”.
3. Clique em “Salvar”.

O contrato é gerado na última etapa do cadastro do aluno ou no perfil dele › “Plano e financeiro” › “Contratos” › “Novo contrato”.`,
    tela: "/dojo/app/contracts/templates",
    tutorial: "contratos-digitais",
    relacionadas: ["contratos-emitidos", "pin-financeiro"],
  },
  {
    id: "contratos-emitidos",
    tema: "Contratos",
    perguntas: [
      "Onde vejo os contratos já gerados?",
      "contratos assinados",
      "status do contrato",
      "histórico de contratos",
    ],
    resposta: `Em [Contratos emitidos](/dojo/app/contracts/issued) ficam todos os contratos gerados, com o status e a linha do tempo de cada um. Os do aluno também aparecem no perfil dele › “Plano e financeiro” › “Contratos”.`,
    tela: "/dojo/app/contracts/issued",
    relacionadas: ["contrato-matricula"],
  },

  // ───────────────────────── Estrutura ─────────────────────────
  {
    id: "unidade",
    tema: "Unidades",
    perguntas: [
      "Como cadastro minha unidade (ou uma nova filial)?",
      "abrir filial",
      "segunda academia",
      "cadastrar endereço da academia",
      "nova unidade",
    ],
    resposta: `1. Em [Unidades e Filiais](/dojo/app/units), clique em “Nova unidade”.
2. Nome, endereço e contato (“Nome (interno)” é só para você; “Nome fantasia” é o que o aluno vê).
3. Clique em “Salvar”.

A unidade passa a aparecer nas turmas, alunos e planos. Várias unidades só no plano Premium, que inclui 2; cada unidade ativa a mais soma R$ 49,90/mês à assinatura.`,
    tela: "/dojo/app/units",
    tutorial: "criar-unidade",
    relacionadas: ["trocar-unidade", "afiliados"],
  },
  {
    id: "trocar-unidade",
    tema: "Unidades",
    perguntas: [
      "Como vejo os dados de uma unidade só?",
      "filtrar por unidade",
      "trocar de unidade",
      "ver alunos de uma filial",
    ],
    resposta: `Com mais de uma unidade, use o **seletor de unidade** no topo do painel: alunos, turmas e check-ins passam a mostrar só a unidade escolhida.`,
    relacionadas: ["unidade"],
  },
  {
    id: "afiliados",
    tema: "Unidades",
    perguntas: [
      "Como gerencio academias afiliadas?",
      "rede de afiliados",
      "franquia",
      "academias parceiras da minha equipe",
    ],
    resposta: `Em [Unidades e Filiais](/dojo/app/units) fica também a rede de afiliados: cada afiliado tem situação (em análise, ativo…), contratos e faturas de afiliação. Recurso do plano Premium.`,
    tela: "/dojo/app/units",
    relacionadas: ["unidade", "planos-sistema"],
  },
  {
    id: "gympass",
    tema: "Benefícios corporativos",
    perguntas: [
      "Como recebo alunos do Gympass ou TotalPass?",
      "gympass",
      "wellhub",
      "totalpass",
      "benefício corporativo",
    ],
    resposta: `Em [Benefícios Corporativos](/dojo/app/corporate-benefits), ative a plataforma. A tela mostra os alunos de cada uma, check-ins do dia e do mês e a última sincronização; os check-ins aparecem nas abas “Gympass” e “TotalPass” do [Check-in](/dojo/app/checkin). Recurso do plano Premium.`,
    tela: "/dojo/app/corporate-benefits",
    relacionadas: ["presencas", "planos-sistema"],
  },

  // ───────────────────────── App do Aluno ─────────────────────────
  {
    id: "app-acesso",
    tema: "App do Aluno",
    perguntas: [
      "Como meu aluno entra no aplicativo?",
      "aluno não consegue entrar no app",
      "login do aluno",
      "divulgar o app para os alunos",
      "qr code do app",
      "cartaz do app",
    ],
    resposta: `O aluno entra com o **e-mail cadastrado na ficha** dele e, no primeiro acesso, cria a própria senha.
Para divulgar, em [QR do App](/dojo/app/student-app-qr) use “Imprimir cartaz”, “Baixar PNG” ou “Copiar link”. O aluno cai direto no login do app da sua academia, sem baixar nada da loja.`,
    tela: "/dojo/app/student-app-qr",
    tutorial: "app-aluno-acesso",
    relacionadas: ["senha-aluno", "app-aluno-recursos", "mesmo-email"],
  },
  {
    id: "senha-aluno",
    tema: "App do Aluno",
    perguntas: [
      "O aluno esqueceu a senha do app, e agora?",
      "redefinir senha do aluno",
      "código da academia",
      "aluno trocar senha",
    ],
    resposta: `1. Abra o perfil do aluno em [Alunos](/dojo/app/students) › “Cadastro” › “App e check-in” e, no bloco “App do aluno”, clique em “Gerar código de recuperação” (ou “Gerar novo código”).
2. Passe o código ao aluno: na tela de login do app ele escolhe redefinir a senha com o **código da academia** e cria uma senha nova.

Se o perfil diz que o aluno ainda não ativou o app, ele mesmo cria a senha no primeiro acesso.`,
    tela: "/dojo/app/students",
    tutorial: "app-aluno-acesso",
    relacionadas: ["app-acesso"],
  },
  {
    id: "mesmo-email",
    tema: "App do Aluno",
    perguntas: [
      "Pai e filho podem usar o mesmo e-mail?",
      "irmãos com o mesmo email",
      "vários alunos na mesma conta",
    ],
    resposta: `Sim. Um mesmo e-mail pode ter vários alunos (ex.: pai e filhos); ao entrar, o app mostra um seletor de aluno.`,
    relacionadas: ["app-acesso", "aluno-menor"],
  },
  {
    id: "app-aluno-recursos",
    tema: "App do Aluno",
    perguntas: [
      "O que o aluno vê no aplicativo?",
      "funções do app do aluno",
      "o que tem no app",
      "carteirinha digital",
    ],
    resposta: `No App do Aluno ele faz check-in, vê a próxima aula e “Minhas turmas” (só as turmas em que está matriculado, com os horários e as aulas canceladas), carteirinha digital, faturas e pagamentos, graduações, certificados, avaliações, desempenho, ranking e competições, assiste aos vídeos, lê os avisos e notícias, assina documentos e recebe notificações.`,
    tela: "/dojo/app/student-app-qr",
    relacionadas: ["app-acesso", "notificacoes-aluno"],
  },
  {
    id: "app-loja",
    tema: "App do Aluno",
    perguntas: [
      "O aluno precisa baixar o app na Play Store?",
      "app na apple store",
      "instalar app do aluno no iphone",
      "app não aparece na loja",
    ],
    resposta: `Não. O App do Aluno abre pelo link ou QR da academia ([QR do App](/dojo/app/student-app-qr)) e pode ser instalado na tela inicial do celular direto pelo navegador, sem loja.`,
    tela: "/dojo/app/student-app-qr",
    relacionadas: ["app-acesso"],
  },
  {
    id: "notificacoes-aluno",
    tema: "App do Aluno",
    perguntas: [
      "Como aviso o aluno sobre aula e cobrança?",
      "lembrete automático de aula",
      "lembrete de pagamento",
      "notificação de mensalidade vencida",
      "notificações push para o aluno",
    ],
    resposta: `Em [Notificações do App do Aluno](/dojo/app/student-notifications-config):
1. Ligue “Lembretes de aula” e adicione quantos minutos antes avisar.
2. Ligue “Cobrança a vencer” (dias antes) e “Cobrança vencida” (dias de atraso).
3. Clique em “Salvar preferências”.

O aluno precisa permitir notificações no celular.`,
    tela: "/dojo/app/student-notifications-config",
    tutorial: "notificacoes-push",
    relacionadas: ["whatsapp", "avisos"],
  },
  {
    id: "whatsapp",
    tema: "WhatsApp",
    perguntas: [
      "Como conecto o WhatsApp da academia?",
      "mandar mensagens pelo whatsapp",
      "notificação por whatsapp",
      "conectar número do dojo",
      "código de pareamento",
    ],
    resposta: `Em [WhatsApp](/dojo/app/whatsapp):
1. Conecte pelo QR Code ou pelo código de pareamento (digite o celular do dojo com DDD).
2. No celular: WhatsApp › ⋮ ou Configurações › Aparelhos conectados › Conectar um aparelho › “Conectar com número de telefone” e digite o código.
3. Ligue “Enviar notificações por WhatsApp” e mande uma “Mensagem de teste”.

Recurso dos planos Essencial, Profissional e Premium.`,
    tela: "/dojo/app/whatsapp",
    relacionadas: ["whatsapp-mensagens", "notificacoes-aluno"],
  },
  {
    id: "whatsapp-mensagens",
    tema: "WhatsApp",
    perguntas: [
      "Como mudo o texto das mensagens do WhatsApp?",
      "personalizar mensagem do whatsapp",
      "mensagens enviadas pelo whatsapp",
      "aluno não quer receber whatsapp",
    ],
    resposta: `Em [WhatsApp](/dojo/app/whatsapp), veja “O que vai por WhatsApp” e use “Personalizar” (com “Inserir dado” e prévia). “Últimas mensagens” mostra as 50 mais recentes. Quem responder SAIR deixa de receber os avisos; as cobranças de mensalidade (lembrete de vencimento, atraso e cobrança enviada na hora) são obrigatórias e continuam chegando.`,
    tela: "/dojo/app/whatsapp",
    relacionadas: ["whatsapp"],
  },

  // ───────────────────────── Assinatura e ajuda ─────────────────────────
  {
    id: "assinatura",
    tema: "Assinatura",
    perguntas: [
      "Como vejo e pago a minha assinatura do Dojo Manager?",
      "pagar o sistema",
      "mensalidade do sistema",
      "boleto do sistema venceu",
      "pix automático",
      "trocar cartão da assinatura",
      "autorizar valor novo",
      "ativar assinatura",
      "meu teste grátis acabou",
      "cobrança à parte",
      "cobrança separada da mensalidade",
    ],
    resposta: `Em [Assinatura](/dojo/app/subscription) você vê o plano, a situação e o fim do teste. Em “Ativar assinatura”, escolha “Mensal” ou “Anual” (paga 10 meses e usa 12) e toque em “Assinar”: abre a página de pagamento, com **Pix Automático** (você autoriza uma vez no app do banco e a mensalidade sai sozinha no vencimento, sem cartão) ou **cartão de crédito** (cobrado automaticamente). Assinando durante o teste, a primeira cobrança é só no fim dele. O valor é sempre o do seu plano. Se mudar de plano, no Pix Automático você autoriza o valor novo: o aviso aparece no topo do painel, com o botão “Ver mensalidade”. Para trocar entre Pix Automático e cartão, use “Trocar forma de pagamento”. Se a equipe AMT combinou com você um valor a mais (por exemplo, a diferença de dias na troca do vencimento), ele vem como “Cobrança à parte”, separado da mensalidade: aparece na mesma tela e no topo do painel, e você paga no botão “Pagar”, no Pix ou no cartão. No plano anual, a troca de plano é feita pela equipe AMT: abra um chamado em [Suporte](/dojo/app/support).`,
    tela: "/dojo/app/subscription",
    tutorial: "assinatura-amt",
    relacionadas: ["planos-sistema", "teste-gratis"],
  },
  {
    id: "teste-gratis",
    tema: "Assinatura",
    perguntas: [
      "Quantos dias tem o teste grátis?",
      "período de teste",
      "trial",
      "quando acaba meu teste",
    ],
    resposta: `Contas novas testam o plano escolhido por **14 dias**; a data de fim aparece no cartão do plano em [Assinatura](/dojo/app/subscription). Se você pediu a implantação assistida, os 14 dias começam a contar quando ela termina.`,
    tela: "/dojo/app/subscription",
    relacionadas: ["assinatura", "implantacao-assistida"],
  },
  {
    id: "modulo-bloqueado",
    tema: "Assinatura",
    perguntas: [
      "Por que um módulo aparece bloqueado?",
      "não consigo abrir competições",
      "módulo não está no meu plano",
      "tela pede para mudar de plano",
      "liberar módulo",
    ],
    resposta: `Alguns módulos dependem do plano: Avaliações, Certificados, Planos de Aula, Vídeos, Ranking, Competições, Contratos e Equipe a partir do Profissional; WhatsApp a partir do Essencial; Unidades e Benefícios Corporativos só no Premium. Ao abrir um módulo fora do plano aparece o convite: clique em “Ver planos” para mudar.
Se for um usuário da equipe, pode ser falta de permissão: veja [Usuários do Sistema](/dojo/app/system-users).`,
    tela: "/dojo/app/subscription",
    relacionadas: ["planos-sistema", "permissoes"],
  },
  {
    id: "cancelar-assinatura",
    tema: "Assinatura",
    perguntas: [
      "Como cancelo a assinatura do sistema?",
      "cancelar o dojo manager",
      "parar de pagar o sistema",
    ],
    resposta: `Para cancelar ou tirar dúvidas sobre a cobrança do sistema, abra um chamado em [Suporte](/dojo/app/support) que a equipe AMT atende.`,
    tela: "/dojo/app/support",
    relacionadas: ["assinatura", "suporte"],
  },
  {
    id: "suporte",
    tema: "Ajuda",
    perguntas: [
      "Como falo com o suporte da AMT?",
      "abrir chamado",
      "falar com alguém da amt",
      "deu erro no sistema",
      "preciso de ajuda humana",
      "atendimento",
    ],
    resposta: `Em [Suporte](/dojo/app/support), clique em “Novo chamado”: assunto, categoria, prioridade e descrição. Acompanhe as respostas no próprio chamado e use “Fechar chamado” quando resolver.`,
    tela: "/dojo/app/support",
    relacionadas: ["tutorial-guiado"],
  },
  {
    id: "tutorial-guiado",
    tema: "Ajuda",
    perguntas: [
      "Como funciona o tutorial guiado?",
      "treinamento do sistema",
      "aprender a usar",
      "passo a passo na tela",
    ],
    resposta: `No [Tutorial guiado](/dojo/app/tutorial) você escolhe uma dúvida (ex.: “Como cadastro um novo aluno?”) e o sistema destaca na própria tela cada botão a clicar. Dá para pausar e continuar depois, filtrar por categoria e favoritar.`,
    tela: "/dojo/app/tutorial",
    relacionadas: ["suporte", "comecar"],
  },
  {
    id: "painel",
    tema: "Painel",
    perguntas: [
      "O que mostra o painel inicial?",
      "dashboard",
      "resumo da academia",
      "indicadores do dojo",
      "top alunos do mês",
    ],
    resposta: `O [Painel](/dojo/app) mostra recebimentos (hoje, semana e mês), evolução de receita e métodos, carteira do AMT Pay, inadimplência, turmas, check-ins por dia e top alunos do mês, com filtro por mês.`,
    tela: "/dojo/app",
    relacionadas: ["fluxo-caixa", "presencas"],
  },
];

function money(v: number) {
  return `R$ ${v.toFixed(2).replace(".", ",")}`;
}

/** Planos de assinatura, gerados de SAAS_PLANS (mesma fonte do site e da cobrança). */
function plansEntry(): AnswerEntry {
  const lim = (n: number | null) => (n == null ? "ilimitados" : `até ${n}`);
  const lines = SAAS_PLAN_ORDER.map((code) => {
    const p = SAAS_PLANS[code];
    return `- **${p.name}** — ${money(p.price)}/mês: alunos ativos ${lim(p.limits.students)}, unidades ${lim(p.limits.units)}, usuários ${lim(p.limits.systemUsers)}. ${p.tagline}.`;
  }).join("\n");
  return {
    id: "planos-sistema",
    tema: "Assinatura",
    perguntas: [
      "O que cada plano do sistema inclui?",
      "quanto custa o sistema",
      "preço do dojo manager",
      "diferença entre início essencial profissional e premium",
      "plano anual",
      "plano mais barato",
      "plano premium",
      "valor da assinatura",
    ],
    resposta: `${lines}\n\nMódulos que dependem do plano: ${Object.values(PLAN_FEATURE_LABELS).join(", ")}. No Premium, 2 unidades estão incluídas e cada unidade ativa a mais soma ${money(SAAS_PLANS.premium.extraUnitPrice ?? 0)}/mês. No plano anual você paga 10 meses e usa 12. Quem já assinava antes da tabela atual continua pagando o mesmo valor do seu plano. Contas antigas, anteriores aos planos, têm tudo liberado. Compare e mude em [Assinatura](/dojo/app/subscription).`,
    tela: "/dojo/app/subscription",
    relacionadas: ["modulo-bloqueado", "assinatura"],
  };
}

/** Trilhas do tutorial sem entrada própria viram entradas (garante que nenhuma dúvida do tutorial fica de fora). */
function trackEntries(covered: Set<string>): AnswerEntry[] {
  return TUTORIAL_TRACKS.filter((t) => !covered.has(t.id)).map((t) => ({
    id: `tutorial:${t.id}`,
    tema: t.category,
    perguntas: [t.question, t.title],
    resposta: t.steps
      .slice(0, 8)
      .map((s, i) => `${i + 1}. ${s.text}`)
      .join("\n"),
    tela: t.route,
    tutorial: t.id,
  }));
}

const base = [...ENTRIES, plansEntry()];

export const ANSWERS: AnswerEntry[] = [
  ...base,
  ...trackEntries(new Set(base.map((e) => e.tutorial).filter((x): x is string => !!x))),
];

export function answerById(id: string) {
  return ANSWERS.find((e) => e.id === id) ?? null;
}
