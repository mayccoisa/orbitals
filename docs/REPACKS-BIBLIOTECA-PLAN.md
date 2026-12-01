# Aba privada Repacks na Biblioteca · decisões e fatias

Iniciativa: mover o Repack Hub para uma aba privada (`Repacks`) na Biblioteca, visível apenas para a conta principal (`p1`) e controlável por interruptor rápido.
Decisões fechadas com o dono em 01/12/2026, por grilling.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | Visível exclusivamente na conta principal (`p1`) **e** controlada por interruptor rápido (Configurações + Guia, ambos só visíveis em `p1`). Todos os canais `fork:repack:*` também bloqueiam chamadas fora de `p1` no backend. | Dono, 01/12 |
| D2 | Aba **Repacks** na Biblioteca do tema Console (`Plataformas · Coleções · Favoritos · Todos os jogos · Repacks`), navegável por `LT/RT`. | Dono, 01/12 |
| D3 | Tema Padrão remove o modo Repack Hub de dentro da Loja ([store-ui.js](file:///renderer/fork/store/store-ui.js)) e aplica o mesmo acesso privado na Biblioteca ([platform-hub.js](file:///renderer/fork/layouts/platform-hub.js)). | Dono, 01/12 |
| D4 | Experiência completa no tema Console: filtros (Todos, FitGirl, SkidRow, Só Torrent), busca com teclado na tela, ordenação, `Carregar mais`, modal de detalhes com screenshots, download via qBittorrent/Magnet e configuração do qBittorrent direto na aba. | Dono, 01/12 |
| D5 | Selo discreto `Na biblioteca` nos cards cujo título já exista na biblioteca do usuário (comparando por título normalizado), sem bloquear abrir ou baixar. | Dono, 01/12 |
| D6 | Migrar leitura/escrita de cache e gravação de configuração em `main/fork/repack-hub.js` para I/O assíncrono (`fsx`) para não travar a janela da TV. | Dono, 01/12 |

## Fatias

| Fatia | Escopo | Status |
| --- | --- | --- |
| 1 | Privacidade (`p1` + `showTab`), I/O assíncrono em `repack-hub.js`, interruptores (Configurações e Guia) e acesso privado na Biblioteca do tema Padrão | Em execução |
| 2 | Aba `Repacks` no tema Console (`console-repack.js/.css`) ligada a `console-library.js` com grade virtualizada (`console-vgrid.js`), busca, modal de detalhes e config do qBittorrent | Em execução |

## Ambiente e verificação

- Branch/worktree isolado: `feat/repacks-biblioteca` em `.claude/worktrees/repacks-biblioteca` (base `release/1.16`).
- Testes em `tests/fork/repacks-biblioteca.test.js`, `tests/fork/wiring.test.js`, `tests/fork/theme-console.test.js` e `tests/fork/theme-console-library.test.js`.
