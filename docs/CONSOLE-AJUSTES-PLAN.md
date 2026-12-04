# Ajustes do Console · plano (branch `fix/vinculo-e-console-ajustes`)

Pedido do dono (fotos da TV, modo Console): detalhes do jogo em Jogos Locais e Notícias (idioma e matéria completa).

## Decisões (provisórias até o dono confirmar)

- **D1. Entrada dos detalhes.** A no card já abria o perfil do jogo (`console-game.js`, D11 do tema), também nos
  Jogos Locais; a dica dizia "Abrir jogo" e parecia que A iniciava o jogo. A dica do card virou **"Ver detalhes"** em
  todas as plataformas (`console-library.js`). No perfil, **X abre "Opções do jogo"** e há um botão **Opções** no
  cabeçalho, ao lado de Favoritar (Y continua favoritando).
- **D2. Onde os dados ficam.** Renomear, status e capa usam os mesmos stores e IPCs do Details e do Desktop:
  `cfg.games[id].title`, `cfg.games[id].status` (`game:rename`, `game:status`) e `pccovers` por id (`pccover:*`).
  O id do jogo local já entra nesses stores no `buildLibrary` (`ownTitle`, `pccovers.cover`). Nada é gravado na pasta
  do jogo nem no `local-library.json`. Nenhum IPC novo para o ajuste 1.
- **D3. Status.** Os 4 do upstream: Não iniciado, Jogando, Zerado, Pausado (`config.GAME_STATUS`).
- **D4. Renomear com controle.** Teclado na tela no molde do perfil do jogador (X apaga, Y espaço, "Nome original"
  volta ao nome do arquivo). Teclado físico também funciona.
- **D5. Para quem aparece.** Nome e capa: jogos de PC (`kind: 'steam'`: Jogos Locais, PC, Custom, Recomp). ROMs só
  status (renomear ROM pede `systemId` + `file`, fica para outra fatia).
- **D6. Ponto de extensão das capas.** "Buscar capa" e "Trocar capa" chamam só
  `FORK_CONSOLE_GAME_MENU.openCoverPicker(game, kind)` (`kind`: `'search'` | `'own'`). O stub atual: `search` lista
  as opções do `pccover:options` (Steam, SteamGridDB) numa grade e usa a escolhida com `pccover:use`; `own` abre o
  seletor de arquivo (`pccover:own`). A próxima fatia registra o picker novo com
  `FORK_CONSOLE_GAME_MENU.setCoverPicker((game, kind, { done, say }) => ...)`, sem mexer no menu.
- **D7. Idioma das notícias.** Filtro no main, na coleta (`main/fork/news-lang.js`): campo `lang` da fonte fora de
  pt/en/es derruba; texto com mais de 15% de letras não latinas (cirílico, grego, árabe, hebraico, CJK, coreano,
  tailandês, devanágari) derruba; texto latino com cara clara de alemão, francês, italiano ou polonês derruba. Vale
  também para o cache antigo. Os itens da Steam vêm com `lang: 'en'` fixo; o PlayGround.ru chega por ali (feed
  externo da Steam) e cai pela regra do texto.
- **D8. Matéria completa no app.** Botão "Ler matéria completa" só em notícia de site (`kind !== 'game'`); a da Steam
  já vem com o texto inteiro. O main baixa por **id de notícia que ele mesmo listou** (`fork:news:article`, nunca URL
  da tela): só https (redirect também), 9 s de timeout, 2,5 MB, só `text/html`, sem executar nada (regex sobre o
  HTML, estilo modo leitura: `<article>`/`<main>`/`<body>`, parágrafos, títulos, listas, citações e até 12 imagens).
  Imagens em `<userData>/news-leitura` (raiz bsfile própria), apagada na abertura e ao sair; texto em memória por
  1 hora. Nada entra no `news-cache.json`. Falhou: mensagem com o motivo e o botão "Abrir no navegador" (upstream
  `openExternal`, allowlist dele).
- **D9. Orçamento.** O CSS novo mora nos módulos e entra no primeiro uso (`<style>` injetado; CSP já permite
  `'unsafe-inline'` em `style-src`, precedente em `accounts-ui.js`). `console-game.js` cresce 1,4 KB (40,6 → 42,1 KB)
  pela ligação do menu: a régua marca "piorou"; o dono decide se aceita.

- **D10. Busca de imagens (dono, 04/12).** `main/fork/image-search.js`, molde do Playnite: janela oculta (show:false,
  sandbox, contextIsolation, sessão em memória própria, sem preload do app), uma busca por vez, 10 s, fecha ao fim. Google
  Imagens primeiro (recusa o consentimento e volta), DuckDuckGo (`i.js` com o `vqd` da página) quando o Google não traz nada.
- **D11. Tipos.** Capa (`imagesize:600x900`), ícone (`tbs=ic:trans`), fundo (`wallpaper imagesize:1920x1080`). Termo começa
  com o nome do jogo, editável no teclado na tela (X apaga, Y espaço).
- **D12. Só a pedido.** Opções do jogo: Buscar capa, Buscar ícone, Buscar fundo. Grade de 20 com "Carregar mais"; X na grade
  volta ao termo. "Trocar capa" (arquivo) segue no stub do menu.
- **D13. Salvar.** IPCs `fork:imgsearch:search|page|choose`; a tela escolhe por id (16 hex) dos resultados guardados no main.
  Miniaturas voltam em data URI (a CSP não abre para os servidores de busca). Original só https, redirect também, 15 MB;
  falhou, a miniatura. Validação pelos bytes (jpg/png/webp; gif e bmp convertidos para png). Capa vai para `pc-covers`
  pelo `pccovers.own` (dep `setCoverFile` no `fork.init`); ícone e fundo em `<userData>/fork-game-art/<tipo>/<id>.<ext>`.
- **D14. Ponto de extensão.** O menu passa ao picker `show`, `panel`, `setAction`, `keys` e `back` (além de `done`/`say`);
  picker que devolve `false` cai no stub.
- **D15. Capas padrão.** `renderer/fork/theme/default-covers.js`: as 4 artes do esboço aprovado, hash do nome, um data URI por
  arte (4 no total), nome em HTML por cima (600, #f3efe8, até 3 linhas). Entrou no card das grades do Console no lugar do
  ícone genérico; capa que falha some (`onerror`) e mostra a padrão por baixo.

## Fatias

1. Feito: opções do jogo no perfil do Console (status, renomear, entradas de capa pelo ponto de extensão).
2. Feito: filtro de idioma e leitura da matéria completa.
3. Feito em parte: busca de imagens (capa, ícone, fundo) e capas padrão nas grades do Console.
4. Feito: capa padrão no perfil (capa e imagem do jogo, por baixo da arte, aparece se faltar ou quebrar); ícone e fundo
   da busca lidos de `fork-game-art` no `buildLibrary` (`fork.gameArt`, raiz liberada no `bsfile`). Verificado no app de teste
   (`dev-console-ajustes.bat`, semente `scripts/dev-seed-console-ajustes.js`) com prints em `output/orbitals-console-ajustes`.
   Achados corrigidos: a CSP bloqueava o `onerror="this.remove()"` das capas (a quebrada cobria a padrão); título da capa
   padrão embaixo do selo da plataforma; linhas da grade de resultados da busca sobrepostas.
5. (texto original da fatia 4, para referência) capa padrão no perfil do jogo (`console-game.js`, `heroOf`/capa do cabeçalho); aplicar ícone e fundo salvos
   (`fork-game-art`) no `buildLibrary` (gancho `[FORK]` em `art.hero`/`art.icon` do `pcGame`); verificação no app de teste
   com dados mock e prints em `output/orbitals-console-ajustes` (grade, perfil, opções, resultados, capa salva, Notícias).
6. Feito (04/12): régua estática de volta ao orçamento. A regra de capa e as ligações novas saíram de `console.js`,
   `console-game.js` e `console-library.js` para módulos já carregados juntos: `default-covers.js` ganhou `coverOf`
   (capa: nunca o ícone do .exe nem o fundo escolhido), `backdropOf` (fundo do perfil), `freshGame`, `refreshProfileArt`,
   `redraw` (grade redesenhada mantendo foco e rolagem) e o tratamento do `onerror` que a CSP bloqueia;
   `console-game-menu.js` ganhou `openFor` e `profileClosed`. Regra nova: **fundo escolhido não é capa** (Celeste só com
   fundo mostra a capa padrão na grade, no 3D, na busca e no perfil; o fundo vale só no fundo e no cabeçalho do perfil).
   Coleções, Perfil do usuário e Busca usam a capa padrão por baixo da arte, como a grade e o 3D.

## Próximo passo

- A grade e o perfil do Console não se redesenham quando a biblioteca muda: capa, ícone ou fundo escolhidos só aparecem
  depois de recarregar a tela. O `library:changed` com `pcCover`/`gameArt` já chama o `refresh(true)` do `app.js`; falta o
  Console reabrir a vista atual com os jogos novos.
- Decidir com o dono: jogo local cujo .exe só tem o ícone genérico do Windows ganha o cartão de ícone ("APP") e não a capa
  padrão (5 de 6 jogos nos dados de teste).
- Régua estática: a régua da main mede com CRLF (`git archive`) e a cópia de trabalho destes arquivos está quase toda em LF.
  Se o git regravar os arquivos com CRLF (checkout, stash), eles crescem cerca de 0,6 a 0,8 KB e podem voltar a reprovar:
  medir de novo depois do commit.
- Conferir no app: ícone escolhido nas telas; foco volta ao botão Opções ao fechar com B; a grade de capas navega com o direcional; o teclado
  na tela não rouba as setas quando o campo está com o foco do teclado físico.
- Falhas de `quit-desktop.test.js` (6) não são deste ajuste: o teste pede funções que o módulo atual não tem.
