# BIBLIOTECA-DESKTOP-FILTROS-PLAN.md

Repaginação da tela de Biblioteca Desktop (`desktop-library.js` + `desktop-library.css`) inspirada na barra única e gaveta lateral "Filtrar e ordenar" da nova interface da Epic Games Launcher, mantendo 100% os tokens e o padrão visual do Orbitals Desktop (`--rcd-*`, peso máx. 600, zero emojis, zero impacto no Tema Console).

- **Branch:** `feat/biblioteca-desktop-filtros` (a partir de `nightling` `bc62943`)
- **Worktree:** `.claude/worktrees/biblioteca-desktop-filtros`
- **Ambiente de teste:** dados isolados da suíte Playwright (`scripts/regressao/`) e `dev-data` separado do `data/` real.

---

## Decisões fechadas com o dono

1. **D1 · Barra única no topo (estilo Epic):** remove o cabeçalho gigante `Biblioteca` + subtítulo acima das abas na vista principal. Na mesma linha horizontal:
   - Esquerda: abas (`Plataformas`, `Coleções`, `Favoritos`, `Todos os jogos`, `Downloads`, `Apps`, e `Repacks` quando liberado).
   - Direita (nas vistas de grade de jogos): campo de busca em pílula (`Buscar na biblioteca`), separador sutil, seletor de visualização (`Grade` / `Compacta` / `Lista`), botão compacto de ações (`⋯` ou menu popover com Atualizar, Adicionar `.exe`, Pastas/Jogos locais, Downloads Steam) e botão `Filtrar e ordenar` (com contador quando há filtros ativos).
   - Na aba `Plataformas`, a direita da mesma barra mantém o alternador `Grade / Vitrine` + ações compactas (`Atualizar`, `Jogos locais`).
   - Em drill-down (dentro de uma Plataforma específica ou Coleção), mantém barra única compacta com botão `Voltar` + nome/logo da plataforma ou coleção à esquerda, e busca + visualização + ações + `Filtrar e ordenar` à direita.
2. **D2 · Escopo das grades:** a nova barra de controles + gaveta `Filtrar e ordenar` vale em **todas** as grades de jogos da Biblioteca Desktop: `Todos os jogos`, `Favoritos`, dentro de uma `Plataforma` e dentro de uma `Coleção`.
3. **D3 · Seções da gaveta lateral `Filtrar e ordenar`:** painel lateral direito flutuante sobre a grade (com `Esc` e clique fora para fechar, respeitando `perf-low`/`reduce-motion`), cabeçalho fixo (`Filtrar e ordenar` + `Limpar` + fechar `×`) e seções colapsáveis (accordion) com scroll interno:
   - **Ordenar** (radio): `Alfabética A–Z`, `Alfabética Z–A`, `Jogado recentemente`, `Mais tempo jogado`.
   - **Instalação** (checkboxes, visível quando há jogos não instalados disponíveis ou filtro ativo): `Instalado`, `Não instalado` (integra diretamente com `ctx.setShowNotInstalled` / `FORK_DESKTOP_LOJAS` sem quebrar a preferência da loja, eliminando a necessidade do toggle solto nos chips).
   - **Plataforma** (checkboxes multi-seleção em 2 colunas com contagem, quando a lista mistura plataformas — ex.: `Todos os jogos`, `Favoritos`, `Coleção`).
   - **Status do jogo** (checkboxes em 2 colunas com contagem): os 8 valores de `FORK_GAME_STATUS` (`Jogando`, `Na fila`, `Zerado`, `100%`, `Em espera`, `Jogado`, `Não joguei`, `Abandonado`) + `Sem status`, exibindo apenas status relevantes ou todos com contagem.
   - **Conquistas** (checkboxes): `Com conquistas`, `100% concluído`, `Em progresso`.
   - **Gênero** (checkboxes em 2 colunas com contagem): extraídos de `g.info.genres` (suportando array ou string separada por `;`, `,`, `|`, `/`), exibida apenas quando houver gêneros disponíveis na lista atual.
4. **D4 · Fim da muralha de chips:** remove completamente a barra `.rcd-chips` com 18+ plataformas empilhadas em várias linhas. Quando houver filtros ativos, exibe uma linha discreta de pílulas ativas (com `×` para remover cada filtro + `Limpar tudo`) apenas enquanto houver filtro selecionado, mantendo a tela limpa no estado padrão.
5. **D5 · Modos de visualização:** alternador em popover (`Grade`, `Grade compacta`, `Lista`), persistido em `localStorage` (`fk.desktop.gridView`):
   - `grid` (Grade): grade 3:4 padrão (`minmax(148px, 1fr)`).
   - `compact` (Grade compacta): capas 3:4 mais densas (`minmax(112px, 1fr)`), mostrando mais jogos por linha.
   - `list` (Lista): linhas horizontais compactas com miniatura da capa, título, plataforma, status, tempo jogado, conquistas e botões rápidos (`Favoritar`, `Jogar`/`Instalar`).
6. **D6 · Orçamento estático (teto 60 KB por arquivo JS):** lógica pura de filtragem, extração de facetas, ordenação e renderização da gaveta + popovers fica em módulo dedicado `renderer/fork/desktop/desktop-library-filters.js` carregado sob demanda junto com `desktop-library.js` em `recomp-hub.js`.
7. **D7 · Listas grandes (sem cortar em 240):** remove o corte artificial `list.slice(0, 240)` que escondia jogos acima de 240. Usa `FORK_VGRID` (`renderer/fork/theme/console-vgrid.js`, carregado sob demanda se ausente) acima de `120` itens, com delegação de eventos e preenchimento de capas + conquistas no `onTiles`.
8. **D8 · Compatibilidade com `desktop-lojas.js`:** `desktop-lojas.js` não injeta mais o toggle `.dkl-tg` / `.dkl-row` quando a tela usa a nova gaveta (`.fkdl-toolbar`), mas continua decorando selos `Novo` e `Não instalado` nas capas (inclusive nos tiles virtualizados).
9. **D9 · i18n e padrão visual:** todos os textos novos passam por `t(...)` com chaves espelhadas em `renderer/fork/i18n/en/`. CSS estritamente escopado em `body:not(.fkc-console-theme) .rc-shell`, peso máx. `600`, zero emojis, respeita `perf-low`, `perf-handheld` e `prefers-reduced-motion: reduce`.

---

## Fatias

### Fatia 1 · Motor de filtros, gaveta lateral, barra única e visualizações
- Criar `renderer/fork/desktop/desktop-library-filters.js` (regras puras + HTML da gaveta `Filtrar e ordenar`, chips de filtros ativos, popovers de visualização e ações).
- Atualizar `renderer/fork/desktop/desktop-library.js` para:
  - Barra única no topo sem título gigante na raiz da Biblioteca.
  - Integrar busca, seletor de visualização (`Grade` / `Compacta` / `Lista`), menu de ações e botão `Filtrar e ordenar` com badge de filtros ativos.
  - Integrar `FORK_VGRID` para listas > 120 itens (sem `slice(0, 240)`).
  - Atualizar `desktop-lojas.js` para não duplicar o toggle fora da gaveta quando `.fkdl-toolbar` estiver presente.
- Atualizar `renderer/fork/desktop/desktop-library.css` com o layout da barra única, gaveta lateral estilo Epic nos tokens `--rcd-*`, modo compacto e modo lista.
- Carregar `desktop-library-filters.js` (e `console-vgrid.js` se ainda não estiver carregado) sob demanda em `recomp-hub.js`.
- Atualizar `renderer/fork/i18n/en/` com as novas chaves.

### Fatia 2 · Testes unitários, verificação estática e prova real no app
- Expandir `tests/fork/desktop-library.test.js` cobrindo todas as regras puras de filtro (multi-plataforma, instalação, status, conquistas, gênero, ordenação A–Z / Z–A / Recentes / Mais jogados, contagem de filtros ativos).
- Rodar `node --test tests/fork/desktop-library.test.js` e `node scripts/checar.mjs`.
- Validar no app real via Playwright (1280×720 e 1920×1080) e capturar prints reais (barra única, gaveta `Filtrar e ordenar` aberta, modo Lista/Compacto) para apresentar ao dono.
