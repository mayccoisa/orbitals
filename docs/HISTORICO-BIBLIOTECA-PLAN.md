# Histórico da biblioteca · decisões e fatia 1

Iniciativa: registrar exclusões e mudanças de pasta/unidade de jogos, para o dono poder consultar depois
"o que aconteceu com o jogo X". Origem: em 09/12/2026 o dono não lembrava se tinha excluído o Yoshi ou
movido entre dispositivos e os logs não guardavam isso (`boxshelf.log`, `hub-operations.log` e
`orbitals-events.jsonl` não têm exclusão nem movimentação; o Hub só registra contagens).
Decisões fechadas com o dono em 09/12/2026, por grilling em uma rodada.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Exclusão** = tudo que some da biblioteca: remover jogo local, remover pasta de jogos, ocultar jogo e jogo que desapareceu numa varredura (arquivo sumiu ou unidade fora do ar). Cada linha diz a **origem** (`usuario` ou `varredura`). | Q1 |
| D2 | **Movimentação** = o mesmo jogo saiu de um caminho e apareceu em outro (ex.: de `G:` para `J:`). Não inclui sincronização com o Hub nesta iniciativa. | Q2 |
| D3 | Histórico num arquivo próprio `data/library-changes.jsonl`, **90 dias**, gravado de forma assíncrona. Sem tela nova na fatia 1; consulta pelo arquivo. | Q3 |
| D4 | Cada linha: `ts`, `acao` (`excluido`, `ocultado`, `sumiu`, `movido`), `origem`, `titulo`, `plataforma`, `id`, `caminho`, e `caminhoNovo` quando for `movido`. | proposta |
| D5 | Varredura que não encontra a unidade (ex.: `G:` desmontada) registra **um** evento `unidade_ausente` e **não** marca centenas de jogos como `sumiu`. | proposta, a confirmar |

## Pontos a confirmar com o dono antes de codar
- D4 e D5 são proposta minha, não decisão do dono.
- Mudança de pasta/unidade: casar por título + plataforma + tamanho do arquivo (proposta) ou só título + plataforma?
- Mostrar o histórico numa tela (Desktop e Console) fica para uma fatia 2, se o dono quiser.

## Fatia 1 (proposta)
1. Módulo `main/fork/library-changes.js`: `record(evento)` com fila e escrita assíncrona (append), poda de 90 dias na abertura, sem I/O síncrono, sem `catch {}` vazio.
2. Ganchos mínimos `// [FORK]` em: `fork:local:removeGames`, `fork:local:removeFolder`, ocultar jogo e a varredura da biblioteca (diff entre varredura anterior e atual).
3. Detecção de movimentação no diff da varredura (D2).
4. Testes em `tests/`: gravação, poda, `movido` vs `excluido`, unidade ausente.

Fora da fatia 1: tela de histórico, exclusão de saves/capturas, sincronização do Hub.

## Ambiente de teste
Pasta de dados própria (como `dev-dispositivos.bat`), com biblioteca fictícia: remover um jogo, mover um arquivo de pasta e desmontar uma unidade fictícia, e ler o `library-changes.jsonl` resultante.

## Próximo passo
Dono confirmar D4, D5 e o critério de movimentação; criar a branch `feat/historico-biblioteca` (nenhuma criada ainda, o checkout está na `main` limpo); implementar a fatia 1.
