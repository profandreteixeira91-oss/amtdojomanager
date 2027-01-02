# AMT Dojo Manager — instruções do projeto

Produto SaaS de gestão de academias (painel da academia, portal da equipe, app do aluno).
Separado do repositório `amtfightwear` em 2026-11-01, **sem dependências da Lovable**.

## Banco de dados compartilhado

- O Supabase é o mesmo da AMT Fight Wear: projeto `gudjmkiyprgwgxmzbgji`.
- **As migrations vivem só no repositório `amtfightwear`** (`supabase/migrations`). Este repositório
  não cria nem aplica migrations: mudanças de schema são feitas lá, e depois o
  `src/integrations/supabase/types.ts` é regenerado/copiado para cá.
- O painel de dono do SaaS (gestão das academias, suporte, chamados) é o Control Center da AMT Sistemas
  (`amtsistemas.com.br/admin`, repositório `amtsistemas` em `H:/Projetos/amtsistemas`, Supabase próprio).
  O `/admin` do `amtfightwear` cuida só da loja. O Control Center acessa o banco do Dojo pelas Edge
  Functions em `supabase/functions` deste repositório, autenticadas com `assertControlCenterAdmin`
  (`_shared/control-center.ts`): toda nova operação do Control Center sobre o Dojo entra por elas.
- Auth é compartilhado: o Send Email Hook do Supabase (`/api/public/hooks/auth-email`) e o webhook de
  eventos da Resend (`/api/public/hooks/email-events`) existem só no `amtfightwear` — não recriar aqui.

## Regras

- Ferramentas públicas gratuitas (`/ferramentas/*`) mantêm o cálculo em funções puras em
  `src/lib/dojo/*-calculator.ts` e nunca persistem nem enviam o que o usuário digita — funcionam sem
  login nem backend.
- O primeiro passo do dono (setup) usa uma tabela de progresso própria, por dono, e as operações já
  existentes de aluno/plano/turma; nunca reutilizar flags de onboarding do AMT Pay nem semear dados da
  academia, para o setup continuar opcional e isolado financeiramente.
- A implantação assistida (grátis, pedida no onboarding) fica em `dojo_implementation_requests`, separada do
  setup: o dono preenche e envia em `/dojo/app/implantacao`; só a AMT aplica, pelo Control Center (Edge Function
  `implementation` → `dojo_apply_implementation`, só para `service_role`, uma transação que pode ser repetida
  sem duplicar). As chaves do formato em `src/lib/dojo/implementation.ts` são lidas por essa função SQL: mudar
  uma exige migration. Se o dono pedir, o teste grátis fica guardado enquanto espera (+30 dias no envio) e os
  14 dias contam a partir da conclusão.
- O acesso por status do aluno é garantido pelos helpers de identidade do banco e pelo trigger de
  presença; o gate do app e a revalidação periódica do perfil limpam o cache do aluno para que sessões
  abertas não mantenham acesso bloqueado.
- O Assistente virtual do painel do dono (item "Assistente virtual" da sidebar, abaixo de "Tutorial guiado"; `src/components/dojo/assistant`) não usa IA nem servidor:
  responde só com o banco de respostas `src/lib/dojo/assistant/answers.ts`, buscado no navegador por
  `src/lib/dojo/assistant/engine.ts`. Ao mudar uma tela (nome de botão, aba, regra) ou criar um recurso, atualize as
  entradas dela no banco; nunca descreva recurso que não existe.
- Portal da Equipe (`/dojo/staff/*`): o que cada permissão faz vem de `src/lib/dojo/staff-modules.ts` (fonte única
  do portal, do editor de permissões do dono e do servidor). Módulo sem `write` é só de consulta. As telas do portal
  nunca reaproveitam páginas nem funções do painel do dono: a RLS só libera o dono, e essas funções gravariam no nome
  do colaborador. Leituras e escritas da equipe ficam em `staff-data.functions.ts`, sempre com
  `requireStaff` + nível exigido + filtro por `owner_id`. Ao criar um recurso no portal, atualize o texto
  `read`/`write` do módulo.
- Folha e holerite (Equipe › Folha de Pagamento): o cálculo (INSS, IRRF, FGTS, DSR, faltas, horas extras,
  salário-família, vale-transporte, RPA) é uma função pura, `src/lib/dojo/hr/payroll-calc.ts`, usada pela prévia, pelo
  fechamento e pela ficha; não recalcule em outro lugar. As tabelas oficiais ficam por ano em
  `src/lib/dojo/hr/tax-tables.ts`: todo janeiro inclua o ano novo (portaria do INSS e do salário-família, tabela do
  IRRF) e atualize o Assistente. A academia pode ajustar em `dojo_hr_settings.tax_tables`. O holerite fechado
  (`dojo_team_payslips`) guarda cálculo e cópia dos dados; o salário dele só sai reabrindo o holerite. O sistema não
  transmite eSocial, FGTS Digital nem DCTFWeb: isso é do contador da academia.
  Férias, 13º e rescisão (só CLT e aprendiz) também são documentos em `dojo_team_payslips` (`kind` vacation,
  thirteenth_1, thirteenth_2, termination), calculados só em `src/lib/dojo/hr/labor-calc.ts` (prazos e avos em
  `labor-dates.ts`); o pagamento de cada um sai reabrindo o documento. As guias por competência são somadas em
  `refreshGuides` (`hr/payroll.functions.ts`). O ponto (`timesheet-calc.ts`) é lançado pela academia, por exceção;
  marcação pelo próprio colaborador exigiria REP homologado (Portaria 671/2021) e não deve ser criada sem isso.
- Funil de vendas (relatório no Control Center › Sistemas › Dojo Manager): `DojoVisitTracker` conta as páginas públicas
  (`isFunnelPath` em `src/lib/dojo/funnel.ts`: sitemap + `/dojo/auth`) em `/api/public/dojo/visita` →
  `dojo_funnel_visits`, sem IP, cookie nem quem tem sessão aberta. Só conta visita de pessoa: a página espera o 1º gesto
  (toque, clique, tecla ou roda do mouse; mousemove não, o Chrome dispara um sozinho) e manda `gesture: true`, que o
  servidor exige; leitor de link (Meta, YouTube) abre a página com navegador comum e não gesticula (em 01/01/2027
  virou 105 de 116 visitas). A primeira origem (UTM/site) fica no navegador
  (`funnel-origin.ts`) e vai no cadastro do dono para `dojo_signup_attribution`. Todo caminho novo que cria dono
  precisa mandar `origin`. Os agregados saem de `platform_dojo_funnel` pela Edge Function `platform-overview`.
- Ritmo das mensagens automáticas do WhatsApp do suporte (`support-inbox/pacing.ts`): no máximo UMA mensagem das
  sequências (boas-vindas do teste, follow-up depois do teste e leads) a cada 2 dias para o mesmo celular, somando as
  três; várias no mesmo dia irritam o cliente. E nunca mais de uma mensagem no mesmo dia: se o celular já recebeu hoje
  (Brasília) qualquer mensagem nossa (assistente, equipe ou sequência), a sequência espera o dia seguinte; o código do
  cadastro e o aviso da implantação não contam. Respostas a quem escreveu não são barradas. Sequência nova passa por
  essa trava.
- Conversa assumida pela equipe (`support-inbox/takeover.ts`): mensagem de uma pessoa da equipe para o contato (painel
  do Control Center ou o celular do número do suporte) pausa o Assistente Virtual sem prazo na hora
  (`bot_paused_until` = `TAKEOVER_UNTIL`, a mesma pausa do botão do painel) e para as três sequências desse celular
  (`stop_reason` `team`). Volta só quando a equipe retoma o assistente (e a sequência, se quiser) no painel. Automação
  nova que manda pelo número do suporte grava a própria `source` (ou o texto entra em `isSystemText`), senão vira
  "equipe".
- WhatsApp automático do teste grátis (número do suporte, Edge Function `support-inbox`): as boas-vindas durante o
  teste (`onboarding.ts`, 5 mensagens assinadas pelo professor que criou o sistema, sobre a implantação assistida e os
  primeiros passos) e o follow-up depois do teste (`followup.ts`) usam `trial_followups`/`trial_followup_state`,
  separados por `system`, e ligam/desligam no Control Center (WhatsApp › Follow-up do teste). Os textos citam telas e
  menus do painel (Implantação assistida, Tutorial guiado, Assistente virtual, QR do App, Assinatura AMT): ao renomear
  ou mudar o endereço de uma delas, atualize as mensagens e faça o deploy de `support-inbox`.
- Leads do Dojo Manager (tráfego pago, `support-inbox/leads.ts`): o Assistente virtual manda direto o link do teste
  (`dojoTrial` em `bot.ts`) a quem chega falando em teste, valores ou no anúncio; quem recebeu o link
  (`/dojo/planos` ou `/dojo/auth`) e não criou a conta recebe 4 mensagens, a 1ª no dia seguinte ao link (das 9h)
  e as outras a cada 2 dias, assinadas "Sensei André, equipe AMT" (oferta: teste grátis de 14 dias + implantação gratuita, sem
  desconto). A cada 10 min (`support_leads_tick` → `?cron=leads`) o telefone é cruzado com `dojo_signup_codes`, os
  donos novos e `dojo_academy_profile`: criou a conta, para e alerta a equipe. Mesmas tabelas, `system = 'dojo_lead'`
  e `owner_id` = id da conversa; liga em `app_settings` `dojo_lead_followup` (Control Center › Follow-up do teste ›
  Leads). Os textos citam os botões do cadastro: ao renomeá-los, atualize `leads.ts` e `bot.ts`.
  A origem do contato (`support-inbox/origin.ts` → `support_wa_chats.lead_origin`: anúncio de clique para WhatsApp pelos
  dados `externalAdReply`, chat do site, Instagram/Facebook/Google/site/indicação pela frase do link, ou direto) é
  gravada na 1ª mensagem, muda a abertura da mensagem 1, vai no link do teste como UTM (`utm_source=whatsapp`,
  `utm_campaign` = origem) e aparece por origem no Control Center. Link de WhatsApp novo num canal leva um texto pronto
  que `originFromText` reconheça.
- Viva Rota dos Milagres no WhatsApp do suporte: mensagem que cita "Viva Rota"/"Rota dos Milagres" (`wantsVivaRota` em
  `support-inbox/bot.ts`) nunca recebe o teste do Dojo nem o menu: ganha o endereço do app
  (vivarota.amtsistemas.com.br, que abre a instalação; o anunciante entra por "Quero anunciar") e vai para a equipe. Texto pronto de divulgação do Viva Rota sempre cita o nome.
  As conversas do Viva Rota ficam na caixa própria "Viva Rota" do Control Center, pela etiqueta `Viva Rota` em
  `support_wa_chats.tags` (`support-inbox/viva-rota.ts`): entra sozinha quando uma mensagem, nossa ou do contato, cita o
  Viva Rota (código de login e avisos do app saem pelo número do suporte), menos em conversa ligada a uma academia; a
  equipe marca e desmarca à mão. Conversa com a etiqueta sai das outras caixas e nunca recebe o menu do Dojo. Código,
  avisos e PIX do app não contam como "equipe" (`isVivaRotaAutomatic`): ao mudar esses textos no `viva-rota-milagres`,
  confira essa regra.
- Prospecção da AMT Sistemas (sites, sistemas e automações) pelo número do suporte (decisão do dono, 21/12/2026): a Edge
  Function `prospeccao` do repositório amtsistemas manda a 1ª mensagem e os follow-ups pela instância do suporte. Toda
  mensagem dela termina com a linha fixa do SAIR, que `support-inbox/amt-sistemas.ts` reconhece (`isAmtSistemasProspect`):
  a mensagem ganha `source = 'prospeccao'` (não é a equipe nem segura o assistente) e a conversa, a etiqueta
  `AMT Sistemas`, com caixa própria no Control Center, fora das outras caixas. Conversa com a etiqueta nunca recebe o
  menu, o teste do Dojo, a origem nem as sequências: o assistente agradece uma vez e passa para a equipe, ou confirma o
  SAIR. Ao mudar essa linha no amtsistemas (`ia.ts`), mude a regra aqui e faça o deploy das duas funções.
- WhatsApp do Control Center com dois números (`support-inbox`): o do suporte (`SUPPORT_WHATSAPP_INSTANCE`, anúncios,
  chat do site, clientes, assistente e sequências) e o da prospecção do AMT Social (`SUPPORT_PROSPECT_INSTANCE`, padrão
  `amtdojomanager`), que só grava as conversas para a equipe ler e responder. Cada conversa guarda o número em
  `support_wa_chats.instance` (único por número + contato) e o envio do painel sai pelo número da conversa. As caixas
  (Anúncios, Leads, Prospecção, Clientes, Outros) vêm de `inBox`; assistente, origem e sequências nunca rodam no número
  da prospecção, e a campanha da prospecção continua só no AMT Social.
- Formas de pagamento: a regra é por tipo de cobrança (Financeiro › Formas de pagamento), em `dojo_payment_settings.extras.charge_methods`, lida só por `src/lib/dojo/charge-methods.ts` e `loadChargeMethods`. O tipo da fatura é `dojo_invoices.charge_kind` (o banco deduz quando o código não grava). `dojo_plans.payment_methods` não decide mais nada: fica só para leitura antiga, implantação assistida e ponto de partida das mensalidades. Toda tela nova que oferece forma de pagamento ao aluno ou cliente usa essa regra; a baixa manual aceita qualquer forma.
- Contas a receber (Financeiro) é a única tela das faturas `dojo_invoices`: mensalidades, taxas, vendas e filiais, com
  filtro por tipo (`invoiceChargeKind` em `src/lib/dojo/invoice-kind.ts`) e visão Lista/Por aluno; o mês filtra pelo
  vencimento. Não recrie abas separadas de Mensalidades ou Cobranças (os links `secao=tuition`/`charges` só redirecionam).
- Mensalidades automáticas (`generate-dojo-invoices`): o dia do vencimento é sempre o `due_day` atual da matrícula;
  `next_run_at` só diz o ciclo (mês). Toda data de mensalidade sai de `src/lib/dojo/due-schedule.ts` (sem `addMonthsISO`,
  que escorrega o dia 31 para 28). A troca do dia na ficha passa por `applyEnrollmentDueDayChange`, que realinha
  `next_run_at` e as mensalidades em aberto ainda não vencidas (também no AMT Pay).
- Cobrança no WhatsApp da academia é obrigatória: `MANDATORY_WHATSAPP_CATEGORIES` (`src/lib/whatsapp/templates.ts`:
  lembrete de vencimento, atraso e a cobrança enviada na hora) sai mesmo para quem respondeu SAIR e sem o rodapé do
  SAIR; o SAIR desliga só os demais avisos. Categoria nova de cobrança entra nesse conjunto.
- Comprovantes de PIX (Financeiro › Comprovantes): PIX direto na chave da academia (`extras.native_billing`), de qualquer
  banco, sem gateway. O lembrete no WhatsApp leva o copia e cola em `dojo_whatsapp_outbox.follow_up` (irmãos do mesmo
  responsável juntam em `invoice_ids`); o comprovante chega pelo webhook da Evolution, pela página da cobrança ou pelo
  app e passa por `payment-proofs.server.ts`. O modelo de visão (OpenRouter, `PIX_PROOF_OCR_MODEL`) só transcreve; quem
  decide a baixa é a função pura `src/lib/dojo/pix-proof.ts` (valor, recebedor, ID end-to-end único, data). Baixa
  automática só com `proof_auto_approve`; o resto fica em `dojo_payment_proofs` "A conferir". Arquivos no bucket
  privado `dojo-payment-proofs`, lidos só pelo servidor.
- Indique e ganhe (`/dojo/app/indicacao`, item abaixo de Painel): cada dono tem um código (`dojo_referral_codes`) e o
  link `amtdojomanager.com.br/?indicacao=CODIGO`; o `DojoVisitTracker` guarda o código no navegador (`referral-client.ts`)
  e todo caminho que cria dono manda `referralCode` (como `origin`), gravado por `attachReferral` antes da assinatura.
  Regras no banco: a indicada testa 30 dias (trigger `dojo_referral_trial_bonus`, que troca só teste "de 14 dias a partir
  de agora"); quem indicou ganha 1 mês grátis quando a indicada paga uma mensalidade de verdade (`dojo_qualify_referral`,
  chamado no aviso de cobrança paga da AMT Pagamentos e, nas contas antigas do Mercado Pago, em
  `applyApprovedSubscriptionPix` e na rotina diária), sem limite. Na AMT Pagamentos mensal o crédito vai sozinho para o
  núcleo (`pushCredits`, `amtpag_sent_at`) e o próximo ciclo nasce pago; no PIX antigo ele pula a cobrança na rotina
  diária (`dojo_use_subscription_credit`). Crédito nunca qualifica indicação. No plano anual e no cartão antigo a AMT
  aplica e marca no Control Center (`platform-overview`, ação `credit_applied`). Textos do teste não citam "14 dias" fixo
  quando podem ser 30 (use a data de fim).
- Parceiros AMT (fase 1, 31/12/2026, decisões do dono): quem indica sem ser dono (professor, contador, federação, loja)
  ganha 25% do que a academia pagar de verdade nos 12 meses a partir do 1º pagamento, por Pix manual da AMT todo mês. O
  parceiro entra pela AMT no Control Center (Parceiros, já ativo) ou pede em `/dojo/parceiros` (`applyAmtPartner`, fica
  `pendente`; o código nasce na aprovação). Tabelas `dojo_amt_partners`/`dojo_amt_partner_referrals`/`dojo_amt_partner_payouts`
  (as `dojo_partner_*` são do check-in e `dojo_affiliates`, das filiais da academia: outras coisas). O link é o mesmo do Indique e ganhe
  (`?indicacao=CODIGO`): um só espaço de códigos (trigger `dojo_amt_partner_code_unique`), `attachReferral` liga ao
  parceiro quando o código não é de um dono, e a academia fica num programa só. Os 30 dias de teste vêm do mesmo
  `dojo_referral_trial_bonus`. A comissão só sai de `supabase/functions/amt-partners/commission.ts` (função pura: `paga`,
  `kind` ciclo/avulsa, sem `credito` nem site, estorno depois do repasse desconta no mês seguinte); a Edge Function
  `amt-partners` busca as linhas, monta o extrato e registra o repasse. Sem repasse automático: o app da Efí não tem
  `pix.send`. Na 1ª aprovação (ou no cadastro pela AMT) as boas-vindas com o link saem sozinhas pelo número do suporte
  (`amt-partners/welcome.ts`); a `support-inbox` as reconhece pela 1ª frase (`support-inbox/partners.ts`): não contam
  como equipe nem no ritmo, e a conversa ganha a etiqueta `Parceiro AMT`, sem menu, teste, origem nem sequências (o
  assistente agradece uma vez e passa para a equipe). Mudou a 1ª frase, mude as duas e faça o deploy das duas funções.
  A home (`PartnersBand`, `#parceiros`) e o rodapé levam para `/dojo/parceiros`. Mudou a regra, mude o texto de
  `/dojo/parceiros`, da `PartnersBand` e a entrada `parceiros-amt` do Assistente.
  Área do parceiro (fase 2, `/parceiro`, fora do robots): o parceiro entra com o WhatsApp cadastrado e um código de 6
  números (`partner-portal.functions.ts`; resposta igual para qualquer número, limites por número e IP), sem conta no
  Auth: a sessão é o cookie httpOnly `amt_parceiro`, com só o hash em `dojo_amt_partner_sessions`
  (`partner-portal/session.server.ts`); ativo e pausado entram, e toda leitura confere sessão e status. Extrato e
  repasses saem de `partner-portal/data.server.ts`, que importa o mesmo `amt-partners/commission.ts` (nunca refaça a
  conta). Material: textos, story e post com o QR são gerados no navegador (`partner-portal/shared.ts`,
  `components/dojo/partner-portal/promo-images.ts`, sem prometer desconto); os arquivos extras vêm de
  `dojo_amt_partner_materials` (bucket privado `dojo-partner-materials`, pasta `materiais/`, só o servidor lê e grava,
  link assinado de 1 hora; no tipo texto, `{link}` vira o link do parceiro). O parceiro só muda e-mail, cidade, UF, Pix e
  documento; nome, WhatsApp e comissão só a AMT.
- Radar da Academia (card no topo da página inicial do painel do dono, `src/components/dojo/RadarCard.tsx`): as regras
  dos alertas (atraso, alunos sumidos, contas a pagar, comprovantes, experimentais, contratos, trancamento,
  aniversários) ficam só na função pura `src/lib/dojo/radar.ts`; `radar.functions.ts` só busca as linhas (dono logado e
  unidade escolhida). Alerta novo entra em `buildRadar`, ganha ícone e atalho no card e atualiza a entrada `radar` do
  Assistente virtual.
- Demonstração (`/dojo/demonstracao`): **desde 02/01/2027 não é mais aberta ao público** (decisão do dono: a
  demonstração impedia o cliente de entrar em contato para tirar dúvidas). O site oferece só o teste grátis de 14 dias e
  o botão "Tirar dúvidas" no WhatsApp do suporte (`src/lib/dojo/contact.ts`, texto que a support-inbox reconhece como
  origem "Site"); não recoloque links para a demonstração. A entrada exige a chave `x-demo-key` (`demoEntryKey` em
  `demo-session.server.ts`, derivada da chave de serviço); só o gerador de vídeos do YouTube tem
  (`youtube/gerador/lib/chave-demo.mjs`, pelo `localStorage`); sem ela a página vai para `/dojo/planos`. A conta
  continua igual para os vídeos: entra na conta de demonstração (Auth com `user_metadata.demo = true`, id em `app_settings.dojo_demo` e
  em `dojo_demo_owner_id()`), que vê uma academia fictícia recriada todo dia às 03:30 por `dojo_demo_reseed()` (cron
  `dojo-demo-reseed`; o gerador fica fora do Git e a função vive na migration). Nada é salvo: o trigger
  `zz_dojo_demo_guard` em toda tabela do `public` recusa gravação com o token da demonstração (tabela nova precisa do
  trigger), e `src/lib/dojo/demo.ts` barra gravações nos clientes do Supabase (navegador, middleware e admin durante um
  pedido da demonstração). Como o PIN de segurança também não pode ser criado, o `PinGate` abre os módulos
  direto para a conta de demonstração (só para ela). A conta fica fora dos relatórios do Control Center (`platform-overview` e funil). Só o
  painel do dono; o App do Aluno não tem demonstração.
- Check-in › Lista de presença e Ausências: P/F por dia de aula saem só de `src/lib/dojo/attendance-sheet.ts`, e a
  lista de "faltando muito" usa `findAbsentStudents` do `radar.ts` (a mesma regra do Radar);
  `attendance-sheet.functions.ts` só busca as linhas. O PDF usa `openBrandedPrintDocument`.
- Recesso (Minha conta › Recesso, `dojo_recess_periods`, academia toda): as regras ficam só em `src/lib/dojo/recess.ts`.
  No recesso, os avisos automáticos de aula (`RECESS_BLOCKED_CATEGORIES`: lembrete de aula, mudança de grade,
  confirmação de presença) não saem, barrados em `sendPushToStudents` (push e WhatsApp); financeiro e avisos que o dono
  manda saem. Faltas não contam: "R" na lista de presença, dias de recesso fora dos dias sem treinar
  (`findAbsentStudents`) e do "treinando bem menos", e da frequência esperada da análise do atleta. Categoria nova de
  aviso automático de aula entra em `RECESS_BLOCKED_CATEGORIES`; conta nova de falta ou frequência desconta o recesso.
- Novidades: recurso que o dono percebe entra como item de um pacote em `src/lib/dojo/whats-new.ts` (pacote novo no topo,
  `id` = data do lançamento, só o que já está em produção). A janela abre sozinha uma vez por pacote para donos com conta
  anterior a ele e fica em Ajuda › Novidades.
- Tabela de preços da assinatura (`src/lib/dojo/saas-plans.ts`): Início, Essencial, Profissional e Premium, mensal ou anual
  (anual = 10 mensalidades por 12 meses). Preço novo vale só para assinatura nova: cada assinatura guarda a sua tabela em
  `dojo_subscriptions.price_table` (`2026-11` = clientes anteriores, preço mantido) e o período em `billing_period`; todo valor
  cobrado (checkout, troca de plano, renovação PIX, cartão) sai de `planChargeAmount`, nunca de `SAAS_PLANS[...].price`
  direto. No Premium da tabela atual, 2 unidades incluídas e cada unidade ativa a mais soma `extraUnitPrice` por mês
  (`syncSubscriptionUnitPrice` ao salvar/excluir unidade). No anual, troca de plano só pela equipe AMT. Tabela nova = novo
  `PriceTable` (as antigas ficam), migration em `price_table`/`dojo_plan_price`/`dojo_plan_limit`, catálogo do Control Center
  (`manager_planos`, que alimenta o bot do suporte) e textos de `support-inbox` (`bot.ts`, `leads.ts`). A tabela
  `teste` (todo plano a R$ 2, `TEST_TABLE_PRICE`) é só para a AMT testar a cobrança numa conta dela: posta e tirada à
  mão no banco, nunca para cliente.
- Cobrança da assinatura do sistema (28/12/2026, decisões do dono): só pela AMT Pagamentos (núcleo próprio na Efí,
  repositório `amt-pagamentos`), no Pix Automático ou no cartão, sem PIX avulso nem Mercado Pago para conta nova.
  `subscription_type = 'amtpag'`, id do núcleo em `dojo_subscriptions.amtpag_assinatura_id`; o checkout é
  `/dojo/pagar?t=` (pacote `@amtsistemas/checkout`, tema do Dojo) e o resultado chega assinado em
  `/api/public/dojo/amtpag` (`processAmtpagNotice`, segredo `AMTPAG_SEGREDO`), que espelha as cobranças em
  `dojo_subscription_payments` e acerta o período. Tudo em `subscription-amtpag.server.ts` (regras puras em
  `subscription-amtpag.ts`). Cobra-se sempre o valor exato do plano (`planChargeAmount`, sem pró-rata): mudou o valor
  (troca de plano, unidade extra), o Pix Automático precisa de nova autorização e o ciclo sai pelo link
  (`reautorizacao_necessaria`). As contas antigas do Mercado Pago passam para a AMT Pagamentos na renovação: a rotina
  diária (`apply-scheduled-graduations`) abre o checkout até 7 dias antes e marca `pending`; a suspensão continua 5
  dias depois do vencimento sem pagamento. O Mercado Pago fica só para as cobranças antigas ainda em aberto.
  Valor avulso da AMT (`next_charge_amount`) maior que o plano: uma semana antes, a rotina diária cria no núcleo uma
  cobrança à parte da diferença (Pix ou cartão, `createExtraCharge`, `kind = 'avulsa'` em
  `dojo_subscription_payments`) e limpa o valor avulso; o dono paga em Assinatura › Cobrança à parte. Ela não mexe no
  acesso nem no período. Valor avulso menor que o plano não é aplicado.
- Segurança de dono (hardening de 22/12/2026, depois de um teste de invasão em que uma conta de aluno criou
  "academia" e publicou um APK baixável pelo domínio): dono de verdade = `dojo_owner_exists` (linha de dono em
  `dojo_users` ou assinatura). O trigger `aa_dojo_real_owner` recusa, em toda tabela `dojo_*`/`academy_competition*` com
  `owner_id`, linha cujo dono não passa, inclusive vinda do servidor com a chave admin: tabela nova com `owner_id`
  recebe o trigger. Dono novo só nasce pelo cadastro com código do WhatsApp (`registerDojoOwner` sem assinatura devolve
  `signup_required`); a API de login do Supabase continua aberta por causa da loja. Função de servidor do painel que usa
  `supabaseAdmin` ou tem efeito fora do banco (WhatsApp, Asaas, AMT Pay, APK, IA) usa `requireDojoOwner`, não só
  `requireSupabaseAuth`. Nos buckets do Dojo só dono grava (política restritiva) e cada bucket tem tipos e tamanho
  limitados (sem SVG/HTML). Imagens de certificado e de contrato vão para `dojo-brand`, na pasta do dono
  (`CERTIFICATE_BUCKET`, `certificateUploadPath`/`contractImageUploadPath`); o Dojo nunca grava nos buckets da loja
  (`product-images`, `ig-media`). Webhook público exige assinatura ou segredo, nunca opcional.
- Contas separadas da loja (22/12/2026, mesmo Supabase Auth): todo login leva `app_metadata.systems` (`["dojo"]`,
  `["loja"]` ou os dois só para a equipe AMT; só a chave admin muda). Toda conta criada pelo Dojo (dono, colaborador,
  aluno) nasce com `systems: ["dojo"]`; conta só da loja é recusada no `requireSupabaseAuth`, nas telas de login
  (`belongsOnlyElsewhere` de `src/lib/auth/account-systems.ts`) e nunca vira aluno, colaborador ou dono (a pessoa usa
  outro e-mail; `findAuthUserByEmail`/`ensureDojoSystem` em `account-systems.server.ts`). No banco, `get_my_student_id`/
  `is_my_student` exigem a marca `dojo` e as tabelas de cliente e gestão da loja têm a política restritiva "so conta da
  loja" (`account_in_system`). Conta antiga sem marca vale nos dois. O Dojo não tem mais código da loja (pedidos, frete,
  visitas): o webhook do Mercado Pago daqui cuida só do Dojo.
- Site da academia (Comercial › Site da academia, `/dojo/app/site`, decisões do dono em 30/12/2026): editor no jeito dos
  construtores de site (31/12/2026, blocos em colunas e várias páginas): 10 modelos (`src/lib/dojo/site/site-templates.ts`),
  páginas (Início sempre a primeira, sem endereço), seções prontas ligadas ao sistema e a seção livre em colunas com
  blocos (`site-blocks.ts`: título, texto com **negrito**/*itálico*, imagem, botão, vídeo do YouTube/Vimeo, lista,
  citação, número, espaço, divisor), estilo por seção e por bloco, edição do texto na prévia, arrastar e soltar e
  desfazer. O documento (`site-doc.ts`, versão 2 com `pages`; a versão 1 é convertida na leitura por `parseSiteDoc`)
  guarda só textos, fotos, ordem e estilo, em `dojo_sites` (rascunho e publicado), nunca HTML: links são montados
  pelo renderizador (`safeUrl`, `linkHref`). Grade, planos, modalidades, professores, unidades e contatos são lidos do
  sistema na hora (`site-data.server.ts`): nunca copie esses dados para o documento.
  Endereço `<slug>.amtdojomanager.com.br` e domínio próprio: o `rewrite` do roteador (`site-host.ts`) mostra
  `/site/<chave>` na raiz desses hosts e `/site/<chave>/<página>` em `/<página>`; nessas rotas a raiz do app não carrega
  pixel, ícones nem PWA do Dojo. Nesses hosts só a raiz e as páginas do site são o site: os outros caminhos vão para o
  domínio principal, e `/site/<chave>[/<página>]` no domínio principal vai para o endereço do site (`siteHostRedirect`,
  em `src/start.ts`; endereços reservados em `RESERVED_PAGE_SLUGS`). Na Cloudflare, as rotas `*/*` e
  `*.amtdojomanager.com.br/*` levam tudo ao Worker: subdomínio que aponte para outro serviço (como `whatsapp.`, o túnel
  da Evolution) precisa de uma rota sem Worker, senão o Worker responde no lugar dele. Domínio
  próprio pela Cloudflare for SaaS (`site-domain.server.ts`, segredos `CF_SAAS_API_TOKEN`/`CF_SAAS_ZONE_ID`; sem eles
  fica pendente). Cobrado à parte: R$ 49,90/mês ou R$ 499/ano numa assinatura própria da AMT Pagamentos
  (`dojo_site_subscriptions`, metadados `tipo: "site"`, cobranças em `dojo_subscription_payments` com `kind = 'site'`;
  regras em `site-billing.ts`). Montar e ver a prévia é livre; publicar e ligar domínio exigem a assinatura em dia, e o
  site sai do ar sozinho 5 dias depois do vencimento sem pagamento (`siteSubscriptionLive`). Fotos em `dojo-brand`,
  pasta `<dono>/site/`. Seção, bloco ou modelo novo: atualize o catálogo, a validação, o renderizador e as entradas
  `site-academia`, `site-editor` e `site-dominio` do Assistente.
- Chatbot da academia (Comercial › Chatbot, `/dojo/app/chatbot`, decisões do dono em 01/01/2027): fluxograma sem IA,
  o mesmo motor e editor do AMT Assist, vindos do pacote `@amtsistemas/atendimento` (fonte em `pacotes/atendimento` do
  repositório amtsistemas; mudar o motor ou o editor é lá, publicar versão nova e atualizar aqui). Fluxos em
  `dojo_chatbot_flows` (rascunho e publicado, por dono). O bloco Consulta ao sistema responde com os dados da academia
  pelas fontes de `src/lib/dojo/chatbot/consultas.ts` (função pura: mensalidade e PIX, horários, graduação, planos e aula
  experimental); `chatbot.server.ts` só busca as linhas. O aluno é reconhecido pelo celular da ficha ou do responsável
  (`phoneKey`); aluno cancelado ou trancado é tratado como interessado, menos na mensalidade em aberto. O PIX sai da chave de Formas de pagamento e só cobre a
  fatura que aceita PIX e não tem cobrança do Asaas; a graduação usa `graduation-progress.ts` (a mesma regra da tela de
  Graduações). O simulador usa os dados de verdade e não grava nada. Fonte nova entra em `FONTES_CHATBOT`, em
  `responderConsulta` e na entrada `chatbot` do Assistente.
  No WhatsApp (fase 3): o webhook da Evolution (`hooks/evolution.ts`) manda ao robô (`chatbot/whatsapp.server.ts`) o que
  não é SAIR/VOLTAR nem comprovante de PIX, só com `dojo_chatbot_settings.enabled`; só receptivo e só texto. Conversas em
  `dojo_chatbot_conversations`/`dojo_chatbot_messages` (caixa em Chatbot › Conversas). Todo envio do sistema pelo
  número da academia guarda o id em `dojo_whatsapp_sent` (`evolutionSendText`/`evolutionSend`, 7 dias): mensagem "de
  mim" fora dessa lista é a academia digitando e pausa o robô na conversa por `pause_hours` (0 = até devolver no
  painel). Envio novo pelo número da academia passa por essas funções, senão vira "academia assumiu". A aula
  experimental cria aluno `trial` (sem duplicar o celular) e manda push ao dono (categoria enrollments).
  Cobrança (fase 4): incluso no Premium e no `legacy`; Essencial e Profissional assinam à parte (R$ 49,90/mês ou
  R$ 499/ano, `dojo_chatbot_subscriptions`, metadados `tipo: "chatbot"`, `kind = 'chatbot'`), no mesmo passo a passo do
  Site (`addon-billing.server.ts`, usado pelos dois); Início não tem. Regras só em `chatbot-billing.ts`
  (`chatbotAccess`: sistema bloqueado para o robô; 5 dias de tolerância). Mudou preço ou regra, atualize os textos de
  venda (`NewFeatures`, `ModulesShowcase`, `landing-faq`, `seo.ts`, `llms.txt`, comparação de planos), Novidades e as
  entradas `chatbot`, `chatbot-whatsapp` e `chatbot-conversas` do Assistente.
- Selo "Desenvolvido pela AMT Sistemas" (divulgação orgânica da AMT Sistemas): `MadeByAmt`
  (`src/components/common/MadeByAmt.tsx`, link e UTM em `src/lib/amt-sistemas.ts`) no rodapé do site, nas ferramentas,
  no rodapé da barra lateral do painel e no login do App do Aluno. Cada lugar tem o seu `utm_source` (`utm_medium=selo`),
  contado no site da AMT Sistemas em /admin › Visitas. Página pública nova recebe o selo.
  Exceção: o site da academia (Comercial › Site da academia) leva "Site feito com AMT Dojo Manager" (`MadeWithDojo`,
  `src/components/dojo/site/MadeWithDojo.tsx`), com link para `/dojo` e a academia no `utm_content`, em vez do selo da
  AMT Sistemas. O texto do link é a marca, nunca palavras-chave. O mesmo `MadeWithDojo` (com `place`) vai nas páginas que a
  academia manda para alunos e pais: matrícula online, página da cobrança e validação do certificado, cada uma com o
  seu `utm_source` (divulgação do Dojo Manager, 01/01/2027). Página nova que a academia manda ao aluno leva o crédito.
- Guias e páginas por modalidade (alcance orgânico, 01/01/2027): os guias (`/guias`, `/guias/<slug>`) saem de
  `src/lib/dojo/guides.ts`, feitos a partir dos roteiros das dicas do YouTube (`youtube/roteiros/G*.md`); ao publicar o
  vídeo longo de uma dica, inclua o id em `videos` do guia (a data em `publishedAt` esconde o vídeo agendado até o dia).
  As páginas por modalidade (`/dojo/sistema-para-academia-de-<modalidade>`) saem de `src/lib/dojo/modality-pages.ts`,
  com texto próprio de cada arte e as faixas que o sistema traz prontas. Os dois entram sozinhos no sitemap, no
  `llms.txt` e no funil (`DOJO_PUBLIC_PAGES`). Só recursos que existem; mudou o texto, mude `updated`. O vídeo carrega o
  YouTube só no clique (`YouTubeVideo`), para não precisar do consentimento de cookies.
- Chat do site (botão "Fale conosco" da página inicial, `src/components/dojo/landing/SiteChat.tsx`): o mesmo do site da
  AMT Sistemas, ligado ao WhatsApp do suporte pelas ações `site_*` da Edge Function `support-inbox` (CORS liberado só
  para elas em `SITE_CHAT_ORIGINS`; com `site: "dojo"` a saudação sai em nome do AMT Dojo Manager). A conversa cai no
  Control Center com a origem "Chat do site" e a página. Ao mudar o chat num dos dois sites, mude no outro.
- Ids do banco nos validadores: `z.guid()`, nunca `z.string().uuid()` (o lint barra). O Postgres aceita qualquer
  8-4-4-4-12 e há contas com ids antigos como `33333333-0000-0000-0000-000000000001`, que o `uuid()` do Zod 4 recusa.
- Cookies (LGPD e guia da ANPD, 31/12/2026): o Pixel da Meta só carrega depois do "Aceitar" do banner
  (`CookieBanner`, `src/lib/cookie-consent.ts`: o `pixelBootScript` do `__root.tsx` carrega o pixel se a escolha guardada
  aceitou). Sem aceite o `fbq` não existe: chame sempre `fbq?.(...)`. Aceitar e Rejeitar têm o mesmo peso; o rodapé leva
  "Preferências de cookies". O banner não aparece no painel, no portal da equipe, no App do Aluno, na área do parceiro
  nem no site da academia. Ferramenta nova de marketing ou medição com cookie entra na categoria Marketing (ou numa nova),
  sobe `CONSENT_VERSION` e atualiza a Política de Privacidade.
- Segredos de servidor ficam em `.env.local` (fora do Git) ou nos segredos da hospedagem — nunca no
  `.env` versionado e nunca com prefixo `VITE_`.
- Hooks internos (`/api/public/hooks/*` chamados por cron/trigger) usam `checkInternalHookAuth`
  (`CRON_SECRET` no header `x-cron-secret`). Webhooks de terceiros verificam a própria assinatura.
