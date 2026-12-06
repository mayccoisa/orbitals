---
name: modal-input-isolation
description: Contrato obrigatório para criar ou editar qualquer modal, overlay, popup, lightbox, editor ou tela sobreposta no Boxshelf — o controle (gamepad), o teclado, o mouse e o foco devem afetar só a camada do topo, nunca a de baixo. Use sempre que criar/alterar um .fk-modal-backdrop, um handler de input (key/pad/wheel/pointer) ou um botão que abre/fecha camada ou chama o upstream (Settings, Details, jogar, Guia).
---

# Isolamento de input em modais e overlays

**Regra de ouro:** num dado instante existe **um único dono do input** — a camada do topo.
Nenhum botão, tecla, scroll, clique ou foco pode chegar à camada de baixo, nem no frame em que a
modal abre, nem no frame em que ela fecha.

## 1. Como o input chega hoje (leia antes de mexer)

| Fonte | Caminho | Quem decide |
|---|---|---|
| Teclado | `keydown` em `renderer/app.js` → `if (FORK_HUB.isOpen()) FORK_HUB.key(e)` → `manager.key()` | `getTopModal()` (último `.fk-modal-backdrop` do DOM) |
| Gamepad (Chromium) | `pollBody()` em `app.js` a cada frame → `FORK_HUB.pad(gp, t)` → `manager.pad()` | idem; estado de borda em `padState.btns` |
| Roda do mouse | listener `wheel` em captura no `manager.js` | bloqueia fora de `.fk-modal-body` |
| Ponteiro | `pointerdown` da cena 3D checa `FORK_HUB.isOpen()` | o backdrop cobre a tela |
| Controle dentro do jogo | `padwatch` (PowerShell/XInput) → linhas `BTN` → janela `home.html` | **o jogo também lê o controle** (ver §9) |

`manager.js` é o **único roteador**. Módulos do fork não registram `keydown`, `keyup`,
`gamepadconnected` nem fazem polling de `navigator.getGamepads()` por conta própria.

## 2. Vazamentos já encontrados neste código (não repita)

1. **Clique fantasma ao abrir** — a modal aberta pelo Quick Menu do upstream (botão A) recebe o
   mesmo A: `padState.btns[0]` estava `false` porque o manager não era chamado enquanto o hub
   estava fechado, então no 1º frame `pressed && !btns[0]` dispara `activateFocused()` e clica o
   botão principal da modal sozinho.
2. **Direção "herdada"** — `padState.h/v/hT/vT` são compartilhados entre hub e modal: abrir com o
   direcional segurado faz a seleção andar dentro da modal na hora.
3. **Texto digitado embaixo** — com modal aberta, `key()` retorna `true` para teclas não mapeadas
   **sem `preventDefault()`**; se o foco do DOM ficou no campo de busca da grade, as letras/Espaço
   entram nele. `Tab` move o foco para elementos embaixo da modal.
4. **Modal esquecida ao chamar o upstream** — `closeVisualOnly()` fecha o hub mas **não** fecha os
   `.fk-modal-backdrop`. Abrir Configurações/Detalhes/Jogar de dentro de uma modal deixa a modal no
   DOM → `isOpen()` continua `true` → o Settings do upstream não recebe teclado nem controle.
5. **Fechar por fora do contrato** — botões "Fechar" que fazem `back.remove()` direto pulam o
   cooldown, a limpeza de estado do módulo (`state.editorOpen`, `modalEl`) e a devolução de foco.
6. **`_fkHandleAction` incompleto** — no ramo de gamepad só esquerda/direita são repassadas; cima,
   baixo e analógico direito são engolidos (a modal não navega nem rola no controle).

## 3. Contrato de uma modal do fork (como está implementado)

Peças (todas em `renderer/fork/`):

| Peça | Arquivo | O que faz |
|---|---|---|
| `FORK_MODAL` | `util/modal.js` (carregado antes dos outros) | Fonte única de "quem está no topo" (`top()`), `syncInert()`, `closeAll()`, `guardHandoffs()` e o helper `open()` para modais novas |
| `MutationObserver` | `layouts/manager.js` (`installModalIsolation`) | Toda vez que um `.fk-modal-backdrop` entra ou sai do `<body>`: `syncInert()`, rearma o controle (`padRearm`), cooldown, tira o foco do DOM de baixo, foco inicial na nova camada |
| Roteador | `layouts/manager.js` (`key`, `pad`) | Só a camada do topo recebe; ver §4 |
| Gancho no upstream | `renderer/app.js`, logo após `BS_FORK_BRIDGE` | `FORK_MODAL.guardHandoffs(bridge, ['launchGame','openDetails','openSettings','focusShelfGame'])` |

Toda modal do fork precisa:
1. Ser um elemento `.fk-modal-backdrop` **filho direto do `<body>`** (`document.body.appendChild`).
2. Ter `back._fkClose` que remove o elemento **e** limpa o estado do módulo (`modalEl = null`,
   `state.editorOpen = false`…). Botões "Fechar" e clique no fundo chamam `back._fkClose()`, nunca
   `back.remove()` direto.
3. Opcional: `back._fkHandleAction(act) => boolean` para navegação própria. Recebe
   `left/right/up/down/ok/back/x/y/lb/rb/scroll-up/scroll-down`; retornar `false` deixa o
   comportamento padrão agir (foco espacial, rolagem, `back` fecha).
4. Modal nova: prefira `FORK_MODAL.open({ html, ariaLabel, onAction, onClose })`, que já cumpre 1–3.

```js
const back = FORK_MODAL.open({
  ariaLabel: 'Confirmar restauração',
  html: `<div class="fk-modal"><div class="fk-modal-body">${FORK_ESC(texto)}
           <button class="fk-btn primary" data-ok>Restaurar</button></div></div>`,
  onClose: () => { state.confirmOpen = false; }
});
back.querySelector('[data-ok]').addEventListener('click', () => { back._fkClose(); restaurar(); });
```

Observações:
- `inert` resolve de uma vez foco, `Tab`, clique e leitor de tela na camada de baixo. O
  `syncInert()` marca o que ele mesmo travou (`data-fk-inert`) e só destrava isso — um `inert`
  colocado pelo upstream continua.
- `FORK_HUB.isOpen()` é verdadeiro sempre que existir uma camada do fork no `<body>`, mesmo com a
  prateleira 3D ativa: o `app.js` então entrega teclado e controle ao roteador do fork.

## 4. Regras do roteador (`manager.js`)

1. **Arme na soltura (anti clique-fantasma).** Implementado com `padRearm` + `lastPadT` em `pad()`: no 1º frame após uma camada abrir/fechar, após voltar de um jogo/Settings ou após mais de 1 s sem ser chamado, os botões já pressionados contam como "segurados". Regras:
   - marque todos os botões atualmente pressionados como "segurados" (`padState.btns[i] = true`
     para cada `gp.buttons[i].pressed`) — ou exija que **todos** os botões sejam soltos
     (`_fkNeedsRelease`) antes de aceitar qualquer borda;
   - zere `padState.h/v/hT/vT`;
   - aplique cooldown (`ARM_MS`) para A/B/Start.
   - Faça isso também quando o hub é chamado pela 1ª vez depois de estar fechado (`pad()` deve
     sincronizar `padState.btns` em todo frame, inclusive quando não age).
2. **Teclado:** com camada aberta, **todo** `keydown` faz `preventDefault()` + `stopPropagation()`,
   exceto quando o alvo é `input/textarea/select` **dentro** da camada do topo. Ignore `e.repeat`
   para `Enter`/`Espaço`/`Escape` nos primeiros `ARM_MS` e ignore teclas que já estavam pressionadas
   no momento de abrir (guarde um `Set` de `e.code` em `keydown`/`keyup`).
3. **`Tab`/`Shift+Tab`:** ciclam só dentro da camada do topo (o `inert` já garante; não deixe
   passar o default se o `inert` não estiver disponível).
4. **Ações completas:** se a camada tem `_fkHandleAction`, repasse **todas** as ações
   (`left/right/up/down/ok/back/x/y/lb/rb/start/select` + analógico) e só caia no comportamento
   padrão (`moveFocusIn`, rolar `.fk-modal-body`) se ela retornar `false`. `back` (B/Esc) sempre
   fecha via `_fkClose` se a camada não consumir.
5. **Nada passa por baixo:** o ramo "tem modal" termina com `return` — nunca cai no `dispatchPad`
   do layout, nunca deixa o `app.js` processar o mesmo frame.
6. **Um botão, uma ação:** ao mapear um botão no fork, confira se o `app.js` também o trata
   (ex.: Home/Guia, Start, Select). O mesmo frame não pode abrir duas coisas.

## 5. Abrir/fechar e passar para o upstream

- Fechar **sempre** por `back._fkClose()` / `FORK_MODAL.close(back)`. Proibido `back.remove()` e
  `modalEl.remove()` soltos — o estado do módulo é limpo em `onClose`.
- Antes de chamar qualquer coisa do upstream pela ponte (`launchGame`, `openDetails`,
  `openSettings`, `openGuide`, `focusShelfGame`, trocar para `shelf3d`): **`FORK_MODAL.closeAll()`**
  e depois `closeVisualOnly()`. Depois disso `FORK_HUB.isOpen()` tem que ser `false`.
  Exceção decidida pelo dono (TELAS-ANTIGAS-PLAN, 06/12/2026): abrir jogo usa `closeHubForLaunch()`. O hub fica na
  tela até `#app.launching` e só então fecha. Enquanto espera, `isOpen()` segue `true` e `key()/pad()` engolem o input
  (blindagem), nunca agem. A escolha de build visível (`.buildpick.on`) sempre leva o input (`isOpen()` → `false`).
- Enquanto um painel do upstream estiver aberto (Settings, Details, Quick Menu, Find, museu,
  `mode !== 'browse'` no `app.js`), o fork **não** intercepta input: `FORK_HUB.isOpen()` retorna
  `false` ou `key()/pad()` retornam sem agir.
- Ao voltar do upstream (`onReturnFromGameOrPanel`), resincronize `padState` (regra 4.1) antes de
  aceitar input.
- Camada aberta de forma assíncrona (após `await` de IPC): confira se o contexto ainda é válido
  (o usuário não saiu/abriu outra coisa) antes de `open()`; se não, não abra.

## 6. Pilha de camadas

- Modal sobre modal (ex.: lightbox sobre a galeria, confirmação sobre o editor) é permitido: entra
  no `stack`, a de baixo fica `inert`, B fecha **só a do topo**.
- Nunca reaproveite um backdrop escondido com `display:none`: camada fechada sai do DOM.
  (`getTopModal` conta elementos no DOM; um oculto vira "modal fantasma" e trava o input.)
- `z-index`: camadas do fork acima do hub e abaixo dos toasts do upstream; use variáveis CSS
  (`--fk-z-modal`, `--fk-z-modal-2`) em vez de números soltos.

## 7. Mouse, toque e rolagem

- O backdrop cobre 100% da viewport (`position: fixed; inset: 0`), com `overscroll-behavior: contain`
  no `.fk-modal-body`.
- Clique no backdrop (fora do painel) fecha via `_fkClose`; clique dentro não propaga.
- A roda só rola `.fk-modal-body` (listener em captura já existe no manager — mantenha).
- O `pointerdown`/`pointermove` da cena 3D continua checando `FORK_HUB.isOpen()`.

## 8. Foco visual do controle

- O foco do controle (`.fk-pad-focus`) existe **só** dentro da camada do topo; ao abrir, limpe
  `.fk-pad-focus` da camada de baixo e ponha o foco inicial (`data-autofocus` > botão primário >
  primeiro focável).
- Ao fechar, a camada de baixo recupera o item que estava focado antes (guarde e restaure).

## 9. Overlay dentro do jogo (Guia/Home — `home.html`)

O jogo lê o controle direto pelo XInput/HID. **O Electron não consegue impedir** que o jogo receba
os mesmos botões que o menu. Consequências e regras:
- O menu só deve aceitar ações depois de o jogo estar **pausado** (tecla de pausa ou
  `suspendGame`). Se a pausa falhar, mostre isso no menu ("jogo não pausado") e não dispare
  ações destrutivas com um toque só (ex.: "Sair" exige segurar A ou confirmar).
- Ao fechar o menu, **espere todos os botões serem soltos** antes de retomar/despausar o jogo
  (senão o B que fechou o menu chega ao jogo).
- Aplique a mesma regra de "armar na soltura" na abertura: o botão Guia/Home que abriu o menu não
  pode virar "A" no primeiro item.
- Bloquear o controle para o jogo de verdade só com driver (ex.: HidHide) — fora do escopo, não
  tente simular com hooks de teclado.

## 10. Checklist de teste manual (obrigatório ao criar/editar uma camada)

Faça com **controle** e com **teclado**:
- [ ] Abrir a modal com A e manter A pressionado → nada é clicado dentro dela.
- [ ] Abrir pelo Quick Menu da prateleira 3D (A) → nada é clicado dentro dela.
- [ ] Abrir segurando o direcional → a seleção não anda sozinha.
- [ ] Com o foco no campo de busca da grade, abrir a modal e digitar → nada aparece na busca.
- [ ] `Tab` nunca sai da modal.
- [ ] B/Esc fecha só a modal do topo; a tela de baixo **não** volta um nível no mesmo toque.
- [ ] Modal sobre modal: B fecha só a de cima; a de baixo continua navegável.
- [ ] De dentro da modal: Jogar, Detalhes, Configurações → a modal some e o upstream recebe
      teclado e controle normalmente.
- [ ] Voltar do jogo/Settings → o primeiro toque não dispara nada inesperado.
- [ ] Roda do mouse sobre o fundo da modal → a tela de baixo não rola.
- [ ] Fechar pelo botão "Fechar" e pelo clique fora → mesmo resultado que B (estado limpo, foco
      devolvido).
- [ ] No jogo: abrir o Guia, navegar e fechar → o personagem não pula/atira com os botões do menu
      (com pausa funcionando) e o menu avisa quando não conseguiu pausar.
