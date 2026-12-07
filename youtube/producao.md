# Como produzir os vídeos

Avaliação de 07/12/2026: dá para o computador **gerar os tutoriais (T)** e o André só narrar. As **dicas de
gestão (G)** precisam do André na câmera; nelas o computador ajuda com o teleprompter, os cartões e a thumbnail.

## Tutoriais (T): gravação automática da tela + narração do André

O roteiro vira uma lista de passos (abrir tela, destacar botão, clicar, digitar devagar). Um robô de navegador
(Playwright) executa os passos na academia de demonstração e grava a tela em 1920×1080, com o cursor visível, o
botão destacado e zoom no que importa.

**Narração primeiro, vídeo depois:**
1. O André grava a narração bloco por bloco (um arquivo de áudio por capítulo do roteiro), no celular ou com
   microfone no computador. Errou, regrava só aquele bloco.
2. O gerador mede cada áudio e estica as pausas da gravação para o vídeo do bloco ter a mesma duração.
3. O ffmpeg junta vídeo e voz, coloca a abertura, a tela final e a música baixa, e gera `final.mp4`.
4. Sai junto a legenda `.srt` (do texto do roteiro, ajustada ao áudio) e os Shorts verticais 1080×1920 dos trechos
   marcados no roteiro.

**Vantagens:** a tela sai sempre limpa e igual ao roteiro; regravar depois que uma tela mudar é rodar de novo; e o
robô quebra quando um botão muda de nome, o que avisa que o roteiro está desatualizado.

**Cuidados:**
- A conta de demonstração é de produção. Passo que salva (publicar aviso, criar plano, registrar graduação) grava de
  verdade e pode mandar notificação. O robô para antes do clique final, ou usa registros de demonstração apagados
  depois.
- Os dados de demonstração envelhecem: antes de gravar, semear de novo com a data do dia.
- Login: o André entra uma vez numa janela aberta pelo gerador; a sessão fica salva fora do Git. Nenhuma senha fica
  em arquivo.
- Instalar no PC: ffmpeg e o Chromium do Playwright, numa pasta própria do gerador, sem mexer no projeto do site.

**Piloto sugerido:** T03 (calculadora de ticket médio). É uma página pública: sem login e sem gravar nada no banco.

## Dicas de gestão (G): André na câmera, com apoio

- **Teleprompter:** o roteiro em fala corrida, em letra grande, para ler no celular ou no tablet acima da câmera
  (apps gratuitos de teleprompter, ou uma página aberta no navegador).
- **Cartões na tela:** os números, frases e modelos de mensagem do roteiro viram imagens prontas para a edição.
- **Thumbnail:** modelo em HTML preenchido pelo roteiro e exportado em 1280×720; o André só troca a foto.
- **Gravação:** celular na horizontal, na altura dos olhos, luz de frente (janela ou ring light), microfone de lapela.

## Sem programação (alternativa)

OBS Studio (grátis) para gravar a tela e a câmera, e CapCut (grátis) para editar, gerar legendas em português e
cortar os Shorts. Funciona, mas cada tutorial leva bem mais tempo de gravação e edição.

## Voz sintética

Dá para clonar a voz do André (ex.: ElevenLabs) e narrar sem gravar. Não é recomendado no começo: a voz própria
passa mais confiança, que é o ponto do canal. Se usar, marcar no YouTube Studio como conteúdo alterado ou sintético
quando a regra pedir.
