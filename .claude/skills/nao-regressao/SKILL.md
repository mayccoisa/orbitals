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

1. **Linha de base antes de editar.** `node scripts/regressao/rodar.mjs --tema todos --telas <pasta>/antes`. Pronto quando: você sabe quais casos passam hoje na sua máquina. Caso que falha aqui e não está marcado como conhecido não é seu para esconder: anote e avise no relatório.
2. **Testes de módulo.** Rode a lista de `testing-and-verification` (os arquivos de `tests/fork/`, um por um; a pasta como argumento falha no Node 24). Compare com as falhas já conhecidas registradas em `scripts/regressao/mapa.json` e nas retomadas. Pronto quando: nenhuma falha nova.
3. **Implemente.**
4. **Interação nova vira caso.** Toda tecla, botão, tela ou camada que a fatia cria entra no `mapa.json` e no `MAPA-INTERACOES.md` com asserção verificável no DOM (seletor real, lido do código). Pronto quando: o caso novo passa no roteiro.
5. **Depois.** `node scripts/regressao/rodar.mjs --tema todos --telas <pasta>/depois`. Pronto quando: zero falha nova e os prints das telas tocadas foram olhados (não só gerados).
6. **Mudança de comportamento pedida pelo dono** muda o caso, não o esconde: atualize a asserção e cite a decisão (por exemplo D11 do `docs/TEMA-CONSOLE-PLAN.md`) na `observacao` do caso.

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
