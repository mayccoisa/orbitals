# Cobertura da suíte de tela do Orbitals Game

Mapa das áreas do produto contra os casos de `scripts/regressao/` (input em `mapa.json`, fluxos em `fluxos*.mjs`).
Áreas tiradas dos módulos de `renderer/`, `renderer/fork/` e `main/fork/`. Atualizado em 23/12/2026 (v1.39.0).

Legenda: **core** é o que a suíte tem que cobrir primeiro; "sem caso" é lacuna conhecida; "aparelho real" vai para a
lista de conferência do dono, com o motivo de não dar para automatizar.

## Core, em ordem

| # | Área | Módulos | Casos | Situação |
| --- | --- | --- | --- | --- |
| 1 | Biblioteca: plataformas | `renderer/fork/layouts/recomp-hub.js`, `renderer/fork/theme/console-library.js` | `fluxo-desk-bib-plataformas`, `fluxo-console-bib-plataformas` | coberto nos dois temas |
| 1 | Biblioteca: Toda a Biblioteca, chip e ordem | idem | `fluxo-desk-bib-toda`, `fluxo-console-bib-todos` | coberto nos dois temas |
| 1 | Biblioteca: Jogos Locais | idem + `main/fork/local-library.js` | `fluxo-desk-bib-locais`, `fluxo-console-bib-plataformas` | coberto (local-library.json falso da `semente-local.mjs`) |
| 1 | Biblioteca: busca | idem | `fluxo-desk-bib-busca`, `fluxo-desk-busca-biblioteca`; Console: `con-busca`, `con-busca-a` | Desktop coberto; coberto nos dois temas (Console pelo Y) |
| 1 | Biblioteca: favoritos (aba, marcar e desmarcar) | idem + `desktop-game.js`, `theme/console-game.js` | `fluxo-desk-bib-favorito`, `fluxo-console-bib-favoritos`, `fluxo-console-bib-favorito` | coberto nos dois temas |
| 1 | Biblioteca: não instalados | `renderer/fork/downloads/steam-downloads-ui.js`, `console-library.js` (`installed === false`) | sem caso | aparelho real: o filtro só existe para jogo da Steam com conta e biblioteca reais; a semente não tem Steam |
| 2 | Abrir e jogar | `main.js` (`launch:pc`), `main/launcher.js`, `main/fork/index.js`, `main/fork/activity.js`, `renderer/app.js` (`#launch`) | `fluxo-desk-jogar-local`, `fluxo-console-jogar-local` | coberto até onde o exe falso alcança (abaixo) |
| 2 | Jogar: tela cheia, padwatch, menu Home no jogo | `main/padwatch`, `main/homemenu`, `main/fork/freeze-tracker.js` | sem caso | aparelho real: precisa de jogo com janela em tela cheia e controle físico |
| 3 | Página do jogo, Desktop: abas e ações | `renderer/fork/desktop/desktop-game*.js` | `fluxo-desk-jogo-abas` (Visão geral com as sessões, Conquistas, Capturas, Dados salvos, Mods, Manual & encartes), `fluxo-desk-jogo-acoes` (Jogar presente, Favoritar marca e desmarca, Mais opções abre e B fecha), `fluxo-desk-menu-rapido`, `fluxo-desk-tecla-i`, `fluxo-desk-atividade`, `pad-lateral-jogo-*` | coberto; o Desktop não tem aba Atividade, a atividade fica na Visão geral |
| 3 | Página do jogo, Console: abas e ações | `renderer/fork/theme/console-game*.js` | `fluxo-console-jogo-abas` (Visão geral, Conquistas, Atividade, Capturas, Saves, Mods, Sobre o jogo, Manual), `fluxo-console-jogo-vazio` (jogo sem dados: abas e cartões marcados como vazios, medidos em 3 tamanhos de tela), `fluxo-console-jogo-acoes` (Jogar presente, Favoritar marca e desmarca, Opções abre a camada .fkgm e B fecha) | coberto; Jogar de verdade é o core 2 |
| 4 | Navegação por controle simulado | `renderer/fork/layouts/manager.js`, `renderer/fork/theme/console.js`, `desktop-game*.js`, `console-game*.js` | `con-*` e `pad-*` do `mapa.json` (seta na barra, LB/RB de seção, B volta, RB nas abas do jogo no Desktop); `fluxo-console-nav-a-secao` (seta, A entra na seção, B volta à barra), `fluxo-console-nav-jogo-setas`, `fluxo-console-nav-jogo-lb-rb`, `fluxo-desk-nav-jogo-lb-rb` (RB e LB nas abas do jogo) | coberto nos dois temas; no Padrão, setas e A no menu lateral sem caso próprio |
| 4 | Input só na camada do topo | `FORK_MODAL` (`util/modal.js`), `manager.js`, `.fkcol-layer`, `.fkgm`, `desktop-cover-search.js`, `#quickMenu`, Guia (`home.html`) | `fluxos-input.mjs`: `fluxo-*-isola-modal-a` (A só no botão da camada, nenhum clique fora), `fluxo-console-isola-colecoes` e `fluxo-console-isola-opcoes-jogo` (setas presas, B fecha só a camada, com FORK_MODAL por cima B fecha uma por vez), `fluxo-desk-isola-capa` (menu "…" e busca de capa: setas e A presos, B uma por vez), `fluxo-desk-isola-menu-rapido`, `fluxo-*-isola-guia`; mais `con-modal-isola-seta`, `con-b-fecha-so-topo`, `pad-lateral-*` | coberto nos dois temas onde a camada existe; nenhum vazamento achado. Limites abaixo |
| 5 | Configurações nos dois modos | `renderer/settings.js`, `renderer/fork/desktop/desktop-settings*.js`, `theme/console-settings*` | `fluxo-desk-config-secoes`, `fluxo-desk-idioma-en` | parcial: Console sem caso, rodada 3 |

### Mods na nuvem (roteiro próprio, 21/12/2026)

`scripts/regressao/mods-nuvem.mjs [console|padrao] [--prints]`: fica fora do `rodar.mjs` porque abre três vezes o app
por modo, com duas pastas de dados. Cobre `renderer/fork/mods/*`, `theme/console-mods.js`, `desktop/desktop-game-tabs.js`,
`main/fork/mods-cloud.js` e `mods-import.js`: importar do r2modman, enviar, baixar em outro aparelho, progresso, cancelar,
conflito, tirar da nuvem e o original de volta. Precisa de `ORBITALS_MODS_SERVIDOR_ARQUIVO`; sem ele, avisa e pula.
Sem caso: diálogo nativo de escolher pasta, conta não vinculada, erro de rede e disco cheio (testes de unidade).

### Limites do core 4

- Busca de capa: só jogo Steam abre a busca pela interface e a semente não tem Steam (emulador cai no seletor de arquivo nativo). O caso carrega o módulo e abre a busca com um jogo Steam fictício por cima do menu "…".
- Teclado no campo de busca: o primeiro Esc só sai do campo (`manager.key`, ramo de digitação); o caso confere isso e depois B fecha uma camada por vez. O B do controle real não passa por esse ramo.
- A nas camadas reais (Sugestões, Opções, menu rápido) não é apertado: cada item executa ação de verdade (aplicar coleção, renomear, abrir a página). O A isolado se prova na camada de teste do `FORK_MODAL`.
- Guia por cima de uma camada do fork não entra: com `FORK_MODAL` no topo, H e Home pertencem ao topo e não abrem o Guia. Menu rápido só existe na Prateleira 3D do Padrão; o Console não tem.

### Semente do core 3

A `scripts/dev-seed-assets.js` passou a gravar, para cada jogo, dois mods fictícios desligados (`mods-staging/<chave>/mods-state.json`) e um manual de três páginas em imagem (`manuals/<chave>/meta.json`), com a mesma chave de pasta de `main/fork/mods.js` e `game-manuals.js`. Antes as abas Mods e Manual abriam vazias.

### Até onde o core 2 prova

O E2E Alfa aponta para um `JogoFalso.exe` que o teste compila com o `csc` do .NET Framework do Windows, dentro da pasta
isolada: abre sem janela, espera 4 s e sai. O caso prova que Jogar chama `launch:pc`, que a tela de lançamento
(`#launch`) sobe, que a sessão entra em `activity-sessions.json` com a duração certa, que `history.json` soma o tempo e a
contagem, e que a Atividade mostra o jogo (Desktop) ou que sobe o resumo Sessão encerrada e a página do jogo deixa de
dizer Nunca jogado (Console). Sem janela, a sessão conta desde o lançamento.

Fica para o dono em aparelho real: o desconto do preparo quando o jogo entra em tela cheia (`onPlaying`, GAMEFS), a
contagem de input em janela do padwatch, o menu Home e as capturas dentro do jogo, o foco que volta ao app ao sair, e
jogo de loja (Steam, Epic, Xbox), que passa pelo launcher da loja.

## Depois do core

| Área | Módulos | Casos | Situação |
| --- | --- | --- | --- |
| Onboarding | `renderer/fork/onboarding/`, `main/fork/onboarding.js`, `renderer/setup.js` | sem caso | a semente já marca `setupDone`; caso próprio numa pasta sem semente |
| Troca de perfil e contas | `renderer/fork/accounts/`, `main/fork/profiles.js` | `con-d11-*`, `con-perfil-*`, `con-view-perfil-rt`, `con-perfil-editorial` | parcial; trocar de conta sem caso |
| Coleções | `renderer/fork/collections/`, `main/fork/collections.js` | `fluxo-console-colecoes-sugestoes`, `con-biblioteca-rt-aba` | parcial; Desktop sem caso |
| Capturas | `renderer/fork/captures/`, `main/fork/captures.js`, `video-recorder.js` | `fluxo-desk-loja-capturas-sob-demanda` (abre pelo menu do Desktop, carregada sob demanda), `con-capturas-visualizador-tela-cheia`, `con-guia-capturas-abre-tela-console`, `pad-lateral-jogo-captura-*` | parcial; gravar captura é aparelho real (atalho global durante o jogo) |
| Conquistas | `renderer/fork/achievements/`, `main/fork/achievements*.js`, `achievement-toast.js` | `pad-lateral-jogo-conquistas-filtro`, `fluxo-console-conquista-detalhe`, `fluxo-desk-conquista-detalhe` (nível de caçador, troféus e detalhe) | parcial; desbloqueio real é aparelho real (emulador com RetroAchievements) |
| Loja e Wishlist | `renderer/fork/store/`, `desktop-lojas.js` | `con-loja-rt-aba`, `fluxo-desk-loja-capturas-sob-demanda` (abre pelo menu do Desktop, carregada sob demanda) | parcial; ofertas vêm de feed externo, precisam de dado falso |
| Repacks: Carregar mais | `renderer/fork/theme/console-repack.js`, `main/fork/repack-hub.js` | `fluxo-console-repacks-mais` | coberto no Console, com dado falso; o Desktop não tem mais entrada para a tela |
| Contas das lojas (Epic e GOG) | `main/fork/lojas-contas.js`, `main/fork/lojas/`, `renderer/fork/util/lojas-contas.js`, `mesmo-jogo.js` | `fluxo-con-lojas-primeiro-uso` (login no primeiro uso), `fluxo-con-lojas-contas`, `fluxo-desk-lojas-contas` (entrar, biblioteca, página do jogo, escolha da loja no Instalar, sair) | coberto com loja falsa; login real e abrir o programa da loja são conferência do dono |
| Notícias | `main/fork/news*.js`, `theme/console-news.js` | `fluxo-console-noticias-foco`, `fluxo-desk-idioma-en` | coberto no Console com notícia falsa; Desktop só idioma |
| Repacks | `main/fork/repack-hub.js` | sem caso | depende de fonte externa |
| Memory Card e Cloud (SaveVault, Hub Sync) | `renderer/fork/memorycard/`, `renderer/fork/cloud/`, `main/fork/savevault.js`, `hub-sync.js` | `pad-lateral-jogo-saves-confirma`, `fluxo-desk-config-secoes` | parcial; sincronizar é aparelho real (conta e rede) |
| Tela Nuvem | `renderer/fork/cloud/cloud-storage.js`, `main/fork/cloud-storage.js` | `fluxo-console-nuvem`, `fluxo-desk-nuvem` | coberto com uma nuvem falsa: lista, busca, mods, atualizar e abrir o jogo |
| Atualização | `renderer/fork/updater/`, `main/fork/auto-updater.js` | `fluxo-aviso-atualizacao-*`, `fluxo-console-novidades`, `fluxo-desk-novidades` | aviso e notas cobertos; baixar e trocar a versão é aparelho real |
| Prateleira 3D e temas | `renderer/shelf*`, `renderer/fork/theme/`, `themefx.js` | `pad-prateleira-*`, `pad-tema-corrida`, `con-tema-ida-volta`, `fluxo-desk-menu-rapido` | coberto no input |
| Notificações | `renderer/fork/notifications/`, `main/fork/notifications.js` | `fluxo-console-inicio-x-notificacoes`, `fluxo-console-notif-silenciar-em-jogo`, `fluxo-*-conquista-aviso`, `fluxo-console-conquista-leva`, `fluxo-console-print-de-fora`, `fluxo-console-print-por-tempo`, `fluxo-console-print-conquista` (os prints automáticos, até a foto aparecer em Capturas) | coberto |
| Música | `renderer/fork/music/`, `main/fork/music-hub.js`, `ytmusic-local.js` | testes de unidade (`companion-apps`) | depende de YouTube Music, aparelho real |
| Mods, manuais e encartes | `main/fork/mods.js`, `game-manuals.js` | `pad-lateral-jogo-mods`, `pad-lateral-jogo-manual-encartes` | parcial |
| Recompilações | `renderer/fork/recomp/`, `main/fork/recomp-*.js` | `fluxo-console-config-recomp`, `fluxo-desk-config-recomp`, `fluxo-console-recompilar`, `fluxo-desk-recompilar` | coberto com um RecompLauncher falso (aberto) e um compilador falso; compilar um jogo de verdade é aparelho real |
| Desinstalar jogo da Steam | `main/fork/steam-uninstall.js`, `renderer/fork/downloads/steam-uninstall.js` | `fluxo-con-steam-desinstalar`, `fluxo-desk-steam-desinstalar` | coberto com uma Steam falsa; a janela de confirmação da Steam é aparelho real |
| Downloads Steam e emuladores | `renderer/fork/downloads/`, `main/fork/steam-downloads.js`, `steam-content-log.js`, `steam-live.js`, `emu-download.js` | `fluxo-con-steam-estados`, `fluxo-desk-steam-estados`, `fluxo-con-steam-ao-vivo`, `fluxo-desk-steam-ao-vivo` | estados cobertos com uma pasta falsa da Steam; baixar de verdade e emuladores são aparelho real (Steam e rede) |
| Overlay em jogo e desempenho | `renderer/fork/overlay/`, `perf-overlay.js` | sem caso | aparelho real (jogo em tela cheia) |
| Discord, amigos Steam, Wiimote | `discord-hub.js`, `steam-friends.js`, `wiimote-gate.js` | sem caso | aparelho real (serviço ou hardware) |
| Boot e Console boot | `console-boot.js`, `boot-coordinator.js`, `renderer/splash*.js` | todos os casos sobem o app (boot no Console e no Padrão) | coberto de tabela |
| Boot console: volume sem o Explorer | `console-boot.js` (`SHELL_HOST_CS`) | `fluxo-console-volume-sem-explorer` | coberto com tecla real do Windows, sem mudar o som; se as teclas já estiverem em uso avisa NÃO VERIFICADO; botões físicos e login sem Explorer: aparelho real |
| Versão antiga ao lado da nova | `old-version.js`, `console-boot.js` (alvo do boot) | `fluxo-desk-versao-antiga-sai` | coberto com .lnk e .exe reais; a Lixeira do app empacotado é aparelho real |
| M1/M2 do Ally abrem o Guia | `ally-controller.js` (grava F17/F18 no controle), `system-guide.js` (atalho), `main.js` (`toggleGuide`), `console-boot.js` (Armoury Crate) | `fluxo-console-m1-guia`, `fluxo-desk-m1-guia` | coberto da tecla em diante, com tecla real do Windows; o bloco gravado no controle e o vigia do Armoury Crate têm teste de unidade. A configuração real do dono (Ctrl+Shift+G) e a troca de modo pelo Guia estão em `ally-config-real.test.js`. O botão físico só dá para conferir no Ally (`scripts/ally-conferir.mjs` e o dedo) |
| Idioma | `main/fork/i18n*.js`, `renderer/fork/i18n/` | `fluxo-desk-idioma-en` | parcial; Console sem caso |

## Pendências achadas pela suíte

- ~~O app troca sozinho do Padrão para o Console na rodada completa~~ (rodada 2, resolvida em 06/12/2026). Não era
  tempo nem ociosidade: o `fluxo-desk-idioma-en` recarrega a janela e o init da página nova seguia o `startMode`
  (padrão Console), uns 4 s depois, já dentro dos casos da Biblioteca. Pegava usuário real: trocar o idioma no Desktop
  levava ao Console. Conserto em `renderer/fork/util/modo-sessao.js` (recarga mantém o modo em uso) e o caso do idioma
  confere o tema depois da recarga. A semente grava `startMode` do tema da rodada, então o boot não precisa mais do
  contorno dos 8 s.

## Modo quieto

`rodar.mjs --quieto` roda com as janelas fora da tela e sem foco, para testar com alguém usando o PC. Ficam de fora os
casos marcados com `janela` (abrem janela ou mandam tecla de verdade pelo Windows); `--listar` mostra o que vai rodar.
Depois de uma falha o app sobe de novo, para a tela que ela deixou não reprovar os casos seguintes.

### Steam na conta do Orbitals (roteiro próprio, 24/12/2026)

`scripts/regressao/steam-conta.mjs [console|padrao] [--so pc|ally|outros] [--prints pasta]`: fica fora do `rodar.mjs` porque
abre três aparelhos por modo. Cobre `renderer/fork/util/steam-conta.js`, `main/fork/steam-conta-nuvem.js`, a chave salva por
Downloads, Configurações e onboarding, e Instalar pela Biblioteca. Sem caso: servidor de verdade, programa da Steam de
verdade, controle físico.
