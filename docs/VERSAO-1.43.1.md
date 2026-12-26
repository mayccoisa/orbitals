# Versão 1.43.1 (26/12/2026)

## Pedidos do dono

| Pedido | Prova |
|---|---|
| "Pode consertar as travadinhas" | `tests/fork/capas-em-pasta.test.js` (nenhuma leitura síncrona) e medição em `docs/TRAVADAS-PLAN.md`: de cinco paradas de 86 a 199 ms em três varreduras para nenhuma acima de 80 ms |
| "essa notificação ficou gigante, precisamos reduzir o tamanho dela e ajustar o que tem dentro" | caso `fluxo-console-avisos-pequenos` (tamanho, corte e valores nos quatro estilos) e print de antes e depois mostrado ao dono |

## Portão

- Biblioteca montada idêntica à da 1.43.0 com os mesmos dados (926 itens, 731 capas).
- Revisão independente: um achado alto (disco preso voltava a ler na thread principal), corrigido com teste.
- `fluxo-console-emuladores-jogar` falhava 5 em 5 na versão nova e passava na 1.43.0: a tela ignora os botões por 0,34 s na
  volta do jogo (proteção que já existia) e, sem as travadas, o resumo surge antes de ela acabar. O teste apertava cedo demais.

## Não verificado

- Travadas fora da varredura (sincronização, downloads): sem causa provada. O registro agora diz quanto foi trabalho do app.
