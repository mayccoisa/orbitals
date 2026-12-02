# Aba de Música estilo YouTube Music (Biblioteca, Playlists e Recomendados) · decisões e fatias

Iniciativa: transformar a aba de Música (YouTube Music via Pear Desktop) numa experiência próxima da biblioteca do YouTube Music — com sub-abas **Início**, **Biblioteca**, **Fila** e **Buscar**, chips de humor, carrosséis de capas quadradas, **Ouvir de novo**, **Minhas Playlists**, **Recomendados**, barra de player fixa embaixo e teclado virtual na busca para controle na TV.
Branch: `feat/musica-biblioteca` (em `.claude/worktrees/musica-biblioteca`), criada a partir da `main` (`v1.18.0`, `f5b1421`).
Decisões fechadas com o dono em 02/12/2026, por grilling.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Layout estilo YouTube Music:** barra de sub-abas no topo (**Início** · **Biblioteca** · **Fila** · **Buscar**), chips de humor (*Para jogar*, *Foco*, *Energia*, *Trilhas*, *Relax*), carrosséis horizontais de capas quadradas (com botão Play visível no foco/hover) e **barra de player fixa na base** (capa, título/artista, progresso, Anterior, Play/Pause, Próxima, Curtir e Aleatório), mantendo `padrao-visual` (tokens `--fkc-*`, peso máx. 600, `FORK_FOCUS`). | Dono (02/12) |
| D2 | **Biblioteca e histórico nativos (`main/fork/music-library.js`):** persistir em `music-library.json` (escrita atômica assíncrona via `fsx.writeJsonAtomic`, zero I/O síncrono) o histórico **Ouvir de novo** (alimentado automaticamente pelo que toca no Pear Desktop), **Músicas curtidas** e **Minhas Playlists** (salvas da busca do Pear ou importadas por link do YouTube Music `music.youtube.com/playlist?list=...` / `youtube.com/playlist?list=...` com validação estrita de URL/ID). | Dono (02/12) |
| D3 | **Busca rica e Recomendados no Pear (`main/fork/ytmusic-local.js`):** evoluir `normalizePearSearch()` para extrair **músicas** e **playlists/álbuns**, suportar reprodução de playlist/faixa no Pear (`playPlaylist` / `playVideo`) e montar **Recomendados** com cache de sessão usando o humor escolhido ou os artistas mais ouvidos no histórico local. | Dono (02/12) |
| D4 | **Busca com teclado virtual (OSK):** na sub-aba **Buscar**, oferecer teclado virtual navegável por controle (`A` digita, `X` apaga, `Y` espaço) ao lado do campo físico, exibindo resultados separados em **Músicas** e **Playlists** (com ações de tocar e salvar na Biblioteca). | Dono (02/12) |

## Ordem das fatias

| Fatia | Escopo | Par de teste |
| --- | --- | --- |
| 1 | Back-end: `main/fork/music-library.js` (histórico, curtidas, playlists salvas/importadas por link), evolução de `main/fork/ytmusic-local.js` (busca rica de músicas + playlists, recomendados por humor/artista com cache, reprodução de playlist) e canais IPC em `main/fork/index.js` + `preload.js` (D2, D3) | A |
| 2 | Front-end: reformulação da aba YouTube Music em `renderer/fork/music/music-ui.js` e `renderer/fork/music/music.css` com sub-abas **Início / Biblioteca / Fila / Buscar**, chips de humor, carrosséis de capas quadradas, barra de player fixa embaixo e teclado virtual na busca (D1, D4) | A |

## Ambiente de teste

Atalho isolado `dev-musica.bat` na raiz do worktree (dados em `dev-data-musica\`, sem tocar o `data\` real) com biblioteca musical de demonstração (`music-library.json` semeado com recentes, curtidas e playlists) para validar navegação por controle e mouse mesmo offline ou conectado ao Pear Desktop.

## Estado

02/12/2026: **Fatias 1 e 2 implementadas e verificadas** em `.claude/worktrees/musica-biblioteca` (branch `feat/musica-biblioteca`, ainda **sem commit** aguardando teste e aval do dono).

- **Testes rodados:**
  - Sintaxe (`--check` nos 6 arquivos JS alterados/novos): **6/6 ok**.
  - Testes unitários (`music-library.test.js`, `music-hub.test.js`, `wiring.test.js`): **9/9 passaram** (0 falhas, 1,54 s).
  - Orçamento estático (`medir.mjs --so estatico`): `abertura_kb = 4062,6 KB` (teto `4158,9 KB`, ok), `main_requires_topo = 67` (ok), 0 pioras novas.
  - **Não rodado:** `checar.mjs --tela --tema todos` e `medir.mjs --so boot/interacao` (dependem de execução fora do sandbox) e teste com Pear Desktop conectado ao vivo.
- **Próximo passo:** dono testar no ambiente isolado (`dev-musica.bat`) com o Pear Desktop aberto para validar as sub-abas Início, Biblioteca, Fila, Buscar (OSK) e a barra de player fixa embaixo; se aprovado, fazer commit na `feat/musica-biblioteca`.
