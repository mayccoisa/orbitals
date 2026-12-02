# Boot prioritário, controle no perfil e fluidez do Console · decisões e fatias

Iniciativa: abrir o Orbitals rápido ao ligar o PC, garantir que o controle selecione o perfil mesmo quando ligado depois da abertura e devolver a fluidez de navegação entre itens no tema Console.
Branch: `feat/boot-fluidez` (em `.claude/worktrees/boot-fluidez`), criada a partir da `main` (`v1.17.1`).
Decisões fechadas com o dono em 02/12/2026, por grilling em uma rodada.

## Diagnóstico de origem (boot real de 02/12/2026 às 11:02 em `data/boxshelf.log`)

1. **Tempestade na abertura (0–12 s):** `fork.init` subia `guide.prewarm()` na largada; o `manager.js` injetava 11 CSS + 20 scripts do Console em fila indiana (31 `.then()` sequenciais); e nos primeiros segundos disparavam juntos `library:scan` completo (travadas de `462 ms` em PSP, `2210 ms` em PS4 e `7180 ms` em GameCube), `recomp.start` + `recompManual.scan`, `steamDownloads`, `consoleBoot`, `padwatch` (`1564 ms`), `ensurePearRunning` (abriu o Pear Desktop / YouTube Music aos 4 s), `updater`, `autoManuals` (`829 ms`), `hubSync`, `captures.organizeNow` e `moreShotsBg`.
2. **Controle sem resposta em "Quem vai jogar?":**
   - Aos 4 s do boot, o autostart do Pear Desktop roubou o foco da janela do Orbitals no Windows; como `renderer/app.js` só chama `FORK_HUB.pad` com `document.hasFocus() === true`, ligar o controle aos 42 s (`11:03:01`) não movia nem confirmava nada até o botão Guia forçar o foco de volta às `11:05:01`. O módulo `startup-focus.js` existia solto, sem conexão com `main.js` / `main/fork/index.js`.
   - Em `manager.js` (`pad()`), ficar mais de 1 s sem ler o controle (`t - lastPadT > 1000`, ex.: controle recém-ligado) ativava o mesmo `stale` de troca de modal, engolindo o 1º aperto de **A** na conta atual.
3. **Perda de fluidez na navegação:**
   - A cada toque no D-pad no Console, `idle-fx.js` removia `body.bs-still` e acordava o `#theme-canvas` (`themefx.js`) e o `.sel-halo` da prateleira 3D escondida embaixo do `#forkHub` (que chegou até a entrar em *attract mode* às `11:08:07` e registrar 3 travadas de ~315 ms).
   - Em `focus-engine.js`, cada passo chamava `getBoundingClientRect()` até 4× em todos os `[data-fx]`; `paintFooter` reconstruía `foot.innerHTML` com SVGs a cada passo; `.fkc-plat-chip` aplicava `backdrop-filter: blur(8px)` em cada card sobre o `.fkh-bg-layer` em cross-fade de 420 ms; e `consolePad` esperava `380 ms` antes de repetir a `120 ms` por passo.
   - Em segundo plano, `moreShotsBg` repetiu `More screenshots: lr busy no list` a cada 1,7 s por mais de 6 minutos seguidos sem parar na 1ª falha.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Boot em 3 estágios por prioridade:** **1º (0 s)** Janela + "Quem vai jogar?" + Home a partir do `library-cache.json` (com CSS/JS do Console carregados em paralelo e sem `guide.prewarm()` síncrono nem scan pesado imediato quando já há cache); **2º** Foco da janela e leitor do Guia (`padwatch`); **3º** Só depois de o perfil estar definido **e** o app ficar **15 s ocioso** (sem input e sem jogo aberto, pausando se voltar a navegar) rodar em fila `library:scan` incremental, Recomp, Steam Downloads, Pear Desktop, Discord, updater, conquistas, capas, capturas e buscadores de fundo. | Q1 (Dono, 02/12) |
| D2 | **Controle sempre pronto ao ligar:** conectar o guardião de foco (`main/fork/startup-focus.js`) na abertura e antes de abrir apps em segundo plano (Pear Desktop / gaming apps), recuperar o foco automaticamente quando um controle conectar ou apertar botão com o Orbitals visível e sem jogo rodando, e aceitar o **1º clique** quando o controle acorda após inatividade na tela (mantendo o escudo `padRearm` contra clique fantasma em abertura/fechamento de modal ou volta de jogo). | Q2 (Dono, 02/12) |
| D3 | **Fluidez máxima no Console:** congelar totalmente a prateleira 3D escondida sob `body.fkc-console-theme` (`#theme-canvas` sempre em `bs-still`, `.sel-halo` parado, sem *attract mode* e sem reconstruir o DOM 3D em updates de fundo), medir `getBoundingClientRect()` **1 única vez** por candidato em `focus-engine.js`, cachear o HTML do rodapé em `paintFooter`, remover `backdrop-filter` repetido dos `.fkc-plat-chip` e usar cadência ágil ao segurar o direcional (`220 ms` inicial / `85 ms` por passo). | Q3 (Dono, 02/12) |
| D4 | **Circuit-breaker e ociosidade nos buscadores de fundo:** pausar na 1ª falha de lista/rede (`no list` / `busy`) a fonte com erro na sessão do `moreShotsBg` (fim do loop de 1,7 s por minutos) e só avançar buscadores de fundo quando o app estiver ocioso e fora de jogo. | Q4 (Dono, 02/12) |
| D5 | **Uma interação por vez na abertura:** nunca empilhar duas modais automáticas (ex.: modal de atualização + "Quem vai jogar?"). O seletor de perfil tem prioridade na abertura; o aviso automático de atualização só abre depois que o perfil foi confirmado e nenhuma outra modal está na tela. | Dono, 02/12 |

## Ordem das fatias

| Fatia | Escopo | Par de teste |
| --- | --- | --- |
| 1 | Boot em estágios (`boot-coordinator.js`), carga paralela do Console, guardião de foco (`startup-focus.js`), retomada de foco ao ligar controle, 1º clique aceito no perfil e circuit-breaker do `moreShotsBg` (D1, D2, D4) | A |
| 2 | Congelamento total da prateleira 3D/canvas sob o Console, leitura única de layout no `focus-engine.js`, cache em `paintFooter`, remoção de `backdrop-filter` nos chips de plataforma e cadência `220 ms / 85 ms` no D-pad segurado (D3) | A |

## Ambiente de teste

Atalho isolado `dev-boot-fluidez.bat` na raiz do worktree: sobe o Orbitals no tema Console usando `ORBITALS_DATA_DIR=dev-data-boot-fluidez` (separado do `data\` real), com biblioteca semeada pelo `dev-seed.js` e **duas contas de perfil** pré-criadas para o dono validar na hora:
1. Abertura imediata pelo cache na tela **"Quem vai jogar?"** sem travadas de fundo;
2. Ligar o controle depois de a tela já estar aberta (mesmo após outro processo tentar foco) e confirmar a conta no 1º toque de **A**;
3. Navegação lisa no D-pad (toque a toque e segurado) na Home e na Biblioteca, e início da fila de 3º estágio apenas após 15 s parado.

## Estado

02/12/2026: **Fatias 1 e 2 implementadas e verificadas** em `.claude/worktrees/boot-fluidez` (branch `feat/boot-fluidez`, ainda **sem commit** aguardando teste e aval do dono).

- **Testes automatizados (`checar.mjs --tela --tema todos`):** **TUDO OK** (196 s)
  - `sintaxe`: 104 arquivos sem erro
  - `régua estática`: 0 pioras (7 já reprovavam na `main`)
  - `testes de unidade`: **322/324 passaram** (2 falhas conhecidas, 0 novas; inclui 13 testes novos em `boot-coordinator.test.js`, `boot-modal-queue.test.js` e `startup-focus.test.js`)
  - `roteiro de telas (todos)`: **34 casos · passou 30 · falha conhecida 4 · falha nova 0**
- **Orçamento de performance (antes × depois no mesmo worktree):**
  - `boot` (5 rodadas; CPU antes: 60% → 13%): `boot_navegacao_ms` 551 → **387 ms**, `boot_1a_pintura_ms` 1150 → **799 ms** (teto 1900), `main_js_ms` 201,9 → **178,1 ms** (teto 400), `filhos_sync_qtd` 2 → **0** (teto 0), `filhos_sync_maior_ms` 95,2 → **0 ms** (teto 100), `main_travada_max_ms` 122 → **42 ms** (teto 100), `renderer_scripts_ms` 44 → **37 ms** (teto 150).
  - `interacao` (CPU antes: 21% → 3%): `grade_3000_ms` 489,4 → **269,4 ms** (teto 300), `dpad_med_ms` 3,1 → **1,4 ms**, `dpad_p95_ms` 7,5 → **7,4 ms** (teto 16), `limpar_busca_ms` 52 → **36 ms** (teto 1000), `longtasks_20_passos` 0 → **0** (teto 0), `console_secao_ms` 76,4 → **41,3 ms**.
- **Próximo passo:** dono testar no ambiente isolado (`dev-boot-fluidez.bat`, que sobe 2 contas no tema Console sem tocar `data\`) e validar com controle físico ligado após a abertura; se aprovado, fazer commits separados (Fatia 1 e Fatia 2) somente após aval explícito.

## Nota da frente `feat/logo-intro` (02/12/2026): a abertura mudou

A pedido do dono, a frente do logo e da abertura (`docs/LOGO-INTRO-PLAN.md`, branch `feat/logo-intro`) vai na próxima release. Leve isto em conta antes de implementar as fatias 1 e 2:

1. **A abertura agora dura ~3 s**, decisão D4 do dono. `renderer/fork/brand/intro.js` termina aos 3000 ms depois do `{play:true}` e expõe `ORBITALS_INTRO.maxMs = 3300` e `ORBITALS_INTRO.safetyMs = 8000`.
2. **Dois ganchos `/*[FORK]*/` em `renderer/app.js`:**
   - o fallback de reveal depois do play (antes `2200`, linha ~4762) lê `ORBITALS_INTRO.maxMs`;
   - a trava "never stuck on the logo" (antes `5000`, linha ~4732) lê `ORBITALS_INTRO.safetyMs`.

   Depois da release, traga a `main` para a `feat/boot-fluidez` antes de mexer nessas linhas.
3. **O tempo de "abrir imediato" (D1) agora é play + 3 s.** O play só sai em `revealShelf()`, depois de `holdForCovers`. Até lá o `#splash` (z-index 200) cobre tudo, inclusive o "Quem vai jogar?".
4. **O dono escolheu os 3 s para "carregar por baixo"** (D5 do LOGO-INTRO-PLAN), e a execução disso ficou com vocês, que são donos da ordem do boot:
   - **Já acontece:** o `FORK_HUB.preloadConsole()` (app.js:4789) já baixa o tema Console durante a abertura.
   - **O que dá para ganhar:** montar o Console ou o "Quem vai jogar?" atrás do splash na janela [play, play+3000]. Hoje `FORK_HUB.init` só roda em `afterReveal()`, depois que o splash sai.
   - **O que segurar:** deixar a fila do 3º estágio só para depois do splash.
5. **A animação aguenta main thread ocupado.** Ela anima só `transform`/`opacity` e roda no compositor. O fim depende de um `setTimeout`, então tarefa longa durante a abertura atrasa a entrada da Home na mesma medida (medido: 3,64 s livre e 3,69 s com o main bloqueado 70 de cada 90 ms).
6. **O controle não pula a abertura**, só teclado e clique (`keydown` em captura no `window`). Se o D2 mexer em foco ou no `padRearm`, cuide para o 1º aperto de A depois do splash não ser engolido nem virar escolha de perfil sem querer. Se quiserem pulo pelo controle, ele precisa armar na soltura.
