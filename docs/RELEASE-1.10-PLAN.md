# Release 1.10 · frentes, teste conjunto e o que falta

Decisão do dono (28/11/2026): fechar cada ponto, testar **tudo junto** e só então fazer a release.
Integração: branch `release/1.10`, a partir da `main`. Cada frente entra por merge **só quando fechar**. Nada vai
para a `main`, nem vira tag, release ou push, sem pedido explícito do dono.

## Frentes

| Frente | Branch | Plano | Estado (28/11) | Falta para fechar |
| --- | --- | --- | --- | --- |
| Logs do encerramento e erros globais | `feat/logs-diagnostico` | `docs/LOGS-DIAGNOSTICO-PLAN.md` | commit `eac225e`; testes 44/44; validado no app (saída normal, watchdog, `taskkill`) | teste na TV no teste conjunto |
| YouTube Music pausado no boot | `fix/ytmusic-pausado` | (correção curta, sem plano) | commit `6d948c4`; testes 19/19 | teste no app com o Pear fechado antes de abrir o Orbitals |
| Performance parada | `feat/perf-parado` | `docs/PERF-PARADO-PLAN.md` | 3 fatias prontas; régua: parado 5,9% (teto 10), jogo 8,1% (teto 5) | decisão do teto de 5% durante o jogo; commit |
| Capas automáticas (estilo Playnite) | `feat/capas-auto-pc` | `docs/CAPAS-PLAYNITE-ANALISE.md` (na worktree `.claude/worktrees/capas-auto-pc`) | em andamento noutra sessão | decisões do dono, fatias, testes |
| Jogos Locais no Console | `feat/jogos-locais-console` | `docs/JOGOS-LOCAIS-CONSOLE-PLAN.md` | back end validado; 4 decisões fechadas; 4 fatias | as 4 fatias |
| Orbitals Cloud (ex-Playnite Hub) | `feat/orbitals-cloud` | `docs/ORBITALS-CLOUD-PLAN.md` | porte já existe e já envia; 2 travas aplicadas; 4 decisões fechadas | código do Worker; fatias 2 a 5 |

Falhas da `nao-regressao` que já existem na `main` (4 casos do tema Console, ver `docs/PERF-PARADO-PLAN.md`):
corrigir antes da release ou registrar como falha conhecida, decisão do dono.

Conflito esperado no merge: `feat/logs-diagnostico` reescreveu `stop()`/`dispose()` em `main/fork/index.js`, e a
`feat/perf-parado` acrescenta uma linha no `dispose()`. Na integração, a linha nova vira
`quitStep('dispose.wiimoteGate', ...)`.

## Teste conjunto (na `release/1.10`, na TV)

1. Abrir o Orbitals com o YouTube Music fechado: o Pear abre na bandeja e a música fica **pausada**.
2. Deixar a prateleira parada 20 s: o halo para de "respirar"; um botão do controle faz voltar.
3. Abrir um jogo e olhar o Gerenciador de Tarefas: o Orbitals perto de 0% de CPU e só 2 PowerShell.
4. Guia → Ligar/Desligar → **Fechar o Orbitals Game**: volta ao Windows. Ler o fim de `logs\orbitals-events.jsonl`
   (`quit.requested` … `quit.process_exit`). Reabrir: `app.previous_session` com `outcome: clean`.
5. Capas: o roteiro que a frente das capas definir.
6. `nao-regressao` nos dois temas e `orcamento-performance` completo (`medir.mjs` sem `--so`).
7. Memória (D3 da performance): working set da árvore com a biblioteca real e um jogo aberto, anotado aqui.

## Release

Só depois de todos os itens acima passarem e com o pedido do dono: merge da `release/1.10` na `main`, versão,
notas e build.
