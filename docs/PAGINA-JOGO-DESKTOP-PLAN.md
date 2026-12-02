# Página do jogo no Modo Desktop · decisões e fatias

Iniciativa: no Modo Desktop, clicar num jogo deixa de abrir a modal de detalhes (`FORK_GAME_DETAILS`, em
`renderer/fork/details/game-details-ui.js`) e passa a abrir uma **página do jogo** no padrão de layout da página de
jogo do RecompLauncher: hero com a arte, capa em retrato sobreposta, título grande, etiquetas em pílula, bloco de ação à
direita, abas em pílula, faixa de números e cartões. O que se copia é o **padrão de layout**, não as informações: cada
bloco mostra dados que o Orbitals já tem.

Branch: `feat/pagina-jogo-desktop` (worktree `.claude/worktrees/pagina-jogo-desktop`). Decisões com o dono em 02/12/2026,
por grilling em três rodadas.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Página dentro do Desktop, com o menu lateral visível.** A página ocupa a área principal (`#rcMain` do `recomp-hub`), como no print. Clicar em outra seção do menu sai da página. | Dono |
| D2 | **Só o Modo Desktop muda.** O perfil do jogo do tema Console (`console-game.js`) fica como está. | Dono |
| D3 | **Voltar:** botão "Voltar" no topo à esquerda; **Esc**, o botão Voltar do mouse e **B** no controle fazem o mesmo. A lista de origem volta na mesma aba e na mesma rolagem. | Dono |
| D4 | **Jogar** fica no bloco à direita do hero (no lugar da barra de progresso do print): botão Jogar grande, a última vez jogado em cima e dois botões quadrados ao lado, Favorito e "…". | Dono |
| D5 | **Seis abas em pílula:** Visão geral, Conquistas, Capturas, Dados salvos, Mods e Manual & encartes. A atividade (horas e sessões) mora na Visão geral. | Dono |
| D6 | **Visão geral** tem: faixa de 4 números (tempo total, última vez, conquistas x de y, tamanho no disco); cartão "Seu tempo de jogo" com barras dos últimos 14 dias e a lista total, esta semana, este mês, sessões e mais longa; coluna à direita com "Sua cópia" (checks: capa, save no Cofre, manual, emulador) e "Ficha técnica". Sinopse e fileira de capturas ficam fora. | Dono |
| D7 | **Menu "…"** tem as ações da modal de hoje: Renomear, Trocar capa, Abrir pasta (jogo local), Abrir emulador, Art Studio e Status. Nenhuma ação nova, nenhum IPC novo nesta iniciativa. | Dono |
| D8 | **Etiquetas** abaixo do título mostram o estado do jogo: status (Jogando, Zerado, Pausado), Favorito, Save no Cofre, Manual, Mods ativos. Só aparece a que for verdade. | Dono |
| D9 | **Número sem dado:** o cartão fica, com valor em cinza e texto curto ("Nunca jogado", "Sem conquistas", "Sem tamanho"). A faixa nunca muda de tamanho. | Dono |
| D10 | **Abas ainda não feitas** aparecem desativadas, com "Em breve" no título. Nada do visual antigo aparece na página nova. | Dono |
| D11 | **A modal antiga sai só na F4.** Até lá ela atende a tela de Jogos Locais e o "…" da página (F1). Na F4 todo caminho do Desktop leva à página e a modal é apagada. | Dono |

## Arquitetura (regras da `modos-de-interface`)

- Arquivos novos em `renderer/fork/desktop/`: `desktop-game-rules.js` (funções puras, sem DOM, testadas em
  `tests/fork/desktop-game.test.js`), `desktop-game.js` (módulo de tela `FORK_DESKTOP_GAME` no molde `mount/unmount/
  handleAction`) e `desktop-game.css` (prefixo `.fkd-`, escala `--fkd-*` própria).
- Carregados sob demanda pelo `manager.js` (`loadDesktopGame()`), na primeira vez que um jogo é aberto no Desktop. Custo
  zero no Console e na abertura do app.
- `ctx.openDetails` (manager) pergunta antes ao layout ativo: no tema Padrão com o `recomp-hub` ativo, o
  `recomp-hub.openGame(game, shelf)` vira a aba interna `game` e monta a página em `#rcMain`. Nos outros casos (Prateleira
  3D, Console, Jogos Locais) nada muda.
- Dados pelas pontes que já existem: `fork.activityByGame` (total, sessões, mais longa, últimas 50 sessões),
  `fork.achievementsGame`, `fork.saveVaultList`, `fork.manualsGet`, `fork.modsState`, `ctx.getGameStats`,
  `game.info`, `game.art`, `game.sizeBytes`. Nenhum canal IPC novo.
- Input: o `recomp-hub.handleAction` repassa para a página enquanto ela está aberta. Esc e B chegam como `back`.
  O botão Voltar do mouse é ouvinte do próprio elemento da página, removido no `unmount`.

## Fatias

| Fatia | Entrega | Par de teste |
| --- | --- | --- |
| 1 | Casca da página (hero, capa, título, etiquetas, bloco Jogar com Favorito e "…"), abas com as não feitas desativadas, Visão geral completa (D6), Voltar por botão, Esc, mouse e B (D3). "…" abre a modal antiga (D11). | A |
| 2 | Abas Conquistas e Capturas no visual novo | A |
| 3 | Abas Dados salvos, Mods e Manual & encartes | B |
| 4 | Menu "…" próprio com as ações de D7, Jogos Locais abrindo a página, modal antiga apagada | B |

## Ambiente de teste

O mesmo do tema Console (`dev-tema.bat`, dados em `dev-data\`, biblioteca fictícia do `scripts/dev-seed.js`), trocando
para o Modo Desktop pelo menu do Guia. Para o agente: `node scripts/checar.mjs --tela` (roteiro do tema Padrão, onde o
`recomp-hub` é o Desktop) e prints por CDP. Conferir com a janela em 1280x720 e maximizada em 1920x1080.

## Estado

- **Fatia 1:** implementada, sem commit (02/12/2026). Arquivos: `renderer/fork/desktop/` (3 novos),
  `manager.js` (`loadDesktopGame` e o desvio em `ctx.openDetails`), `recomp-hub.js` (aba `game`, `openGame`,
  `closeGame`, repasse de ações), `tests/fork/desktop-game.test.js`, casos `pad-lateral-jogo-abre-pagina` e
  `pad-lateral-jogo-esc-volta` no roteiro.
- **Decisões provisórias para o dono confirmar:**
  - "Esta semana" começa no domingo e "Este mês" no dia 1 (calendário). No começo do mês o mês pode somar menos que a
    semana. Alternativa: "Últimos 7 dias" e "Últimos 30 dias".
  - As somas usam as 50 sessões mais recentes que o `activityByGame` devolve. Quem joga mais de 50 sessões no mês verá o
    mês incompleto.
  - Jogo sem arte de fundo usa a capa desfocada no hero (sem desfoque nos modos de desempenho).
  - Voltar a uma lista refaz a lista e devolve a rolagem; fechar a modal antiga aberta pelo "…" redesenha a página do
    topo.
  - `findVaultEntry` está copiado em `console-game.js`, `game-details-ui.js` e nas regras do Desktop. A cópia da modal sai
    na F4; juntar com a do Console fica para depois.

- **Fatia 1:** commitada em `f0f1796`.
- **Fatia 2:** abas Conquistas e Capturas.
  - Conquistas: resumo (%, barra, contagem por categoria com os `tiers` do main), filtro (Todas, Desbloqueadas,
    Bloqueadas) e ordem (Recentes, Raridade, Nome) pedidos ao main (`achievementsGame(id, { status, sort, page })`,
    páginas de 40) e "Mostrar mais" que só acrescenta a página nova.
  - Capturas: `capturesGallery({ gameTitle })` em páginas de 36, agrupadas por dia, "Mostrar mais" sem repetir item, e
    visualizador como camada do `FORK_MODAL` (setas, LB/RB, A, B fecha só ele).
  - Redesenho do menu lateral (notícias chegando) não tira a pessoa da aba, do filtro nem da rolagem.
  - `renderer/fork/util/achievement-rules.js` é o lar de `tierOf` e do resumo, alinhado ao `classifyRarity` do main.
- **Pendências registradas:**
  - Migrar as cópias de `tierOf` de `console-game.js`, `console-achievements.js` e `achievements/achievements-ui.js` para
    `achievement-rules.js`, uma por vez e com teste. Elas ainda tratam `categoryType: 'Platinum'` como platina; o main
    e a página do Desktop não.
  - O roteiro não cobre o "Mostrar mais" (a semente tem 20 conquistas e até 4 capturas por jogo, e a ponte do preload
    é congelada, sem como trocar a resposta no caso).
  - A busca online de manual do Console não entra no Desktop nesta iniciativa.

- **Fatia 2:** commitada em `90c48a5`.
- **Fatia 3:** abas Dados salvos, Mods e Manual & encartes, em `renderer/fork/desktop/desktop-game-tabs.js`.
  - Dados salvos: pasta do save, "Fazer cópia agora", "Abrir pasta", cópia automática, lista de cópias com Restaurar e
    Excluir em dois toques (o main guarda cópia antes de restaurar e manda a excluída para a Lixeira). Jogo sem save
    vinculado ganha "Escolher pasta do save".
  - Mods: pasta do jogo, adicionar arquivo ou pasta, ligar e desligar, subir e descer prioridade, remover em dois toques;
    conflito pelo `conflictSummary` do Console; só a conta principal muda mods.
  - Manual & encartes: capa, contracapa, lombada e mídia (abrem na camada de páginas), "Trocar capa", manual de imagens
    (páginas de 60) ou PDF importado (desenhado página a página com o PDF.js do Console), "Continuar na pág. N" com o
    progresso salvo, importar PDF ou pasta, remover importado em dois toques.
  - O visualizador de capturas virou a camada de páginas genérica (`openPager`) que o leitor do manual usa.
  - `console-manual.js` passou a exportar `openPdfDocument` (uma linha; o Console não muda).
- **Decisão provisória da fatia 3:** a busca online de manual (acervo) fica só no Console.

- **Fatia 3:** commitada em `b9e6dd3`.
- **Fatia 4:** menu "…" próprio e a modal antiga apagada (D11).
  - `renderer/fork/desktop/desktop-game-menu.js`: status (Não iniciado, Jogando, Zerado, Pausado), renomear (janela
    própria), trocar capa, abrir pasta (jogo local), abrir o emulador e Art Studio, só as que valem para o jogo. Menu e
    janela são camadas do `FORK_MODAL`.
  - "Sessões recentes" no cartão "Seu tempo de jogo": cada uma reabre o resumo da sessão (`openSessionSummary` com
    `fromGamePage: true`), que a modal antiga fazia.
  - Todo jogo aberto fora do Console vira a página: Jogos Locais pelo `ctx.openDetails`, a Prateleira 3D volta ao menu
    lateral sem gravar o layout, notificações pelo `openGameById`. Se a página não carregar, o Details do upstream.
  - Apagados: `renderer/fork/details/game-details-ui.js`, a linha dele no `index.html` e ~980 linhas `.fgd-*` do
    `fork.css` (ficam `.fgd-ico`, `.fgd-icon-btn` e `.fgd-empty`, que a tela de boot do Console usa).
  - Corrigido de passagem: `FORK_HUB.openGameById` chamava `getShelves()`, que não existe no `manager.js`; abrir jogo
    por notificação dava erro desde a 1.6.0.
- **Atenção para quem juntar as frentes:** o checkout principal (`feat/resumo-sessao`) tem mudanças não commitadas em
  `game-details-ui.js`, que esta fatia apaga. Elas repetem o que já está na `main` (aba de mods e progresso do manual),
  mas o merge vai acusar conflito de arquivo apagado.

**Próximo passo:** o dono testa as quatro fatias no ambiente de teste (dev-tema.bat, Modo Desktop pelo Guia).
