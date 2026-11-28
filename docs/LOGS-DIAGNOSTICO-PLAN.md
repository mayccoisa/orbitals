# Logs de diagnóstico · decisões e fatia 1

Iniciativa: qualquer travada ou saída estranha do Orbitals Game poder ser analisada só lendo o log.
Origem: em 28/11/2026 o dono escolheu **Fechar o Orbitals Game** (Guia → Ligar/Desligar) e o app não voltou
ao Windows: ficou uma tela escura e só o Gerenciador de Tarefas resolveu.
Decisões fechadas com o dono em 28/11/2026, por grilling em uma rodada.

## O que o log de hoje mostrou

`data\boxshelf.log` (texto) às 08:30:38 (11:30:38 UTC):

```
home menu (shelf): quitapp
Quit: Exit Boxshelf chosen in the Home menu
Quit: the Boxshelf window was closed
Exiting with code 0          <- 22 ms depois do clique
(silêncio até o dono reabrir o app às 08:32:14)
```

O processo principal disse que saiu, e a tela escura ficou. Não há registro de qual janela ou processo
sobrou, de quanto tempo cada etapa de encerramento levou, nem de como a sessão anterior terminou.
`logs\orbitals-events.jsonl` só tem `app.init`, `game.start` e avisos de conquistas. Nada de encerramento.
Windows: sem evento de driver de vídeo (Display/nvlddmkm) nem Application Hang entre 08:25 e 08:36.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | Fatia 1 cobre **encerramento + erros globais**. A trilha de ações do usuário (Home/Guia/IPC) fica para a fatia 2. | Dono, 28/11 |
| D2 | **Watchdog de 5 s**: se o app não terminar 5 s depois de `before-quit`, grava no log o que travou, devolve a barra de tarefas, destrói as janelas e força `app.exit(0)`. | Dono, 28/11 |
| D3 | Branch própria `feat/logs-diagnostico`, a partir da `main`. | Dono, 28/11 |
| D4 | Todo código novo em `main/fork/lifecycle-trace.js`; em `main/fork/index.js` só a criação e a chamada; `main.js` **não muda**. | `fork-conventions` |
| D5 | Os eventos vão para o JSONL existente (`logs\orbitals-events.jsonl`, espelhado em `data\logs`), com o nome `quit.*`, `window.*`, `process.*`, `app.previous_session`. | Reuso |
| D6 | `session-state.json` em `data\`: grava `running` ao iniciar, `quitting` no `before-quit` (com os pids dos processos filhos do Electron) e `exited` no `exit`. Na próxima abertura o app diz como a sessão anterior terminou e quem ainda estava vivo. É assim que um app morto pelo Gerenciador de Tarefas passa a deixar rastro. | Fatia 1 |

## Fatia 1

1. `lifecycle-trace.js`: `before-quit` (quem pediu, pela pilha; janelas abertas com visível/tela cheia/sempre no topo; processos do Electron), `will-quit`, `quit`, `window-all-closed`, `exit` (gravado de forma síncrona, porque depois dele nada assíncrono roda).
2. Tempo de cada etapa de `fork.stop()` e `fork.dispose()` (`quit.step`).
3. Erros globais no JSONL: `uncaughtException`, `unhandledRejection`, `child-process-gone`, `render-process-gone`, janela `unresponsive`, falha de carga de página e `console.error` do renderer (no máximo 40 por sessão).
4. `session-state.json` e o evento `app.previous_session` na abertura seguinte.
5. Watchdog de 5 s (D2).
6. Testes em `tests/fork/lifecycle-trace.test.js`.

Fora da fatia 1: trilha de ações do usuário, IPC, abrir/fechar telas, espelhar o `boxshelf.log` inteiro no JSONL, tela de leitura de logs no app.

## Ambiente de teste

Sem tela nova. Teste manual: abrir o app, Guia → Ligar/Desligar → **Fechar o Orbitals Game**, e ler as linhas `quit.*` no fim de `logs\orbitals-events.jsonl`. Para provocar o watchdog: `ORBITALS_QUIT_WATCHDOG_MS=1` abre e fecha o app já com o limite mínimo.

## Estado da fatia 1 (28/11/2026)

Código e testes prontos na branch `feat/logs-diagnostico`, **sem commit** (aguarda aval do dono). Validado no app
com `ORBITALS_DATA_DIR` temporário: saída normal (trilha completa, `previous_session: clean`), watchdog com
`ORBITALS_QUIT_WATCHDOG_MS=1` (forçou em 129 ms, `forced: true`) e `taskkill /F` (`killed-or-crashed`).

Correções da revisão: as linhas do encerramento eram gravadas de forma assíncrona e se perdiam na saída (só
`quit.requested` e `quit.process_exit` chegavam ao disco). Agora ficam em memória (`recordDeferred`) e vão ao disco
num único append síncrono no `exit` ou no watchdog (`flushSync`); `quit.requested` vai direto, para sobreviver a um
kill. O estado não herda mais campos da sessão anterior; a pilha guarda 3 quadros; `uncaughtExceptionMonitor` no
lugar de `uncaughtException`; saída forçada marca `prevForced` e `warn` na abertura seguinte.
Custo medido do arquivo de estado: 20 gravações, 10 a 43 ms no total por sessão (início + etapas + exit).

Dono, falta validar na TV: Guia → Ligar/Desligar → Fechar o Orbitals Game, e ler o fim de
`logs\orbitals-events.jsonl`. Se a tela escura voltar, as linhas `quit.requested` (janelas abertas, processos do
Electron), `quit.step` (tempo de cada etapa), `quit.watchdog_timeout` e, na abertura seguinte,
`app.previous_session` (como a sessão anterior terminou e quem ainda estava vivo) dizem onde parou.

Limite conhecido: se o processo principal já saiu (`quit.process_exit` gravado) e uma tela escura ficou, o
watchdog não alcança, porque ele vive dentro do processo. Nesse caso o `app.previous_session` lista os
processos do Electron que sobraram (podem ser um pid reaproveitado).

## Próximo passo (fatia 2, não iniciada)

Trilha de ações: cada `home:act`, troca de tela/modo e abertura de modal vira um evento `ui.*` no JSONL, com amostragem para não pesar o passo do controle (`orcamento-performance`).
