# Conquistas no Tema Console · decisões e fatias

Iniciativa: redesenho completo da aba **Conquistas** no Tema Console (`console-achievements.js`) e correção unificada da resolução de capas no backend (`achievements.js` + `achievement-covers.js`).
Decisões fechadas com o dono em 26/11/2026 após 5 iterações de prévia visual em alta fidelidade (1920×1080 e 1366×768).

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Estrutura da tela**: container centralizado e coeso (`max-width: min(100%, calc(1400 * var(--fkc-u)))`) com respiro equilibrado nas laterais; remove a sidebar esquerda e as duplicidades de contadores. | Dono, 26/11 |
| D2 | **Faixa 1 · Resumo unificado**: emblema de troféu metálico + total de conquistas + contador de jogos (`ICONS.game` + número, sem taxa média de conclusão) + 4 cards de raridade (Platina, Ouro, Prata, Bronze) + botões só ícone de `Sincronizar` e `Configurações`. | Dono, 26/11 |
| D3 | **Faixa 2 · Filtros em 1 linha**: pílulas de escopo (`Todos os jogos`, `Em progresso`, `100% concluídos`) com contagem + busca inline + chips cicláveis de `Plataforma` e `Ordenar`, 100% navegáveis por controle e mouse. | Dono, 26/11 |
| D4 | **Faixa 3 · Jogos enfileirados em 4 colunas balanceadas**: `[Capa 82×112]` · `[Título + Logo oficial da plataforma + Data da última conquista]` · `[Bloco central de troféus Ouro/Prata/Bronze com alinhamento tabular]` · `[Ícone de conquista + X / Y + % + barra de progresso compacta ~225u]`. | Dono, 26/11 |
| D5 | **Jogos 100% concluídos (Heroic Frame · Platina)**: inspirado no conceito *Heroic Frame* das *Mythic Achievements* do Xbox — moldura metálica iridescente na capa com medalhão de estrela, linha de luz metálica animada no topo do card, selo `Platina · 100%` e barra com gradiente Platina. Animação usa apenas `opacity` e `transform` e desliga em `perf-low`, `perf-handheld`, `reduce-motion` e `prefers-reduced-motion: reduce`. | Dono, 26/11 |
| D6 | **Ao abrir um jogo (`A` / clique)**: se o jogo existe na Biblioteca, abre `console-game.js` já na aba `achievements`; se for histórico/desinstalado, abre visão de detalhe de conquistas no mesmo padrão nativo Console (sem `.oa-game-modal` legado). | Dono, 26/11 |
| D7 | **Escopo**: módulo dedicado `renderer/fork/theme/console-achievements.js` + CSS `--fkc-*` em `renderer/fork/theme/console-b.css` (Tema Padrão `achievements-ui.js` preservado). Correção de capas no backend beneficia ambos os temas. | Dono, 26/11 |
| D8 | **Resolução unificada de capas**: `libraryMatch` com fallback por título normalizado (`normKey`), cascata completa de arte (`front → hero → manual → info.bg → shots → icon`), leitura assíncrona do cache local do Steam (`appcache/librarycache`) e download persistente leve para `steam-art/<appid>_cover.jpg` quando não estiver no disco. | Diagnóstico técnico, 26/11 |

## Fatias

### Fatia 1 · Correção da resolução de capas no backend
- `main/fork/achievements.js`:
  - `libraryMatch` com fallback por título normalizado (`normKey`) além de `appid` / `providerGameId` / `libraryId`.
  - Passar `getSteamPath` para `createCoverResolver`.
  - Expor `counts` por escopo (`all`, `progress`, `completed`) no retorno de `list()` para alimentar as pílulas sem consultas extras.
- `main/fork/achievement-covers.js`:
  - Aceitar cascata completa de arte do `libraryGame` (`front`, `hero`, `manual[0]`, `info.bg`, `info.shots[0]`, `icon`).
  - Procurar no cache local do Steam (`<steamPath>/appcache/librarycache/<appid>_library_600x900*.jpg` e subpastas) de forma 100% assíncrona (`fs/promises`, sem I/O síncrono).
  - Manter fallback para `pc-covers/`, `steam-art/<appid>_cover.jpg` e `getCoverOptions`.
- `tests/fork/achievements.test.js`:
  - Novos testes cobrindo: match por título normalizado, cascata `hero`/`bg`/`icon`, leitura assíncrona de `appcache/librarycache` (formato antigo e subpasta nova), e contagens por escopo.

### Fatia 2 · Tela dedicada `console-achievements.js` + CSS + integração
- `renderer/fork/theme/console-achievements.js`:
  - Módulo dedicado do Tema Console seguindo `guia.md` e `focus-engine.js` (`data-fx`, `data-fx-group`, `.fx-focus`, `scrollTop = 0`).
  - Faixa de resumo unificada, barra de filtros em 1 linha, lista enfileirada de 4 colunas, *Heroic Frame* animado para jogos 100%, banner de progresso de sincronização, paginação limpa e detalhe nativo para jogos fora da biblioteca (além de abrir `console-game.js` na aba `achievements` quando o jogo está na biblioteca).
  - Botão de configurações abre as configurações de conquistas sem quebrar o foco.
- `renderer/fork/theme/console-b.css`:
  - Estilos `.fka-*` usando estritamente tokens `--fkc-*`, pesos `400/500/600`, `tabular-nums`, animação Platina só com `opacity`/`transform` e desligada em modos reduzidos.
- `renderer/fork/theme/console-game.js`:
  - Parâmetro opcional `initialTab` em `open(...)`.
- `renderer/fork/theme/console.js` e `renderer/fork/layouts/manager.js`:
  - Carregar `console-achievements.js` e montar na aba `profile / achievements`.
- Verificação: testes unitários (`achievements.test.js`, `theme-console.test.js`, `wiring.test.js`, `node --check` em todo o fork).

## Ambiente de teste
- `dev-tema.bat` na raiz do repositório (dados separados em `dev-data\`).
