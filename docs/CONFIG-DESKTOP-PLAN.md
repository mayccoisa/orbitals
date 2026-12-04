# Configurações do Modo Desktop · plano

Iniciativa: tela nativa de **Configurações** integrada à janela do Modo Desktop (`recomp-hub.js`), no estilo de duas colunas limpo (sub-navegação vertical à esquerda + cards agrupados com divisores, switches Aurora, botões pontilhados e acordeão de Registro de alterações à direita).

Decisões fechadas com o dono em 03/12/2026.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | A tela de Configurações abre **dentro do Modo Desktop** (mantendo a sidebar principal à esquerda com `Configurações` ativo), sem jogar para o overlay antigo do upstream. | Referência do dono |
| D2 | **8 categorias** na sub-navegação vertical: `Geral`, `Jogos e pastas`, `Atualizações e downloads`, `Enquanto joga`, `Aparência`, `Contas e integrações`, `Registro de alterações` e `Sobre`. | Dono (Q1) |
| D3 | Configurações específicas de emuladores e Prateleira 3D continuam no painel original do upstream, acessíveis por um botão claro em `Jogos e pastas` e em `Sobre` (zero duplicação/conflito de upstream). | Dono (Q2) |
| D4 | **Registro de alterações** lê todas as versões do `CHANGELOG.md` do Orbitals via handler IPC assíncrono (`fork:updater:changelog`), renderizando lista expansível (acordeão) com pílulas `Última versão` e `Instalado`, botão `Mostrar mais` e botão `Procurar atualizações`. | Dono (Q3) |
| D5 | Visual segue `guia.md` e `padrao-visual`: pesos ≤ 600, `tabular-nums`, zero emojis (ícones SVG `stroke="currentColor"`), switches Aurora `#3ddbb6`, cards escuros agrupados com divisores `1px`, foco visível `2px solid #fff`. | `padrao-visual` |
| D6 | Código isolado em `renderer/fork/desktop/desktop-settings.js` e `renderer/fork/desktop/desktop-settings.css`, carregado sob demanda quando o usuário abre Configurações no Desktop. | `fork-conventions` |

## Ordem das fatias

| Fatia | Escopo | Par de teste |
| --- | --- | --- |
| 1 | Back-end: parser de todas as versões do `CHANGELOG.md` em `main/fork/auto-updater.js`, handler IPC `fork:updater:changelog` em `main/fork/index.js` e `preload.js`, teste unitário. | A |
| 2 | Front-end: `renderer/fork/desktop/desktop-settings.js` + `desktop-settings.css` com as 8 seções completas, switches reais conectados aos módulos do fork (`localLib`, `updater`, `consoleBoot`, `captures`, `achievements`, `steamDownloads`, `musicHub`, `discordHub`, `hubSync`), acordeão do `CHANGELOG.md` e integração na aba `settings` de `recomp-hub.js`. | A |

## Ambiente de teste

`dev-tema.bat` (alternando para Modo Desktop) ou `npm run windowed`, validando em `1280×720` e `1920×1080`, mais testes unitários via `ELECTRON_RUN_AS_NODE=1` (`tests/fork/updater.test.js`, `tests/fork/wiring.test.js`, `tests/fork/input.test.js`).
