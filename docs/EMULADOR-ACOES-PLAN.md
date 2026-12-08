# Plano — Ações e Remapeamento de Emuladores no Modo Guia

Iniciativa para permitir que o Orbitals reconheça quando um emulador está em execução, exiba ações dedicadas de emulação no **Guia em jogo** (Salvar estado, Carregar estado, Trocar slot e Acelerar / Fast-Forward) e permita ao usuário **remapear os atalhos de cada emulador** direto nas Configurações.

## Decisões fechadas (grilling 08/12/2026)

1. **D1 — Ações de emulador no Guia:**
   - **Salvar estado** (`save`)
   - **Carregar estado** (`load`)
   - **Trocar slot de save state** (`slotPrev`, `slotNext`)
   - **Acelerar / Fast-Forward** (`fastForward`)
2. **D2 — Remapeamento:**
   - Tela em **Configurações → Controle → Emuladores → Atalhos dos emuladores** (disponível nos modos Desktop e Console via modal unificada `FORK_EMU_HOTKEYS.openModal()`).
   - Organizada **por emulador** (`RetroArch`, `PCSX2`, `Dolphin`, `PPSSPP`, `DuckStation`, `Azahar`, `Eden / Yuzu`, `Cemu`, `RPCS3`), com padrões prontos, gravação de tecla por clique e botão **Restaurar padrão**.
3. **D3 — Exibição no Guia em jogo:**
   - Seção dedicada **`Emulador · <Nome>`** direto na aba **Início** do Guia (`renderer/home.js`), visível **somente quando um emulador estiver rodando** (`info.emuKind && info.emuKind !== 'other'`). Jogos de PC não exibem essa seção.

## Arquitetura (isolada em `fork/`)

- **`main/fork/emu-hotkeys.js`:**
  - Catálogo de emuladores suportados (`EMULATORS`) e padrões de atalhos (`DEFAULTS`: `pause`, `save`, `load`, `slotPrev`, `slotNext`, `fastForward`, `shot`).
  - Persistência assíncrona/atômica em `data/emu-hotkeys.json` (apenas overrides do usuário, validados por allowlist de formato de tecla).
  - `resolveFor(kind, systemOverrides)`: combina defaults do emulador + overrides salvos do usuário + overrides legados do sistema.
- **IPC (`main/fork/index.js` + `preload.js`):**
  - `fork:emuHotkeys:get` → retorna `{ emulators, actions, defaults, overrides, effective }`.
  - `fork:emuHotkeys:save` → salva override de um emulador `{ emuId, hotkeys }` e atualiza sessão ativa do `homemenu` se o emulador já estiver aberto.
  - `fork:emuHotkeys:reset` → limpa overrides de um emulador `{ emuId }` restaurando os padrões.
- **Ganchos mínimos no upstream (`main/homemenu.js`):**
  - Usa `emuHotkeys.resolveFor(kind, overrides)` em `hotkeysFor`.
  - Expõe `slotPrev`, `slotNext` e `fastForward` em `actionsFor` e `TOAST`.
  - Envia `emuKind` e `emuName` em `home:open`.
- **UI:**
  - `renderer/home.js`: seção `Emulador · <Nome>` na aba Início (mini-grid `Salvar estado / Carregar estado`, mini-grid `Slot anterior / Próximo slot`, ação `Acelerar (Fast-Forward)`).
  - `renderer/fork/settings/emu-hotkeys-modal.js`: modal Console Obsidian (`FORK_MODAL.open`) para escolher o emulador, gravar atalhos no teclado e restaurar padrões, ligada em `desktop-settings-native.js` e `console-settings.js`.

## Fatias

- **Fatia 1:** `main/fork/emu-hotkeys.js` + IPC em `main/fork/index.js` e `preload.js` + ganchos em `main/homemenu.js`.
- **Fatia 2:** Seção `Emulador` no Guia (`renderer/home.js`) + modal `emu-hotkeys-modal.js` ligada nas Configurações (Desktop e Console).
- **Fatia 3:** Testes unitários em `tests/fork/emu-hotkeys.test.js` + `wiring.test.js` + validação de regressão.
