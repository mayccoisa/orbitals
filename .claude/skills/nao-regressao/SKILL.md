---
name: nao-regressao
description: 'Garante que as interações que já funcionam no Orbitals continuam funcionando: roda o roteiro do mapa de interações nos dois temas, compara com as falhas conhecidas e acrescenta o caso da interação nova. Use em fatia que mexe em tela, input, modal, tema ou navegação, antes de dizer pronto.'
---

# Não regressão

O dono testa por par de fatias e não deve achar quebrado o que já estava bom. Teste de módulo (`tests/fork/`) prova a regra pura; o mapa de interações prova a tela com tecla de verdade.

## Onde está

| Arquivo | O que tem |
|---|---|
| `docs/MAPA-INTERACOES.md` | Versão legível: por tema e tela, tecla, botão do controle e o que acontece, mais os contratos de input que não podem quebrar. |
| `scripts/regressao/mapa.json` | Os mesmos casos em formato que o roteiro executa (preparo, entrada, asserção). Casos que já falham hoje levam `"conhecido": "falha"` com o motivo. |
| `scripts/regressao/rodar.mjs` | Sobe o app com dados isolados, envia as teclas por CDP (input real), confere cada asserção e tira o print. Sai com código 1 se houver falha nova. |

O mapa e o `.md` dizem a mesma coisa. Mudou um, mude o outro na mesma fatia.

## Passos

1. **Sem rodada "antes" por padrão.** As falhas conhecidas estão marcadas no `mapa.json`; rode o roteiro antes só quando a fatia muda uma tela cujo caso você não conhece. Caso que falha e não está marcado como conhecido não é seu para esconder: anote e avise no relatório.
2. **Testes de módulo.** `scripts/checar.mjs` (ver `testing-and-verification`). Pronto quando: nenhuma falha nova.
3. **Implemente.**
4. **Interação nova vira caso.** Toda tecla, botão, tela ou camada que a fatia cria entra no `mapa.json` e no `MAPA-INTERACOES.md` com asserção verificável no DOM (seletor real, lido do código). Pronto quando: o caso novo passa no roteiro.
5. **Depois.** `scripts/checar.mjs --tela`: escolhe o tema pelos arquivos mudados (só Console quando só mudou arquivo do Console) e repete sozinho, uma vez, o caso que falhar. Para um caso só, `rodar.mjs --caso <id>`. Pronto quando: zero falha nova e os prints das telas tocadas foram olhados (não só gerados).
6. **Mudança de comportamento pedida pelo dono** muda o caso, não o esconde: atualize a asserção e cite a decisão (por exemplo D11 do `docs/TEMA-CONSOLE-PLAN.md`) na `observacao` do caso.

## Para o roteiro não apodrecer (16/12/2026)

Na nightling.16 o roteiro completo deu 13 falhas novas e 10 já vinham da .13 e da .14: a Biblioteca do Desktop ganhou
abas, "Dados salvos" virou "Memory Card", a Música saiu da barra, o idioma virou menu, e ninguém mexeu nos casos.
Cada versão seguinte pagou uma rodada a mais para descobrir que a falha "não era dela".

- **Mudou a tela, muda o caso no mesmo commit.** Renomear aba, mover botão, trocar seletor ou virar menu suspenso:
  rode `checar.mjs --tela` antes do commit e conserte o caso ali. O `toca` de cada caso diz quais arquivos o cobrem.
- **Falha nova não passa para a versão seguinte.** Ou se corrige, ou vira falha conhecida no `mapa.json` com motivo,
  data e fatia dona. Nightling também: o portão rápido da nightling não roda o roteiro, então quem fecha a fatia roda.
- **Falha que já existia antes da mudança** se prova rodando o mesmo caso na tag anterior (worktree descartável,
  sem esquecer de tirar a junção do `node_modules` antes de remover), não por palpite.
- **Instável é para firmar, não para ignorar.** O `rodar.mjs` repete a falha nova com o app novo e marca "instável" a
  que passa; o caso instável ganha espera pelo estado certo (por exemplo: só clica no sino se a central estiver fechada).
- **Erro de código no console reprova.** O roteiro lê `pageerror` e os avisos do console de cada caso.

## Contratos que valem em qualquer fatia

Estão por extenso no `MAPA-INTERACOES.md`; os que mais quebram:

- **A camada do topo é dona do input.** Modal aberta não deixa seta, A ou B chegarem à tela de baixo. B fecha só a camada do topo. Detalhe em `modal-input-isolation`.
- **Um roteador de input só.** Teclado e controle entram por `app.js` e chegam a `FORK_HUB.key/pad` em `renderer/fork/layouts/manager.js`. Módulo novo recebe ação já traduzida (`handleAction(act)`); não registra `keydown` nem lê `navigator.getGamepads`.
- **No tema Console, Jogar só existe no perfil do jogo** (D11). A em jogo no Início, na Biblioteca ou na Busca abre o perfil.
- **Camada por cima ocupa a tela inteira.** Toda camada que vai dentro de `.fkc` (visualizador, janela, editor, toast) entra na lista de exceções da regra `.fkc > :not(...)` em `console.css` e ganha um caso que confere `position: fixed` cobrindo a janela (modelo: `con-capturas-visualizador-tela-cheia`). Sem isso ela cai no fluxo da página: o visualizador de capturas ficou sob a barra e cortado (28/11/2026).
- **Uma tela, um caminho por modo** (`modos-de-interface`, regra 10): ferramenta aberta pelo Guia no Console abre a tela do Console.
- **Trocar de tema ou de modo não reinicia o app** e volta para a tela de origem.
- **O tema Padrão não muda** quando a fatia é do Console ou do Desktop: os três layouts (Hub no topo, Menu lateral, Prateleira 3D) seguem com o mesmo comportamento. O roteiro roda os dois temas justamente para pegar isso.

## Relatório

- Resultado do roteiro antes e depois: casos por tema, passou, falha conhecida, falha nova.
- Casos criados ou alterados, com o motivo.
- O que ficou sem cobertura e por quê (controle físico, segundo monitor, jogo real iniciando).

Falha nova no roteiro ou nos testes: a fatia não está pronta, mesmo que "não tenha relação com a mudança". Prove que não tem (mesma falha na base, passo 1) ou conserte.
