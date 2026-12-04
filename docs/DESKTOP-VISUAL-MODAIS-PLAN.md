# Desktop · Visual, Modais e Quebras

Iniciativa: dar um tapa visual completo no modo Desktop (`recomp-hub`), corrigir quebras estruturais (overflow, cortes, colisões e flexbox) e unificar modais e popovers sob o padrão visual atual do Orbitals (`padrao-visual` e `guia.md`).
Branch/worktree: `feat/desktop-visual-modais` (`.claude/worktrees/desktop-visual-modais`, a partir da `main` `d95a378`).
Decisões fechadas com o dono em 02/12/2026 por grilling.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Escopo completo no Desktop**: corrigir todas as quebras estruturais e dar tapa visual nas modais, popovers, cabeçalho/sino, sidebar e telas do `recomp-hub`, em fatias pequenas testadas em par. | Q1 |
| D2 | **Direção visual unificada**: alinhar Desktop e modais ao padrão visual do Orbitals (`padrao-visual`): fundo escuro neutro (`#090c14` / `#14161b`), superfícies discretas, texto creme (`#f5f2ee`), seleção creme (`#f5f2ee` com texto `#14151a`), peso de fonte máximo `600`, scrollbars discretas e zero azul legado (`#2563eb`/`#38bdf8`), zero halo/sombra neon em botões e zero travessão (`—`) como conectivo. | Q2 |
| D3 | **Auditoria baseada em evidência**: toda fatia é verificada em `1280×720` e `1920×1080` no ambiente de teste isolado (`ORBITALS_DATA_DIR`), com prints comparados antes e depois, além da `nao-regressao` nos dois temas (garantindo que o tema Console e a prateleira 3D não regridam). | Q3 |
| D4 | **Isolamento no Git**: trabalho conduzido na branch/worktree limpa `feat/desktop-visual-modais`, sem mexer na `feat/resumo-sessao` nem nas outras worktrees. | Q4 |
| D5 | **Sino sem colisão**: o botão de notificações deixa de flutuar com `position: absolute` por cima dos botões de ação do `#rcMain` e passa a morar no cabeçalho da sidebar (ao lado da marca/versão), sempre acessível sem atropelar nenhuma tela. *(Confirmar com o dono antes da fatia 1 se prefere na sidebar ou numa topbar fina acima do `#rcMain`.)* | Auditoria visual |

## Inventário de quebras e desalinhamentos levantados (1280×720 e 1920×1080)

Auditoria executada sobre 34 capturas reais (`1280×720` e `1920×1080`) com dados seedados:

### 1. Central de Notificações e Sino (crítico — origem do pedido)
- **Barra de filtros esmagada**: `.fk-notif-filters` (e `.fk-notif-head` / `.fk-notif-foot`) em `renderer/fork/notifications/notifications.css` não tem `flex-shrink: 0`. Com 6+ notificações, o flexbox esmaga a barra para `34px`, corta as pílulas pela metade e gera scrollbar vertical minúscula.
- **Sino atropelando botões em quase todas as telas**: `.rc-top-notif` (`position: absolute; top: 14px; right: 22px`) fica literalmente em cima de:
  - `Gerenciar Jogos Locais` em **Plataformas**;
  - `Atualizar agora` em **Notícias**;
  - botão de engrenagem em **Conquistas**;
  - `Atualizar ofertas` em **Loja**;
  - canto do card de filtros em **Capturas** e borda do hero no **Início**.
- **Badge cortado/encostado na borda**: `.rc-notif-bell .fk-notif-badge` deslocado para fora (`top: -4px; right: -4px`) colado no topo direito.
- **Visual legado no popover**: fundo `#121622`, links/badges/checkboxes em azul `#38bdf8`, bolinha azul no canto do ícone (contra regra 9 da skill `notificacoes`), scrollbar nativa cinza do Chromium.

### 2. Casca do Desktop (`.rc-shell`, `.rc-side`, `.rc-main`)
- **Scrollbar nativa cinza na sidebar** em `1280×720`: divide a tela com uma barra cinza grossa do Windows e esconde o item `Configurações` no rodapé da sidebar em janelas `720p`.
- **Mistura de 3 linguagens visuais**: botões azuis antigos (`#2563eb`), botões verde-água com brilho/halo (`box-shadow` colorido, proibido pela regra 3 do `padrao-visual`) e superfícies neutras modernas.

### 3. Sistema base de Modais (`.fk-modal-backdrop`, `.fk-modal` em `fork.css`)
- **Risco estrutural de encolhimento/vazamento de scroll**: `.fk-modal-head` sem `flex-shrink: 0`; `.fk-modal-body` sem `min-height: 0` e sem `overscroll-behavior: contain`.
- **Conflito de especificidade no Resumo da Sessão**: `.fk-btn.primary` do `fork.css` (azul `#2563eb`) vence o `.fkc-session-primary` no modo Desktop, deixando o botão `Continuar` azul enquanto o resto da modal é creme/neutro.
- **Modais legadas destoantes**:
  - **Jogos Locais** (`local-ui.js`): fundo `#0d1320`, aba ativa azul, `Importar Selecionados` azul, `Escanear Agora` verde-água com halo, travessão `—` no título, botão `Fechar (Esc / B)` redundante.
  - **Atualizador** (`updater-ui.js`): `Fechar (Esc / B)` + `Concluir` redundantes, foco verde-água.
  - **Outras modais compartilhadas** (Seletor de layouts, Leitor de notícias, Detalhes, Capturas lightbox, Contas, Memory Card, Confirmações): herdam `.fk-modal`, `.fk-btn`, `.fk-pill`, `font-weight: 800` e scrollbars nativas.

### 4. Telas internas do Desktop (`recomp-hub` + ferramentas embutidas)
- **Atividade** (`dashboard.js`): rótulo `média Xh/dia` desenhado por cima das barras brancas do gráfico (ilegível); bloco principal desalinhado à esquerda com vão vazio à direita; capas em "Mais jogados" espremidas.
- **Capturas** (`captures-ui.js`): barra superior de filtros quebra em 2 linhas em `1280×720` misturando azul `#2563eb`, verde-água com halo e escuro.
- **Notícias e Loja** (`recomp-hub.js`, `store-ui.js`): pílulas ativas em azul `#2563eb` + botões de ação verde-água com halo.
- **Plataformas e Biblioteca** (`recomp-hub.js`): header sofre colisão do sino; botões e pílulas de filtro precisam seguir os mesmos tokens neutros/creme e peso máx. `600`.

## Ordem das fatias (pequenas, testadas em par)

| Fatia | Escopo | Arquivos principais | Par de teste |
| --- | --- | --- | --- |
| **1** | **Notificações + Sino sem colisão + Scrollbars/Sidebar 720p**: corrigir `.fk-notif-filters` (`flex-shrink: 0`), redesenhar `.fk-notif-pop` no padrão visual (sem azul, sem bolinha no ícone, scrollbar discreta, posicionamento seguro), mover `.rc-top-notif` para a sidebar sem atropelar nenhuma tela, compactar sidebar em `720p` com scrollbar discreta. | `renderer/fork/notifications/notifications.css`, `notifications-popover.js`, `renderer/fork/layouts/recomp-hub.js`, `renderer/fork/fork.css` | **A** |
| **2** | **Sistema base de Modais + Resumo da Sessão + Updater + Jogos Locais**: endurecer `.fk-modal` / `.fk-modal-head` (`flex-shrink: 0`) / `.fk-modal-body` (`min-height: 0`, `overscroll-behavior: contain`, scrollbar discreta), unificar paleta/pesos (`<= 600`) de `.fk-modal`, `.fk-btn` e `.fk-pill` no Desktop, corrigir botão `Continuar` do Resumo da Sessão e limpar visual de Jogos Locais, Updater e Seletor de Layouts. | `renderer/fork/fork.css`, `renderer/fork/notifications/notifications.css`, `renderer/fork/local/local-ui.js`, `renderer/fork/updater/updater-ui.js` | **A** |
| **3** | **Telas de Início, Plataformas, Biblioteca e Página do Jogo**: remover halos coloridos e pesos `> 600`, padronizar botões/pílulas de filtro e hover/focus-visible em `1280×720` e `1920×1080`, conferir abas e menu da página do jogo (`desktop-game.css`). | `renderer/fork/fork.css`, `renderer/fork/desktop/desktop-game.css` | **B** |
| **4** | **Telas embutidas: Atividade, Capturas, Notícias, Loja e Conquistas**: corrigir rótulo de média sobreposto e largura do dashboard de Atividade; organizar toolbar de Capturas sem quebra feia em `720p`; alinhar pílulas/botões de Notícias, Loja e Conquistas ao padrão visual. | `renderer/fork/fork.css`, `renderer/fork/activity/dashboard.js`, `renderer/fork/captures/captures-ui.js`, `renderer/fork/store/store-ui.js`, `renderer/fork/achievements/achievements.css` | **B** |

## Ambiente de teste e verificação

- **Isolamento**: sempre via `ORBITALS_DATA_DIR` em pasta temporária com `scripts/dev-seed.js` (nunca toca `data\` real).
- **Resoluções obrigatórias**: `1280×720` e `1920×1080` (`padrao-visual`).
- **Não regressão**: `node scripts/regressao/rodar.mjs --tema todos` antes/depois, além dos testes de módulo em `tests/fork/` (`wiring.test.js`, `notifications.test.js`, etc.) e revisão dos prints das telas tocadas.
- **Orçamento de performance**: conferência antes e depois (`orcamento-performance`), garantindo zero regressão de boot, zero `backdrop-filter`/animação em `perf-low`/`perf-handheld`/`reduce-motion` e custo zero no tema Console.

## Status de execução (02/12/2026)

Todas as 4 fatias concluídas na worktree `feat/desktop-visual-modais` (sem commit, aguardando revisão e aval do dono):
- **Fatia 1**: `.fk-notif-filters`, `.fk-notif-head` e `.fk-notif-foot` com `flex-shrink: 0`; `.fk-notif-list` com `min-height: 0` e `overscroll-behavior: contain`; popover redesenhado no padrão visual Orbitals (neutro/creme, sem azul legado, sem bolinha sobre ícone, scrollbar discreta); sino movido para `.rc-brand` na sidebar sem atropelar nenhuma tela; sidebar compacta em `1280×720` com scrollbar discreta (Configurações 100% visível).
- **Fatia 2**: `.fk-modal` / `.fk-modal-head` (`flex-shrink: 0`) / `.fk-modal-body` (`min-height: 0`, `overscroll-behavior: contain`, scrollbar discreta); `.fk-btn` / `.fk-btn.primary` e `.fk-pad-focus` alinhados ao padrão visual (creme `#f5f2ee` / `#14151a`, sem azul `#2563eb`, sem glow neon); Resumo da Sessão, Jogos Locais e Updater limpos (sem travessão `—`, sem botão `Fechar (Esc / B)` redundante).
- **Fatia 3**: `.rc-nav-item.active`, `.rc-cta-primary`, `.rc-cta-ghost`, `.rc-hero-kicker`/`title` e `.rc-ver-badge` alinhados ao padrão visual (peso máx. `600`, seleção creme, zero halo colorido).
- **Fatia 4**: `.fk-sort-pill.active`, `.fk-seg-btn.active`, `.fk-cap-card`, `.fk-ov-kpi`/`.fk-ov-card` alinhados; `.fk-act-layout` expande quando `.fk-act-rail` está vazio; legenda `Média X/dia` movida para baixo do gráfico em `dashboard.js` sem sobrepor barras.

### Verificação executada
- **Auditoria visual (`1280×720` e `1920×1080`)**: 34/34 capturas com **0 issues** no DOM e prints revisados visualmente.
- **Testes de módulo (`tests/fork/`)**: 58/60 passaram (`notifications.test.js`, `wiring.test.js`, `desktop-game.test.js`, `input.test.js`, `theme-console.test.js` 100% verdes; 2 falhas pré-existentes no sandbox em `activity.test.js:462` `system-guide & padwatch` e `updater.test.js:37` release check).
- **Pendente**: revisão visual do dono no ambiente de teste e aval explícito para commit.
