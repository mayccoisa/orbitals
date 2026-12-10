# Abertura por plataforma · decisões e fatia 1

Iniciativa: a cena de abertura de jogo de emulador, com o console da plataforma e o jogo entrando na mídia dele.
Decisões fechadas com o dono em 10/12/2026 (grilling de uma rodada + o pedido do flag + o pedido de fidelidade).

## O ponto de partida (código, não opinião)

- `renderer/app.js:1618` chama `runInsert(s,g,null,false)` antes de `launchNow(g,true)` — mas só no tema **Padrão**.
  No tema **Console**, `FORK_HUB`/`console-game.js` chamam `bridge().launchGame(g,sh)` → `launchNow` direto, sem
  `runInsert`. Por isso a cena tem **dois ganchos** e palco próprio: ela não mora no `#insert` do upstream.
- `renderer/app.js:2083` — `INSERT_3D = false`: a animação antiga de caixa/disco está escrita e desligada.
- Tabela `MEDIA` (`app.js:2078`): mídia e drive por plataforma (PS2 `tray`/disco de 120 mm, GameCube `top`,
  Switch `slot`, PSP `hatch`, DOS `floppy`). É a fonte para o modelo de mídia de `PLATFORMS`.
- `renderer/fork/theme/console-launch.js` é a tela de carregamento do tema Console: o `begin(game, shelf, ctx)`
  roda antes do `launchNow`, e é o gancho do tema Console.
- Não existe modelo 3D de console no repositório: `themes/<sistema>/console.glb` só existe se o dono importar
  em Personalizar. O museu e o Inspect desenham **caixas**, não consoles. Logo, fidelidade aqui é desenho.
- Regra de orçamento: `renderer/fork/` carregado sob demanda, 60 KB por arquivo JS, e o que não é do modo ativo
  não pode custar nada na abertura (`orcamento-performance`).

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | Fatia 1 cobre **só o PS2**, desenhado com o painel frontal real. Plataforma sem modelo fiel **não** usa a cena: `play()` devolve `false` e o app mostra a abertura de sempre. | Dono, 10/12 (fidelidade antes de quantidade) |
| D2 | Console em **CSS 3D**, na pose da referência do dono (10/12): **PS2 em pé**, com a face grande e a marca azul, ranhuras no topo, base azul e a bandeja saindo pela espessura (a faixa estreita à direita). Sem WebGL; o `.glb` que o dono importou continua valendo para a estante e o museu. | Q2 + Dono, 10/12 |
| D3 | O disco leva **a capa real do jogo no rótulo**, com furo central e brilho; sem capa, cai num rótulo na cor da plataforma. | Q3 |
| D4 | Se o jogo ficar pronto antes, a cena **encurta e costura** (pula para o disco assentado e faz cross-fade). Mínimo de ~0,9 s; nunca segura o jogo. | Q4 |
| D5 | Som **sintetizado no próprio app** (cliques, motor do drive, assentamento) + vibração, respeitando volume, mudo e Reduce motion. | Q5 |
| D6 | A cena entra **no lugar da abertura de hoje, nos dois temas**, pelo mesmo ponto de chamada de cada tema. | Q6 |
| D7 | **Atrás de um flag, padrão desligado.** Com `ui.bootAnim: false` o app faz exatamente o que faz hoje. O dono liga em Configurações → Ao abrir o jogo. | Dono, 10/12 |
| D8 | **A mídia segue a plataforma** (DVD/CD, cartucho, UMD, disquete), e o modelo do console segue a mídia e o gesto do drive. `PLATFORMS` no módulo guarda `drive` e `media` por plataforma; uma plataforma só entra quando tem modelo desenhado. | Dono, 10/12 |

## Fatia 1 (o que está no código)

1. `ui.bootAnim` (boolean, padrão `false`) em `main/config.js`, com validação de tipo.
2. Interruptor em Configurações: página do tema Console (Ao abrir o jogo) e página geral do tema Padrão.
3. Motor `renderer/fork/theme/console-boot-anim.js`: palco próprio (`#fkba-root`, z-index 300), modelo da
   plataforma, medição única da geometria, linha do tempo por passos e corte por `onRunReady`.
4. Cena `renderer/fork/theme/console-boot-anim.css`: quarto, caixa do jogo, **PS2 com volume** (face de cima,
   lateral, bandeja com a marca impressa, eject/reset, dois slots de memory card, duas USBs, botão de energia e
   LED azul), disco de 120 mm com a capa, reflexo no chão e o texto da plataforma/título/barra.
5. Carga sob demanda sem custo no boot: prefetch ocioso com o flag ligado (`manager.js` →
   `scheduleDeferredPolish`). Com o flag desligado, nenhum byte é buscado.
6. Dois ganchos de 1–3 linhas: `runInsert` (tema Padrão) e `console-launch.begin` (tema Console).

Fora da fatia 1: as outras plataformas (GameCube, Switch, PSP, Xbox), o modelo 3D na cena, a troca de cena
por vídeo e qualquer alteração na abertura que o app já tem.

## A cena, em cinco passos

| Passo | O que acontece | Como |
| --- | --- | --- |
| 1 | o console aparece no escuro, LED apagado | `opacity` + `scale` no palco |
| 2 | a bandeja sai e a caixa do jogo abre | `transform` na bandeja e na tampa |
| 3 | o disco sobe girando, com a capa no rótulo | `transform` + `rotate` (giro pausável) |
| 4 | o disco entra na bandeja e ela fecha | `transform` em arco, com o alvo medido uma vez |
| 5 | LED azul acende, selo/título/barra entram | `opacity` |

A cena fica de pé depois do passo 5 (é a tela de carregamento) até o `onRunReady`, que a costura e some.

## Performance (a parte que reprova ou aprova)

- Só `transform` e `opacity` animados. Nenhuma sombra, filtro, largura ou posição animados: o brilho do LED é
  uma camada com `opacity`, não `box-shadow`.
- Linha do tempo em transições CSS, no compositor: a main thread fica livre para o `launchGame` do mesmo segundo.
- `will-change` só nos elementos que voam, durante a abertura; a cena é montada sob demanda e sai do documento.
- Um `getBoundingClientRect` por abertura (corpo do console + palco), nenhum por frame. O ponto de partida da
  mídia vem da geometria do palco (33% / 64%), então a medida não depende do passo em que a mídia está.
- `body.reduce-motion` / `reduceMotion` reduz a um fade curto, mantendo texto e capa.
- Corte por `onRunReady`: salta para o passo 5 com transições de 120 ms.

## Ambiente de teste

`dev-tema.bat` (dados em `dev-data\`, sem tocar no `data\` real), nos dois temas:

1. Configurações → Ao abrir o jogo → **Abertura por plataforma**: ligado.
2. Jogar um jogo de **PS2**: o console aparece, a bandeja sai, o disco entra e o jogo abre.
3. Plataforma ainda sem modelo (GameCube, Switch…): a abertura de **hoje** continua, sem mudança.
4. Desligar o flag e repetir: tudo volta ao que era.

## Verificação desta fatia

- `node scripts/checar.mjs`: sintaxe ok; arquivos novos (CSS 16,8 KB, JS 12,2 KB) dentro do teto de 60 KB.
  O único "piorou" é `console-settings.js`: a base gravada no `orcamento.json` é 35,4 KB e o HEAD já tinha
  44,4 KB (drift anterior a esta iniciativa); esta fatia acrescenta 9 linhas. Base nova é decisão do dono.
- Testes: `tests/fork/i18n.test.js` 13/13 com as traduções novas. `auto-art` e `activity` passam sozinhos
  (falhavam por tempo na rodada completa); `launch-and-guide` falha no caso que exige um jogo da Steam real.

## Pendências

| Ramo | Quem decide |
| --- | --- |
| Nome final do interruptor e onde ele mora | Dono, ao ver a fatia |
| Próxima plataforma com modelo (GameCube? Switch? PSP?) e a ordem | Dono |
| Usar o `.glb` do dono na cena quando existir | Dono, se a fatia 1 agradar |
| Cena substituir também a tela de carregamento do tema Console para emuladores | Dono |
| Regravar a base do `orcamento.json` de `console-settings.js` (drift de 9 KB anterior) | Dono |
