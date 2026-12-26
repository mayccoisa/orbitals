# Atualizações de recomps na aba Downloads

Pedido do dono (25/12/2026): "dentro da aba de download, além das atualizações da Steam, lá deve ser feito os download de
atualizações de recomps também, para acompanhar o processo".

## Decisões (25/12/2026)

- **D1. Uma lista só.** Baixando agora, Na fila, Terminados e Atualizações pendentes juntam Steam e recomps. Cada linha diz de
  onde é. Sem a Steam no PC, a aba mostra os recomps assim mesmo.
- **D2. Só começa quando a pessoa manda.** Atualizar em cada recomp e Atualizar recomps para todos.
- **D3. Abrir um jogo não interrompe o recomp em andamento.** Ele termina por trás, em prioridade baixa, e os próximos
  esperam o jogo fechar. Troca a regra D7 do `RECOMP-SEM-LAUNCHER-PLAN.md`, que recusava começar e parava a fila.
- **D4. Pedido novo entra na fila** (antes dava erro). O mesmo jogo pedido duas vezes conta uma.
- **D5. Cancelar é por jogo** na aba. O Cancelar das Configurações continua parando tudo.

O que não muda: um por vez, cópia dos saves antes de compilar, o jogo mexido não abre pelo Orbitals, e programa aberto na
pasta do jogo barra a troca.

## Fatias

1. Fila no motor (`main/fork/recomp-updater.js`), com testes.
2. A aba nos dois modos, com casos de tela e prints.

## Fora

- A fila não sobrevive ao fechar o Orbitals: o que não começou volta para Atualizações pendentes.
- Instalar um recomp novo pela aba.

## Pedidos do dono

| Pedido (25/12/2026) | Prova |
| --- | --- |
| Baixar e acompanhar as atualizações de recomps na aba Downloads | `tests/fork/recomp-sem-launcher.test.js` (fila, cancelar, jogo aberto) e os casos `fluxo-con-recomp-downloads` e `fluxo-desk-recomp-downloads`, com prints mostrados a ele |

Falta conferir no PC dele: uma atualização de recomp de verdade com um jogo aberto.
