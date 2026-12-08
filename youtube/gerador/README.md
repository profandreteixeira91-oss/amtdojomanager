# Gerador dos tutoriais

Grava a tela sozinho (robô de navegador), junta com a narração do André e entrega o vídeo pronto para o YouTube.
Tudo roda neste computador; nada é publicado.

## Uma vez só

Já está instalado neste PC (07/12/2026). Em outro computador:

```
cd youtube/gerador
npm install
npx playwright install chromium
winget install --id Gyan.FFmpeg -e --scope user
```

## Para cada vídeo

1. **Rascunho (opcional):** confira o ritmo da tela antes de narrar. Sai sem voz, com a duração-alvo de cada bloco.
   ```
   npm run gerar -- T03 --rascunho
   ```
2. **Narração:** abra o estúdio, grave bloco por bloco e ouça. Errou, grave de novo só aquele bloco.
   ```
   npm run estudio -- T03
   ```
   Os áudios ficam em `youtube/videos/T03/narracao/` (também aceita .wav, .m4a ou .mp3 gravados no celular, com o
   nome do bloco: `gancho.m4a`, `parte-a.m4a`…).
3. **Vídeo final:** leva uns 10 minutos.
   ```
   npm run gerar -- T03
   ```

Sai em `youtube/videos/T03/`:

| Arquivo | O que é |
|---|---|
| `final.mp4` | 1920×1080: abertura de 3 s, os blocos com a sua voz, tela final de 12 s (espaço para os elementos finais do YouTube) |
| `final.srt` | legenda em português, para enviar no YouTube Studio (revise antes) |
| `capitulos.txt` | capítulos com os tempos certos, para colar na descrição |
| `thumb.png` | thumbnail 1280×720 |
| `shorts/S1.mp4` | Short vertical 1080×1920, gravado de novo na tela de celular |

## Como funciona

- `videos/T03.mjs` é o roteiro em forma de passos: cada bloco tem a `fala` (o texto que aparece no estúdio), a
  duração-alvo e os `passos` (rolar, destacar, digitar). Nomes de campos e botões iguais aos da tela.
- O gerador mede quanto tempo a tela leva em cada bloco, compara com a sua narração e estica as pausas para os dois
  terminarem juntos. A voz é limpa (corta silêncio das pontas e nivela o volume).
- A gravação usa o Chromium sem janela, em 1920×1080 com a página em 125%, cursor desenhado e destaque com
  holofote. O contador de visitas do site é bloqueado durante a gravação, para não sujar o funil.
- Se uma tela mudar e um passo não achar o campo, o gerador para e diz qual bloco falhou: ajuste o passo (e o roteiro).

## Vídeos que entram no painel (T01, T02, T04…)

O piloto (T03) é uma página pública. Para gravar o painel, falta:

- **Login:** o gerador abre uma janela, o André entra na conta uma vez e a sessão fica salva em
  `gerador/.sessao/` (fora do Git). Nenhuma senha em arquivo.
- **Dados:** gravar só com a academia de demonstração, com os dados semeados de novo na data da gravação.
- **Passos que salvam** (publicar aviso, criar plano, registrar graduação) gravam de verdade no banco de produção:
  o passo para antes do clique final, ou usa registros de demonstração apagados depois.
