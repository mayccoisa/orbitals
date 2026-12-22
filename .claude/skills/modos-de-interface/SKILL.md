---
name: modos-de-interface
description: 'Arquitetura dos modos do Orbitals no estilo Playnite: tela cheia (tema Console, por controle) e Desktop (mouse e teclado), sobre a mesma camada de dados, com troca sem reinício e o tema Padrão intacto. Use ao criar ou alterar tela, navegação ou configuração de qualquer um dos modos.'
---

# Modos de interface: Console e Desktop

O Orbitals segue o modelo do Playnite: a mesma biblioteca, os mesmos dados e as mesmas ações, vistos por dois modos.

| Modo | Para quê | Input | Estado hoje |
|---|---|---|---|
| **Console** (tela cheia) | TV, sofá | Controle; teclado como espelho (setas, Enter=A, Esc=B, Q/E=LB/RB, Z/C=LT/RT, V=View, H=Guia) | Em uso diário pelo dono; decisões e fatias em `docs/TEMA-CONSOLE-PLAN.md` |
| **Desktop** | Mesa, janela | Mouse e teclado; controle opcional | É o tema `padrao` com o menu lateral (`recomp-hub`), em janela com a barra do Windows; Prateleira 3D como extra; o Hub no Topo saiu (`docs/MODO-DESKTOP-PLAN.md`, 30/11/2026) |

O plano de cada modo (`docs/TEMA-CONSOLE-PLAN.md` e `docs/MODO-DESKTOP-PLAN.md`) manda no comportamento; esta skill manda na arquitetura. O visual é da `padrao-visual`.

## Regras de arquitetura

1. **Uma camada de dados.** Os dois modos leem pelas mesmas pontes que já existem (`BS_FORK_BRIDGE`, `ctx` do `manager.js`, canais `fork:*` registrados em `main/fork/index.js`). Modo novo não cria IPC paralelo para buscar a mesma coisa. Regra pura (ordenar fileira, filtrar, formatar) fica num arquivo sem DOM, exportado para teste, e os dois modos chamam a mesma função. Copiar `buildRow` ou `fmtDuration` para o Desktop reprova.
2. **Um roteador de input.** Teclado e controle entram por `app.js` e chegam ao `FORK_HUB.key/pad` de `renderer/fork/layouts/manager.js`. O modo recebe a ação já traduzida (`handle(act)` na casca, `handleAction(act)` na tela). Nenhum módulo de modo registra `keydown` global nem lê `navigator.getGamepads`. Mouse no Desktop é evento do próprio elemento (clique, `wheel` no contêiner), removido no `unmount`.
3. **Motor de foco só no Console.** `focus-engine.js` (foco espacial, memória por tela, pilha de camadas) é do Console. O Desktop usa foco nativo do DOM (Tab, `:focus-visible`) e setas só dentro de lista e grade. Controle conectado no Desktop navega pela mesma lógica de lista, sem carregar o motor.
4. **Carregamento sob demanda.** Arquivos de um modo moram numa pasta própria (`renderer/fork/theme/` para o Console; o Desktop ganha a sua, por exemplo `renderer/fork/desktop/`) e são injetados pelo `manager.js` só quando o modo é escolhido, como o bloco que carrega `fork/theme/*` hoje. Custo no outro modo: zero, medido pela `orcamento-performance`.
5. **Módulo de tela no mesmo molde.** IIFE com `'use strict'`, cabeçalho `// [FORK]` dizendo de qual fatia é e o que não faz, `mount(host, ctx, shell)`, `unmount()` que solta timer, ouvinte e observador, `handleAction(act)`, API exposta em `root.FORK_<MODO>_<TELA>` e as funções puras no mesmo objeto para os testes em `tests/fork/`. Modelo: `renderer/fork/theme/console-home.js`.
6. **Configuração.** O modo ativo é um valor do config validado como enum (hoje `ui.forkTheme`: `padrao` | `console`; o Desktop entra como valor novo só quando existir de ponta a ponta, sem placeholder). O app **sempre abre no Console** (`main.js` grava `console` ao carregar o config; D1 do `MODO-DESKTOP-PLAN`); `padrao` é o Desktop, escolhido na hora.
7. **Troca sem reinício.** Trocar de modo desmonta a casca atual (`unmount` de tudo), monta a outra e volta à seção equivalente (Biblioteca para Biblioteca, jogo aberto para o perfil do mesmo jogo). Pela tela de Configurações, pelo Guia e, no Desktop, por um atalho visível no topo, como o botão de tela cheia do Playnite. Ao entrar no Console pela troca, a janela vai para tela cheia; ao voltar para o Desktop, retorna ao tamanho anterior.
8. **Jogar.** No Console, só no perfil do jogo (D11). No Desktop, o dono decide no plano do modo (no Playnite o botão Jogar fica no painel de detalhes e duplo clique inicia); até a decisão, siga o Console.
9. **Upstream intocado.** Gancho em arquivo do upstream é de 1 a 3 linhas com `// [FORK]` (`fork-conventions`). A casca de um modo esconde o cabeçalho do upstream por CSS escopado no modo, como `.fkc-host .fk-top`, nunca editando o upstream.
10. **Uma tela, um caminho por modo.** Toda entrada que abre uma ferramenta (Guia, menu rápido, notificação, atalho, botão de outra tela) leva à versão do modo ativo. No Console, `openTool` em `renderer/fork/layouts/manager.js` manda Capturas e Atividade para o Perfil, Loja e Notícias para as seções do Console; a janela antiga só abre no tema Padrão. Ferramenta nova com tela no Console entra nesse desvio, e o roteiro ganha um caso que abre a ferramenta pela entrada do Guia e confere que a tela do Console está na frente (modelo: `con-guia-capturas-abre-tela-console`). Já aconteceu de "Capturas" pelo Guia abrir "Capturas & Organizador" por cima do Console (28/11/2026).

12. **Aba não recebe seta no Console** (regra do dono, 22/12/2026). Botão que troca de aba leva `data-fx-tab`: o `focus-engine.js` pula, e a troca é por LB/RB (seções e Perfil), LT/RT (abas de dentro da tela) ou clique. Aba nova sem atalho de ombro fica inalcançável no controle, então ligue o atalho no `handleAction`. O caso `fluxo-console-abas-sem-seta` percorre todas.

11. **Configuração em paridade, sempre.** Toda configuração que existe no Desktop existe no Console, e vice-versa, nativa e em português, gravando pela mesma API (regra do dono, 06/12/2026). Nenhum dos dois modos depende do painel antigo em inglês (`renderer/settings.js`) para um ajuste que o outro mostra nativo. Criou ou moveu uma configuração num modo: a do outro entra na mesma rodada, e o teste de paridade em `tests/fork/` cobre a chave nova. Configuração que só faz sentido num modo (ex.: tamanho da janela) vai declarada como exceção no próprio teste, com o motivo.

## Passos para uma tela nova num modo

1. Leia o plano do modo e o caso no `docs/MAPA-INTERACOES.md`. Pronto quando: você sabe a decisão que governa a tela e as teclas que ela responde.
2. Ache a função pura que a tela precisa; se não existir, crie no arquivo de regras com teste. Pronto quando: o teste em `tests/fork/` passa.
3. Escreva o módulo no molde da regra 5 e registre no carregador do modo.
4. Rode `nao-regressao` nos dois temas e `orcamento-performance`. Pronto quando: zero falha nova, orçamento ok e o caso novo no mapa.
