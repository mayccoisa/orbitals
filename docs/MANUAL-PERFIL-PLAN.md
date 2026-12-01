# Manual no perfil do jogo · decisões e fatias

Iniciativa: exibir e gerenciar o manual de jogos diretamente dentro do perfil do jogo (tema Console e integração no tema Padrão).
Decisões fechadas com o dono em 01/12/2026, por grilling.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | A aba **Manual** fica sempre visível no perfil do jogo (tema Console), na última posição (`Visão geral · Conquistas · Atividade · Capturas · Saves · Manual`). Quando não há manual, mostra estado vazio com ações para buscar online ou importar local. | Dono, 01/12 |
| D2 | Ao entrar na aba Manual: capa em destaque, botão **Ler manual** (ou **Continuar na pág. X** quando já começou a ler) e grade de miniaturas das páginas para pular direto para qualquer página. | Dono, 01/12 |
| D3 | Leitor em tela cheia nativo do Console (`focus-engine`, camada própria): virar página (`D-pad`/`LB`/`RB`), alternar página simples/dupla (`X`), zoom com pan pelo analógico/D-pad (`Y`), fechar devolvendo foco (`B`) e memória da última página lida por jogo. | Dono, 01/12 |
| D4 | Além de ler os manuais existentes em `game.art.manual`, permite buscar/baixar candidatos online pelo motor existente (`manualStudio`) e importar **PDF ou pasta de imagens local** direto do perfil. | Dono, 01/12 |
| D5 | Cobre **qualquer jogo** (Emuladores + PC Steam/Epic/GOG/Locais/Recomp). Manuais importados localmente ficam salvos no fork por `gameId` (`<userData>/manuals/<gameFolderKey>/`), sem depender de pasta de ROMs. | Dono, 01/12 |
| D6 | Tema Padrão mantém o visual atual do widget "Manual & Encartes", passando a enxergar também os manuais importados no fork e a lembrar a última página lida. | Dono, 01/12 |

## Fatias

| Fatia | Escopo | Status |
| --- | --- | --- |
| 1 | Leitor em tela cheia (`console-manual.js/.css`), aba `Manual` no perfil do jogo (`console-game.js`), capa + continuar + miniaturas e memória da última página (também integrada no Padrão) | Em execução |
| 2 | Backend `main/fork/game-manuals.js` (I/O assíncrono, `isInside`, importação de PDF/pasta de imagens para qualquer jogo), busca online via `manualStudio` e remoção de manual local | Em execução |

## Ambiente e verificação

- Branch/worktree isolado: `feat/manual-perfil` em `.claude/worktrees/manual-perfil` (base `release/1.16`).
- Testes automatizados em `tests/fork/game-manuals.test.js` (armazenamento, validação de caminho, importação PDF/imagens, progresso, paginação/zoom pura), além de `tests/fork/wiring.test.js` e `tests/fork/theme-console.test.js`.
