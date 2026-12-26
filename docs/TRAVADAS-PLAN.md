# Travadas do processo principal · decisões e fatias

Iniciativa: o Orbitals não pode congelar no uso real. O relatório `scripts/auditoria/travadas.mjs` (criado na
revisão de qualidade da 1.12) leu o log do dono: **709 travadas em 2 dias** (27 e 28/11/2026), 54 acima de 1 s, a pior
de 9,7 s; somando a semana, 1.334 travadas e pior caso de 31,8 s. A régua de performance (`medir.mjs`) não via nada
disso, porque mede com dados de teste. Branch: `feat/travadas`, a partir da `release/1.12`.
Decisões fechadas com o dono em 28/11/2026, por grilling em uma rodada.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Orbitals primeiro.** Corrigir as travadas do código do fork (`main/fork/`). No código do Boxshelf original (manuais automáticos `fixSpreads`/`autoManuals`, capas de console `autoCovers`, varredura de plataformas `scan <id>`, abertura) só entram ganchos `[FORK]` de poucas linhas, por exemplo para adiar o trabalho pesado para quando o app está ocioso. Reescrever o upstream não entra nesta iniciativa. | Dono, 28/11 |
| D2 | **Meta:** nenhuma travada acima de **1 s** no uso normal e **80% menos travadas** no total, medido pelo `travadas.mjs` em 2 dias de uso do dono depois da fatia. Linha de base: 709 travadas e 54 acima de 1 s em 27–28/11 (versões 1.10 a 1.12). | Dono, 28/11 |
| D3 | **Rastrear antes de corrigir.** A primeira fatia faz o log dizer o culpado real de cada travada; o dono usa o app normalmente 1 ou 2 dias e as correções saem desses dados. | Dono, 28/11 |

## O que já se sabe (investigação de 28/11/2026)

- **O nome da travada engana.** `main.js` registra a travada com o último `markEvent` (`bringBack`, `fixSpreads`…)
  e a última chamada IPC. Tudo que roda depois de um marco herda o nome dele até o próximo marco; o fork nunca marca
  nada. "bringBack" travou 258 vezes em 2 dias, em rajadas a cada 3–6 s, muito mais que as voltas de jogo: é trabalho
  recorrente que roda depois e herda o nome.
- **Chamadas do fork logo antes das travadas** ("last call"): `fork:store:get` (68), `fork:platformMeta:get` (55),
  `guide:state` (39), `fork:activity:timeline` (22).
- **Suspeitos no fork**, a confirmar pela fatia 1:
  - `platform-meta.js` `getAll()`: até 5 extensões × 3 imagens × ~40 plataformas = ~600 `statSync` por chamada, mais
    `readFileSync` do override.
  - `achievements.js`: `achievements.json` tem **7,5 MB**; `persist()` faz `JSON.stringify` do arquivo inteiro na
    thread principal a cada mudança, e `libraryMatch()` percorre a biblioteca inteira (954 jogos) para cada jogo com
    conquistas (cerca de N × 954 comparações com regex por listagem).
  - `store.js` (11 `*Sync`, cache de 230 KB lido de forma síncrona), `system-guide.js` (11 `*Sync`), `activity.js`
    (gravação síncrona do histórico a cada sessão).
- **Do upstream** (D1: só ganchos): `fixSpreads` com pior caso de 9,7 s, `scan mastersystem` 7,4 s, `scan ps#`
  4,6 s, `autoCovers` 2,4 s, abertura (`start`) 4,6 s.

## Fatias

1. **Rastreador (D3).** Cada handler IPC do fork (`handle()` em `main/fork/index.js`) e cada trabalho de fundo do
   fork (timers de conquistas, Hub, capas automáticas, Cofre, capturas) mede o próprio tempo síncrono. O que passar
   de 100 ms vai para o log de eventos (`diagnostics`, `perf.slow` com nome, duração e tamanho do dado quando houver).
   O `travadas.mjs` cruza cada travada com o `perf.slow` mais próximo e mostra o culpado real. Custo: uma leitura de
   relógio por chamada. Teste em `tests/fork/`. Depois o dono usa o app 1–2 dias.
2. **Correções do fork, pela ordem do ranking da fatia 1.** Hipóteses de partida: `platformMeta.getAll` com cache
   (invalida quando uma imagem é trocada) e I/O assíncrono; `achievements` sem `JSON.stringify` do arquivo inteiro a
   cada poll (gravação adiada e agrupada, ou um arquivo por jogo) e `libraryMatch` por índice (mapa de id e de
   `titleKey`, de `util/game-identity.js`); `store`, `system-guide` e `activity` sem `*Sync` em handler.
3. **Ganchos no upstream (D1).** Se o ranking confirmar `fixSpreads`/`autoManuals`/`autoCovers`/scans como culpados
   acima de 1 s, um gancho `[FORK]` que adia esse trabalho para quando não há input há alguns segundos e nenhuma tela
   aberta, sem mudar o que ele faz.
4. **Medição da meta (D2).** 2 dias de uso do dono com a fatia 2 (e 3, se entrar), `travadas.mjs --desde <data>`
   comparado com a linha de base. Fecha a iniciativa ou volta para a fatia 2 com o novo ranking.

## Ambiente de teste

Testes de módulo com pasta temporária (`fs.mkdtempSync`). Para reproduzir o peso real sem tocar o `data\` do dono:
copiar `achievements.json`, `library-cache.json` e `platform-meta.json` para uma pasta isolada e subir com
`ORBITALS_DATA_DIR` (nunca o `data\` real). A medida que fecha a iniciativa é o log do uso real do dono (D2).

## Estado

28/11/2026: decisões fechadas, plano escrito. **Fatia 1 pronta, sem commit**:
- `main/fork/freeze-tracker.js` (+ `tests/fork/freeze-tracker.test.js`, 4 testes): mede a parte síncrona de cada
  chamada e grava `perf.slow` acima de 100 ms; detector de travada próprio (tick de 100 ms) grava `perf.freeze` acima
  de 250 ms com as tarefas do fork em andamento e a chamada mais lenta da janela.
- `main/fork/index.js`: todo `handle('fork:…')` passa pelo rastreador; os gerenciadores (conquistas, capturas, loja,
  Guia, Hub, coleções, biblioteca local, downloads, música, Discord, notificações, capas automáticas) têm os métodos
  embrulhados (`trackManager`), o que cobre as chamadas dos ganchos de jogo e dos timers deste arquivo. Timers
  internos de cada módulo (por exemplo o `poll` das conquistas) ainda não aparecem por nome: a travada sai com
  "sem trabalho do fork rodando" e a `slowest` vazia, e isso já separa fork de upstream.
- `scripts/auditoria/travadas.mjs`: seção nova "Rastreador do fork" com o ranking de `perf.slow` e de `perf.freeze`.
- Verificação: 228/230 testes (só as 2 falhas conhecidas), roteiro 35 passou / 4 conhecidas / 0 nova, boot dentro do
  ruído (1ª pintura 985 ms, travada do main no boot 154 ms; base 2919 / 198).

**Próximo passo:** o dono usa o app 1–2 dias com a fatia 1; depois `travadas.mjs --desde <data da fatia 1>` e a
fatia 2 começa pelo topo do ranking "Rastreador do fork".

## 26/12/2026: a varredura da Biblioteca

O registro dava 59 travadas do dia para `autoManuals`. Era engano: a travada leva o nome da última etapa anotada, e essa
busca só anota a entrada e sai. Medido com perfil da thread principal, numa cópia do tamanho da biblioteca do dono (926
itens, 22 mil arquivos), sem internet:

| Leitura síncrona | Onde | Conserto |
|---|---|---|
| capa por capa, cinco perguntas por jogo | `pccovers.cover` e `steamart.local` no `buildLibrary` | `main/fork/capas-em-pasta.js`: duas pastas lidas de uma vez |
| manifestos e capas da Steam | `steam.scanSteam` | thread do `pc-scan.js` |
| umas 600 perguntas por nome de imagem | `fork:platformMeta:get` | uma leitura da pasta |

Três varreduras com o PC livre: antes, cinco paradas de 86 a 199 ms; depois, nenhuma acima de 80 ms. A Biblioteca montada
é idêntica à da 1.43.0. Com o disco ocupado essas mesmas leituras demoram mais, o que combina com os 300 a 500 ms do registro.

O `perf.freeze` ganhou `cpu`: perto de `ms`, foi trabalho do app; perto de zero, ele estava esperando disco ou o PC.
**Ainda sem causa provada:** as travadas fora da varredura (10:18 e 10:21 de 26/12, e as de até 2,2 s da madrugada, com
outros testes rodando no PC). O teste não teve internet nem conta, então sincronização e downloads ficaram de fora.
