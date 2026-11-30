---
name: orcamento-performance
description: 'Mede boot, peso de arquivo carregado, passo do controle e travada do processo principal antes e depois de uma mudança e reprova o que estourar o orçamento. Use em toda fatia que mexe em main.js, main/, renderer/, CSS, index.html ou lista de jogos, e antes de dizer pronto.'
---

# Orçamento de performance

O Orbitals roda numa TV com controle. A regra da casa é número, nunca percepção: "ficou rápido" não fecha fatia; a tabela do `medir.mjs` fecha. As regras de como escrever código rápido estão em `electron-performance`; esta skill é a régua que prova que a regra foi cumprida.

## Onde está a régua

| Arquivo | O que tem |
|---|---|
| `scripts/perf/medir.mjs` | O roteiro. Sobe o app com dados isolados numa pasta temporária, mede e compara com a base. `node scripts/perf/medir.mjs --help` lista as opções. |
| `scripts/perf/orcamento.json` | Teto de cada métrica, linha de base medida (valor, data, máquina) e a margem de piora aceita. |

Métricas e tetos de partida (o `orcamento.json` manda; se divergir deste quadro, vale o arquivo):

| Grupo | Métrica | Teto |
|---|---|---|
| Estático | Cada arquivo JS carregado sob demanda em `renderer/fork/` | 60 KB |
| Estático | JS + CSS carregados na abertura pelo `index.html` | até 5% acima da base |
| Boot | 1ª pintura, mediana de 5 rodadas | 1900 ms |
| Boot | Carregamento do `main.js` | 400 ms |
| Boot | Avaliação de todos os scripts do renderer | 150 ms |
| Boot | Chamada síncrona a processo filho no boot | 0 |
| Boot | Travada do processo principal no boot | nenhuma acima de 100 ms |
| Interação | Abrir a grade com 3000 jogos | 300 ms |
| Interação | Passo do D-pad, p95 | 16 ms |
| Interação | Limpar a busca | 1000 ms |
| Interação | Long task acima de 50 ms em 20 passos de navegação | 0 |

**Reprova** quando a métrica passa do teto **ou** piora mais de 10% sobre a linha de base (15% nas métricas de boot, porque a 1ª pintura varia muito entre rodadas na mesma máquina).

**Teto que virou meta.** A base de 23/11/2026 já nasceu acima do teto em seis métricas: 1ª pintura (2919 ms), carregamento do `main.js` (435 ms), travada do main (198 ms), grade de 3000 (320 ms), p95 do D-pad (59 ms) e long tasks (7). Nelas o teto é meta: o roteiro mostra "acima da meta" e não reprova, e só piorar sobre a base reprova. Fatia que leva uma dessas abaixo do teto ganha registro no relatório; a base só desce com `--gravar-base` pedido pelo dono.

**Sem medida na base:** a avaliação dos scripts do renderer (`renderer_scripts_ms`). A primeira IA que encontrar a máquina livre (porta 9333 sem Orbitals aberto) roda `node scripts/perf/medir.mjs --so boot --rodadas 5` e leva o número ao dono para gravar.

## Passos

1. **Sem medida "antes" por padrão.** A régua estática compara com a main sozinha (`scripts/checar.mjs`), e boot e interação comparam com a linha de base do `orcamento.json`. Meça a main só quando uma métrica reprovar, para saber se já era assim (30/11/2026: medir antes e depois de cada fatia dobrava o tempo). Mudança em `main.js` ou `main/` mede `boot`; em tela, lista ou CSS mede `interacao`; o `estatico` já roda no `checar.mjs`.
2. **Implemente** seguindo `electron-performance`. Código que só serve ao tema Console ou ao modo Desktop entra pelo carregador sob demanda (`manager.js`, bloco que injeta `fork/theme/*`), nunca no `index.html`: no outro modo ele não pode custar nada.
3. **Depois**, rode `scripts/checar.mjs` e, se a mudança toca boot ou lista, `medir.mjs --so <grupo>` uma vez, com a CPU parada. Pronto quando: cada métrica está `ok` ou já reprovava na main (diga qual no relatório).
4. **Estourou?** Volte ao passo 2. Se o estouro for inevitável (recurso pedido pelo dono que custa mais), pare e leve ao dono o número, o motivo e a alternativa; o teto só muda com o ok dele, e quem muda é ele (ou você com o pedido escrito), pelo `--gravar-base`.
5. **Ruído.** Máquina com CPU ocupada distorce o boot. Antes de medir, confira a carga (o `medir.mjs` imprime "CPU ocupada antes"); acima de 30% não meça, descubra o que está rodando. Se uma métrica de boot estourar por pouco com a CPU parada, rode de novo uma vez com `--rodadas 9`. Pronto quando: a decisão se apoia na mediana, não numa rodada, e nada foi medido por cima de recompilação, download ou jogo.

## O que nunca fazer para passar na régua

- Não suba o teto nem regrave a base para a fatia passar. Base nova é decisão do dono.
- Não meça com o `data\` real nem com o `dev-data\` do dono: o roteiro usa pasta isolada de propósito.
- Não troque medição por estimativa. Métrica que não deu para medir sai no relatório como "não medida", com o motivo.

## Relatório

Toda entrega que toca o que esta skill cobre traz a tabela antes e depois:

```
| Métrica | Main | Depois | Teto | Situação |
```

Mais a máquina e a carga de CPU no momento. Sem a tabela, a fatia não está pronta.

## Custo zero no modo que não está ativo

O tema Padrão não carrega nenhum arquivo do tema Console, e o mesmo vale para o modo Desktop e para notificações: módulo de um modo só entra na página quando esse modo é escolhido. O `estatico` mede isso pelo total da abertura; um arquivo novo no `index.html` aparece ali como crescimento e reprova se passar dos 5%.
