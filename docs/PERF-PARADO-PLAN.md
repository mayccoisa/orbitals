# Performance parada · decisões e fatias

Iniciativa: o Orbitals roda sempre junto com os jogos e não pode gastar recurso à toa.
Origem: `docs/PERFORMANCE-ANALISE.md` (28/11/2026), que mediu ~1,2 núcleo com a prateleira parada e ~0,3 núcleo
durante um jogo. Branch: `feat/perf-parado`, a partir da `main`. Entra na release pela `release/1.10`.
Decisões fechadas com o dono em 28/11/2026, por grilling em uma rodada.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Halo parado**: depois de 20 s sem input, pausar o halo que "respira" (`.sel-halo`) e os efeitos de tema (`.theme-fx i`); voltar no primeiro input. Só os efeitos decorativos, nunca spinner ou progresso. | Dono, 28/11 |
| D2 | **Wii remote desligado até ver um DolphinBar**: o helper só sobe depois que o Windows já viu um Wii remote (`VID_057E&PID_0306/0330` em `HKLM\SYSTEM\CurrentControlSet\Enum`); sem nunca ter visto, olha de novo a cada 60 s e liga sozinho na primeira vez. A opção do upstream (`cfg.ui.wiimote === false`) continua mandando. | Dono, 28/11 |
| D3 | **Memória**: não entra código nesta release. Medir de novo no teste conjunto, com a biblioteca real e um jogo aberto, e só então decidir o corte. | Dono, 28/11 |
| D4 | **Régua**: grupo `parado` no `medir.mjs` com `cpu_parado_pct` (teto 10% de um núcleo) e `cpu_jogo_pct` (teto 5%). | Dono, 28/11 |

## Fatias

1. D1: `renderer/fork/util/idle-fx.js` (DOM + leitura dos controles 1×/s, sem tocar a `setInput` do upstream),
   regra em `renderer/fork/fork.css`, uma tag `[FORK]` no `renderer/index.html`.
2. D2: `main/fork/wiimote-gate.js`, `fork.wiimoteShouldWait` em `main/fork/index.js`, gancho `[FORK]` de uma linha
   no `wmStart()` do `main.js`. Teste: `tests/fork/wiimote-gate.test.js`.
3. D4: `medirParado()` em `scripts/perf/medir.mjs` e as duas métricas em `scripts/perf/orcamento.json`.

## Ambiente de teste

`ORBITALS_DATA_DIR` numa pasta temporária (o `medir.mjs` cria a sua). O dono confere na TV, no teste conjunto da
`release/1.10`: deixar a prateleira parada 20 s e ver o halo parar; apertar um botão e ver voltar; abrir um jogo e
olhar o Gerenciador de Tarefas.

## Estado (28/11/2026)

Fatias 1, 2 e 3 prontas, sem commit. A régua nova achou dois gastos que a medida manual não pegou, ambos corrigidos
na fatia 1:
- o fundo animado do tema (`#theme-canvas`, `themefx.js`) redesenha a tela a cada quadro com a janela em foco: o
  idle agora liga `body.bs-still`, que o próprio `themefx.js` já respeita (só remove se foi o fork que pôs);
- o palco de lançamento do tema Console (`#launch` fica montado com opacity 0) girava o spinner para sempre: as
  animações de `.fkcl-stage` só rodam com `#app.launching` ou `#app.returning` (`console-launch.css`).

`node scripts/perf/medir.mjs --so parado` (biblioteca do `dev-seed`, tema Console, janela em foco, CPU da máquina 4%):

| Métrica | Antes | Depois | Teto | Situação |
| --- | --- | --- | --- | --- |
| `cpu_parado_pct` | 118–135% | 5,9% | 10% | ok |
| `cpu_jogo_pct` | 13–20% | 8,1% | 5% | estourou |

Durante o jogo sobram o helper do controle do upstream (`boxshelf-pad`, 4,9%, vigia o botão Guia) e o processo
principal (2,2%). **Decisão do dono:** gravar a linha de base (o teto de 5% vira meta) ou abrir uma fatia para o
helper do controle.

`nao-regressao` nos dois temas: 33 de 37. As 4 falhas (`con-busca`, `con-busca-a`, `con-view-perfil-rt`,
`con-perfil-editorial`) acontecem igual na `main` limpa (`a312f41`): já existiam, não vêm desta frente.

Também está nesta branch, sem relação com a performance, a trava do Hub nos testes (`docs/ORBITALS-CLOUD-PLAN.md`,
fatia 1). No commit ela vai separada, para a `feat/orbitals-cloud`.

Próximo passo: aval do dono para os commits.
