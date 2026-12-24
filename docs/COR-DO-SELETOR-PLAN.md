# Cor do seletor · plano

Iniciativa: a pessoa escolhe a cor da borda que mostra onde ela está (o anel de foco), nos dois modos.
Pedido do dono em 24/12/2026: "O branco é bacana, mas penso que podemos ter uns outros 10 tons para o usuário
selecionar. Meio parecido com personalizações que o Playnite tem."
Decisões fechadas com o dono em 24/12/2026, em duas rodadas de perguntas e uma prévia visual aprovada antes do código
("Pode codar com este visual").

Branch: `feat/cor-do-seletor`, a partir da `main` (1.39.1).

## Decisões

| # | Decisão |
| --- | --- |
| D1 | **Onze tons**, com Branco de padrão: Branco, Vermelho, Laranja, Dourado, Lima, Verde, Turquesa, Azul-claro, Azul, Roxo e Rosa. O anel é um traço de 3 px no tom, com uma faixa escura dos dois lados, que garante o contraste sobre capa clara e sobre capa escura. |
| D2 | Vale no **Console e no Desktop**. O anel do Desktop, que saía recortado, é consertado junto. |
| D3 | A cor é de **todo o anel de foco**: capas, botões, listas, barra de cima e janelas. O que está **escolhido** (aba, categoria, chave ligada) continua creme. |
| D4 | A cor é **de cada perfil** e troca junto com ele. É uma exceção à P4 da `MULTI-CONTA-PLAN.md` (tema é da casa). |
| D5 | O **Guia** também segue a cor, mas numa fatia separada e por último: é zona sensível do ROG Ally. Só a cor muda ali. |
| D6 | Fica **no aparelho** por enquanto, sem nuvem. Dá para levar depois. |
| D7 | Com um **tema raro** ativo (Aureum Rift ou Matrix Terminal), vale a cor do tema raro. |
| D8 | **Prévia na hora**. No Console, andar pela lista já pinta a tela e as capas de prova; A confirma e B devolve a cor de antes. No Desktop, um clique na amostra troca. |
| D9 | O visual é o da prévia aprovada pelo dono. |

Consequência da D4: em "Quem vai jogar?", antes de alguém entrar, vale a cor do último perfil ativo.

## Fatias

| Fatia | Entrega | Situação |
| --- | --- | --- |
| 1 | Um lugar só para o anel (`renderer/fork/util/anel.css`), a cor gravada no perfil e o anel inteiro na tela nos dois modos | Feita, espera o teste do dono |
| 2 | A escolha em Configurações, Aparência e som, com prévia, no Console e no Desktop | Feita, espera o teste do dono |
| 3 | O Guia segue a cor (`renderer/fork/guide/compact.css`). Ler a skill `ally-botoes` antes, rodar `node scripts/portao-ally.mjs` depois e conferir no Ally | Feita, em PR próprio. Falta apertar M1 e M2 no Ally |

**Próximo passo:** o dono testa as três fatias com `dev-cor-seletor.bat` e aperta M1 e M2 no ROG Ally, no boot console.

## Como funciona

- `renderer/fork/util/anel.css` tem as variáveis do anel: `--fk-anel-linha` (traço), `--fk-anel-vao` (afastamento),
  `--fk-anel-faixa` (faixa escura), `--fk-anel-sombra` (pílulas que desenham o foco por sombra) e `--fk-anel-folga`
  (espaço que uma área que rola reserva para o anel não ser cortado). Regra nova de foco usa essas variáveis; um teste
  reprova cor de anel escrita à mão.
- `renderer/fork/util/anel.js` (`FORK_ANEL`) tem os tons, lê a cor do perfil ativo, pinta `--fk-anel-tom` no `<html>`,
  faz a prévia e grava. Se a gravação falhar, a cor anterior volta e a tela avisa.
- `main/fork/profiles.js` guarda `ringColor` no perfil e só aceita os ids da lista. Trocar só a cor não manda reler a
  atividade: isso remontava a tela do Desktop e o foco do controle se perdia no meio da escolha.
- No Guia (`renderer/home.html`, outra janela), a cor chega no aviso de abrir: `main/homemenu.js` manda `ringColor` do perfil
  ativo e o `util/anel.js` pinta. O `home.js`, os atalhos e os botões do Ally não mudaram. O traço do Guia continua o dele
  (2 px); só a cor segue o perfil.

## Fora desta iniciativa

- No Guia, as conquistas e os botões da página de uma conquista mostram o foco só pelo fundo claro, sem anel, como antes.
- O Guia não conhece o tema raro: com um tema raro ativo, ele usa a cor do perfil.
- Nas listas das Configurações do Console, o foco continua sendo a borda do próprio item (2 px), agora na cor escolhida.
- As telas do Boxshelf original (Configurações avançadas e Prateleira 3D) continuam com o anel delas, na cor de destaque
  do Windows.
- Os layouts antigos do tema Padrão continuam com o cartão selecionado de hoje.
- Cor livre (seletor de matiz): os onze tons foram escolhidos por contraste.

## Ambiente de teste

`dev-cor-seletor.bat` abre o app no Console com dados fictícios em `dev-cor-seletor-data\`, separados do `data\` real.
`dev-cor-seletor.bat limpar` apaga esses dados e recomeça.

O que testar:

1. Configurações, Aparência e som, Cor do seletor: andar pelos tons e ver a prévia; B devolve a cor; A grava.
2. Andar pelo Início, Biblioteca, Loja, página do jogo e Perfil com a cor nova.
3. Fechar e abrir o app: a cor continua.
4. Criar outro perfil, dar outra cor a ele e alternar entre os dois.
5. Abrir o Guia nos dois modos, com e sem jogo: o item em foco usa a cor do perfil.
6. Modo Desktop: Configurações, Aparência e som, clicar numa amostra; depois andar pela Biblioteca com o teclado ou o controle.

## Testes automáticos

- `tests/fork/cor-do-seletor.test.js`: tons, contraste mínimo de 3:1, prévia, gravação por perfil, falha ao gravar e
  nenhum anel com cor própria no CSS do fork.
- `scripts/regressao/fluxos-cor-seletor.mjs`: escolha com prévia no Console, anel lido no print nas telas do Console,
  tema raro, amostras e capas do Desktop, e o Guia aberto nos dois modos.
