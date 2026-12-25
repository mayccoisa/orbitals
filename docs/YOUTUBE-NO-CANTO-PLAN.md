# Vídeo no canto e tempo de uso dos Apps · decisões e fatias

Pedido do dono em 25/12/2026: "na parte de apps você contabiliza a sessão que os apps são abertos? E ali no YouTube será que
tem como a gente usar o picture-picture dele para conseguirmos deixar um vídeo no canto enquanto estamos jogando?".
Branch: `feat/youtube-no-canto`, a partir da 1.40.0-nightling.3.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | O vídeo aberto vai **sozinho** para o canto quando um jogo abre. Sem vídeo tocando, a página fecha, como antes. | Dono, 25/12 |
| D2 | O vídeo fica **com som e volume próprio**, começando em 50%, e não mexe no som do jogo. | Dono, 25/12 |
| D3 | Valem **YouTube e Stremio**, os de vídeo que rodam no motor do Orbitals. Netflix, Prime, Disney+ e Crunchyroll usam o motor do Edge e ficam de fora. | Dono, 25/12 |
| D4 | O tempo dos Apps aparece num **bloco separado em Atividade**. Não entra nas horas de jogo, no nível nem na sequência de dias. | Dono, 25/12 |
| D5 | A página cobre a tela toda e não deixava escolher um jogo. O **Y** manda o vídeo para o canto e devolve a tela do Orbitals. | Provisória |
| D6 | No Guia: tocar ou pausar, volume, canto, tamanho, esconder e fechar. O canto, o tamanho e o volume ficam lembrados. | Provisória |
| D7 | Começa no canto superior direito, com um quarto da largura da tela. | Provisória |
| D8 | O vídeo **não sai** nas capturas, nos clipes nem no print da conquista. | Provisória |
| D9 | O tempo conta com o app aberto, também no canto, e para com o vídeo escondido. Vale para os sites e para os programas abertos por Apps. Fica só neste aparelho, por perfil. | Provisória |

## Como funciona

- Prova de 25/12/2026 com um vídeo real: levar a página para outra janela leva 6 ms, não recarrega e o vídeo segue do mesmo
  ponto, na ida e na volta. O YouTube de TV se ajusta sozinho ao tamanho pequeno.
- `main/fork/web-corner.js`: a janela pequena. Nunca recebe foco nem clique: o jogo continua com o controle e o mouse.
- `main/fork/web-apps.js`: `toCorner()`, volta para a tela cheia ao reabrir o app, e o que o Guia pede.
- `main/fork/app-usage.js`: segundos por dia, perfil e app. Soma por passos de 30 s, então o PC dormindo não conta.

## Limites

- Num jogo em tela cheia exclusiva o vídeo não aparece. Em janela ou tela cheia sem borda, sim.
- Os Apps só existem no modo Console (P1 do `APPS-CONSOLE-PLAN.md`), então o vídeo também começa lá.

## Fatias

1. Tempo de uso: guardar e mostrar em Atividade, nos dois modos.
2. Vídeo no canto: Y, abertura de jogo, janela e controles no Guia.

## Situação

As duas fatias estão feitas (25/12/2026). Prova com o YouTube real: 5,4 s na tela cheia, 7,9 s no canto a 50%, pausa ao esconder,
volta ao mostrar e retorno à tela cheia em 11,4 s, sem recarregar. Roteiro: `fluxo-console-video-canto` e `fluxo-desk-apps-uso`.

Falta conferir com o dono: controle físico, ROG Ally, Stremio com conta e jogo em tela cheia exclusiva, que pode cobrir o vídeo.
