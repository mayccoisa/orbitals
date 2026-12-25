# Coleções em destaque · decisões e fatias

Iniciativa: a aba Coleções do modo Console deixa de ser uma grade de cartões e vira uma vitrine de tela inteira, no
espírito da coleção "A Magia do Fim de Ano" da Netflix (foto do dono, 25/12/2026).
Decisões fechadas com o dono em 25/12/2026, em duas rodadas. Vem depois de `COLECOES-V2-PLAN.md`, que continua valendo
para sugestões automáticas e capas 1:1.

## Decisões do dono

| # | Decisão |
| --- | --- |
| D1 | **Arte própria nas coleções prontas:** Luta, RPGs, Corridas e Terror ganham uma arte larga feita para elas. As outras usam a arte dos jogos. |
| D2 | **Quem faz a arte:** a IA escreve o pedido pronto, o dono gera no gerador dele, a IA recorta, trata e encaixa. Nada entra no app sem o dono aprovar na tela. |
| D3 | **Uma letra por tema** no nome da coleção, com as fontes que já vêm no app, trocável em Editar. Exceção no `guia.md` só para o nome da coleção. |
| D4 | **Partículas leves** por tema. Desligam no modo de desempenho, com pouca bateria, com jogo aberto e com "reduzir movimento" do Windows. |
| D5 | **Onde aparece:** aba Coleções do modo Console e, depois, uma coleção em destaque no Início, que muda a cada dia. |
| D6 | **Decoração de época** por cima de qualquer coleção: neve e luzes em dezembro, névoa em outubro. Tem opção para desligar. Nenhuma coleção é criada sozinha. |

## Decisões provisórias (o dono confirma ao ver a fatia)

| # | Decisão | Por quê |
| --- | --- | --- |
| P1 | O foco começa na fileira de baixo. Esquerda e direita trocam a coleção e a tela inteira acompanha; A abre; cima vai para Ver tudo e para as capas. | É o caminho mais curto no controle. |
| P2 | X edita e Y cria, como hoje. "Todas as coleções", no fim da fileira, abre a grade atual, onde ficam as sugestões. | Nada do que existe se perde. |
| P3 | As capas mostradas são as dos jogos jogados há menos tempo e, depois, em ordem alfabética. | A pessoa reconhece o que está jogando. |
| P4 | O modo Desktop não muda nesta iniciativa. | Escolha do dono em D5. |

## Tela (quadro de 1920 × 1080)

- **Fundo:** arte 16:9 na tela toda, com véu escuro à esquerda, embaixo e no topo, para o texto ficar legível.
- **Esquerda:** nome na letra do tema, a linha "Coleção em destaque", uma frase, a quantidade de jogos e Ver tudo.
- **Direita:** três capas e meia, com a última cortada para mostrar que há mais.
- **Embaixo:** as coleções em blocos translúcidos, cada uma na sua letra, com o anel de foco do Console.

| Tema | Letra | Partícula |
| --- | --- | --- |
| Luta | Bungee | faíscas |
| RPGs | DM Serif Display | poeira dourada |
| Corridas | Michroma | luzes da rua |
| Terror | Syne | brasas |
| Tiro e ação | Chakra Petch | brasas |
| Plataforma | Lilita One | nenhuma |
| Demais | letra padrão do Console | nenhuma |

## Fatos levantados no código

- Coleções: `main/fork/collections.js` (nome, descrição de até 240 letras, `presetKey`, `cardBg`, capa 1:1). Falta o campo
  da arte larga, da letra e da partícula.
- Tela: `renderer/fork/theme/console-collections.js` já tem 50,2 KB, perto do teto de 60. A vitrine entra em arquivo novo,
  carregado só ao abrir a aba.
- **A maior parte das artes largas dos jogos (`art.hero`, `info.bg`) é endereço da internet, e só as capas estão no disco.**
  Sem cache, o fundo piscaria ao passar de uma coleção para outra e ficaria vazio sem internet. A fatia 2 resolve isso.
- As fontes de D3 já estão em `renderer/fonts/`. São do conjunto latino, com acentos do português.
- Hoje nenhuma coleção do dono tem capa própria, e as de gênero passam de 60 jogos.

## Fatias

| Fatia | Entrega | Pronto quando | Par de teste |
| --- | --- | --- | --- |
| 1 | Vitrine com fileira, troca de coleção, Ver tudo, capas e letra por tema. Fundo provisório: a capa ampliada e desfocada do primeiro jogo, que já está no disco. | Roteiro no Console com controle e teclado; nada cortado em 1920 × 1080 e 1366 × 768; grade antiga acessível. | A |
| 2 | Arte larga: cache local da arte dos jogos (uma por coleção, baixada em segundo plano, com limite de tamanho) e troca em Editar (outro jogo ou imagem sua). | Sem internet, toda coleção tem fundo; trocar de coleção não pisca. | A |
| 3 | As quatro artes prontas (D1 e D2), encaixadas uma a uma. | O dono aprovou cada uma na tela. | B |
| 4 | Partículas (D4) e decoração de época (D6), com a opção em Configurações, Aparência e som. | A régua não piora com elas ligadas e o custo é zero com elas desligadas ou com jogo aberto. | B |
| 5 | Coleção em destaque no Início, uma por dia. | O Início não fica mais lento para abrir. | C |

O dono testa a cada par de fatias. Um commit por fatia, só com o aval dele.

## Limites de desempenho

- Arte: 1920 × 1080, `.jpg` ou `.webp`, até 350 KB. As quatro somam no máximo 1,4 MB no instalador.
- Trocar de coleção: até 50 ms até a tela responder; a arte entra em transição, sem segurar o controle.
- No máximo duas artes largas na memória: a atual e a que está entrando.
- Partículas: um só `canvas`, até 60 pontos, 30 quadros por segundo, parado quando a aba não está na tela.
- `console_secao_ms` e `cpu_parado_pct` não pioram em relação à 1.40.0, medidos lado a lado no mesmo PC.

## Pedidos de arte (D2)

Regras de todas: 16:9, pelo menos 1920 × 1080; sem texto, logotipo, marca d'água, pessoa real nem personagem conhecido;
lado esquerdo calmo e escuro (é onde fica o texto); interesse visual no centro e à direita; topo e base mais escuros.

```text
Luta: Wide 16:9 cinematic key art for a fighting games collection. Empty night arena seen from ring level, worn leather
gloves and wrist wraps resting on the ropes at the right, warm amber and crimson spotlights, sparks and dust in the air,
blurred crowd lights. Left third dark and calm. Darker top and bottom edges. Rich color, detailed textures. No text, no
letters, no logos, no watermark, no recognizable characters, no real people.
```
```text
RPGs: Wide 16:9 cinematic key art for a role-playing games collection. A distant castle on a cliff at dusk under a violet
and teal sky with a soft aurora, golden lit windows, floating motes of light, an ancient sword planted in the grass at the
right. Left third dark and calm. Darker top and bottom edges. Painterly, rich color. No text, no letters, no logos, no
watermark, no recognizable characters, no real people.
```
```text
Corridas: Wide 16:9 cinematic key art for a racing games collection. Rain-soaked city highway at night, long red and cyan
light trails sweeping toward the horizon, neon skyline, reflections on the asphalt, an unbranded sports car seen from
behind at the right. Left third dark and calm. Darker top and bottom edges. Rich color. No text, no letters, no logos, no
license plate, no watermark, no real brands.
```
```text
Terror: Wide 16:9 cinematic key art for a horror games collection. Foggy dead forest at night with a huge dim red moon, an
abandoned mansion with a single lit window at the right, embers drifting in the air. Left third dark and calm. Darker top
and bottom edges. Moody, detailed, no gore. No text, no letters, no logos, no watermark, no characters, no real people.
```

## Ambiente de teste

Atalho próprio (`dev-colecoes.bat`), no molde do `dev-tema.bat`: abre o Orbitals em janela, no modo Console, com dados
separados do `data\` real (`ORBITALS_DATA_DIR`) e uma biblioteca fictícia com as quatro coleções prontas e duas franquias.

## Riscos

- **Custo no ROG Ally:** tela inteira com arte e partículas. Por isso as partículas só entram na fatia 4, medidas à parte.
- **Direitos:** a arte vai no instalador público. Só entra imagem gerada para isso, sem personagem ou marca. Arte de jogo
  nunca vai no instalador; fica só no aparelho de quem tem o jogo.
- **Legibilidade:** toda arte passa por teste de contraste do texto sobre ela, no app de verdade.

## Pedidos do dono

| Pedido | Prova | Estado |
| --- | --- | --- |
| Coleções com personalidade, como a Netflix (foto) | prévia de 25/12/2026 mostrada ao dono; falta o app | plano escrito, à espera do aval |

## Próximo passo

Aval do dono no plano e na prévia. Depois, fatia 1 na branch `feat/colecoes-destaque`.
