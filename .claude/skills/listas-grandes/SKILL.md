---
name: listas-grandes
description: Padrão obrigatório para telas que mostram muitos itens (jogos, capturas, promoções, notícias, conquistas, resultados de busca). Só o que está na tela, mais uma margem, existe no DOM, com a altura total preservada, o foco do controle sempre vivo e capas carregadas com o item. Use ao criar ou alterar qualquer grade, lista ou carrossel que possa passar de ~120 itens.
---

# Listas grandes: só o que está na tela

## Por que existe
A Biblioteca › Todos os jogos montava os 3000 quadros de uma vez: 1,3 s para abrir e o D-pad com
28 ms nos piores passos. Desenhando só as linhas na tela, abriu em 296 ms e o passo caiu para 6,5 ms
(01/12/2026). Numa TV, cada tela que monta milhares de itens repete esse travamento.

## A regra
1. **Conte o pior caso real**, não o do PC de teste. De onde vêm os itens e qual o máximo? (3000 jogos,
   a galeria inteira de capturas, todas as promoções da API, todas as conquistas de todos os jogos).
2. **Até ~120 itens:** pode montar tudo, com capas `loading="lazy" decoding="async"`.
3. **Acima disso, escolha um:**
   - **Grade ou lista que rola:** use `renderer/fork/theme/console-vgrid.js` (`FORK_VGRID.attach`).
     É o padrão; não escreva outro.
   - **Carrossel com um item em foco:** só a janela em volta do foco, como `console-lib3d.js`
     (15 caixas, `SIDE = 7`).
   - **Feed que vem da rede ou do disco aos poucos:** página no main process (`offset`/`limit`) e
     "carregar mais" quando o foco chega perto do fim. Nunca peça tudo para depois cortar no renderer.
4. **Dados podem ser todos; o DOM não.** Ordenar, filtrar e contar usam a lista inteira em memória;
   só o desenho é por janela.

## Como usar o `FORK_VGRID`
```js
const vg = root.FORK_VGRID.attach({
  grid,            // o container da grade (CSS grid), vazio
  scroller,        // o elemento que rola
  count,           // quantos itens existem
  tileHtml: i => '…',                  // o HTML do item i (com data-gi="i")
  onTiles: els => els.forEach(fillCover), // itens que acabaram de entrar
  focusedIndex: () => índice em foco ou -1
});
// depois de cada passo do D-pad (antes da rolagem alcançar o foco):
vg.sync();
// para focar um item que pode estar fora da janela (voltar ao mesmo jogo):
const el = vg.tile(i); engine.focus(el);
// ao trocar de tela ou redesenhar:
vg.destroy();
```
Use `FORK_VGRID.MIN` (120) para decidir. Abaixo dele, monte tudo como antes.

## O que o padrão garante (não quebre)
- **Altura total preservada** (padding em cima e embaixo): a rolagem e a posição de cada item não mudam.
- **Itens que continuam na tela nunca são recriados.** Só entram e saem pelas pontas. Recriar o item
  em foco tira o foco do controle.
- **Janela em volta do foco, além da rolagem.** O D-pad segurado anda mais rápido que o
  `scrollIntoView`; por isso `sync()` em cada passo.
- **Clique por delegação** num ouvinte só no container (`closest('[data-gi]')`), porque os itens
  entram e saem.
- **Capas entram com o item** (`onTiles`), e não por `IntersectionObserver` de todos os itens.
- **Grade nova começa do topo** (outra ordem, outra plataforma).
- Quem procura um item por seletor (`[data-gi="…"]`, `data-fx-id`) precisa de `vg.tile(i)` antes,
  porque o item pode não existir no DOM.

## Como provar
- `node scripts/perf/medir.mjs --so interacao`: `grade_3000_ms`, `dpad_med_ms`, `dpad_p95_ms` e
  `longtasks_20_passos`. A régua conta os jogos pelo título da grade ("3000"), não pelos quadros no DOM.
- Roteiro com dados sintéticos (como em `scripts/perf/interacao.js`): D-pad segurado até o último item,
  rolar com o mouse até o meio e voltar, abrir um item longe do topo e voltar a ele, ordenar.
- Quadros no DOM depois de abrir: dezenas, não milhares.

## Telas e o estado delas
Mantenha esta tabela atualizada ao mexer numa tela de lista.

| Tela | Pior caso | Como desenha |
| --- | --- | --- |
| Biblioteca › grade (plataforma, Todos os jogos, Favoritos) | 3000+ jogos | `FORK_VGRID` a partir de 120 |
| Biblioteca › Capas 3D | 3000+ jogos | janela de 15 caixas (`console-lib3d.js`) |
| Coleções › uma coleção | a biblioteca inteira (preset de gênero) | `FORK_VGRID` a partir de 120 (`attr: 'data-cgi'`) |
| Perfil › Cofre de saves | 500+ jogos com saves | `FORK_VGRID` a partir de 120 (`attr: 'data-mi'`, slots livres no fim) |
| Loja › promoções e lista de desejos | 240 da lista de desejos | todos; `FORK_VGRID` a partir de 120 (`attr: 'data-gv'`) |
| Notícias | 48 | limite no main (`news.js`) |
| Capturas › galeria | todos os prints do disco | página de 24 no main; a leitura da pasta fica em cache 5 min e cai a cada print novo |
| Conquistas › lista de jogos | biblioteca inteira | página de 18 no main |
| Conquistas › detalhe de um jogo | 100+ conquistas | página de 40 no main; "Mostrar mais" acrescenta a próxima |
| Busca | biblioteca inteira | 48 resultados |
| Desktop › página do jogo › Conquistas | 1000+ conquistas de um jogo | página de 40 no main (filtro e ordem lá); "Mostrar mais" acrescenta a próxima |
| Desktop › página do jogo › Capturas | todos os prints do jogo | página de 36 no main; "Mostrar mais" acrescenta a próxima |
| Notificações | 100 | limite no main |
| Início | trilhos | 10 por trilho |
| Apps › Arquivos | 20.000 itens numa pasta (limite no main) | `FORK_VGRID` a partir de 120 (`attr: 'data-fi'`) |
