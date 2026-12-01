# Capas 3D na Biblioteca e Modo Desktop pelo Guia · decisões e estado

Branch: `feat/biblioteca-3d`, criada a partir da 1.15.0. Decisões com o dono em 01/12/2026.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **O 3D só existe dentro da Biblioteca do Console.** Ele troca apenas a grade de jogos por uma vista 3D das capas. O resto da tela fica como está: barra de cima, abas, título, Ordenar e barra de baixo. Não é a Prateleira 3D original em tela cheia. | Dono (corrigido em 01/12) |
| D2 | **O botão é o Y.** A dica aparece na barra de baixo: "Y Ver em 3D" nas lombadas e na grade, e "Y Ver em grade" na vista 3D. Na Biblioteca, o Y deixa de ser Buscar; a busca continua pela lupa da barra de cima, por / e por Ctrl+F. | Dono |
| D3 | **Liga e desliga em Configurações** ("Capas 3D na Biblioteca", em Exibição, ligada). Desligada, o Y volta a buscar. O Guia não tem opção de 3D. | Dono |
| D4 | **Modo Desktop pelo Guia pede confirmação.** Explica o que muda e como voltar. "Ficar no Console" (ou B) cancela. | Dono |
| D5 | **Ao ir para o Desktop, o Windows volta inteiro:** se o "Iniciar como console" deixou o Explorer fechado, ele abre, e a barra de tarefas volta. Vale para qualquer troca para o Desktop, inclusive em Configurações. | Dono |
| D6 | **A Prateleira 3D original sai do Modo Desktop:** menu lateral, página do jogo e Escolher Layout. | Dono |

## O que mudou

- **`renderer/fork/theme/console-lib3d.js`** (novo):
  - a vista 3D é uma fileira de caixas; a do meio fica de frente e as outras viradas, com a lombada aparecendo;
  - embaixo aparecem o nome do jogo, a plataforma, as horas e "4 de 49";
  - setas andam, A abre o jogo, e cima, X e B seguem para a Biblioteca;
  - só 15 caixas existem por vez, então 3000 jogos não pesam;
  - as caixas que continuam na tela só mudam de posição (animado; sem animação com "Reduzir movimento");
  - o arquivo carrega no primeiro Y, então o Console não pesa mais na abertura. A CSS vem dentro dele;
  - a escolha vale até o app fechar.
- **`renderer/fork/theme/console-library.js`:**
  - os ganchos da vista 3D: a dica do Y, a vista 3D no lugar da grade, as teclas e o `toggle3d`, que carrega o módulo;
  - Y nas lombadas abre a plataforma já em 3D;
  - Y nos jogos troca entre grade e 3D, no mesmo jogo.
- **`renderer/fork/theme/console.js`:** na Biblioteca, o Y tenta o 3D antes da busca.
- **`renderer/fork/layouts/manager.js`:**
  - `lib3dOn` no contexto;
  - `toggleTheme` pede a confirmação (`confirmDesktop`) antes de ir para o Desktop.
- **`renderer/fork/fork.css`:** visual da confirmação, nos tokens do Console.
- **`renderer/settings.js`:** a opção "Capas 3D na Biblioteca" (`// [FORK]`), em Exibição.
- **`main/fork/index.js`:** `fork:mode:window` no Desktop chama `consoleBoot.enterDesktopMode()` (abre o Explorer, se fechado) e `taskbarShow`.
- **`main.js`:** `taskbarShow` nas dependências do fork (`// [FORK]`).
- **`tests/fork/lib3d.test.js`** (novo, 4 testes).

## Verificado (app isolado, dev-seed)

- **Lombadas:** a dica "Y Ver em 3D" aparece. O Y abriu Recompilações em 3D (8 caixas, "1 de 49"), e a barra de cima continuou no lugar.
- **Navegação na vista 3D:** três passos para a direita levaram a "4 de 49", com 11 caixas na tela.
- **Volta para a grade:** o Y voltou com o foco no mesmo jogo (CTR).
- **Da grade para o 3D:** o Y no jogo 5 abriu o 3D no jogo 5. A abriu o jogo, e B voltou para o 3D no mesmo jogo.
- **Opção desligada:** o Y abre a busca.
- **Biblioteca vazia:** o Y busca e não abre 3D vazio.
- **Modo Desktop pelo Guia:**
  - a confirmação abre com o foco em "Ir para o Desktop";
  - B fecha e fica no Console;
  - A vai para o Desktop em janela (1920×1032).
- **Não-regressão do Console:** 25 casos, 21 passaram, 4 falhas conhecidas (as mesmas da main) e nenhuma falha nova.
- **Testes de unidade:** 277 de 279; as 2 falhas são conhecidas. A régua estática não tem nada novo, além do item abaixo.

## Grade grande sem montar tudo (01/12/2026, pedido do dono)

**Problema:** a grade "Todos os jogos" montava os 3000 quadros de uma vez. Ela abria em 1,3 s, e o D-pad ficava lento.

**O que mudou:**
- **`renderer/fork/theme/console-vgrid.js`** (novo, carregado com o Console, antes da Biblioteca):
  - com 120 jogos ou mais, a grade monta só as linhas na tela, mais 3 de margem em cima e embaixo;
  - a altura total continua a de todas as linhas (padding), então a rolagem, a barra e a posição de cada quadro ficam iguais;
  - os quadros que continuam na tela nunca são recriados, e o foco não se perde;
  - cada passo do D-pad acerta a janela em volta do jogo em foco antes da rolagem;
  - a roda do mouse acerta a janela no próximo quadro de tela;
  - uma grade nova (outra ordem, outra plataforma) começa do topo;
  - plataforma com menos de 120 jogos monta tudo, como antes.
- **`renderer/fork/theme/console-library.js`:**
  - o quadro virou `tileHtml(i)`;
  - o clique usa um só ouvinte na grade;
  - as capas entram com os quadros novos;
  - `vg.sync()` depois de cada passo;
  - voltar da 3D desenha o jogo antes de focar.
- **`renderer/fork/layouts/manager.js`:** carrega `console-vgrid.js` antes da Biblioteca.
- **`scripts/perf/interacao.js`:** a régua passa a contar os jogos pelo título da grade ("3000"), porque os quadros no DOM agora são só os da tela.

**Medido (`medir.mjs --so interacao`, mesma máquina, antes e depois):**

| Métrica | Antes | Depois | Teto |
| --- | --- | --- | --- |
| Abrir a grade de 3000 | 1333 ms | 296 ms | 300 |
| D-pad, mediana | 17 ms | 2,4 ms | — |
| D-pad, p95 | 28,7 ms | 6,5 ms | 16 |
| Long tasks em 20 passos | 0 | 0 | 0 |

**Verificado com 3000 jogos sintéticos:**
- abre com 49 quadros no DOM;
- 60 linhas abaixo com o D-pad segurado: 70 quadros, e o foco fica na tela;
- 600 passos até o fim: chega no último jogo (2999);
- rolar para 20000 px e voltar ao topo redesenha certo;
- o jogo 693 em 3D e de volta: a grade volta no 693;
- A abre o jogo e B volta no 693;
- Ordenar volta ao topo com o foco no primeiro.

**Testes:**
- Não-regressão do Console: 25 casos, 21 passaram, 4 falhas conhecidas e nenhuma nova.
- Unidade: 278 de 280; as 2 falhas são conhecidas.

**Para o dono:**
- a base do `orcamento.json` (1457,8 ms; D-pad 22,8 e 36,8 ms) pode ser regravada com os valores novos, só com seu pedido;
- `console-library.js` cresceu de 29,4 para 31 KB (ganchos do 3D e da grade). O teto é 60 KB, mas a base antiga já estava estourada.

## Padrão de listas grandes em outras telas e anel na capa (01/12/2026)

**Skill `listas-grandes`** (`.claude/skills/listas-grandes/SKILL.md`):
- o padrão de carregamento, com o código pronto (`FORK_VGRID`) e as garantias;
- como provar que funciona;
- a tabela de cada tela de lista;
- registrada no AGENTS.md e citada na skill `electron-performance`.

**Auditoria das telas do Console:**
- **Promoções (Loja):** no máximo 123 itens na tela.
- **Notícias:** 48.
- **Busca:** 48.
- **Capturas:** página de 24.
- **Conquistas:** páginas de 18 e de 40.
- **Notificações:** 100.
- **Início:** 10 por trilho.
- **Montavam tudo de uma vez:**
  - o detalhe de uma Coleção (pode ter a biblioteca inteira);
  - o Cofre de saves (481 itens neste PC).

**Coleções e Cofre passaram a usar o `FORK_VGRID`.** O `console-vgrid.js` ganhou `attr` (o atributo com o índice).

**Verificado:**
- **coleção com 600 jogos:**
  - 49 quadros no DOM;
  - o D-pad até o jogo 595;
  - A abre e B volta no mesmo jogo.
- **Cofre com 481 itens:**
  - 40 blocos no DOM;
  - o D-pad até o último slot livre;
  - o filtro "Save 25" mostra 10.
- **Biblioteca:** o anel de foco fica só na capa; nome, horas e conquistas ficam fora.
- **Testes:** 279 de 281 (2 falhas conhecidas). Não-regressão do Console: 21 passaram, 4 conhecidas, 0 novas.

**Achados que já existiam (fora desta mudança):**
- **Loja:** a lista de desejos passa de 123 sem aviso. Os itens além disso não aparecem.
- **Conquistas de um jogo:** a tela pede só a primeira página (40). Jogo com mais conquistas mostra só 40.
- **Capturas:** o main lê a pasta inteira a cada página.
- **Cofre:** o D-pad para baixo na aba do Perfil não desce para os blocos (o A entra). Acontece igual sem a grade nova.

## Pendências para o dono

- **Régua:** `console-library.js` cresceu 1,4 KB (29,4 → 30,9 KB), com os ganchos do 3D. O teto é 60 KB, mas a base antiga (12,5) já estava estourada, e a checagem conta qualquer crescimento. A vista 3D em si foi para um arquivo à parte, carregado só no primeiro Y.
- **Prateleira 3D fora da Biblioteca:** saiu (dono, 01/12/2026) do menu lateral do Desktop, do botão "Ver na Prateleira 3D" da página do jogo e da tela "Escolher Layout". No app isolado, o menu lateral e o Escolher Layout já não mostram o 3D. A página do jogo foi conferida só no código, porque o roteiro não a abriu.
- **Não testado:**
  - controle de verdade;
  - reabrir o Explorer de verdade, porque nesta máquina ele estava aberto e o caminho não rodou;
  - jogos com 3000 itens na vista 3D (por construção são sempre 15 caixas).
- **Teste da fonte no Desktop:** fotos em `docs/teste-fonte-desktop/`, com a Mona Sans de hoje e a Segoe UI Variable do Console. Só para olhar; nada foi mudado no código.
