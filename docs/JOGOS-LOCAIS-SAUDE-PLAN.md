# Jogos Locais · tela repaginada e saúde da biblioteca · decisões e fatias

Iniciativa: dar um visual bom e fácil de usar à tela de configuração de Jogos Locais e trazer de volta, bem visíveis,
os recursos da extensão do Playnite que conferem se o jogo ainda está na pasta e o reencontram quando ele muda de
lugar. Branch: `feat/jogos-locais-saude`, a partir da `main` (v1.35.1). Decisões fechadas com o dono em 09/12/2026.

## O que já existe (lido no código em 09/12/2026)

- Back end em `main/fork/local-library.js`: pastas monitoradas, varredura, importação, histórico,
  `checkIntegrity` (pasta/`.exe` ausente), `searchLostGames` + `relinkGames` (jogo movido), `removeGames`.
- Vigia de pastas em `main/fork/local-watch.js`: avisa de jogo novo, 1 min depois do boot, nunca com jogo aberto.
- Tela `renderer/fork/local/local-ui.js` (1158 linhas), já em `FORK_MODAL.open`, com 5 abas: Biblioteca, Procurar,
  Pastas, Reparar, Histórico.

Bugs achados na leitura (corrigidos na fatia 1, cada um com teste antes do conserto):
1. Reparar mostra nome e status `undefined`: a tela lê `b.title`/`b.status`, o back end manda `name`/`statusSummary`.
2. Histórico mostra nome e caminho vazios: a tela lê `h.nome`/`h.caminhoExe`, o back end grava `nomeJogo`/`origem`.
3. A busca de jogo movido só acha se o `.exe` tem o mesmo nome **e** a pasta (ou a de cima) tem o nome do jogo ou o
   nome antigo. Pasta renomeada ou jogo levado para fora das pastas monitoradas não é achado.
4. Texto com jargão ("Relinkar", "Pronto para Relink", "Verificar Integridade") e cores fixas (`#fca5a5`, `#2dd4bf`,
   `#94a3b8`) fora dos tokens do Console.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Três abas:** Biblioteca, Pastas e Logs da biblioteca. O "Procurar novos jogos" passa para dentro da Biblioteca (botões no topo + faixa "X jogos novos nas pastas"). | Dono, 09/12 |
| D2 | **Reparar dentro da Biblioteca:** faixa no topo "X jogos precisam de atenção (Y mudaram de lugar · Z sumiram) [Corrigir]" e selo no card (movido / sumiu). [Corrigir] abre a lista de correções: caminho antigo → novo com [Aceitar]; não achado com [Apontar .exe] e [Desinstalado]. | Dono, 09/12 (esboço aprovado) |
| D3 | **Quando conferir:** ao abrir a tela, ao mandar jogar (jogo sumido oferece procurar em vez de dar erro), botão manual "Conferir agora" e conferência periódica **uma vez por semana**, em segundo plano, nunca com jogo aberto. | Dono, 09/12 |
| D4 | **Busca inteligente + manual:** nas pastas monitoradas por nome do `.exe`, nome parecido da pasta e tamanho do `.exe`; o mesmo caminho em outras letras de HD (D: → F:); se não achar, "Apontar o .exe" pelo diálogo do sistema (`dialog.showOpenDialog` no main, nunca caminho vindo da tela). | Dono, 09/12 |
| D5 | **Jogo sumido e não achado vira "Desinstalado":** fica na biblioteca acinzentado, guarda tempo jogado e capa, volta sozinho se a pasta reaparecer. Remover continua possível, com confirmação (só o registro; nenhum arquivo do usuário é apagado). | Dono, 09/12 |
| D6 | **Aviso:** notificação "X jogos precisam de atenção" + selo no card. Se o novo lugar foi achado com certeza (mesmo `.exe`, mesmo tamanho, um único candidato), corrige sozinho e só avisa. | Dono, 09/12 |
| D7 | **A notificação tem atalho [Corrigir]** que abre a tela de Jogos Locais na Biblioteca, já na lista de correções. | Dono, 09/12 |
| D8 | **Logs da biblioteca:** a conferência (manual ou semanal) grava um registro por fonte varrida com data, quantos jogos conferidos e o que achou em cada uma (novos, movidos, corrigidos sozinho, sumidos). A aba "Logs da biblioteca" substitui "Histórico" e mostra as importações e as conferências numa linha do tempo; cada conferência abre o resultado por fonte. | Dono, 09/12 |
| D9 | **Escopo da conferência semanal: Jogos Locais + emuladores + Steam.** Jogos Locais vêm primeiro (fatias 1–5); emuladores e Steam entram nas fatias 6–7, depois de investigar como o upstream guarda essas bibliotecas. | Dono, 09/12 |

Provisórias (confirmar com o dono):
- P1. "Logs da biblioteca" foi lido como a aba que substitui Histórico dentro da tela de Jogos Locais; quando
  emuladores e Steam entrarem (D9), o mesmo log precisa de uma entrada também em Configurações › Biblioteca.
- P2. "Com certeza" na correção automática (D6) = um único candidato com mesmo nome de `.exe` e mesmo tamanho.
  Qualquer dúvida vai para a lista de correções.
- P3. O estado da conferência semanal (última data, próxima) fica em `local-library.json` (`ultimaConferencia`) e o
  log em `library-checks.json` com teto de 52 registros (um ano).

## Fatias

| Fatia | Escopo | Par |
| --- | --- | --- |
| 1 | Bugs 1–3 com teste antes do conserto: nomes de campo em Reparar/Histórico; busca de jogo movido nova (D4) no back end, com pontuação por nome de `.exe`, pasta parecida, tamanho e troca de letra de HD; IPC `fork:local:pickExeForGame` com diálogo no main. `tests/fork/local-saude.test.js`. | A |
| 2 | Estado "Desinstalado" (D5) no back end e na prateleira (card acinzentado, volta sozinho); conferência ao jogar (D3): jogo sumido oferece procurar. | A |
| 3 | Tela refeita (D1, D2): três abas, faixas de "precisa de atenção" e "novos", selo no card, lista de correções com Aceitar / Apontar .exe / Desinstalado, texto simples em pt-BR, tokens do Console (`padrao-visual`, `modal-input-isolation`, `listas-grandes` para a grade). | B |
| 4 | Conferência manual e semanal (D3) só de Jogos Locais: agendador no main (`unref`, nunca com jogo aberto, custo zero no boot), notificação com [Corrigir] (D6, D7, skill `notificacoes`). | B |
| 5 | Logs da biblioteca (D8): gravação por fonte e aba de linha do tempo. | C |
| 6 | Investigar e plugar emuladores (ROMs que sumiram/mudaram) na conferência semanal (D9). | C |
| 7 | Plugar Steam (jogo desinstalado fora do app) na conferência semanal (D9) e entrada do log em Configurações (P1). | D |

Cada fatia: `orcamento-performance` antes/depois, `nao-regressao` nos dois temas (prioridade Console), revisores
`fork-code-reviewer` e `fork-security-reviewer`, prova real no DOM e print (regra 10), testes rodados em Sonnet.

## Ambiente de teste

Script `dev-jogos-locais.bat` (a criar na fatia 1, no molde de `dev-tema.bat`): `ORBITALS_DATA_DIR` em
`dev-data-locais\`, tema Console, `local-library.json` apontando para `dev-data-locais\pastas\` com jogos falsos
(`.exe` de verdade e de lixo). Roteiro: importar 4 jogos; renomear a pasta de um; mover outro para uma segunda pasta
monitorada com letra diferente simulada (`subst`); apagar um terceiro; rodar "Conferir agora" e conferir faixa,
selos, notificação com [Corrigir], correção automática e o log. Nunca as pastas reais do dono.

## Fatia 1 · feita, sem commit (09/12/2026)

Worktree `.claude/worktrees/jogos-locais-saude` (branch `feat/jogos-locais-saude`); o checkout principal é o do uso
diário e não foi tocado.

- `main/fork/local-relocate.js` (novo, sem I/O): `findMoved` com troca de letra de HD, mesmo nome de `.exe`
  pontuado pela pasta e pelo tamanho, pasta com o nome do jogo (`.exe` renomeado); `game.exe` genérico só conta com a
  pasta parecida; confiança `certain` / `likely` / `none` (P2); `newInstallDir` guarda a raiz (Hades II\Ship).
- `main/fork/local-library.js`: `searchLostRun` usa `findMoved` e devolve `candidatos` e `confianca`; status em
  pt-BR simples; `relinkGames` aceita o que a própria busca propôs (mapa `proposals`, pode estar em outro HD) ou um
  `.exe` dentro das pastas monitoradas; `relinkFromPicked` e `pickStartDir`; `exeSize` gravado na importação, no
  relink e atualizado no `checkIntegrity`.
- `main/fork/index.js` + `preload.js`: `fork:local:pickExeForGame` (diálogo no main, a página manda só o id).
- `renderer/fork/local/local-ui.js`: campos certos em Reparar (`name`, `statusSummary`) e Histórico (`nomeJogo`,
  `origem`); botão "Apontar o .exe" / "Escolher outro .exe" em cada jogo da lista de movidos. Visual e texto antigos
  ficam para a fatia 3.
- `tests/fork/local-saude.test.js`: 12 testes. O de campos falhou com a tela antiga
  (`Reparar lê b.title, mas checkIntegrity manda ... name ... statusSummary`) e passa com o conserto.

Depois dos revisores (sem achado alto de segurança; um alto de código):
- `.exe` de lixo (`UnityCrashHandler64.exe`, `unins000.exe`) não entra mais como candidato pela pasta do jogo
  (`isJunkExe` = a mesma lista de bloqueio da varredura).
- Vem marcado só o `certain` ou um único candidato achado pelo mesmo nome de `.exe` nas pastas monitoradas; troca de
  HD sem tamanho conferido e palpite pela pasta esperam a pessoa marcar (evita `.exe` plantado num pendrive).
- `gameDirReason` (raiz de disco, Windows, pasta inteira do usuário) vale para propostas, relink e "Apontar o .exe";
  Arquivos de Programas\Jogo passa (antes `dangerousRootReason` recusava). `newInstallDir` nunca devolve `F:`.
- Propostas guardam o caminho canônico e são apagadas a cada busca e quando as pastas mudam.
- Letras de HD que não respondem em 1,5 s ficam de fora; tamanhos conferidos em paralelo (8) com cache.
- `looseName` existe só em `local-relocate.js`.

Pedido do dono no meio da fatia (09/12): o aviso instantâneo de jogo novo fica; o sino vira símbolo de jogo novo
(controle com "+"). `icon: 'new-game'` em `index.js`, `glyph` no `achievement-toast.js`, desenho em
`achievements/toast.js` e `notifications/notifications-popover.js` (a central do Console usa o mesmo mapa).

Limites assumidos: jogo que sumiu antes de qualquer conferência não tem `exeSize` e nunca é `certain`; a busca pela
pasta com o nome do jogo só olha a pasta imediata do `.exe`.

Achado: `createLocalLibraryManager` com pasta de dados vazia importa as pastas **reais** do Playnite da máquina
(`resolvePlayniteLocalConfig`), e os testes antigos em `tests/fork/local-games-watch.test.js` não criam o
`local-library.json` antes, então leem os HDs do dono. Os testes novos criam o arquivo vazio.

## Fatia 2 · feita, sem commit (09/12/2026)

- `local-library.js`: `uninstalled` + `uninstalledAt` no jogo; `markUninstalled(ids)`; `checkGame(id)` (um stat, antes
  de jogar); `checkIntegrity` separa `uninstalled` de `broken` e devolve sozinho (`returned`) quem voltou; achar de
  novo (relink, Apontar o .exe) limpa o estado; `getShelfEntries` e `main.js` (gancho `[FORK] D5`) passam o campo.
- IPC `fork:local:markUninstalled` e `fork:local:checkGame` + preload.
- Tile: `console-library.js` reaproveita o cinza do "Não instalado" (`is-ni is-gone`) com chip "Desinstalado" e ícone
  de pasta com traço; `desktop-lojas.js/.css` faz o mesmo no card do Desktop, sem botão de instalar. Desinstalado
  **continua visível** (não entra no controle "mostrar não instalados", que é das lojas).
- Ao jogar (D3): `manager.launchGame` passa jogo local por `FORK_LOCAL_LIB.guardLaunch`; `.exe` presente segue na hora
  (passagem única `consumePass`). Sumido ou desinstalado abre a caixa `.fk-locg` (FORK_MODAL): Procurar agora → achado
  ("Usar este lugar e jogar", espera a biblioteca reler) ou não achado (Apontar o .exe / Marcar como desinstalado).
  O atalho `play:` (`launchById`) também passa pela guarda. Jogo aberto por fora do manager (tema Padrão, que chama o
  `launchGame` do `app.js` direto) continua com o erro antigo do upstream: limite assumido desta fatia.
- Revisão: Cancelar durante a releitura não abre o jogo; sem a ponte não entra em laço; clique duplo abre uma vez;
  releitura que já rodava é seguida de outra (a que começou antes podia ter lido o caminho velho).
- Aba Reparar: botão "Marcar como desinstalado (n)".
- Ambiente: `dev-jogos-locais.bat [limpar]` + `scripts/dev-seed-jogos-locais.js` (porta 9336, dados em
  `dev-jogos-locais-data\`, sem copiar nada do `data\`). Cenário: Hades II normal, Hollow Knight com a pasta renomeada,
  Celeste movido para a segunda pasta, Cuphead apagado, Ori desinstalado, Dead Cells novo. Os `.exe` são falsos: não
  clicar em jogar depois de corrigir.

Achado para a fatia 3: a varredura de "novos" lista o jogo movido (Celeste, Hollow Knight GOTY) como **novo**; se a
pessoa importar, duplica. Na lista, um achado cujo `.exe` bate com um jogo sumido deve aparecer como "mudou de lugar"
(e oferecer corrigir), nunca como novo. O vigia de pastas (aviso de jogo novo) precisa da mesma regra.

## Fatias 1 e 2 · commit `6df42c2` (09/12/2026, com aval do dono; um commit só porque as duas mexem nos mesmos arquivos)

## Fatia 3 · commitada (09/12/2026)

- Achado da fatia 2 corrigido: `matchMovedInScan` (`local-relocate.js`, sem I/O) liga o achado da varredura ao jogo
  sumido (mesmo nome de `.exe` e mesmo tamanho; sem tamanho, a pasta parecida). `scanRun` marca `mudouDeLugar`,
  `jogoId`, `jogoNome`, `caminhoAntigoExe`, `mesmoTamanho` e não marca para importar; o vigia não avisa esse caso como
  jogo novo. Na tela ele aparece em "Mudaram de lugar" com "Corrigir o caminho" (relink do mesmo id, nunca importa).
- Tela em três abas (D1): Biblioteca, Pastas, Logs da biblioteca. Na Biblioteca: botões "Procurar novos jogos" e
  "Conferir agora", faixa "X jogos precisam de atenção (Y mudaram de lugar · Z sumiram) [Corrigir]", faixa "X jogos
  novos nas suas pastas [Ver e importar]", selo no card (Mudou de lugar / Sumiu / Desinstalado). Os painéis "Jogos novos"
  e "Corrigir jogos" abrem dentro da Biblioteca (`state.libView`), com "Voltar para a biblioteca".
- Corrigir (D2): mudou de lugar → marcar e "Aceitar marcados" (vem marcado só o certo) ou "Escolher outro .exe";
  não achado → "Apontar o .exe" ou "Desinstalado".
- Ao abrir a tela (D3): `checkHealth` = conferência (um stat por jogo) → busca de lugar novo só se alguém sumiu →
  varredura de novos. Nomes antigos de aba (`scan`, `repair`) caem no painel certo da Biblioteca.
- Visual: tokens do Console declarados na camada (`.fk-loc-screen-back`, fica no `<body>`), um acento só (`--fkl-alert`)
  para "Sumiu" e o aviso; textos simples em pt-BR, sem "Relinkar"/"Integridade"; EN em `i18n/en/jogos-locais.js`.
- Provisórias: "Remover da biblioteca" continua só no ✕ do card (sem confirmação, como antes); a conferência ao abrir
  também varre as pastas atrás de novos (custo de disco no main, assíncrono, uma vez por abertura).

## Próximo passo

Dono testa a fatia 3 com `dev-jogos-locais.bat limpar`. Depois, fatia 4 (conferência semanal + notificação com [Corrigir]).
