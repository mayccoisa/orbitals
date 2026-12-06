# Telas antigas do Boxshelf no Console — plano

Branch: `fix/telas-antigas` · worktree `.claude/worktrees/telas-antigas` · aberto em 06/12/2026.

## Problema
O Console e o Desktop são desenhados dentro de `#forkHub` (`renderer/index.html`, `position:fixed; z-index:42`), por
cima da estante 3D, da sala e das camadas de fundo do Boxshelf. Elas só ficam escondidas enquanto o hub tem `open`.
`closeVisualOnly()` (`renderer/fork/layouts/manager.js`) tira o `open` e desmonta o Console antes de a próxima tela
cobrir tudo. O dono vê os fundos antigos ao abrir o app e quando ele carrega alguma coisa.

Momentos mapeados no código (análise de 06/12/2026):
1. Abrir um jogo: `launchGame`/`launchById` fecham o hub no mesmo tique; `#launch` entra num fade de 240 ms. Num jogo
   de Switch 2 com escolha de build, a estante fica visível durante toda a escolha.
2. "Ajustes avançados" e outras configurações do painel antigo (`forceUpstream`, `page:`): `.setup` entra em fade de
   0,3 s com fundo 94% opaco por cima da estante e da sala.
3. Abertura com o layout salvo em Desktop: o menu do Desktop pisca antes do Console.
4. Abertura com a animação de abertura desligada: o fundo antigo aparece até a biblioteca carregar.
5. Falha ao carregar o Console: o app cai na estante 3D.

## Decisões (dono, 06/12/2026)
1. **Abrir jogo:** o Console fica na tela até a tela de abertura do jogo estar opaca; só então fecha. A animação atual
   fica.
2. **Painel antigo:** continua, mas atrás dele fica o fundo escuro do Orbitals, não a estante e a sala.
3. **Falha do Console:** tela do Orbitals com o aviso e os botões "Tentar de novo" e "Ir para o Desktop".
4. **Abertura:** os dois casos (Desktop piscando e animação desligada) são corrigidos.

## Fatias
1. **Jogo e painel antigo** — uma cobertura do Orbitals (`#fkCover`) que fica por cima da estante e por baixo de
   `#launch`/`.setup` enquanto eles estiverem na tela; o hub só fecha quando `#launch` já cobre. Testes de unidade.
2. **Abertura e falha** — `init` vai direto ao tema salvo sem montar o Desktop antes; fundo do Orbitals até o
   `reveal()` com a animação desligada; aviso com Tentar de novo / Ir para o Desktop quando o Console não carrega.

## Ambiente de teste
`dev-tema.bat` (dados em `dev-data\`, nunca o `data\` real) rodando da worktree, com a porta de depuração 9333 para
`scripts/console-cdp.mjs`. Conferência no app e testes em Sonnet.

## Como ficou (06/12/2026)
- `#fkCover` (`renderer/fork/layouts/manager.js`, `renderer/fork/fork.css`): criado pelo manager dentro de `#app`, antes
  do `#forkHub`, z-index 10. Ligado desde o carregamento; após o `init` só sai no Padrão com a Prateleira 3D. Some com
  `#app.details-open` e `#app.settings-open` (Details e Personalizar do upstream, que usam a estante).
- `closeHubForLaunch()` no lugar do `closeVisualOnly()` em `launchById` e `ctx.launchGame`: o hub fica (input travado)
  até `#app.launching`, some em 240 ms (Console) / 600 ms (Desktop) e fecha. Com a escolha de build na tela,
  `isOpen()` devolve falso e o upstream entrega o controle a ela; cancelada (300 ms sem escolha nem abertura) ou sem
  nada em 4 s, o hub volta. Um observador fecha o hub se a tela de abertura chegar até 60 s depois.
- `consoleLoadFailed()`: aviso pelo `FORK_MODAL.open` com "Tentar de novo" (foco) e "Ir para o Desktop"; fechar sem
  escolher também leva ao Desktop.
- `init` no Console: o layout do Desktop fica guardado e o menu lateral não monta (`setLayout` olha o tema pedido).
- Revisão de código aplicada: o init do fork também roda quando a abertura vai direto ao museu (gancho `[FORK]` no
  `app.js`), senão a cobertura ficava presa; a escolha de build visível (`.buildpick.on:not(.coverpick)`) sempre recebe
  o controle; um aviso do upstream (ex.: `.nup` sem build) devolve o hub na hora; sem fade com movimento reduzido ou
  desempenho baixo. A exceção à `modal-input-isolation` §5 (hub blindado durante a troca) está escrita na skill.
- Testes: `tests/fork/telas-antigas.test.js` (15). `theme-console` e `lojas-manager` ajustados ao comportamento novo.

Decisões provisórias (o dono confirma no teste):
- P1. Fechar o aviso de falha sem escolher leva ao Desktop (a única tela que com certeza funciona).
- P2. "Ir para o Desktop" no aviso grava o tema Padrão e leva a janela ao modo Desktop, como no Guia.
- P3. O Details e o Personalizar do upstream continuam mostrando a estante atrás (não fazem parte das decisões).

## Próximo passo
Conferência em Sonnet (suíte e app pelo CDP) e revisão de código; depois relatório ao dono, commit com aval e PR.
