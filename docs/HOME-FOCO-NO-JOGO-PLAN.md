# Início com foco no jogo · decisões e fatias

Iniciativa: novo header e Início do tema Console, com o jogo selecionado em destaque.
Protótipo de referência: `prototipo-home.html` da sessão de 14/12/2026 (Mona Sans, troféu `DV_ICO.trophy`).
Decisões fechadas com o dono em 14/12/2026, por grilling.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| H1 | Vale **só no tema Console**. O modo Desktop não muda. | grilling Q1 |
| H2 | Entra **atrás de uma chave** (`ui.homeFoco`) em Configurações, item "Início novo (beta)". Desligada, a casca é a de hoje, sem nenhuma diferença. | grilling Q2 |
| H3 | Branch própria `feat/home-foco-no-jogo`, a partir da `main` (v1.37.0), em worktree separada. | grilling Q3 |
| H4 | A Nightling desta rodada leva as fatias 1 e 2. A fatia 3 fica para a próxima. | grilling Q4 |
| H5 | Header: **perfil na esquerda** (avatar), **seções no centro**, ferramentas, bateria e relógio na direita. | pedido do dono |
| H6 | **Start (Menu) abre o Perfil** e **Select (View) abre Configurações**. Revê a D9 do `TEMA-CONSOLE-PLAN` só com a chave ligada. | pedido do dono |
| H7 | No Início, o destaque mostra só o jogo em foco: título, plataforma, tempo de jogo, sessões, média, última sessão, save e conquistas. **Sem botões no destaque**: as ações ficam só no rodapé. | pedido do dono |
| H8 | Por padrão aparece só a fileira de jogados recentemente; notícias e o resto dos trilhos ficam abaixo da dobra. | pedido do dono |
| H9 | A ação A em um jogo continua abrindo o perfil dele (D11 do `TEMA-CONSOLE-PLAN` vale). | D11 |
| H11 | Com a chave, **LB/RB circula só entre as quatro seções** (da Loja volta ao Início); o Perfil abre só pelo avatar ou pelo Start. **Dentro do Perfil, LB/RB troca as abas** dele, no lugar de LT/RT. | pedido do dono, 14/12 |
| H12 | **Glifo de botão (A, LB, RB, Start, Select…) só aparece no rodapé.** Proibido no header e dentro de botões das telas. | pedido do dono, 14/12 |
| H10 | Música sai do header e vira item da plataforma **Apps** (o sistema `media` de hoje, com Stremio e Nuvio), junto com o Discord. Até a fatia 3 entrar, a Música continua no header para não sumir. | pedido do dono, fatia 3 |
| H13 | **O Início novo é o único** (revoga H2 e P1): a chave `ui.homeFoco` e a casca antiga foram apagadas; valor salvo no config é ignorado. | pedido do dono, 22/12 |
| H14 | **Aba nunca recebe seta.** Só LB/RB (LT/RT nas internas) ou clique; o foco fica sempre abaixo dela. No código: `data-fx-tab` no botão, que o `focus-engine.js` pula. B sai da tela para o Início; no Início, vai aos ícones do topo. | pedido do dono, 22/12 |
| H15 | A arte de fundo se ajusta à tela (`renderer/fork/util/arte-fundo.js` e `.css`): paisagem perde no máximo 28% dos lados; capa aparece inteira à direita sobre ela mesma desfocada. | pedido do dono, 22/12 |

## Decisões provisórias (confirmar com o dono)

- P1: a chave `ui.homeFoco` começa **desligada** em toda instalação, inclusive na Nightling; quem testa liga em Configurações > Início. Ligar por padrão só no canal Nightling exigiria o renderer ler o config do atualizador.
- P2: o nome mostrado da plataforma de apps: "Apps" (protótipo) ou "Media" (código de hoje).

## Fatias

| Fatia | Entrega | Estado |
| --- | --- | --- |
| 1 | Header novo (H5), Start e Select (H6), rodapé com os glifos novos, chave em Configurações (H2). | em andamento |
| 2 | Destaque do jogo no Início com metadados (H7, H8), dados de `stats` e sessões que o Início já lê, save do Cofre de saves. | pendente |
| 2b | **Abrir sempre em modo Desktop**: o pedido antigo do dono (ao abrir o Orbitals, entrar no Desktop) não está funcionando. Analisar a causa e corrigir de verdade. Entra na mesma Nightly, depois da fatia 2. | codada |
| 2c | **Glifo só no rodapé em todas as telas (H12)**: tirar LB/RB/LT/RT/Z/C de dentro das abas de Notícias, Biblioteca, Loja, perfil do jogo, Downloads, Música, Notificações e Busca de imagem. Rodapé de dicas já ficou menor (dono, 14/12). | codada |
| 3 | Biblioteca por plataforma com Apps (H10): Música e Discord na plataforma `media`. | pendente |

## Ambiente de teste

O mesmo do tema Console: `dev-tema.bat` (dados separados do `data\` real). Ligar a chave em Configurações > Início e reabrir.

## Próximo passo

Fatia 1 codada (H2, H5, H6, H11), testes unitários verdes, header medido no app (centro das seções a 0,07% do centro). Falta: o dono testar no `dev-tema.bat` da worktree e confirmar se `fluxo-console-bib-plataformas` e `console-museu-colecao-grande-visivel` já falham na main. Depois, fatia 2.

Arquivos da fatia 1: ganchos em `renderer/fork/theme/console.js` (`barHtml`, `STOPS`, ações `menu` e `view`, `paintFooter`), CSS em `console.css` sob `.fkc-hf`, toggle em `console-settings.js`.

## Diagnóstico da fatia 2b (abrir sempre no Desktop), 14/12

- `main.js` força `ui.forkTheme = 'console'` em toda abertura (decisão de 30/11, commit f5f9f37, "sempre abrir no Console").
- Depois veio a opção "Abrir o Orbitals em" (`ui.startMode`), mas o padrão de `startMode` em `main/config.js` é `console`. O renderer respeita `startMode`; o processo principal não (decide tela cheia por `seamless` e por `--console-shell-boot`).
- `--console-shell-boot` (atalho e tarefa de "iniciar como console" em `main/fork/console-boot.js`, também repassado na atualização) força Console e tela cheia, ignorando `startMode`.
- Outros pontos do processo principal leem `forkTheme` (forçado em console): menu de sair em `main.js`, aviso de fim de sessão em `main/fork/index.js`.
- Correção proposta: `startMode` passa a ser a única fonte da abertura nos dois processos, com padrão `desktop`; `main.js` grava `forkTheme` a partir dele; o boot como shell só vale se o dono escolher Console. Confirmar no config real do dono qual dos caminhos dispara.

## Fatia 2b feita, 14/12

- `ui.startMode` é a única fonte da abertura nos dois processos e o padrão é `desktop` (`main/config.js`, `main/fork/quit-guard.js`, `renderer/app.js`, onboarding já vem marcado em Desktop).
- `main.js` não força mais o Console: grava `forkTheme` a partir de `startMode`. Só o boot como console do Windows (`--console-shell-boot`, que a tela recebe em `config:get` como `bootShell`) abre no Console sem a escolha.
- Migração única (`startModeRev` 2): config antiga com Console gravado pelo padrão velho passa a abrir em Desktop. Quem escolher Console em Configurações depois disso continua em Console.
- Prova: app aberto com config antiga (Console, tela cheia) abriu em Desktop, em janela, e gravou `startMode: desktop`; com Console escolhido depois da migração, abriu no Console.

## Fatia 2c feita, 14/12

- Saíram os glifos de dentro das abas de Biblioteca, Notícias, Loja, perfil do jogo, Notificações, Busca de imagem, Downloads da Steam, Música e da prévia de avisos de conquista. As teclas do teclado virtual perderam Y, X e Menu, que passaram para o rodapé de dicas delas.
- Trava: `tests/fork/home-foco-no-jogo.test.js` reprova qualquer tela que desenhe glifo fora do rodapé.
- Prova no app: Início, Biblioteca, Notícias, Loja e Perfil sem nenhum glifo visível fora dos rodapés.

## Abertura rápida (pedido do dono com medida no ROG Ally X, 14/12)

| Item | O que | Estado |
| --- | --- | --- |
| 2 | Apps de inicialização (Armoury Crate, Lossless Scaling) só abrem com `--console-shell-boot`. `startup()` em `main/fork/console-boot.js` sai antes de agendar quando não é boot console. Teste nos dois casos. | codado |
| 3 | Aberto pela área de trabalho abre em Desktop. Preferência própria `ui.startModeFromDesktop` (padrão `desktop`), que o boot console não herda; `ui.startMode` virou legado e não decide mais. "Abrir o Orbitals em", onboarding e Configurações do Desktop gravam a chave nova. Prova no app: config com `startMode: console` e `forkTheme: console` abriu em Desktop; com `--console-shell-boot` abriu no Console. Substitui a migração `startModeRev` da fatia 2b. | codado |
| 4a | Cada fase da abertura do processo principal vai para o log quando passa de 150 ms (`boot phase slow: <fase> <ms>`), para a travada "last: start" ter nome no próximo log do aparelho. Com a biblioteca de teste nenhuma fase passou de 150 ms; a tela só apareceu em `shown@5384` ms, ponto a investigar. | codado |
| 4b | Investigar a janela em 5 s e as travadas de 2 a 4,7 s com o log novo do ROG Ally; passar o que for síncrono para depois do primeiro desenho, com aviso "Atualizando biblioteca…". Investigar as 4 quedas seguidas da tela com duas instâncias. | próxima iniciativa |
| 1a | Imagem de carregamento do portátil enquanto ele descompacta (`build.portable.splashImage`, `release-extras/portable-splash.bmp`). | codado |
| 1b | Migração automática do portátil para o app em pasta (`%LOCALAPPDATA%\Programs\Orbitals Game`, base já pronta no `APP-INSTALADO-PLAN`): o atualizador instala a pasta, copia o `data\`, recria atalhos e reaponta o alvo do boot console. Depende do canal (site e Nightling) levar o pacote em pasta (P3 do `APP-INSTALADO-PLAN`). | próxima iniciativa |

## Revisão de código (14/12) aplicada
- Com o Início novo, a dica da tela para Start/Select (ex.: "Não instalados" na Biblioteca) sai do rodapé: Start é sempre Perfil (H6). O "Não instalados" continua no botão da linha de abas.
- Conquistas do destaque vêm do resumo de todos os jogos (`achievementsSummaryMap`, uma vez por montagem), não da lista do jogo a cada foco.
- Barras de 14 dias pedem até 400 sessões (`activityByGame(id, limit)`), não as 50 de antes.
- Falha conhecida: "real process lifecycle" (launch-and-guide) também falha na `main` limpa rodando a suíte inteira; passa sozinho.

## Pedidos do dono (portão da versão, item 5)

| Pedido (14/12) | Prova |
| --- | --- |
| Abas no centro, perfil à esquerda (H5) | Medida no app: avatar x 68–110, centro das seções a 1 px do centro da janela (1366 px); print `fatia2-hero-2.png` |
| Start abre Perfil, Select abre Configurações (H6) | App: M abriu o Perfil, V abriu Configurações (rodada Sonnet da fatia 1); teste `home-foco-no-jogo.test.js` |
| Da Loja, RB não vai ao Perfil; no Perfil LB/RB troca abas (H11) | Teste `H11` em `home-foco-no-jogo.test.js` |
| Glifo só no rodapé, nunca no header nem dentro das telas (H12) | Teste `H12` (varre `renderer/fork`); app: 0 glifo visível fora dos rodapés em Início, Biblioteca, Notícias, Loja e Perfil |
| Destaque do jogo com tempo, sessões, save e conquistas, sem botões (H7) | App: título, 4 números, save "Backup há 3 dias", conquistas "12 de 20", 14 barras, 0 botão no destaque |
| Só a primeira fileira na dobra (H8) | App: trilhos começam em 673 px de 768, só o título de Notícias aparece acima do rodapé |
| Rodapé de dicas menor | Print de Notícias e do Início com o rodapé novo |
| Destaque menor e tipografia da Mona Sans, header como antes | Print `fatia2-hero-2.png` (19:30) |
| Abrir sempre em Desktop pela área de trabalho | App: config com `startMode: console` abriu em Desktop, em janela; com `--console-shell-boot` abriu no Console; testes `quit-guard-and-startmode` |
| Apps de inicialização só no boot console | Testes `console-boot` com e sem `--console-shell-boot` |
| Tela de carregamento do portátil | Portátil gerado e aberto: imagem na tela 1,2 s depois do clique |
| Migração do portátil para app instalado (1b) e travadas da abertura (4b) | **Sem prova: fora desta versão**, registrados como próxima iniciativa |
