# Correções v1.9.1 e Modal de Resumo de Jogatina

Iniciativa: correção de bugs reportados no PC de jogos (Overlay de FPS, Teclado Virtual no Guia, contador de Downloads espelhando Notificações, normalização de caminho 8.3 em `safe-path.js`) e redesign da Modal de Resumo de Jogatina no Tema Console.
Decisões fechadas com o dono em 27/11/2026.

## Decisões

| # | Decisão | Origem |
|---|---|---|
| D1 | **Overlay Nativo de FPS/Desempenho:** corrigir criação/Z-order da janela transparente (`alwaysOnTop: screen-saver` reaplicado no ciclo e no início de jogo, visível em todos os workspaces, logs em diagnóstico) e leitura de FPS em `RTSSSharedMemoryV2` (`dwLastForegroundAppProcessID` + filtro inteligente) com fallback para `MAHMSharedMemory` (MSI Afterburner, ignorando sentinela `FLT_MAX`). | Dono, 27/11 (Q1) |
| D2 | **Teclado Virtual no Guia:** corrigir `guideApi.showKeyboard()` em `renderer/home.js` (chamava `showTouchKeyboard`) e `callWorker('touchKbd', ...)` em `main/fork/system-guide.js` (chamava `sendCmd`), abrindo `TabTip`/`ITipInvocation` no Windows 11 com fallback para `osk.exe` e fechando o Guia (`close('resume')`) para não cobrir o teclado. | Dono, 27/11 (Q3 — recomendado) |
| D3 | **Contador de Downloads independente de Notificações:** separar a classe do selo de Downloads (`.fkc-tool-badge` / `[data-fk-steam-dl-badge]`) do seletor de `FORK_NOTIFICATIONS.updateBadges()` para que notificações nunca sobrescrevam o contador de downloads da Steam. | Dono, 27/11 (bug 3) |
| D4 | **Redesign da Modal de Resumo de Jogatina (Tema Console):** cartão editorial cinematográfico alinhado ao `guia.md` (banner hero desfocado + capa 3:4 + selo oficial de plataforma, título grande, chip de Save sincronizado, grade de 3 métricas com tempo acumulado total, barra de progresso % de conquistas no jogo e mini-galeria de até 3 capturas da sessão, mais ações `Ver capturas`, `Ver jogo` e `Continuar`). | Dono, 27/11 (Q2 — recomendado) |

## Fatias e verificação

1. **Fatia 1 (Bugs 3, 2 e safe-path):**
   - `renderer/fork/theme/console.js`, `renderer/fork/theme/console.css`, `renderer/fork/notifications/notifications-popover.js` (isolamento do badge de Downloads).
   - `renderer/home.js`, `main/fork/system-guide.js`, `main/fork/index.js` (abertura do Teclado Virtual via `showKeyboard` + `callWorker('touchKbd')`).
   - `main/fork/util/safe-path.js` (normalização `realpathSync.native` também para `appDataDir` e raízes protegidas, corrigindo `dev-seed.test.js` em caminhos 8.3).
2. **Fatia 2 (Bug 1 — Overlay FPS + Redesign Resumo de Jogatina):**
   - `main/fork/perf-overlay.js`, `main/fork/index.js` (Z-order, logs de diagnóstico, `RTSSSharedMemoryV2` + fallback `MAHMSharedMemory`, hook ao iniciar jogo).
   - `main/fork/index.js`, `renderer/fork/theme/console-notifications.js`, `renderer/fork/theme/console.css` (payload enriquecido + redesign editorial da modal pós-sessão).
3. **Verificação obrigatória:**
   - Todos os testes `tests/fork/*.test.js` passando (sem exceção).
   - `node --check` em todos os `.js` editados.
   - `scripts/perf/medir.mjs --so estatico` dentro do orçamento.
   - Inspeção visual da modal de resumo e barra superior em `1920×1080` e `1366×768` + teste ao vivo do teclado virtual e do overlay de FPS com jogo real neste PC.
