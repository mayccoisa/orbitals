# Desktop repaginado · plano de implementação

Fonte aprovada: `C:\proj\producthub\output\orbitals-desktop-rascunho\index.html` (`?tela=1` a `10`, prints em `antes\` e `depois\`).
Escrito em 05/12/2026 na fase 1 (só leitura), enquanto a checagem da 1.24.0 rodava sobre a pasta. Nenhum arquivo do app foi alterado.

## Decisões do dono (valem para todas as fatias)

- Implementar o rascunho, **com uma troca**: a grade de Plataformas usa os **logos que o app já tem** (`renderer/fork/logos/*.png`, `local.svg`), não o texto em versalete do rascunho.
- **Não** entra item "Biblioteca" novo no menu lateral. A Biblioteca continua sendo o nível abaixo de Plataformas (`state.tab = 'library'`, que já acende "Plataformas").
- Favorito, Save no Cofre e status do jogo viram **chips neutros** (fundo `--card`, texto `--ink2`; ligado = fundo `--ink`, texto escuro). Sem cor de destaque.
- **Todo botão de voltar** vira chevron + "Voltar", no modelo de `renderer/fork/desktop/desktop-game.js:303` (`ICONS.back`, `<span>Voltar</span>`).
- Peso máximo 600 (texto 400, rótulo 500, título 600).
- Foco: fundo creme `#f3efe8`, texto `#14151a`, contorno 2px (em capa ou card com imagem, só o contorno 2px creme com `outline-offset: 3px`).
- Sem barra colorida ao lado de item selecionado e sem sombra colorida (nada de `box-shadow` com acento, nada de `--fk-card-glow`).
- Projetar em 1366x768 e conferir em 1920x1080 (o rascunho escala por `--u: calc(100vw / 1920)` com piso em `max()`).

## Onde o modo Desktop mora (e onde o Console encosta)

- O Desktop é o tema `padrao` do `renderer/fork/layouts/manager.js`, com o layout **`recomp-hub`** (`renderer/fork/layouts/recomp-hub.js`, raiz `.rc-shell`, menu `.rc-side`, área `.rc-main`). O layout alternativo `platform-hub.js` (carrossel) também é Desktop.
- Ao entrar no Console, `manager.js:1533-1534` desmonta `platform-hub` e `recomp-hub` e o `body` ganha `fkc-console-theme` (`theme/console-launch.js:495`). Tudo que estiver sob `.rc-shell` some no Console: **é o escopo seguro.**
- O que o Console **compartilha** e por isso exige escopo `body:not(.fkc-console-theme)` ou classe nova:
  - `renderer/fork/fork.css` inteiro (5.816 linhas, carregado sempre por `renderer/index.html:24`). Classes globais: `.fk-btn`, `.fk-pad-focus`, `.fk-modal-backdrop`, `.fk-brand-logo`.
  - `.rc-cta-primary`: o Console estiliza o modal de atualização com ela (`theme/console.css:547`). Não alterar sem escopo.
  - `local/local-ui.js` (`window.FORK_LOCAL_LIB`): o Console abre a mesma tela cheia por `console-library.js:529` e `console-settings.js:305`.
  - Conquistas: `theme/console.css` tem 22 regras sobre `.oa-*`; Capturas: 2 regras sobre `.fk-cap*`; Atividade: 1 sobre `.fk-act*`. Mexer na base dessas classes sem escopo muda o Console.
  - `platLogoOf` do recomp-hub delega para `FORK_CONSOLE.platLogo` quando o Console já foi pré-carregado: mesmos arquivos, mapa paralelo (`theme/console.js:59`). Não mudar caminhos de logo.

**Regra de escopo para todas as fatias:** CSS novo vai num arquivo novo, `renderer/fork/desktop/desktop-shell.css`, carregado por `renderer/index.html` logo depois de `fork.css`, com **todo seletor prefixado por `.rc-shell`** (ou `.fk-platform-hub` no layout carrossel). A exceção é o `.fk-back` e o Voltar da tela de Jogos Locais, prefixados por `body:not(.fkc-console-theme)`. Assim o diff do `fork.css` fica perto de zero e o Console não tem como herdar nada.

## Tokens da casca (fatia 1 cria, as outras consomem)

Declarados em `.rc-shell` no `desktop-shell.css`, copiados do `:root` do rascunho, com prefixo `--rcd-`:

| Token | Valor | Uso |
|---|---|---|
| `--rcd-bg` / `--rcd-side` | `#0d0e11` / `#111216` | área e menu |
| `--rcd-card` / `--rcd-card2` / `--rcd-hov` | `#16181d` / `#1c1f25` / `#22252c` | painel, botão, hover |
| `--rcd-line` | `rgba(243,239,232,.08)` | borda de 1px |
| `--rcd-ink` / `--rcd-ink2` / `--rcd-ink3` | `#f3efe8` / `#b9b4ab` / `#7f7b74` | texto 1, 2, 3 |
| `--rcd-on-ink` | `#14151a` | texto sobre creme (foco, ativo, primário) |
| `--rcd-u` | `calc(100vw / 1920)` | escala |
| `--rcd-fs-title` / `-panel` / `-item` / `-body` / `-cap` | `max(26px,34u)` / `max(17px,22u)` / `max(14px,17u)` / `max(14px,16u)` / `max(12.5px,14u)` | tipografia |
| `--rcd-gx` / `--rcd-r` / `--rcd-h` | `max(28px,48u)` / `max(10px,12u)` / `max(36px,42u)` | margem lateral, raio, altura de controle |

Foco único: `.rc-shell :focus-visible, .rc-shell .fk-pad-focus { outline: 2px solid var(--rcd-ink); outline-offset: 2px }`; em item de lista/menu/botão, o foco também troca para fundo `--rcd-ink` e texto `--rcd-on-ink`. O motor de controle do Desktop (`handleAction` em `recomp-hub.js:1280`) usa `.fk-pad-focus`, então as duas vias precisam do mesmo visual.

## Logos de plataforma: origem e uso monocromático

**Origem.** 36 arquivos em `renderer/fork/logos/` (todos PNG com canal alfa, tipo 4 ou 6, mais `local.svg` e `recomp.svg`). O caminho já sai pronto de `platLogoOf(shelf)` (`recomp-hub.js:461`, mapa `PLAT_LOGO_MAP` em `:450`), que é o que a grade atual usa (`:501`). Os outros mapas (`KNOWN_LOGOS` em `platform-hub.js:11`, `LOGO_MAP` em `theme/console.js:59`, `WORDMARKS` em `renderer/app.js:31`, que é só texto) **não** entram: reusar `platLogoOf`.

Dois casos sem PNG: `all` (hoje cai em `pc.png`, errado) usa o ícone de grade do rascunho (`I.grid`, SVG em traço); `local` usa `fork/logos/local.svg`.

**Monocromático na cor exata.** Máscara CSS em vez de `<img>`: o alfa do PNG vira o desenho e a cor vem do token.

```html
<span class="rcd-plat-mark" style="--logo:url('fork/logos/sw.png');--lw:150px;--lh:31px" aria-hidden="true"></span>
```
```css
.rc-shell .rcd-plat-mark{width:var(--lw);height:var(--lh);background:var(--rcd-ink2);
  -webkit-mask:var(--logo) center/contain no-repeat;mask:var(--logo) center/contain no-repeat}
.rc-shell .rcd-plat:hover .rcd-plat-mark,.rc-shell .rcd-plat:focus-visible .rcd-plat-mark,
.rc-shell .rcd-plat.fk-pad-focus .rcd-plat-mark{background:var(--rcd-ink)}
```
O nome da plataforma já está escrito no card, então a marca é `aria-hidden`.

**Mesmo tamanho (óptico, não de caixa).** As proporções vão de 1,6:1 (`wii`) a 11,2:1 (`gba`); com `contain` numa caixa fixa, o GBA vira um fio e o PS2 parece o dobro. Usar **área igual**: largura e altura saem da proporção natural, com área-alvo `A` e tetos.

```
r = naturalWidth / naturalHeight
h = clamp(sqrt(A / r), 16px, 48px);  w = min(h * r, 190px)   // A ≈ 3600px² em 1366, 4800px² em 1920
```
A proporção vem de um `Image()` com cache por URL (`decode()` uma vez por sessão; enquanto não carrega, caixa padrão 150x40 com `contain`). Se o `Image` der erro, a marca cede lugar ao nome curto em texto `--rcd-ink2`, peso 600 (substitui o `onerror="this.remove()"` de hoje, que deixa o quadro vazio). A área da marca no card tem altura fixa (`max(120px, 150u)`, fundo `#1b1d23`, linha de 1px embaixo), como no rascunho, então cards de logos diferentes ficam alinhados.

## Mapa por tela

| # | Tela do rascunho | Arquivo e função | Seletores que mudam | Observação |
|---|---|---|---|---|
| 1 | Início | `recomp-hub.js` `renderSidebar` (:203), `renderHeroHtml` (:277), `renderGameRowHtml` (:355), `renderHomeTab` (:385) | `.rc-side`, `.rc-brand`, `.rc-nav-item(.active)`, `.rc-nav-badge`, `.rc-ver-badge`, fixados, `.rc-hero*`, `.rc-row-head`, cards de jogo | Ativo do menu = fundo creme, texto escuro (`fork.css:1520-1536` tem o estado de hoje). Sem item Biblioteca. |
| 2 | Plataformas | `recomp-hub.js` `renderPlatformsTab` (:475) | `.rc-plat-grid` vira 3 colunas fixas; `.rc-plat-card` vira painel com faixa da marca em cima e nome + horas + contagem embaixo; botão "Toda a Biblioteca" sai do cabeçalho e vira o primeiro card (`all`, como no rascunho); "Gerenciar jogos locais" fica como `.btn` com ícone de pasta | Título "Plataformas" (hoje "Plataformas & Sistemas"). CSS de hoje em `fork.css:4982-5060`. |
| 3 | Biblioteca de uma plataforma | `recomp-hub.js` `renderLibraryTab` (:521) | Voltar em `:546`; cabeçalho (`.rc-lib-head-brand`, logo vira marca mascarada pequena), filtros, ordenação, ícones só-ícone com `aria-label`, grade de capas `.tile` | Capas com foco = contorno creme 2px, sem `transform` nem brilho. |
| 4 | Jogo | `desktop/desktop-game.js`, `desktop-game-tabs.js`, `desktop-game-menu.js`, `desktop-game.css` | Tokens `--fkd-*` (`desktop-game.css:5-20`) passam a apontar para a paleta creme; `--fkd-accent` (#35d4b0) sai dos rótulos, barras e etiquetas; Favorito, Cofre e status viram chips neutros | Já tem o Voltar modelo (`.fkd-back`, `:303`). CSS carregado sob demanda por `manager.js:1304`. |
| 5 | Conquistas | `achievements/achievements-ui.js`, `achievements/achievements.css` | `.oa-view`, `.oa-heading`, `.oa-eyebrow`; Voltar em `:108` e `:140` (`data-close`, texto puro "Voltar") | **Risco Console:** 22 regras `.oa-*` em `theme/console.css`. Escopo `.rc-shell .oa-*`. |
| 6 | Configurações | `desktop/desktop-settings.js`, `desktop-settings.css` (`.fkds-*`, sem uso no Console) | Navegação lateral da página, painéis, `.seg`, toggles, linhas | Sem risco Console. |
| 7 | Atividade | `activity/dashboard.js` (`.fk-act*`, CSS em `fork.css`) | Cabeçalho, botões "Importar do Playnite" e "Escolher pasta", barras em `--rcd-ink` | 1 regra no `console.css`; escopar. |
| 8 | Capturas | `captures/captures-ui.js` (`.fk-cap*`) | Chips de filtro por jogo, grupos por data, grade 4 colunas; logo de plataforma da captura (`:75`) vira marca mascarada pequena | 2 regras no `console.css`; escopar. |
| 9 | Loja | `store/store-ui.js` (`.fk-store*`, `.rc-*`) | Cabeçalho, "Conta Steam", "Atualizar ofertas"; Voltar dos Repacks em `:398`; 9 pesos acima de 600 no arquivo | Sem uso no Console (o Console tem `console-store.js`). |
| 10 | Notícias | `recomp-hub.js` `renderNewsTab` (:601), `openNewsReader` (:158) | Cabeçalho, lista de fontes, cards | Leitor abre em `.fk-modal-backdrop` (global): escopar pelo conteúdo do modal, não pela classe. |

**Voltar (todos os pontos encontrados):**

| Ponto | Hoje | Compartilhado com Console? |
|---|---|---|
| `layouts/recomp-hub.js:546` | `fk-btn small`, "← Plataformas" | não |
| `store/store-ui.js:398` | `fk-btn small`, "← Plataformas (Esc)" | não |
| `layouts/platform-hub.js:791` | `fk-btn`, "← Plataformas (Esc)" | não (desmontado no Console) |
| `local/local-ui.js:661` | `fk-btn small`, "← Voltar" | **sim** |
| `achievements/achievements-ui.js:108` e `:140` | `fk-btn`, "Voltar" sem seta | parcial (estilo `.oa-*` no Console) |
| `desktop/desktop-game.js:303` | modelo (`.fkd-back`) | não |

Componente: classe nova `.fk-back` (não reaproveita `.fk-btn`, que é global), com o chevron `M15 18l-6-6 6-6` em SVG `aria-hidden`, texto "Voltar", `aria-label` "Voltar para Plataformas" quando o destino não for óbvio, e `title` com "(Esc)" onde o Esc funciona (o texto visível perde o "(Esc)"). Estilo do rascunho: altura 34px, padding `0 12px 0 8px`, raio 8px, texto `--rcd-ink2` peso 500, hover fundo `--rcd-hov`, foco creme. Os `data-*` e ids de hoje (`data-rcback`, `data-rp="backPlats"`, `#fkBackToPlats`, `data-loc="close"`, `data-close`) **ficam**, porque os ouvintes e o motor de controle dependem deles. Na tela de Jogos Locais, o markup troca só a seta por SVG; o visual novo vale sob `body:not(.fkc-console-theme)` e o Console mantém o `fk-btn small`.

## Fatias

Cada fatia fecha sozinha: app de pé, Console intacto, conferência em 1366x768 e 1920x1080.

### Fatia 1 · Plataformas e botões Voltar (prioridade do dono)

- Cria `renderer/fork/desktop/desktop-shell.css` (tokens `--rcd-*`, foco, `.fk-back`, grade de Plataformas) e o `<link>` em `renderer/index.html` depois do `fork.css`.
- `recomp-hub.js`: `renderPlatformsTab` no layout do rascunho, com `all` como primeiro card e marcas mascaradas de área igual (helper `platMarkHtml(shelf)` sobre `platLogoOf`, cache de proporção); `renderLibraryTab:546` com `.fk-back`.
- Voltar em `store-ui.js:398`, `platform-hub.js:791`, `local-ui.js:661` (só a seta no Console), `achievements-ui.js:108` e `:140`.
- Fica de fora: menu lateral, Início, demais telas, a grade carrossel do `platform-hub` (só o Voltar dele muda).
- **Pronto quando:** `grep -rn "← " renderer/fork --include=*.js` não acha botão (só dicas de teclado `← →` nas barras de atalho, que ficam); `grep -c "fkc-console-theme\|^\.fk-btn" renderer/fork/desktop/desktop-shell.css` só acha os `:not(...)`; todo seletor do arquivo começa por `.rc-shell`, `.fk-platform-hub` ou `body:not(.fkc-console-theme)`; `node --check` nos 5 JS alterados; nenhum peso acima de 600 no arquivo novo; marca de plataforma sem cor própria (só `--rcd-ink2`/`--rcd-ink`); Console abre Jogos Locais com o botão de sempre.

### Fatia 2 · Casca e telas do recomp-hub (Início, Biblioteca, Notícias)

- Menu lateral (ativo creme, contagem, fixados com miniatura, rodapé Guia rápido, Modo Console, Configurações), sino, selo de versão.
- Cabeçalho de página padrão (`h1` + linha de resumo + ações à direita), `.btn`, `.btn.ic-only` com `aria-label`, chips.
- Início (herói, "Voltar a jogar", "Favoritos" com "Ver tudo"), Biblioteca completa (filtros, busca, ordenação, grade), Notícias (lista e leitor).
- Remove os 3 pesos acima de 600 do `recomp-hub.js` e os sobrescreve no `desktop-shell.css`.
- Fica de fora: Jogo, Conquistas, Configurações, Atividade, Capturas, Loja.

### Fatia 3 · Jogo, Conquistas e Configurações

- `desktop-game.css`: tokens `--fkd-*` remapeados para a paleta creme, `--fkd-accent` fora; chips neutros para Favorito, Save no Cofre e status (`desktop-game-menu.js`, `desktop-game-tabs.js`).
- Conquistas no layout do rascunho, escopado em `.rc-shell` (o Console tem 22 regras `.oa-*`).
- Configurações (`desktop-settings.css`, `.fkds-*`): navegação de seções, painéis, segmentado e toggles do rascunho.

### Fatia 4 · Atividade, Capturas e Loja, mais a varredura final

- Atividade, Capturas (chips por jogo, grupos por data, marca de plataforma mascarada) e Loja (cabeçalho, ações, Repacks) no visual da casca.
- Varredura no escopo Desktop: pesos acima de 600 (75 no `fork.css`, 9 no `store-ui.js`, 1 no `dashboard.js`), `box-shadow` com cor de acento (10 no `fork.css`), `--fk-card-glow`, travessão conectivo em texto de tela.
- Conferência das 10 telas contra `depois\*-1366.png` e `depois\*-1920.png`.

## Riscos

1. **Console herdando CSS.** Mitigado pelo arquivo novo com prefixo obrigatório. Na fatia que mexer em `.oa-*`, `.fk-cap*`, `.fk-act*` ou `local-ui.js`, abrir o Console e passar pela tela correspondente.
2. **Motor de controle no Desktop.** `recomp-hub.js:1280` e `:1358` navegam por `.fk-pad-focus` e pelos `data-*`. Mudar a ordem do DOM da grade (o card `all` vira o primeiro) muda o índice de foco inicial: conferir com controle.
3. **Assinatura de re-render.** `platform-hub.js:521` recalcula por `sig`; o recomp-hub re-renderiza no `FORK_UPDATER.onChange`. O cache de proporção dos logos tem que ser de módulo, senão cada render dispara `Image()` de novo.
4. **Logo sem PNG.** Plataforma sem arquivo cai em `pc.png` hoje (`PLAT_LOGO_MAP[k] || 'pc.png'`): o PC aparece no lugar de um sistema desconhecido. Na fatia 1, sistema sem entrada no mapa usa o nome curto em texto, não `pc.png`.
5. **Arte de card personalizada.** `platform-hub.js:551` respeita `meta.cardArt`; a grade do recomp-hub não. Se o dono usa arte própria de plataforma, decidir se ela vence a marca (pergunta para a fatia 1, não bloqueia: padrão é a marca).
6. **Checagem da 1.24.0.** Nenhuma edição antes de ela terminar; a fatia 1 começa sobre a pasta já liberada.

## Verificação

Não há suíte de testes nem `typecheck` no `package.json` (scripts: `start`, `windowed`, `dist`, `release:*`). Prova por fatia: `node --check` em cada JS alterado, os greps do "Pronto quando", e a passada visual do `eng-teste` no Electron em 1366x768 e 1920x1080, Desktop e Console.
