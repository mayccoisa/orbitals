# Desktop: lançamento do Console e indicador "Jogando agora"

Branch `feat/desktop-lancamento-jogando`, base v1.36.4. Decisões fechadas pelo eng-dev por pedido do dono (sem rodada de perguntas).

## Causa do item A
O overlay de início do Console (`renderer/fork/theme/console-launch.js` + `.css`) só existe quando o tema Console está ativo, por três travas:
1. O módulo só é carregado pelo `loadConsole()` (`renderer/fork/layouts/manager.js`, listas `CONSOLE_CSS`/`CONSOLE_JS`); no Desktop ele nem chega à página.
2. O CSS inteiro do overlay está preso em `body.fkc-console-theme` (`console-launch.css:5-52`), e o `syncFromUpstreamDom` sai cedo sem essa classe (`console-launch.js:395`).
3. O `begin()` só é chamado com `activeTheme === 'console'` (`manager.js:759` no `launchById` e `manager.js:825` no `launchGame` do contexto). Pontos de entrada que chamam a ponte direto (`desktop-context-menu.js:296`) ou o `launchNow` do upstream (Prateleira 3D, Museu) nunca passam por ali.

Resultado: no Desktop o `#launch` cai na tela antiga do upstream (capa 3D e barra).

## Decisões
- **D1. Um módulo só.** O mesmo `FORK_CONSOLE_LAUNCH` serve aos dois modos. A classe que liga o visual passa a ser `fkcl-launch-on`, separada de `fkc-console-theme` (que segue controlando o resto do tema Console). Recomendado porque ligar `fkc-console-theme` no Desktop arrastaria regras do tema inteiro (`app.js:4822`, `idle-fx`, `updater-ui`).
- **D2. Carga leve no Desktop.** Ao entrar no Desktop, carrega só `console-launch.css` e `console-launch.js` (dois arquivos, assíncronos, uma vez), sem o resto do tema Console.
- **D3. Um gancho só, no `launchNow`.** O `begin()` sai do `launchGame`/`launchById` e vai para um gancho `// [FORK]` no `launchNow` do `app.js` (`FORK_HUB.onLaunchStart`). Assim todo ponto de entrada (botão Jogar, duplo clique, Home, menu de contexto, retomar, atalho `play:`, Prateleira 3D, Museu) passa pelo mesmo lugar, nos dois modos. `kind: "emulator"` (abrir configurações do emulador) fica fora, como hoje.
- **D4. Indicador "Jogando agora" (item B)** sai do mesmo gancho: o jogo marcado no `onLaunchStart` fica em sessão até `onExited` (ou até a volta sem processo monitorado: Steam sem monitoramento, erro). Estado exposto por `FORK_NOW_PLAYING` com evento `fk:now-playing`, sem polling. Cartão ganha `data-fk-playing`, fundo e cor de texto do estado, rótulo `t('Jogando agora')`, pulso só de opacity no rótulo, estático com `prefers-reduced-motion`, sem mudar o tamanho do cartão.
- **D5. Nenhuma configuração nova**, então a regra 11 (paridade) não se aplica.

## Fatias
1. Item A (D1 a D3) com teste estático em `tests/fork` e caso Playwright em `scripts/regressao/fluxos-jogar.mjs`.
2. Item B (D4) nos cartões da Home e Biblioteca do Desktop (`recomp-hub.js`, `.rc-card[data-gid]`) e do Console, com caso Playwright e prints em `dev-data\provas-lancamento\`.

## Estado e próximo passo
Ver o relatório da rodada; o que não foi feito fica listado aqui na entrega.
