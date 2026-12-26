# Portão da 1.42.2 (26/12/2026)

## O conserto

Com o Stremio ou o YouTube por cima, a tela do Orbitals contava como escondida para o Chromium. É ela que lê o controle.

| Medida | 1.42.1 | 1.42.2 |
| --- | --- | --- |
| Leituras do controle por segundo | 1 | 25 a 30 |
| Passos do ponteiro pelo analógico por segundo | 0 | 27 a 31 |
| Prioridade do processo da tela | mínima | normal |
| CPU da tela com o App aberto | 0,1 % | 4 a 5 % |

A suíte não viu porque o Playwright mantém a página sempre visível. Estas medidas são do Electron direto, com controle simulado.

## Revisão e testes

- `checar`: TUDO OK, 2233 de 2234 testes passaram e nenhum falhou.
- Telas: 9 casos dos Apps, jogo Web, vídeo no canto, escaneamento e Guia passaram na versão final. Antes, 40 casos gerais nos dois modos: 38 passaram.
- As outras duas eram do próprio teste ou antigas:
  - `fluxo-console-video-canto` depois do jogo Web: o resumo da sessão cobria o caso seguinte. O caso do jogo Web agora fecha o resumo.
  - `console-v1351-troca-modo-perfil-e-museu`: pendência já descrita em `VERSAO-1.41.0.md`, também na 1.40.0. Às vezes o Console não volta do Museu logo após trocar de modo, e o caso seguinte pode falhar junto.
- Revisão independente do commit: "volta", por um ponto. Um escaneamento pedido que terminasse com o vídeo aberto abria a janela por cima dele. Corrigido, com teste que falha no código anterior e passa agora. O vídeo de fundo de tema personalizado também passou a parar com um App aberto.

## Aceito nesta versão

- Se o App não abrir, enquanto o aviso de erro estiver na tela a música ambiente não volta e a tela não escurece.

## Não verificado

- Controle físico e ROG Ally.
- O escurecer da tela e o vídeo de fundo do tema com um App aberto (só a música ambiente foi exercitada).
- A tela presa por 1 a 2 s ao abrir o Stremio no app instalado: combina com a causa, falta medir com a 1.42.2 nele.
