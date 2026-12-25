# guia.md — Tipografia, Ícones e Padrão Visual do Orbitals Game

Este documento é a referência oficial e obrigatória para qualquer pessoa ou assistente de código (Claude Code, Codex, Cursor, Gemini, Antigravity…) que crie ou altere telas, componentes, CSS ou ícones neste repositório.

Ele consolida exatamente o que está implementado no produto para que múltiplas IAs trabalhem em paralelo ou em momentos diferentes **sem quebrar a coesão visual**.

---

## 1. Os 3 Contextos Visuais do Repositório (Regra de Ouro)

Antes de escrever qualquer linha de CSS ou HTML, identifique em qual contexto você está trabalhando:

| Contexto | Onde mora | Escopo e regra |
| --- | --- | --- |
| **Tema Console (Principal)** | `renderer/fork/theme/console*.css`, `renderer/fork/theme/console*.js`, `renderer/fork/theme/focus-engine.js` | Experiência de tela cheia para TV e controle (`#forkHub.fkc-root` e `body.fkc-console-theme`). **Toda tela nova na linha Console (ex.: Loja, Configurações Console) segue estritamente este guia e os tokens `--fkc-*`.** |
| **Tema Padrão (Legado/Desktop)** | `renderer/fork/fork.css`, `renderer/fork/layouts/platform-hub.js`, `recomp-hub.js`, `store-ui.js`, `achievements/achievements.css`, `notifications/notifications.css` | Mantém o visual atual. **Não aplicar** tokens `--fkc-*` nem redesign do Tema Console de carona aqui. |
| **Upstream (Boxshelf original)** | `renderer/style.css`, `renderer/fonts/fonts.css`, `renderer/index.html`, etc. | Código original da Prateleira 3D. **Nunca** reescrever estilos nem traduzir textos diretamente aqui; ganchos mínimos apenas com `// [FORK]`. |

---

## 2. Tipografia

### 2.1. Famílias de Fonte por Contexto

1. **Tema Console (`--fkc-font`):**
   ```css
   --fkc-font: "Segoe UI Variable", "Segoe UI", system-ui, sans-serif;
   ```
   - Registrada localmente em `renderer/fork/theme/console.css` via:
     ```css
     @font-face {
       font-family: "Segoe UI Variable";
       src: local("Segoe UI Variable Text");
       font-style: normal;
       font-weight: 400 600;
       font-display: swap;
     }
     ```
   - Espelhada também em `.fkcl-stage` (`renderer/fork/theme/console-launch.css`) porque a tela de carregamento roda fora de `#forkHub`.
   - **Zero CDN / zero chamada de rede** para fontes.

2. **Tema Padrão e Identidade Orbitals (`fork.css`, `brand.css`, `achievements.css`):**
   - `'Mona Sans', 'Lexend', system-ui, -apple-system, sans-serif` (ou `var(--ui)` herdado do upstream).
   - `Mona Sans` variável empacotada localmente em `renderer/fonts/mona-sans-latin.woff2` e `mona-sans-latin-ext.woff2` (`font-weight: 200 900`, `font-stretch: 75% 125%`). `Lexend` local em pesos `300..800`.

3. **Toast externo de conquistas e resumo (`renderer/fork/achievements/toast.css`):**
   - `font: 16px 'Segoe UI', sans-serif`.

4. **Monoespaçada de diagnóstico / linha de comando (`console-launch.css` `.fkcl-cmd`):**
   - `ui-monospace, Consolas, monospace`.

5. **Fontes de Wordmark da Prateleira 3D (`renderer/fonts/fonts.css` + `renderer/style.css`):**
   - `Audiowide`, `Bungee`, `Chakra Petch`, `DM Serif Display`, `IBM Plex Mono`, `Lilita One`, `Michroma`, `Syne`, `Unbounded`.
   - **Uso exclusivo** nos cabeçalhos `.wm-*` dos consoles na Prateleira 3D upstream (`renderer/style.css`). **Proibido** usar qualquer uma delas em telas do Tema Console ou em componentes novos do fork.
   - **Exceção única (dono, 25/12/2026):** o **nome da coleção** na vitrine de Coleções (`renderer/fork/theme/console-col-show.js`, `THEMES` e `FRANCHISES`), com uma letra por tema. As fontes só dela (Bangers, Black Ops One, Cinzel Decorative, Creepster, Press Start 2P, Racing Sans One) são declaradas no CSS da vitrine e só carregam com ela. Só o nome: descrição, contagem, botões e todo o resto seguem `--fkc-font`.

---

### 2.2. Escala Modular do Tema Console (Quadro 1920px, Razão ×1,25)

Toda medida espacial do Tema Console parte da unidade proporcional e da margem lateral declaradas em `#forkHub.fkc-root` (`renderer/fork/theme/console.css`):

- `--fkc-u: calc(100vw / 1920);`
- `--fkc-gutter: calc(96 * var(--fkc-u));`

A tipografia segue uma **escala modular estrita com razão `1.25`**, partindo de `--fkc-base`:

| Token | Fórmula em `console.css` | Efetivo em `1920×1080` (`--fkc-u = 1px`) | Efetivo em `1366×768` (`--fkc-u = 0.711px`, piso ativo) | Onde usar |
| --- | --- | --- | --- | --- |
| `--fkc-caption` | `calc(var(--fkc-base) / 1.25)` | `12px` | `11.2px` | Pílulas auxiliares, datas curtas, subbadges, contadores secundários, letras internas dos glifos `.fkc-g`, selos de raridade e chips da gaveta. |
| `--fkc-body` (`--fkc-base`) | `clamp(14px, calc(15 * var(--fkc-u)), 20px)` | `15px` | `14px` *(piso)* | Texto corrido, parágrafos, títulos de cartões em grade/trilho (`.fkl-name`, `.fkh-ri`, `.fkcol-name`, `.fkn-item-title`), botões padrão (`.fkc-btn`), inputs, metadados principais. |
| `--fkc-label` | `calc(var(--fkc-body) * 1.25)` | `18.75px` | `17.5px` | Seções da barra superior (`.fkc-sec`), pílula Guia (`.fkc-tool-pill`), abas de nível 2 (`.fkc-tab`, `.fkl-tab`, `.fkg-tab`), relógio (`.fkc-clock`), rodapé de comandos (`.fkc-foot`), CTA `Jogar` e status de carregamento. |
| `--fkc-h3` | `calc(var(--fkc-label) * 1.25)` | `23.44px` | `21.88px` | Títulos de trilhos da Home (`.fkh-rail-title`), subtítulos de seção (`.fkp-sec-head h2`, `.fkg-h2`, `.fkg-section-title`), cabeçalhos de gaveta e modal (`.fkc-notif-head h2`, `.fkcol-mhead-title`). |
| `--fkc-h2` | `calc(var(--fkc-h3) * 1.25)` | `29.3px` | `27.34px` | Títulos principais de tela/matéria/modal (`.fkl-title`, `.fkn-detail-title`, `.fkc-search-head h2`, `.fkc-session-title`) e valores numéricos de KPIs/cards de destaque (`.fkp-kpi-val`, `.fkg-big`). |
| `--fkc-display` | `calc(var(--fkc-h2) * 1.25)` *(ou `* 1.35` em `.fkcl-stage`)* | `36.62px` *(39.55px no launch)* | `34.18px` *(36.91px no launch)* | Nome do jogo no Perfil (`.fkg-title`), nome do jogador no Perfil (`.fkp-name`) e título do jogo na tela de carregamento (`.fkcl-title`). |

#### Armadilha Crítica de Escala em `1366×768`
Em `1366×768`, `--fkc-u` encolhe **28,9%** (`0.711px`), mas `--fkc-base` trava no piso de **`14px`** (encolhe só **6,7%**).
Por isso:
- **Nunca** dimensione larguras de modais, colunas de card ou containers com texto + miniatura apenas com `calc(N * var(--fkc-u))` se puder apertar o texto em `768p`.
- Use pisos seguros: `width: min(max(640px, calc(780 * var(--fkc-u))), 100%)` em diálogos e `minmax(max(MINpx, calc(N * var(--fkc-u))), 1fr)` em grids.
- Todo container flex/grid com texto truncável precisa de `min-width: 0` no item filho e, quando em linha única, `white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`.

---

### 2.3. Pesos, Números Tabulares, Entrelinha e Texto (`pt-BR`)

1. **Pesos de fonte no Tema Console — Teto absoluto em `600`:**
   - **`400`**: texto corrido, descrições, parágrafos de notícias, inputs (`.fkcol-input`).
   - **`500`**: rótulos de navegação, seções, abas, botões padrão, títulos de cartões em grade/trilho, cabeçalhos de KPI, glifos descritivos.
   - **`600`**: títulos principais (`h1`/`h2`/`h3`), números de destaque e KPIs, porcentagens, pílulas de seleção/desconto/nível (`.fkh-off`, `.fkp-badge-lvl`, `.fkc-notif-badge`, `.fkc-g`, `.fkn-btn-primary`).
   - **Proibido `700`, `800`, `900` ou `bold`** no Tema Console. (Pesos `700`/`800` existem apenas no Tema Padrão/Brand/Upstream.)

2. **Algarismos Tabulares (`font-variant-numeric: tabular-nums`):**
   - Obrigatório em relógios (`.fkc-clock`), porcentagens (`.fkcl-pct`), KPIs (`.fkp-kpi-val`), contadores, preços, descontos e duração de sessão. Evita tremor horizontal quando os dígitos mudam.

3. **Herança Explícita em Controles HTML:**
   - Navegadores não herdam fonte em `button`, `input`, `select`, `textarea`. Todo controle do Tema Console deve declarar `font-family: inherit;` (ou `font: inherit;`) explicitamente.

4. **Entrelinha (`line-height`) e Largura de Leitura:**
   - Títulos display / `h2`: `1.08` a `1.2`
   - Botões, abas e cartões compactos: `1.2` a `1.25`
   - Descrições curtas e notícias na lista: `1.3` a `1.35`
   - Corpo editorial longo (`.fkn-body`, `.fkg-desc`): `1.6`, limitado a `max-width: 60ch`–`70ch` para conforto de leitura na TV.

5. **Padrão de Texto de Interface (`pt-BR`):**
   - Tudo em **português do Brasil**, direto e curto, com verbo de ação nos botões (`Jogar`, `Abrir jogo`, `Matéria completa`, `Ver jogo`, `Continuar`).
   - Use sentence case por padrão; reserve **CAIXA ALTA** apenas para subbadges curtos como `.fkl-plat-subbadge` (`TODA A BIBLIOTECA`, `JOGOS LOCAIS`, `SWITCH 2` com `letter-spacing: 0.08em`).
   - **Nunca use travessão (`—`) como conectivo** na interface; prefira ponto médio (`·`), ex.: `Sessão encerrada · PlayStation 2`.

---

## 3. Sistema de Ícones, Glifos e Emblemas

### 3.1. Princípios e Geometria SVG

- **Zero emojis na interface:** proibido usar emojis Unicode (`🎮`, `🏆`, `⭐`, `🔥`, `🛒`, `📰`, etc.). Tudo é SVG vetorial próprio ou logo oficial em `renderer/fork/logos/`.
- **Zero pacotes externos de ícones:** não instale nem copie ícones de bibliotecas externas; mantenha o traço geométrico uniforme do projeto.
- **ViewBox e Traço Padrão:**
  - Grid base: `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`.
  - **`stroke-width="1.9"`**: ícones inline de navegação, abas, cards, chips, subtítulos e modais do Tema Console (`FORK_CONSOLE.ICONS` e `MINI_ICONS`).
  - **`stroke-width="2.1"` a `"2.2"`**: botões circulares da barra superior (`ICON` em `console.js`: `guide`, `search`, `bell`, `gear`, `user`) e glifos de controle do rodapé (`SHAPE`).
  - **`stroke-width="1.8"` a `"2.0"`** (opcionalmente com `stroke-linecap="round" stroke-linejoin="round"`): ícones dos módulos compartilhados/Padrão (`notifications-popover.js`, `renderer/fork/desktop/*`).

- **Quando usar preenchimento sólido (`fill="currentColor"`):**
  Apenas nestes 5 casos consolidados:
  1. Estrela de favorito (`ICONS.star` com classe `.fkc-star { color: #f4c95d }`).
  2. Símbolo de Play/Trailer (`<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>`).
  3. Botões faciais internos do ícone de controle (`ICONS.game`).
  4. Taças e estrela de raridade de conquistas (`platinum`, `gold`, `silver`, `bronze`).
  5. Miolo do glifo `Guia/Home` (`.fkc-g-home svg circle { fill: currentColor }`).

- **Escala e Alinhamento CSS:**
  - `.fkc-inline-ico`: `width: 1em; height: 1em; flex: none; vertical-align: -0.14em;` (acompanha automaticamente `--fkc-body` ou `--fkc-label`).
  - Botões circulares da barra (`.fkc-ico`, `.fkc-avatar`): `width: 2.4em; height: 2.4em; min-width: 34px; min-height: 34px;` (regra base com `min-width: 44px` no alvo clicável da TV), com SVG interno a `width: 62%; height: 62%`.
  - Pílula Guia (`.fkc-tool-pill svg`): `width: 1.15em; height: 1.15em; flex: none;`.
  - Chips da gaveta (`.fkc-notif-kpi-chip svg`): `width: 0.95em; height: 0.95em; color: var(--fkc-ink-2); flex: none;`.

- **Acessibilidade obrigatória:**
  - SVG decorativo acompanhado de texto: adicione `aria-hidden="true"` quando necessário e mantenha contraste em `currentColor`.
  - Botão composto apenas por ícone: exija `aria-label` claro em `pt-BR`.

---

### 3.2. Regra de Reúso e Criação de Novos Ícones

- Sempre reutilize os ícones centralizados em `root.FORK_CONSOLE.ICONS`:
  ```js
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  ```
- Precisou de um ícone novo para uma tela nova (ex.: **Loja** precisando de `tag`/desconto, `heart`/lista de desejos, `external`/abrir na loja, `filter`, `sort`, `download`)?
  **Registre-o em `ICONS` dentro de `renderer/fork/theme/console.js`** seguindo `class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"`, em vez de espalhar `<svg>` duplicados ou com traços diferentes em outros arquivos.

---

### 3.3. Catálogo Oficial `FORK_CONSOLE.ICONS` (`renderer/fork/theme/console.js`)

Estes são os **22 ícones inline oficiais** já disponíveis em `root.FORK_CONSOLE.ICONS` (todos com `class="fkc-inline-ico"` e `viewBox="0 0 24 24"`):

| Chave | Onde é usado | SVG Canônico |
| --- | --- | --- |
| `home` | Seção Início | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>` |
| `library` | Seção Biblioteca, aba Todos os jogos, filtro Meus jogos | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="13" width="7" height="7" rx="1.5"/><rect x="14" y="13" width="7" height="7" rx="1.5"/></svg>` |
| `news` | Seção Notícias, filtro Todas | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 5h16v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5z"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>` |
| `store` | Seção Loja, filtro Portais | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>` |
| `overview` | Aba Visão geral (perfil do jogo) | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 10v6M12 7h.01"/></svg>` |
| `trophy` | Aba Conquistas, card de conquistas, modal pós-sessão | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 14v6m-4 1h8"/></svg>` |
| `camera` | Aba Capturas, modal pós-sessão | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/></svg>` |
| `activity` | Aba Atividade, KPI de sessões | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>` |
| `save` | Aba Saves / Cofre de saves | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h7V3M8 21v-7h8v7"/></svg>` |
| `calendar` | Datas de última sessão, publicação e backup | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>` |
| `clock` | Tempo jogado, horas recentes | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>` |
| `star` | Favoritos (`#f4c95d`) | `<svg class="fkc-inline-ico fkc-star" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z"/></svg>` |
| `spines` | Aba Plataformas (lombadas) | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="4" y="4" width="4" height="16" rx="1"/><rect x="10" y="4" width="4" height="16" rx="1"/><rect x="16" y="4" width="4" height="16" rx="1"/></svg>` |
| `lock` | Conquistas bloqueadas | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>` |
| `collections` | Aba Coleções na Biblioteca | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="14" height="14" rx="2.5"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/><path d="M7.5 14.5l2.5-3 2.2 2.4 2.3-3.2"/></svg>` |
| `user` | Aba Perfil (visão geral do jogador) | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>` |
| `game` | Contadores de quantidade de jogos e fallback | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 7h11a4.5 4.5 0 0 1 4.4 3.6l.9 4.8a2.7 2.7 0 0 1-4.7 2.2L16 15.5H8l-2.1 2.1a2.7 2.7 0 0 1-4.7-2.2l.9-4.8A4.5 4.5 0 0 1 6.5 7z"/><path d="M8 10v3M6.5 11.5h3"/><circle cx="15.5" cy="10.8" r="0.9" fill="currentColor"/><circle cx="17.5" cy="12.2" r="0.9" fill="currentColor"/></svg>` |
| `tag` | Aba Promoções e selos de oferta na Loja | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.3" fill="currentColor"/></svg>` |
| `heart` | Aba Lista de desejos na Loja | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.5s-7.5-4.7-9.3-9A5.3 5.3 0 0 1 12 6.3a5.3 5.3 0 0 1 9.3 5.2c-1.8 4.3-9.3 9-9.3 9z"/></svg>` |
| `spark` | Aba Destaques na Loja | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5l2.4 6.1 6.1 2.4-6.1 2.4-2.4 6.1-2.4-6.1-6.1-2.4 6.1-2.4z"/></svg>` |
| `external` | Botões que abrem página externa (Steam, etc.) | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-8.5 8.5"/><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/></svg>` |
| `search` | Botão Filtrar e campos inline de busca | `<svg class="fkc-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>` |

> Nota sobre `save`: na barra e abas do Tema Console, `ICONS.save` é o disquete clássico (`console.js`); no toast/gaveta pós-sessão e na sincronização em nuvem (`console-notifications.js` `MINI_ICONS.save`, `notifications-popover.js` `save`, `cloud-ui.js`), o ícone de nuvem (`<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>`) representa save sincronizado. Mantenha essa distinção clara: **disquete = Cofre / Saves locais**, **nuvem = Save sincronizado**.

---

### 3.4. Ícones da Barra de Ferramentas `ICON` (`renderer/fork/theme/console.js`)

Usados exclusivamente nos botões de utilidade da barra superior (`.fkc-tool-pill`, `.fkc-ico`, `.fkc-avatar`):

| Chave | Controle | SVG Canônico |
| --- | --- | --- |
| `guide` | Pílula **Guia** (`data-tool="guide"`) | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="12" cy="12" r="9"/><path d="M8.8 8.8l6.4 6.4M15.2 8.8l-6.4 6.4"/></svg>` |
| `search` | Busca Global (`data-tool="search"`) | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>` |
| `bell` | Notificações (`data-tool="notif"`) | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>` |
| `gear` | Configurações (`data-tool="settings"`) | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>` |
| `user` | Avatar do Perfil (`data-sec="profile"`) | `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="9" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>` |

---

### 3.5. Convenção de Contadores Visuais (Regra de Produto)

Em selos de plataforma, cards da Home, subtítulos de lombadas, cabeçalhos da Busca Global e coleções do Modo Console:
- **Não escreva `"N jogos"` visualmente**. Renderize **`${ico('game')}${quantidade}`** (ícone de controle + número puro) e preserve `"N jogos"` no atributo `aria-label` para leitores de tela.
- Para tempo jogado, renderize **`${ico('clock')}${duracao}`** (ex.: `2 h 15 min` ou `18 min`).

---

### 3.6. Glifos de Controle no Rodapé (`glyph(btn)` / `SHAPE` em `console.js` + `.fkc-g*`)

Dicas de botão vêm de `data-fx-hints="ok:Abrir;lbrb:Trocar de seção"` e são renderizadas no rodapé `.fkc-foot` via `FORK_CONSOLE.glyph(btn)`:

| Chave | Visual e Classe CSS | Cor | Regra |
| --- | --- | --- | --- |
| `ok` | `.fkc-g.fkc-g-face.fkc-g-a` (**A** redondo `1.75em`) | `#7ccf5a` (verde) | Confirmar / abrir / jogar |
| `back` | `.fkc-g.fkc-g-face.fkc-g-b` (**B** redondo `1.75em`) | `#f0746c` (vermelho) | Voltar / fechar camada |
| `x` | `.fkc-g.fkc-g-face.fkc-g-x` (**X** redondo `1.75em`) | `#6aa8f0` (azul) | Ação secundária / opções |
| `y` | `.fkc-g.fkc-g-face.fkc-g-y` (**Y** redondo `1.75em`) | `#f2cc4d` (amarelo) | Busca global / ação auxiliar |
| `lb`, `rb`, `lbrb` | `.fkc-g.fkc-g-bump` (bumper achatado) | `--fkc-ink` | Trocar de seção (ou aba em modais de jogo) |
| `lt`, `rt`, `ltrt` | `.fkc-g.fkc-g-trig` (gatilho arredondado) | `--fkc-ink` | Trocar de aba dentro do Perfil |
| `view` | `.fkc-g.fkc-g-ico` (duas janelas sobrepostas) | `--fkc-ink` | Atalho para Perfil |
| `menu` | `.fkc-g.fkc-g-ico` (três linhas) | `--fkc-ink` | Menu |
| `home` | `.fkc-g.fkc-g-ico.fkc-g-home` (círculo sólido central) | `--fkc-ink` | Menu Guia (`G` / `Home`) |

> **Regra estrita de cor:** as 4 cores `#7ccf5a`, `#f0746c`, `#6aa8f0` e `#f2cc4d` são **exclusivas** dos glifos `A`, `B`, `X`, `Y` do rodapé. Nunca pinte botões de conteúdo, bordas ou cartões da UI com essas cores.

---

### 3.7. Insígnias de Raridade de Conquistas (`achievements.css`, `console-b.css`, `console-game.js`)

Critérios de classificação (`tierOf` em `console-game.js` e `achievements-ui.js`):
- `platinum`: quando `categoryType === 'platinum'`.
- `gold`: raridade `< 10%` (ou `>= 50` pontos sem raridade).
- `silver`: raridade `< 30%` (ou `>= 20` pontos).
- `bronze`: demais conquistas.

| Nível | Cor principal | Ícone SVG canônico |
| --- | --- | --- |
| `platinum` (`Platina`) | `#7dd3fc` | `<svg class="fkg-tier-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.6 5.2L20 8l-4 3.9.9 5.5L12 14.8 7.1 17.4 8 11.9 4 8l5.4-.8z"/><path d="M8 20h8v2H8z" opacity=".85"/></svg>` |
| `gold` (`Ouro`) | `#fbbf24` / `#fde68a` | `<svg class="fkg-tier-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3h12v5a6 6 0 0 1-12 0V3zm12 2h3v2.5A3.5 3.5 0 0 1 17.5 11H17V5zM6 5H3v2.5A3.5 3.5 0 0 0 6.5 11H7V5h-1zm5 10h2v4h3v2H8v-2h3v-4z"/></svg>` |
| `silver` (`Prata`) | `#cbd5e1` / `#e2e8f0` | Mesmo SVG de taça sólida acima (`gold`/`silver`/`bronze`). |
| `bronze` (`Bronze`) | `#e0915a` / `#fed7aa` | Mesmo SVG de taça sólida acima (`gold`/`silver`/`bronze`). |

---

### 3.8. Logos de Plataformas e Lojas (`renderer/fork/logos/`)

- **Proibição absoluta:** nunca desenhe logotipo de marca de terceiros (`Steam`, `Epic`, `GOG`, `EA`, `Ubisoft`, `Battle.net`, `PlayStation`, `Xbox`, `Nintendo`, `Sega`, etc.) à mão em SVG.
- Use sempre `FORK_CONSOLE.platLogo(idOrShelf, game)`, que resolve automaticamente os arquivos oficiais em `renderer/fork/logos/` (36 arquivos: 35 `.png` + `local.svg` próprio para Jogos Locais).
- Para a estante virtual `Todos os jogos`, a Biblioteca usa o mosaico colorido `88×88` próprio de `console-library.js` (`.fkl-plat-brand`) ou `logos/media.png`.
- **Classes de aplicação no Tema Console:**
  - `.fkc-plat-inline`: logo inline em linha de metadados (`height: 1.05em`).
  - `.fkc-plat-chip`: selo discreto no canto inferior esquerdo de minicapa (`backdrop-filter: blur(8px)`, exceto modos reduzidos).
  - `.fkl-plat-logo` / `.fkh-plat-hero-logo`: logo dentro de lombada ou hero de plataforma; aplicar `.dark-ink` apenas quando o asset escuro estiver sobre fundo claro sem art de amostra (`m.logoDark && !sampleUrl`).
  - `.fkcl-plat-pill`: pílula na tela de inicialização.

---

### 3.10. Tamanho das capas no modo Desktop (`desktop-cover-size.js`, `desktop-shell.css`)

Decisão do dono em 22/12/2026: a capa tem **o mesmo tamanho em todas as telas do Desktop** (Início, Biblioteca, Favoritos, Plataformas, Jogos Locais, Recompilações).

- Quem decide é só `desktop-cover-size.js`: pela largura da janela e pelo tamanho escolhido em Biblioteca, Exibição (Pequenas 140 px, Médias 168 px, Grandes 220 px de largura mínima), ele calcula quantas colunas cabem e grava `--rcd-cover-cols` no `<body>`. A capa estica até fechar a linha.
- Tela nova usa `var(--rcd-cover-cols)`, `var(--rcd-cover-gap)` (16 px), `var(--rcd-cover-ratio)` (2/3) e, fora de grade, `var(--rcd-cover-w)`. Nunca largura em px, `minmax()` próprio nem `@media` para capa.
- Fora do padrão, de propósito: o Top 5 (encolhe para caber os cinco), listas com miniatura e a capa única da página do jogo.
- Quem confere: `fluxo-desk-capas-mesmo-tamanho`, em `scripts/regressao/fluxos-capas.mjs`.

---

### 3.9. Referência Rápida dos Conjuntos do Tema Padrão (Não Misturar)

O Tema Padrão e módulos independentes possuem seus próprios conjuntos de ícones:
- `renderer/fork/desktop/desktop-game.js` (`ICONS`, `.fkd-ico`, traço 2): página do jogo do Modo Desktop (`docs/PAGINA-JOGO-DESKTOP-PLAN.md`), que substituiu a modal clássico de detalhes. `.fgd-ico` e `.fgd-icon-btn` ficaram só para a tela de boot do Console.
- `notifications-popover.js` (`ICONS` de categorias `bell`, `achievement`, `session`, `capture`, `save`, `store`, `system`).
- `platform-hub.js` / `recomp-hub.js` / `activity/dashboard.js`: SVGs locais do tema Padrão.

**Regra de isolamento:** não importe classes `.fgd-*`, `.fk-pill`, `.rc-*` ou cores neon do tema Padrão para dentro do Tema Console (`.fkc-*`).

---

## 4. Rolagem, Cabeçalhos e Grades no Modo Console (Aviso Obrigatório)

> **Armadilha recorrente em telas de grade e lista (TV / Controle):**
> Quando uma tela tem um cabeçalho não-focável acima da primeira linha de cards (ex.: título e contador da plataforma `Steam · 71`, resumo de conquistas, KPIs de atividade ou título de seção), chamar apenas `el.scrollIntoView({ block: 'nearest' })` ao subir de volta da 2ª/3ª linha para a 1ª linha faz o container parar exatamente na borda do card — **cortando e escondendo o cabeçalho no topo**.

### Regras obrigatórias para qualquer tela com rolagem vertical:
1. **Confie no `revealElement` do `focus-engine.js`:** o motor de foco já detecta automaticamente (`isTopRowInContainer`) quando o item focado pertence à **primeira linha focável** de um container scrollável vertical (`overflow-y: auto|scroll`) e restaura `sc.scrollTop = 0`, revelando todo o cabeçalho não-focável acima dela.
2. **Sempre declare `scroll-padding-top` e `scroll-padding-bottom` nos containers com `overflow-y: auto`:**
   - `scroll-padding-top: calc(28 * var(--fkc-u))` (ou maior) evita que o anel `.fx-focus` (7 px para fora do item) fique cortado no topo ao subir entre linhas intermediárias.
   - Área que rola e tem item encostado na borda reserva `padding: var(--fk-anel-folga)` com a margem negativa igual: o anel cabe e nada muda de lugar.
   - `scroll-padding-bottom: calc(96 * var(--fkc-u))` e `padding-bottom: calc(96 * var(--fkc-u))` impedem que a última linha da grade fique coberta pelo rodapé de comandos (`.fkc-foot`).
3. **Evite containers scrolláveis aninhados sem necessidade:** mantenha o cabeçalho da tela e a grade dentro do **mesmo** container scrollável (como `.fkl` ou `.fkg-scroll`), para que o retorno à 1ª linha sempre revele o cabeçalho inteiro.
4. **Teste de ida e volta obrigatório:** em qualquer nova tela de grade/lista, navegue **para baixo** (2ª/3ª linha) e depois **de volta para cima** até a 1ª linha confirmando que o cabeçalho reaparece intacto e que a última linha não fica atrás do rodapé.

---

## 5. Checklist Obrigatório Antes de Entregar Qualquer Tela ou Ajuste Visual

1. [ ] Todos os tamanhos de texto no Tema Console usam `--fkc-caption`, `--fkc-body`, `--fkc-label`, `--fkc-h3`, `--fkc-h2` ou `--fkc-display` (nunca `px` solto fora de `clamp`/pisos).
2. [ ] Pesos respeitam o limite `400` / `500` / `600` (zero `700+` no Console).
3. [ ] Todos os `button`, `input`, `select` e `textarea` herdam `--fkc-font` (`font-family: inherit` ou `font: inherit`).
4. [ ] Números dinâmicos (horas, datas, preços, descontos, contadores, %) usam `font-variant-numeric: tabular-nums`.
5. [ ] Zero emojis Unicode; todos os ícones inline vêm de `FORK_CONSOLE.ICONS` (novos ícones foram adicionados lá com `stroke-width="1.9"` e classe `.fkc-inline-ico`).
6. [ ] Contadores de quantidade de jogos exibem `ICONS.game` + número (com `"N jogos"` preservado em `aria-label`).
7. [ ] Nenhuma marca de terceiros foi desenhada à mão em SVG (logos via `FORK_CONSOLE.platLogo`).
8. [ ] Seleção usa `--fkc-sel-bg` (`#f3efe8`) + `--fkc-sel-ink` (`#14151a`) ou pílula translúcida no nível 1; foco usa as variáveis de `util/anel.css` (`outline: var(--fk-anel-linha); outline-offset: var(--fk-anel-vao); box-shadow: var(--fk-anel-faixa)`), porque a cor é de cada perfil; zero barra lateral colorida e zero sombra colorida/neon.
9. [ ] `body.perf-low`, `body.perf-handheld`, `body.reduce-motion` e `prefers-reduced-motion: reduce` desligam `backdrop-filter`, `blur` e animações/transições.
10. [ ] Layout testado e inspecionado visualmente tanto em **`1920×1080`** quanto em **`1366×768`** (garantindo ausência de sobreposição e truncamento limpo).
11. [ ] Em telas com grade ou lista scrollável, testado **descer e voltar à 1ª linha** confirmando que o cabeçalho volta 100% visível (`scrollTop = 0` no `focus-engine.js`) e que `scroll-padding-top`/`scroll-padding-bottom` protegem o anel de foco e o rodapé.
