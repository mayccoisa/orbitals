# Importação Local, Ícones de Executável e Capas Customizadas · plano

Iniciativa: trazer para o Orbitals Game o fluxo de importação manual de jogos do Playnite (seleção de `.exe` avulso ou varredura de pasta com revisão) combinado com extração automática de ícone do `.exe`, card composto bonito quando não houver capa, e troca visual de capa/ícone (online ou arquivo local).

Decisões fechadas com o dono em 03/12/2026.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | Jogos adicionados por `.exe` avulso ou pasta avulsa entram todos em **Jogos Locais** (uma única biblioteca, sem fragmentar com `Custom` do upstream). | Dono (recomendado) |
| D2 | Quando um jogo não tiver capa vertical (`art.front`), o card exibe um **card composto** com o ícone extraído do `.exe` centralizado sobre fundo escuro derivado da cor dominante do ícone (nunca esticar o ícone). | Dono (recomendado) |
| D3 | A troca manual de capa/ícone no jogo oferece **busca online por nome** (Steam / SteamGridDB com grade de miniaturas) **e escolha de imagem local do PC** (`.png`, `.jpg`, `.webp`). | Dono (recomendado) |
| D4 | **Segurança IPC:** seleção de `.exe`, pasta avulsa e imagem local usa sempre `dialog.showOpenDialog` no main process; caminhos confirmados na tela de revisão passam por `isInside()` contra a pasta escolhida pelo diálogo, nunca por caminho arbitrário do renderer. | `ipc-security` |
| D5 | **Performance:** extração de ícone usa `app.getFileIcon(exePath, { size: 'large' })` assíncrono do Electron com paralelismo limitado (`mapLimit`), cache em `<userData>/local-icons/<id>.png` + `index.json` lido na memória (`iconFor` síncrono e sem I/O no `buildLibrary`). Cor dominante calculada direto no bitmap RGBA em JS puro, sem spawn de PowerShell. | `electron-performance` |
| D6 | A camada de arte segue prioridade: **escolha manual do usuário > capa local na pasta (`cover.*`, `folder.*`, `boxart.*`) > Steam / SteamGridDB (`auto-art`) > card composto com ícone do `.exe`**. | Consistência com `auto-art.js` |

## Ordem das fatias

| Fatia | Escopo | Par de teste |
| --- | --- | --- |
| 1 | Back-end: `main/fork/exe-icon.js` (extração assíncrona + cor dominante + cache em disco), adição de `.exe` avulso e scanner de pasta com candidatos em `local-library.js`, canais IPC em `index.js`/`preload.js`, testes unitários. | A |
| 2 | UI (Desktop e Console): botões **Adicionar jogo (.exe)** e **Escanear pasta** com tela de revisão de candidatos em `local-ui.js`; card composto com ícone do `.exe` + cor dominante em `lazy-covers.js`, `recomp-hub.js` e `console-library.js`. | A |
| 3 | Seletor visual de capa e ícone customizado (busca online Steam/SteamGridDB + imagem local do PC) no Perfil do Jogo (Desktop e Console). | B |
| 4 | Varredura de capas locais (`cover.jpg`/`folder.png`) + extração em lote de ícones para jogos locais já existentes + revisão de não-regressão. | B |

## Ambiente de teste

Usar `dev-tema.bat` (dados isolados em `dev-data\` via `ORBITALS_DATA_DIR`, sem tocar o `data\` real) + suíte unitária `ELECTRON_RUN_AS_NODE=1` (`tests/fork/exe-icon.test.js`, `tests/fork/wiring.test.js`, `tests/fork/input.test.js`).

## Próximo passo

Implementar **Fatia 1** e **Fatia 2** (Par A) e entregar ao dono para teste antes de seguir para o Par B (Fatias 3 e 4).
