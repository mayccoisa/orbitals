# Plano — Conquistas no Modo Guia (estilo Console Overlay)

Iniciativa para redesenhar a visão de conquistas do **Guia em jogo** (`renderer/home.html` + `renderer/home.js` + `renderer/home.css`) com layout de 2 colunas focado em controle, inspirado no Console Overlay 1.4.0 e alinhado à estética *Console Obsidian* (`guia.md`).

## Decisões fechadas (grilling 08/12/2026)

1. **D1 — Escopo:** Aplicar o novo layout de 2 colunas exclusivamente no fluxo **em jogo** (`Jogo aberto → Guia → Ver conquistas`). O catálogo completo fora do jogo (`achievements-ui.js` / `console-achievements.js`) permanece intacto.
2. **D2 — Ajuda em conquista pendente:** Coluna direita mostra detalhe completo da conquista focada + seção **Ajuda** com botão **`Buscar guia no navegador`** (o main process monta a URL `https://www.google.com/search?q=...` a partir de título do jogo + conquista sanitizados, seguindo `ipc-security`).
3. **D3 — Conquista desbloqueada + print salvo:** Coluna direita mostra detalhe completo (ícone colorido, raridade, data de desbloqueio) e, quando existir captura correspondente nas capturas recentes do Orbitals, exibe a prévia 16:9 com opção de ampliar em **modal/lightbox** dentro do Guia (`B` volta para a lista).
4. **D4 — Sequenciamento:** Implementar e validar o Guia de Conquistas primeiro em branch própria (`feat/guia-conquistas`); o rename da pasta e repositório (`meu-hub` → `orbitals`) fica para tarefa separada depois.

## Arquitetura e isolamento do fork

- **Lógica pura e testável em `renderer/fork/guide/guide-ach.js`:**
  - Classificação de tier (`platinum`, `gold`, `silver`, `bronze`) e ícones metálicos SVG.
  - Resumo de troféus do jogo (`earned`, `total`, `percent`, contagem por tier).
  - Filtros (`all`, `got`, `locked`) com rótulos em PT-BR (`Todas`, `Conquistadas`, `Pendentes`) e ordenação (`order`, `rarity`, `points`).
  - Casamento de print salvo (`findAchievementCapture`) cruzando nome do jogo + nome da conquista no arquivo ou janela de tempo (±120s do desbloqueio).
- **IPC seguro (`main/fork/index.js` + `preload-home.js`):**
  - Canal `guide:openAchSearch` recebe `{ gameTitle, achTitle }`, sanitiza tamanhos (`str(..., 120)`), monta estritamente `https://www.google.com/search?q=...` e chama `shell.openExternal`.
- **UI e navegação no controle (`renderer/home.html`, `renderer/home.js`, `renderer/home.css`):**
  - `body.in-ach .guide-shell` expande para layout console 2 colunas (~46% lista / ~50% painel direito) com foco de alto contraste.
  - Navegação no controle: `↑ / ↓` percorre a lista, `LB / RB` troca pílulas (`Todas`, `Conquistadas`, `Pendentes`), `Y` alterna ordenação, `→` ou `A` move foco / executa ação do painel direito (`Buscar guia no navegador` ou `Ver print em tela cheia`), `←` volta para a lista, `B` fecha lightbox ou sai de Conquistas.

## Fatias

- **Fatia 1:** Helper puro `renderer/fork/guide/guide-ach.js` + canal IPC `guide:openAchSearch` + `preload-home.js`.
- **Fatia 2:** Novo layout 2 colunas em `home.html` / `home.js` / `home.css`, incluindo painel direito contextual (resumo + detalhe + busca de guia + lightbox de print) e navegação completa no controle.
- **Fatia 3:** Testes unitários em `tests/fork/guide-ach.test.js` + validação de `tests/fork/wiring.test.js` e suíte do fork.
