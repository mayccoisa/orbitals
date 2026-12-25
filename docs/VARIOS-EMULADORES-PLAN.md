# Vários emuladores por plataforma · plano

Pedido do dono em 25/12/2026: "eu quero ter mais do que um emulador por plataforma, por exemplo no switch tem o eden e tem
o ryujinx, e eu devo deixar um como default". Entra na 1.40.0-nightling.3. Branch: `feat/varios-emuladores`.

## Decisões

| # | Decisão |
| --- | --- |
| D1 | Cada plataforma tem um emulador **padrão** (`systems.<id>.emulator`, como sempre) e uma lista de **outros** (`systems.<id>.emulators`). |
| D2 | **Jogar** abre direto no padrão, ou no emulador escolhido só para aquele jogo, quando houver. |
| D3 | Com dois ou mais emuladores, aparece uma **setinha à direita do Jogar** com "Jogar com X", nos dois modos. Com um só, nada muda na tela. |
| D4 | Em Configurações, Biblioteca, a coluna Emulador (Desktop) e a linha Emuladores (Console) adicionam, trocam o padrão e tiram da lista. Tirar da lista não apaga nada do disco. |
| D7 | Todo lugar que cita um emulador mostra o ícone do próprio programa (`FORK_EMULADORES.icone`), tirado do .exe. Sem ele, um controle neutro. |
| D5 | O Switch 2 fica de fora: ele já pergunta a versão do emulador ao jogar. |
| D6 | Saves não passam de um emulador para o outro. Cada um guarda os seus, e o Memory Card copia os dois. |

## Como funciona

- `renderer/fork/util/emuladores.js` (`FORK_EMULADORES`): nome de cada programa, a lista de uma plataforma, as três mudanças
  (adicionar, padrão, tirar), a escolha ao jogar e a janela das Configurações. A parte pura também é usada pelo main.
- `launch:game` só aceita um emulador que esteja na lista daquela plataforma: o caminho que vem da tela é conferido.
- O Ryujinx (Ryubing) tem teclas próprias no Guia: pausa em F5 e captura em F8.

## Guia por cima de um jogo aberto fora do Orbitals

O atalho do Guia trazia a janela do Orbitals para a frente quando o jogo não tinha sido aberto por ele. Agora
`main/fork/guide-over-app.js` pergunta ao ajudante qual janela está na frente e abre o Guia por cima dela. Ao fechar, o foco
volta para essa janela. Só um jogo segura o Guia (tela cheia ou emulador conhecido): na área de trabalho, numa pasta ou no
navegador, o atalho continua trazendo o Orbitals. O Guia não pausa um jogo que o Orbitals não abriu, e um jogo que lê o
controle mesmo sem foco pode reagir por trás: pausar antes.

## Linha de comando

Cada programa tem a sua. Ao trocar o padrão por outro programa, a linha editada do anterior fica em `systems.<id>.emuArgs`
e volta junto com ele; o novo usa a dele ou a normal do console.
