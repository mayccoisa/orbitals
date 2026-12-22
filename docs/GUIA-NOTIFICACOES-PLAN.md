# Guia e notificações de conquista · plano

Cards no Product Hub (Orbitals Game): TAR-2004 (notificações), TAR-2003 (capturas no Guia) e os dois de conquistas e sessão no Guia.
Rascunhos aprovados pelo dono em `C:\proj\producthub\output\orbitals-notificacoes-rascunho` (telas 5 a 8) e `C:\proj\producthub\output\orbitals-guia-rascunho` (telas 1 a 3).

## Decisões

1. **O aviso principal segue o modelo do tema Aniki para a extensão Playnite Achievements** e se chama "Cartão": arte real da conquista à esquerda, cabeçalho, nome, até duas linhas de descrição, troféu à direita com a porcentagem num chip e barra de tempo no pé. Xbox, Vidro e Compacto ficam como alternativas.
2. **Raridade em troféus, igual ao resto do app**: ouro abaixo de 10%, prata de 10% a 30%, bronze acima; sem porcentagem, pelos pontos (50 ou mais é ouro, 20 ou mais é prata). Platina é o jogo completo. As cinco faixas antigas (comum, incomum, rara, ultrarrara, completo) saem.
3. **Por troféu, só o som muda.** Cor e layout por faixa saem. A cor de destaque fica só no estilo Xbox.
4. **Nada de brilho, halo ou shimmer** em nenhum estilo. Estado por fundo e cor do texto; sombra só neutra.
5. **Opções que entram da extensão**: barra de tempo, linha de cabeçalho, posição da raridade (à direita, abaixo do texto, escondida), nome na cor do troféu, avisos ao mesmo tempo, vibrar o controle e a força, som de conquista secreta, tipo de print (limpo, com o aviso, com moldura) e quais troféus geram print (a platina sempre gera).
6. **Ficam de fora**: editor de modelo XAML, importar e exportar estilo, fonte, sombra e medidas em pixels.
7. **Configurações antigas migram sozinhas**: `playnite` vira `card`; `toastRarity:false` vira raridade escondida; o som de `tierStyles` passa para `trophySounds` (comum para bronze, incomum para prata, rara e ultrarrara para ouro, completo para platina).
8. **No console, a configuração vira tela nativa de controle** com prévia ao vivo; a página de PC continua no modo Desktop.
9. **O Guia inteiro passa para a escala do console** (`docs/CONSOLE-ESCALA-TIPOGRAFIA.md`), com relógio grande, faixa da sessão, próximas conquistas e capturas da sessão e do jogo.

## Fatias

1. **Aviso redesenhado.** Configurações novas e migração (`main/fork/achievements.js`), payload com troféu (`main/fork/achievement-toast.js`), os quatro estilos em `renderer/fork/achievements/toast.*`, prévia e escolha de som por troféu (`main/fork/index.js`), página de PC (`achievements-ui.js`) e testes.
2. **Tela nativa no console.** "Notificações de conquista" abre pela linha de conquistas das Configurações do console. Setas mudam o valor, A altera, Y testa no jogo, LB e RB trocam o troféu da prévia, B volta.
3. **Controle, som e print.** Vibração e força, avisos ao mesmo tempo, som por troféu escolhido pelo controle, som de conquista secreta, tipo de print e troféus que geram print.
4. **Guia no padrão novo.** Relógio grande; faixa "Esta sessão · Começou às · Hoje no jogo"; três próximas conquistas (por progresso, senão as mais comuns) e "Ver as N conquistas"; capturas desta sessão e do jogo com prévia grande, A para tela cheia e X para apagar com confirmação.

5. **Aviso em tempo real** (21/12/2026, pedido do dono: comportar-se como o Steam Achievement Notifier; o visual aprovado não muda). O repositório deles não declara licença: só o comportamento foi seguido, nenhum código ou recurso foi copiado.
   - `main/fork/steam-achievement-watch.js` olha a data do arquivo local da Steam a cada 250 ms e só lê quando ela muda. "Intervalo da consulta online" vale só para a Web API, que virou complemento.
   - A primeira leitura da sessão entra calada, menos o que a Steam datou depois do início do jogo. Jogo aberto pela primeira vez passa a ser acompanhado quando a lista de conquistas chega.
   - Raridade global buscada no início da sessão (API pública, só o número do jogo sai do PC); o ícone aceita o nome com extensão.
   - Ícones das conquistas ainda bloqueadas baixam para `achievement-art` quando o jogo abre (5 por vez, dois endereços da Steam): o aviso usa a imagem do disco.
   - Fila: conquista antes de aviso comum, platina por último; uma leva toca um som só, o do mais raro. Vibração e print com o aviso saem quando ele aparece. O cartão tem animação de saída.
   - Falta provar com um desbloqueio real na Steam (a máquina desta fatia não tem Steam) e tela cheia exclusiva, onde nem o app de referência aparece.

## Teste

`dev-guia-notificacoes.bat` sobe o app com dados de `scripts/dev-seed-guia.js` (jogo aberto, conquistas com progresso, capturas da sessão e antigas). Cada fatia roda `scripts/checar.mjs` (com `--tela` quando mexe em tela) e é conferida no app.

## Fronteira

Outra sessão mexe em `game-status.js`, `console-status-menu.js`, `main/fork/hub-sync.js`, `main/config.js`, `console-game-menu.js`, `console-image-search.js`, `console-game.js`, `console-game-overview.*` e `focus-engine.js`. Este trabalho não toca neles; `console.css` e `console.js` só no mínimo, citado no PR.
