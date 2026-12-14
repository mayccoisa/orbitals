# Modo Desktop · decisões e fatias

Iniciativa: o Orbitals passa a ter dois modos, como o Playnite.

- **Console**, em tela cheia pelo controle. Desde 14/12/2026 o app abre no modo de "Abrir o Orbitals em", com **Desktop** como padrão (ver `HOME-FOCO-NO-JOGO-PLAN.md`, fatia 2b).
- **Desktop**, em janela com mouse e teclado, usa o layout com o menu lateral.

Branch: `feat/modo-desktop`. Decisões com o dono em 30/11/2026.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Sempre abre no Console**, mesmo que da última vez tenha ficado no Desktop. | Dono |
| D2 | **O Desktop é o layout do menu lateral** (`recomp-hub`). A Prateleira 3D continua como extra, pelo menu lateral. O layout "Hub no Topo" (`platform-hub`) deixa de existir. | Dono |
| D3 | **O Desktop sai da tela cheia** e mostra a barra do Windows. A janela volta ao tamanho e lugar da última vez em Desktop (`<userData>/desktop-window.json`); na primeira vez, maximizada. Voltar ao Console volta à tela cheia. | Dono |
| D4 | **A troca fica em três lugares:** "Modo Desktop" no Guia (no Console, fora de jogo), "Modo Console" no menu lateral do Desktop e "Modo: Desktop / Console" em Configurações. | Dono |

## O que mudou (fatia 1, sem commit)

- **`main.js`:** depois de carregar o config, `ui.forkTheme = 'console'` (D1).
- **`main/fork/index.js`:** IPC `fork:mode:window` (D3). Antes da tela cheia, desmaximiza; maximizada, o Windows ignora o pedido. Lugar salvo num monitor que sumiu é ignorado.
- **`manager.js`:**
  - a troca feita pela pessoa (`setTheme(id, true)`) ajusta a janela;
  - entrar no Desktop abre o menu lateral;
  - `setLayout('platform-hub')` vira `recomp-hub`;
  - o seletor de layout mostra só Menu lateral e Prateleira 3D.
- **Abertura do app:** `platform-hub.js` saiu do `index.html` (60 KB a menos). O arquivo ainda existe e vai embora numa limpeza.
- **Telas:** Guia (`home.js`) com Modo Desktop / Modo Console; menu lateral com "Modo Console" no lugar de "Trocar Layout (L)"; a linha de Configurações renomeada para "Modo".
- **Testes e roteiro:**
  - os testes que usavam o Hub no Topo passaram para o menu lateral;
  - cinco casos `pad-hub-*` saíram do roteiro, porque repetiam os `pad-lateral-*`;
  - três casos passaram a rodar no menu lateral.

## Verificado

- `scripts/checar.mjs`: tudo ok.
- No app isolado:
  - abre no Console mesmo com Desktop salvo;
  - "Modo Desktop" vai para o menu lateral, maximizado com a barra do Windows (1920×1032);
  - "Modo Console" no menu lateral volta à tela cheia (1920×1080).

## Fora desta fatia

- Apagar `platform-hub.js` e o CSS dele.
- O Guia só mostra Modo Desktop fora de jogo.
- O ROG Ally (tela de 7") ainda não foi testado no Desktop.

**Próximo passo:** o dono testa no PC e no Ally.
