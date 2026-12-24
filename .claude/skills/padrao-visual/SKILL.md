---
name: padrao-visual
description: 'Mantém o visual do Orbitals: tokens do tema Console, pesos de fonte, estado por fundo e cor, anel de foco, escala de TV e densidade do modo Desktop, texto de interface em pt-BR. Use ao criar ou alterar tela, componente, CSS ou texto visível, no tema Console, no modo Desktop ou em notificação.'
---

# Padrão visual

Um sistema visual só, com dois modos de densidade: **Console** (tela cheia, TV, controle) e **Desktop** (janela, mouse e teclado). O tema Padrão de hoje fica como está; não se aplica este padrão a ele, e não se mexe no visual dele de carona.

A fonte da verdade é o catálogo `guia.md` (tipografia, escala modular, glifos e ícones SVG do produto) combinado com o CSS existente: `renderer/fork/theme/console.css` e `console-b.css`. O protótipo aprovado do tema Console está citado no topo de `docs/TEMA-CONSOLE-PLAN.md`. Antes de criar classe, ícone ou cor, procure em `guia.md` e no CSS.

## Tokens

Declarados em `#forkHub.fkc-root` (`console.css`). Use a variável, nunca o valor solto.

| Token | Uso |
|---|---|
| `--fkc-u` | Unidade de escala: `calc(100vw / 1920)`. Medida em px do quadro de 1920 vira `calc(N * var(--fkc-u))`. |
| `--fkc-gutter` | Margem lateral (96 no quadro de 1920). |
| `--fkc-bg`, `--fkc-surface` | Fundo da página e superfície de cartão e botão. |
| `--fkc-ink`, `--fkc-ink-2` | Texto principal e secundário. |
| `--fkc-sel-bg`, `--fkc-sel-ink` | Item selecionado: fundo creme, texto escuro. |
| `--fkc-base`, `--fkc-caption`, `--fkc-body`, `--fkc-label`, `--fkc-h3`, `--fkc-h2`, `--fkc-display` | Escala tipográfica modular (×1,25) a partir de `--fkc-base: clamp(14px, calc(15 * var(--fkc-u)), 20px)`. Detalhes em `guia.md`. |

Cor nova só entra como token novo no mesmo bloco, com comentário do uso. As cores dos botões do controle (A verde, B vermelho, X azul, Y amarelo) são exclusivas dos glifos do rodapé.

## Regras que valem nos dois modos

1. **Peso de fonte:** texto 400, rótulo e nome de cartão 500, título e número grande 600. Nada acima de 600.
2. **Estado por fundo e cor de texto.** Selecionado = `--fkc-sel-bg` com `--fkc-sel-ink`. Hierarquia por peso e tamanho.
3. **Sem barra colorida** ao lado de título, item ou seleção, e **sem sombra colorida** em volta de botão, chip ou ícone (no escuro vira halo).
4. **Foco visível**, no Console e no Desktop, é o anel de 3 px com faixa escura dos dois lados, na cor que o perfil escolheu (`docs/COR-DO-SELETOR-PLAN.md`; branco é o padrão). Use sempre as variáveis de `renderer/fork/util/anel.css` (`outline: var(--fk-anel-linha); outline-offset: var(--fk-anel-vao); box-shadow: var(--fk-anel-faixa)`), nunca uma cor escrita à mão: um teste reprova. Não esconda o anel sem pôr outro igual no lugar; não crie um segundo anel por cima (já houve anel duplo, corrigido).
5. **Raio:** pílula (`999px`) para seção, aba, chip e ícone; `calc(14 * var(--fkc-u))` para botão retangular e cartão pequeno; `calc(16 a 18 * var(--fkc-u))` para cartão grande.
6. **Movimento:** só `background-color`, `color`, `transform` e `opacity`, até ~200 ms. Respeite `body.perf-low`, `body.perf-handheld` e `body.reduce-motion` (bloco "[FORK] Respect the app's own Performance" do `fork.css`): nesses modos, sem `backdrop-filter`, `blur` nem animação.
7. **Ícone:** SVG de traço, `stroke="currentColor"`, padronizado em `FORK_CONSOLE.ICONS` (`renderer/fork/theme/console.js`) e documentado em `guia.md`. Zero emojis Unicode. Contadores de jogos usam `ICONS.game` + número (com `"N jogos"` no `aria-label`). Nada de logotipo de marca de terceiros desenhado à mão; logos de plataforma vêm de `renderer/fork/logos/` via `FORK_CONSOLE.platLogo`.
8. **Texto de interface** em pt-BR, curto, com verbo no botão ("Abrir jogo", "Matéria completa"). Sem travessão como conectivo. Não traduza nem reescreva texto do upstream: o rótulo do fork mora em `renderer/fork/` (por exemplo `brand/upstream-labels.js`).
9. **Capa no modo Desktop** tem um tamanho só em todas as telas: use os tokens `--rcd-cover-*` (`guia.md`, 3.10); largura em px, `minmax()` próprio ou `@media` para capa reprova.
10. **Arte de jogo** sob texto precisa de contraste: use o véu/fundo que o tema já aplica sobre a arte; texto direto sobre capa clara reprova.
11. **Tela ou aba vazia** usa `FORK_CONSOLE.emptyState({ icon, title, text, action })` (`console.js`, CSS `.fkc-empty` em `console.css`): centralizada no espaço que sobra da tela, ilustração do controle em órbita com o ícone do contexto num selo, título curto, uma linha de texto e até duas ações. Dentro de painel, lista ou seção (notificações, perfil, filtro) use `compact: true`. Carregando não é vazio: mantém o aviso de carregamento. Nunca uma linha solta logo abaixo das abas. Resumo de aba sem conteúdo é ícone (`ICONS.none`) com o texto no `title`/`aria-label`, não frase.

## Console (tela cheia, TV)

- Quadro de 1920 escalado por `--fkc-u`; escala base `--fkc-base` (piso de 14 px em 768p, 15 px em 1080p); alvo mínimo de 44 px.
- Todo item navegável tem `data-fx` (e `data-fx-group` quando faz parte de uma fileira) para o motor de foco achar.
- Rodapé de comandos com glifo do botão + rótulo curto, alimentado pelo contexto do foco; escala própria (`--fkc-foot`).
- Conferir em 1366x768 (HD, a maioria) e em 1920x1080.

## Desktop (janela, mouse e teclado)

- Mesmos tokens de cor, fonte e peso. Muda só densidade e escala: texto de corpo de 14 a 16 px, lista e grade compactas, alvo mínimo de 32 px, espaçamento menor que o da TV.
- Estado de `:hover` e `:focus-visible` em todo elemento clicável. O `:hover` usa a superfície um tom acima, nunca a seleção creme (seleção é só do item escolhido).
- A escala do Desktop é um token próprio (por exemplo `--fkd-u` no bloco do modo), não o `--fkc-u` da TV.
- Conferir com a janela em 1280x720 e maximizada em 1920x1080.

## Passos

1. Leia o trecho do `console.css` (ou do CSS do modo Desktop, quando existir) que cobre a tela. Pronto quando: você sabe quais classes e tokens vai reusar.
2. Escreva o CSS no arquivo do modo (`renderer/fork/theme/`), com prefixo do modo (`.fkc-` Console, `.fkd-` Desktop, `.fkn-` notificação). Nada em `fork.css` que só sirva a um modo.
3. Rode `nao-regressao` e olhe os prints das telas tocadas nos dois tamanhos do modo. Pronto quando: o relatório cita os prints olhados e nenhum item fere as regras 1 a 10.
