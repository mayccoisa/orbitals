## Contratos de input que não podem quebrar

1. **A camada do topo é dona do input.** Com qualquer `.fk-modal-backdrop` aberto, seta, A e B vão só para a camada de cima (`FORK_MODAL.top()`); a tela de baixo não mexe o foco. No Console, `consoleOwnsInput()` devolve falso enquanto existir camada e o roteamento cai no ramo de modal do `FORK_HUB.key`. Casos: `con-modal-isola-seta`, `pad-hub-modal-isola`, `pad-lateral-modal-isola`.
2. **B fecha só a camada do topo.** Com duas camadas, B deixa a de baixo aberta e a tela de baixo intacta. Casos: `con-b-fecha-so-topo`, `pad-hub-b-fecha-so-topo`, `pad-lateral-b-fecha-so-topo`, `pad-hub-b-fecha-seletor`.
3. **Jogar só no perfil do jogo, no Console (D11).** A num card do Início ou da Biblioteca abre o perfil (`.fkg`), nunca inicia o jogo. Casos: `con-d11-inicio-abre-perfil`, `con-d11-biblioteca-abre-perfil`; B fecha o perfil em `con-perfil-b-fecha`.
4. **Troca de tema sem reiniciar e voltando à origem.** `FORK_HUB.setTheme` desmonta uma casca e monta a outra na mesma janela; o Padrão volta ao mesmo layout com o hub aberto e o Console volta à mesma seção. Casos: `con-tema-ida-volta`, `pad-hub-tema-ida-volta`, `pad-lateral-tema-ida-volta`.
5. **Guia abre e fecha em qualquer tela.** Home (Padrão) ou H (Console) abre o Guia; com ele aberto a tela de baixo fica bloqueada (`BS_FORK_BRIDGE.isGuideBlocked()`) e as teclas seguem para o Guia pelo `shelf:menuKey`; B fecha. Casos: `pad-*-guia`, `pad-prateleira-guia`, `con-guia-abre`, `con-guia-b-fecha`.
6. **LB/RB trocam de seção e as setas só andam o foco.** No Console, seta na barra muda o foco sem trocar a seção; LB/RB dão a volta nas cinco seções; B no conteúdo volta à barra e B na barra de outra seção volta ao Início. Casos: `con-rb-proxima-secao`, `con-lb-ciclo`, `con-seta-barra`, `con-baixo-conteudo`, `con-b-volta-barra`, `con-b-volta-inicio`.

## Como rodar

```
cd C:\proj\producthub\produtos\meu-hub; node scripts/regressao/rodar.mjs --tema todos
```

- `--tema padrao|console|todos` (padrão: `todos`), `--caso <id>[,<id>...]` para um ou mais casos (rodam na ordem do mapa), `--diag` para imprimir o foco depois de cada tecla, `--telas <pasta>` para os prints (padrão: `%TEMP%\orbitals-regressao-telas`).
- O roteiro cria uma pasta isolada em `%TEMP%`, roda `scripts/dev-seed.js` nela, grava `ui.forkTheme` no `config.json` dessa pasta e sobe o Electron com `ORBITALS_DATA_DIR` apontando para ela. Nunca lê nem grava `data\` ou `dev-data\`. Sem o hook `ORBITALS_DATA_DIR` no `main.js`, aborta.
- CDP na porta 9334. As teclas vão por `Input.dispatchKeyEvent` (input real do Chromium). Passos marcados como "preparo por API" só montam o cenário (camada de teste, layout, troca de tema); a ação medida é sempre tecla.
- Entre casos o roteiro fecha as camadas, devolve o tema da rodada e, no Console, aperta B duas vezes e depois RB e LB para voltar ao Início com o foco na barra.
- Saída: tabela caso, resultado (passou, falhou, falha conhecida, falha nova) e motivo. Código 1 quando existe falha nova. Fecha só pela porta (`Browser.close`).
- Este arquivo sai de `scripts/regressao/gerar-doc.mjs` a partir do `mapa.json`, que é a fonte única: mudou o mapa, rode `node scripts/regressao/gerar-doc.mjs`. O `rodar.mjs` avisa quando o arquivo está desatualizado. O texto fixo (contratos, como rodar, sem cobertura) fica em `scripts/regressao/doc-fim.md`.
- Caso com `"conhecido": "falha"` e `motivoConhecido` no mapa conta como falha conhecida e não derruba a rodada.

## Sem cobertura neste roteiro

- Controle físico: o caminho `pad()` e `consolePad()` (bordas, repetição, cooldown) não passa pelo teclado.
- Navegação dentro do Guia até "Trocar tema": a troca é coberta pela mesma API que a ação `theme-toggle` chama, não pelo caminho de teclas dentro do `home.html`.
- Troca de tema por Configurações (controle "Tema", `ui.forkTheme` em `settings.js`) e a tela de Configurações em geral.
- Prateleira 3D além do Guia; foco espacial com setas dentro do Hub no topo e do Menu lateral (o caso de isolamento compara a seleção de baixo, `.selected` e `.active`, e só a aba do Início costuma estar marcada na abertura).
- Conquistas, Capturas, Atividade, Save Vault, Loja e Notícias além de entrar na seção; busca por texto.

## Mods na nuvem (roteiro próprio)

`scripts/regressao/mods-nuvem.mjs` roda fora do `mapa.json`, nos dois modos: precisa de dois aparelhos e do servidor de teste
(`ORBITALS_MODS_SERVIDOR_ARQUIVO`). Na aba Mods, o direcional chega à área "Na nuvem" e A aciona; durante a operação o foco fica em
Cancelar; a janela de conflito abre com o foco em Cancelar e B fecha só ela. O que cobre está em `scripts/regressao/COBERTURA.md`.

## Steam na conta do Orbitals (roteiro próprio)

`scripts/regressao/steam-conta.mjs` roda fora do `mapa.json`, nos dois modos: precisa de três aparelhos e do servidor de
mentira (`scripts/dev-steam-contas-hub.mjs`). Cobre a pergunta única, o interruptor, a chave recusada, o aviso do que falta
na Biblioteca, a Steam ausente e o aparelho novo que recebe tudo. Um só: `--so pc|ally|outros`.
