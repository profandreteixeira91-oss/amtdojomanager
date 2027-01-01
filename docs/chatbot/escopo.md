# Chatbot da academia (AMT Dojo Manager) — escopo

Decisões do dono em 01/01/2027. Fases 1 a 4 construídas em 01/01/2027 (regras vigentes no AGENTS.md, item "Chatbot da
academia").

## O que é

Um robô no WhatsApp da academia que atende alunos, responsáveis e interessados, com um fluxo de atendimento que o dono
monta, e que consulta os dados do sistema para responder. Só receptivo: responde quando a pessoa escreve, nunca
inicia conversa (as cobranças e avisos automáticos continuam como são hoje).

## Decisões

| Tema | Decisão |
|---|---|
| Motor | **Fluxo de bot + consultas ao sistema, sem IA** na 1ª versão. IA pode entrar depois só para entender texto livre (qual opção do menu a pessoa quer), nunca para dar número. |
| Preço | **Incluso no Premium**; nos outros planos, cobrado à parte a R$ 49,90/mês (R$ 499/ano), como o Site da academia. |
| Consultas | Mensalidade e PIX · Horários e turmas · Graduação · Planos e aula experimental (as 4). |
| Editor | **Modelo pronto para academia de luta**, que funciona ao ligar, **+ editor de fluxograma** (arrastar e soltar) reaproveitado do AMT Assist. |

Por que sem IA: as IAs gratuitas têm cota pequena e dividida entre todas as academias (Cloudflare Workers AI:
10.000 neurons/dia no total da conta; OpenRouter: 50 a 1.000 pedidos/dia), alguns provedores gratuitos podem treinar
com os dados (risco de LGPD com dado de aluno) e a IA pode inventar preço ou valor. A consulta direta devolve o número
exato, sem custo.

## Quem fala com o robô

- **Aluno ou responsável**: reconhecido pelo celular de `dojo_students.phone` ou `guardian_phone`, na academia dona
  do número do WhatsApp. Vê só os próprios dados (responsável com vários filhos escolhe o filho). Nunca CPF, RG,
  endereço nem dado de outro aluno.
- **Interessado** (número desconhecido): só informação pública da academia (horários, modalidades, planos, endereço) e
  a marcação da aula experimental.
- Aluno com acesso bloqueado pelo status (mesma regra dos helpers de identidade) é tratado como interessado, menos na
  mensalidade em aberto.

## Consultas (blocos novos do fluxo)

1. **Mensalidade e PIX**: faturas em aberto de `dojo_invoices` (valor, vencimento, atraso) e o PIX copia e cola da
   chave da academia (`extras.native_billing`), com a mesma regra de `charge-methods.ts`. O comprovante que a pessoa
   mandar segue pelo caminho que já existe (`payment-proofs.server.ts`).
2. **Horários e turmas**: grade de `dojo_classes`/`dojo_class_schedules` por modalidade e unidade; no recesso
   (`recess.ts`), avisa o recesso em vez da grade.
3. **Graduação**: faixa e grau atuais e quanto falta para a próxima, pela mesma regra de elegibilidade das telas de
   graduação (extrair para função pura se hoje estiver presa numa função de servidor; nunca refazer a conta).
4. **Planos e aula experimental**: planos ativos e valores (`dojo_plans`); a experimental pede nome, idade/turma e
   dia, cria o aluno com status `trial` (entra no Radar como "Experimentais para matricular") e avisa a academia.

## Como funciona

- **Entrada**: o webhook `/api/public/hooks/evolution` já recebe as mensagens do WhatsApp da academia e hoje só trata
  SAIR e comprovante de PIX. As outras mensagens de texto passam a ir para o robô, se a academia tiver o chatbot ativo.
- **Motor**: o motor do AMT Assist (`amtsistemas/src/lib/atendimento/motor.ts`, função pura) vira um pacote
  compartilhado (`@amtsistemas/atendimento`, como o `@amtsistemas/checkout`), com o editor e o simulador. O Dojo soma o
  bloco **consulta** (fonte: mensalidade, horarios, graduacao, planos, experimental): o motor devolve a ação de
  consulta, o Dojo busca os dados e continua o fluxo com o resultado.
- **Equipe assume**: mensagem da academia para o contato (painel ou o próprio celular) pausa o robô naquela conversa,
  como no `support-inbox/takeover.ts`; volta quando a academia devolver ao robô ou, se a academia escolher, depois de
  2, 6, 12 ou 24 horas (padrão 12 h, como no AMT Assist), para uma conversa esquecida não ficar sem robô para sempre.
- **Limites**: nada de campanha nem sequência; mensagens de cobrança obrigatórias e o SAIR continuam como estão
  (`MANDATORY_WHATSAPP_CATEGORIES`); no recesso o robô não manda aviso de aula.

## Cobrança e acesso

- Premium: incluso. Outros planos com WhatsApp (Essencial e Profissional): assinatura própria na AMT Pagamentos,
  R$ 49,90/mês ou R$ 499/ano, no mesmo molde do Site (`site-billing.ts`, `kind` próprio em
  `dojo_subscription_payments`). Início não tem WhatsApp: precisa subir de plano.
- Montar o fluxo e testar no simulador é livre; ligar no WhatsApp exige Premium ou a assinatura em dia; sem pagamento,
  o robô para 5 dias depois do vencimento (fluxos guardados).

## Riscos e pendências

- A Evolution roda hoje no PC (memória `evolution-local-wsl`): com academias pagando pelo robô, ela precisa de um
  servidor estável antes do 1º cliente.
- WhatsApp por QR (não oficial): risco de bloqueio do número se a academia usar para campanha; o robô é só receptivo.
- Migration nova (tabelas de fluxo, conversa e assinatura do chatbot, com `owner_id`, RLS, `aa_dojo_real_owner` e
  `zz_dojo_demo_guard`) — só no repositório amtfightwear, com ensaio e autorização do dono.
- Atualizar: Assistente virtual (entrada nova), Novidades, tabela de planos (`saas-plans.ts`, feature do Premium),
  catálogo do Control Center e textos do `support-inbox` que citam os recursos do Premium.

## Fases

1. Pacote `@amtsistemas/atendimento` (motor, esquema do fluxo, editor, simulador) saindo do amtsistemas, com o
   AMT Assist passando a usar o pacote (sem mudar o comportamento).
2. Dojo: migration, bloco consulta com as 4 fontes, reconhecimento do contato, modelo pronto de academia, tela
   Comercial › Chatbot (editor + simulador com dados reais da academia).
3. Ligar no WhatsApp da academia (webhook), equipe assume/devolve, caixa de conversas.
4. Cobrança (assinatura à parte, Premium incluso), Assistente, Novidades, textos de venda.
