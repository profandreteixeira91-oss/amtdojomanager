# Canal do AMT Dojo Manager no YouTube

Pasta de produção do canal: guia, calendário, roteiros e os arquivos de cada vídeo.

```
youtube/
├── README.md        este guia (objetivo, formatos, regras, checklist de publicação)
├── calendario.md    o que sai em cada dia, 12 semanas
├── producao.md      como gravar: tutoriais gerados com narração do André, dicas na câmera
├── roteiros/        um arquivo por vídeo (_modelo.md é o ponto de partida)
└── videos/          brutos, edição, thumbnail e Shorts de cada vídeo (fora do Git, ver videos/README.md)
```

## Objetivo

Trazer academias para o teste grátis de 14 dias pelo alcance orgânico. O canal ajuda o dono de academia de artes
marciais a gerir melhor e mostra, sem empurrar, como o sistema resolve cada problema.

**Público:** dono e professor de academia (jiu-jitsu, judô, muay thai, karatê, boxe, MMA, taekwondo…) que hoje
controla tudo em caderno, planilha e WhatsApp. É faixa-preta no tatame e quer gastar menos tempo no administrativo.

**Tom:** professor falando com professor. Respeito: nunca tratar o público como desorganizado
("você ainda usa caderno?" ✗ → "cobrar no WhatsApp cansa" ✓). Exemplos do tatame, linguagem simples, sem jargão de
"gestão empresarial".

## Os dois formatos

| | **Por dentro do sistema** (T) | **Dica de gestão** (G) |
|---|---|---|
| O que é | Tutorial com gravação de tela | André falando para a câmera |
| Duração | 5 a 9 min | 6 a 10 min |
| Dia | Terça, 12h | Quinta, 19h |
| Quem busca | Quem já pesquisa "sistema para academia" e quem já é cliente | Quem pesquisa o problema ("como cobrar aluno atrasado") e ainda não procura sistema |
| Papel no funil | Mostrar que funciona e que é fácil | Alcance e confiança; o sistema aparece em 1 minuto, no fim |
| Playlist | Por dentro do Dojo Manager | Gestão de academia de artes marciais |

Cada vídeo longo vira **2 ou 3 Shorts** (até 60 s, vertical): o calendário diz quais trechos cortar.
As ferramentas grátis (`/ferramentas`) têm playlist própria: **Ferramentas grátis para academias**.

As duplas se completam: a dica de quinta trata o problema, e o tutorial da terça seguinte mostra como resolver no
sistema (cada roteiro já aponta o vídeo par no fim).

## Regras de conteúdo

1. **Só o que existe no sistema.** Nome de tela, aba e botão exatamente como no painel. A fonte é o Assistente
   virtual (`src/lib/dojo/assistant/answers.ts`): se a tela mudou, confira lá antes de gravar.
2. **Gravar só com a academia de demonstração** (alunos fictícios). Nunca mostrar nome, telefone, CPF ou foto de
   aluno real (LGPD). Antes de gravar, confira se não há notificação, e-mail ou WhatsApp real aparecendo na tela.
3. **Sem preço dos planos** no vídeo (o preço muda; o vídeo fica). Falar "a partir do plano Profissional" quando o
   recurso depender do plano, e mandar ver os planos no site.
4. **Sem números inventados.** Nada de "70% das academias…" sem fonte. Use exemplos ("imagine 80 alunos a
   R$ 150") e deixe claro que é exemplo.
5. **Trabalhista, tributário e contrato:** explicar o conceito e terminar com "confirme com o seu contador / advogado".
   O sistema calcula a folha, mas não transmite eSocial, FGTS Digital nem DCTFWeb; isso é do contador.
6. **Um pedido por vídeo.** O CTA padrão é o teste grátis; não pedir like, inscrição e teste ao mesmo tempo no
   meio do vídeo. Inscrição: uma vez, perto do fim.
7. Se o vídeo citar um recurso que mudou depois, fixe um comentário com a correção.

## Frases fixas

- **Teste grátis:** "São 14 dias grátis, com acesso total e sem cartão de crédito. O link está na descrição."
- **Implantação:** "Se preferir, a equipe da AMT cadastra tudo para você de graça: é a implantação assistida."
- **Fechamento da dica:** "Se isso te ajudou, se inscreve: toda quinta tem uma dica de gestão para academia."

## Link com origem (funil)

O site guarda a origem da visita e o cadastro do dono leva essa origem para o relatório do funil
(Control Center › Sistemas › Dojo Manager). Use sempre o link com UTM, trocando o código do vídeo:

```
https://amtdojomanager.com.br/?utm_source=youtube&utm_medium=video&utm_campaign=T01
```

Ferramenta grátis: o mesmo esquema no caminho dela, ex.:
`https://amtdojomanager.com.br/ferramentas/cronometro-de-rounds?utm_source=youtube&utm_medium=video&utm_campaign=T12`.
Nos Shorts, o link vai no comentário fixado (`utm_medium=shorts`).

## Modelo de descrição

```
<1ª linha: o problema que o vídeo resolve, com a palavra que a pessoa busca.>
Teste o AMT Dojo Manager por 14 dias grátis, sem cartão: <link com UTM>

<2 a 4 linhas sobre o vídeo.>

Capítulos
00:00 <gancho>
00:40 <...>

Sistema de gestão feito para academias de artes marciais: alunos, turmas, check-in por QR Code, graduações e
certificados, mensalidades por Pix, cartão ou boleto e app para os alunos.
Instagram: @amtdojomanager · Site: amtdojomanager.com.br

#gestaodeacademia #artesmarciais #<modalidade ou tema>
```

## Título e thumbnail

- Título até 60 caracteres, com a palavra buscada no começo ("Como cobrar aluno atrasado…", "Check-in por QR Code…").
  Sem caixa alta e sem clickbait que o vídeo não cumpre.
- Thumbnail 1280×720: rosto do André (G) ou tela do sistema com zoom (T), no máximo 4 palavras grandes, cores da
  marca, logo pequeno no canto. Guarde o arquivo em `videos/<código>/thumb.png`.

## Checklist de publicação

- [ ] Gravado com a academia de demonstração; nenhum dado real na tela
- [ ] Nomes de tela e botão conferidos com o Assistente virtual
- [ ] Título, descrição com link UTM, capítulos e 3 hashtags
- [ ] Thumbnail
- [ ] Legendas revisadas (a automática erra "jiu-jitsu", "kimono", nomes de golpes)
- [ ] Tela final (20 s) com o vídeo par e o botão de inscrição; cartão no momento em que outro vídeo é citado
- [ ] Playlist certa
- [ ] Comentário fixado com o link (e o pedido do vídeo)
- [ ] Agendado no dia e horário do calendário
- [ ] Shorts cortados e agendados (link no comentário fixado)
- [ ] Marcar ✅ no `calendario.md`

## Métricas para olhar todo mês

No YouTube Studio: impressões e CTR da thumbnail (abaixo de 3%, troque a thumb), retenção nos primeiros 30 s
(se cair muito, o gancho falhou) e de onde vieram as views (busca, sugeridos, Shorts).
No Control Center: visitas e cadastros com origem `youtube`, por vídeo (`utm_campaign`).
