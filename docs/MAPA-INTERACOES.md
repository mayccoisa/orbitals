# Mapa de interações do Orbitals Game

Versão legível de `scripts/regressao/mapa.json`. Cada linha é um caso do roteiro de regressão (`scripts/regressao/rodar.mjs`); o id liga a linha ao caso e ao print `<id>.png` da rodada. Este arquivo é gerado: edite o `mapa.json` e rode `node scripts/regressao/gerar-doc.mjs`.

## Teclas

| Tema | Teclado e botão do controle |
|---|---|
| Padrão | setas, Enter=A, Esc=B, PageUp/PageDown=LB/RB, Home=Guia, L=seletor de layout, S=Configurações |
| Console | setas, Enter=A, Esc=B, Q/E=LB/RB, Z/C=LT/RT, V=View, H=Guia |

## Tema Padrão

### Menu lateral · Hub

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-lateral-abre` | preparo por API: `FORK_HUB.setLayout('recomp-hub')` | nenhuma | layout ativo; hub aberto | |
| `pad-lateral-guia` | preparo por API: `FORK_HUB.setLayout('recomp-hub')` | Home (Guia) | Guia aberto | |
| `pad-lateral-tema-ida-volta` | preparo por API: `FORK_HUB.setLayout('recomp-hub')` | preparo por API: `FORK_HUB.toggleTheme()`, preparo por API: `FORK_HUB.toggleTheme()`, preparo por API: `(() => { const b = document.querySelecto…` | volta ao Padrão; mesmo layout; hub reaberto | Mesmo caminho da ação theme-toggle do Guia (app.js), sem reiniciar. Desde a 1.16 a ida para o Desktop pede confirmação; o caso aperta Ir para o Desktop (dono, 01/12/2026). |

### Menu lateral · Hub com camada

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-lateral-modal-isola` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `window.__foco=[...document.querySelector…`, preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…` | ArrowRight (D-pad direita), ArrowDown (D-pad baixo) | havia foco de pad antes da camada; foco de baixo parado; camada aberta | O foco do pad no Padrão é a classe selected (card, item) e active (aba); a asserção exige que exista antes da camada, senão compara vazio com vazio. O destaque (#rcHero) se redesenha sozinho a cada 8 s, com os pontos ([data-hdot]) e o slide ativo, e fica fora da comparação. |

### Menu lateral · Duas camadas

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-lateral-b-fecha-so-topo` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…`, preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…` | Escape (B) | sobra uma camada; hub segue aberto | |

### Menu lateral · Página do jogo

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-lateral-jogo-abre-pagina` | preparo por API: `FORK_HUB.setLayout('recomp-hub')` | preparo por API: `(() => { const c = document.querySelecto…` | página do jogo dentro do menu lateral; nenhuma modal aberta; Visão geral com 4 números e 14 barras; as seis abas ativas; barras dentro da trilha e com alturas proporcionais | PAGINA-JOGO-DESKTOP-PLAN D1, D5, D6, D10: no Desktop o clique no jogo abre a página em #rcMain, não a modal. Desde a fatia 3 as seis abas ficam ativas. |
| `pad-lateral-jogo-esc-volta` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `(() => { const c = document.querySelecto…` | Escape (B) | página fechada; de volta à lista do menu lateral; hub segue aberto | PAGINA-JOGO-DESKTOP-PLAN D3: Esc e B voltam para a lista de origem; o botão Voltar e o botão Voltar do mouse fazem o mesmo. |
| `pad-lateral-jogo-rb-abas` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `(() => { const c = document.querySelecto…` | PageDown (RB), PageDown (RB) | RB anda nas abas prontas até Capturas; a seção do menu lateral não mudou | PAGINA-JOGO-DESKTOP-PLAN D5, D10: na página do jogo LB/RB trocam de aba (só as prontas) e não de seção do menu. |

### Menu lateral · Página do jogo · Capturas

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-lateral-jogo-captura-camada` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `(() => { const c = document.querySelecto…`, preparo por API: `(() => { const b = document.querySelecto…` | preparo por API: `(() => { const c = document.querySelecto…` | visualizador é camada que cobre a janela; uma camada só | Fatia 2 do PAGINA-JOGO-DESKTOP-PLAN: a captura abre num visualizador do FORK_MODAL em tela cheia (modal-input-isolation). |
| `pad-lateral-jogo-captura-b-fecha-so-topo` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `(() => { const c = document.querySelecto…`, preparo por API: `(() => { const b = document.querySelecto…`, preparo por API: `(() => { const c = document.querySelecto…` | Escape (B) | visualizador fechado; página do jogo segue aberta em Capturas | B/Esc fecham só a camada do topo: o visualizador sai e a página do jogo fica (modal-input-isolation). |

### Menu lateral · Página do jogo · Conquistas

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-lateral-jogo-redesenho-mantem-aba` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `(() => { const c = document.querySelecto…`, preparo por API: `(() => { const b = document.querySelecto…`, preparo por API: `(() => { const m = document.querySelecto…`, preparo por API: `window.__rolagem = document.querySelecto…` | preparo por API: `FORK_LAYOUT_RECOMP_HUB.render()` | segue na aba Conquistas; lista de conquistas na tela; rolagem mantida | Fatia 2 do PAGINA-JOGO-DESKTOP-PLAN: o menu lateral redesenha #rcMain sozinho (notícias que chegam); a página volta na mesma aba e na mesma rolagem. Antes da correção voltava à Visão geral do topo. |
| `pad-lateral-jogo-conquistas-filtro` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `(() => { const c = document.querySelecto…`, preparo por API: `(() => { const b = document.querySelecto…` | preparo por API: `(() => { const b = document.querySelecto…` | só conquistas bloqueadas na lista; chip Bloqueadas marcado | Fatia 2 do PAGINA-JOGO-DESKTOP-PLAN: filtro e ordem vão para o main (achievements.game, páginas de 40, listas-grandes). |

### Menu lateral · Página do jogo · Dados salvos

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-lateral-jogo-saves-confirma` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `(() => { const c = document.querySelecto…`, preparo por API: `(() => { const b = document.querySelecto…` | preparo por API: `(() => { const b = document.querySelecto…` | aba Dados salvos com as cópias do Cofre; Restaurar abre a janela que explica, com o foco em Cancelar | Fatia 3 do PAGINA-JOGO-DESKTOP-PLAN e safe-file-operations: restaurar e excluir pedem confirmação numa janela (desde 22/12/2026; antes eram dois toques); o main guarda cópia antes e manda para a Lixeira. 16/12/2026: falhava desde a nightling.13 por bug real (shelf indefinido em desktop-game.js zerava a entrada do Cofre); corrigido. |

### Menu lateral · Página do jogo · Mods

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-lateral-jogo-mods` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `(() => { const c = document.querySelecto…` | preparo por API: `(() => { const b = document.querySelecto…` | aba Mods com a pasta do jogo e as ações | Fatia 3 do PAGINA-JOGO-DESKTOP-PLAN: mods pelas mesmas pontes do Console (modsState, modsAdd, modsToggle, modsReorder, modsRemove). |

### Menu lateral · Página do jogo · Manual & encartes

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-lateral-jogo-manual-encartes` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `(() => { const c = document.querySelecto…` | preparo por API: `(() => { const b = document.querySelecto…` | quatro encartes (capa, contracapa, lombada, mídia); manual com ação (ler ou importar) | Fatia 3 do PAGINA-JOGO-DESKTOP-PLAN: encartes da cópia e manual (imagens ou PDF importado) com leitor na camada de páginas. |

### Menu lateral · Página do jogo · menu …

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-lateral-jogo-menu-camada` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `(() => { const c = document.querySelecto…`, preparo por API: `(() => { const b = document.querySelecto…` | Escape (B) | menu fechado; página do jogo segue aberta | Fatia 4 do PAGINA-JOGO-DESKTOP-PLAN (D7): o menu "…" é camada do FORK_MODAL; B/Esc fecham só ele. |
| `pad-lateral-jogo-menu-status` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `(() => { const c = document.querySelecto…`, preparo por API: `(() => { const b = document.querySelecto…` | preparo por API: `(() => { const b = document.querySelecto…` | menu fechou e a etiqueta Zerado apareceu | Fatia 4 do PAGINA-JOGO-DESKTOP-PLAN (D7, D8): status pelo menu "…" grava pelo gameStatus e vira etiqueta. |

### Prateleira 3D · Prateleira 3D

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-prateleira-jogo-abre-pagina` | preparo por API: `FORK_HUB.setLayout('shelf3d')` | preparo por API: `(() => { const sh = (BS_FORK_BRIDGE.getS…` | volta ao menu lateral com a página do jogo; nenhuma modal antiga | Fatia 4 do PAGINA-JOGO-DESKTOP-PLAN (D11): todo jogo aberto no Desktop vira a página; da Prateleira 3D o menu lateral volta sem gravar o layout. |
| `pad-prateleira-guia` | preparo por API: `FORK_HUB.setLayout('shelf3d')` | Home (Guia) | Guia aberto | |
| `pad-prateleira-museu-abre` | preparo por API: `FORK_HUB.setLayout('shelf3d')` | m (View (segurar)) | museu aberto | Com o bloco 3D ainda chegando, openMuseum avisa e não abre sozinho depois (gancho [FORK] em app.js); aqui o 3D já chegou. Saída com dois B: o primeiro recua da fileira para a parede inteira, o segundo fecha o museu. |

### Hub no topo · Hub

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-hub-l-seletor` | preparo por API: `FORK_HUB.setLayout('recomp-hub')` | l (L (teclado)) | seletor de layout aberto | O Hub no Topo saiu (dono, 30/11/2026): o caso roda no menu lateral, o layout do modo Desktop. |

### Hub no topo · Seletor de layout

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-hub-b-fecha-seletor` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, l (L (teclado)) | Escape (B) | B fecha o seletor; hub continua aberto | O Hub no Topo saiu (dono, 30/11/2026): o caso roda no menu lateral, o layout do modo Desktop. |

### Hub no topo · Troca de tema

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-tema-corrida` | preparo por API: `FORK_HUB.setLayout('recomp-hub')` | preparo por API: `(FORK_HUB.setTheme('console', false), FO…` | vale o último tema pedido (Padrão); casca do Console desmontada | Dois pedidos de tema em sequência, como um duplo toque no atalho de tema ou o FORK_HUB.init (tema da config) seguido de uma troca. O Hub no Topo saiu (dono, 30/11/2026): o caso roda no menu lateral, o layout do modo Desktop. |

### Abertura

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-3d-chega-depois-da-abertura` | tela inicial | nenhuma | bloco 3D carregado sem ação do usuário (three, inspeção, museu) | Boot em estágios, fatia 1 (docs/BOOT-ESTAGIOS-ANALISE.md): o bloco 3D saiu do caminho da 1ª pintura e chega por renderer/fork/util/lazy-3d.js logo depois da 1ª pintura. |

## Tema Console

### Início

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-partida-fria-biblioteca` | tela inicial | nenhuma | jogos aparecem sem trocar o tema após a varredura | Uma pasta temporária nova começa diretamente no Console. A casca deve receber a biblioteca depois da varredura inicial. |
| `con-rb-proxima-secao` | tela inicial | e (RB) | RB vai para a Biblioteca; foco no conteúdo, abaixo das abas | LB/RB percorrem home, library, news e store. O Perfil abre pelo Start ou pelo avatar. |
| `con-lb-ciclo` | tela inicial | q (LB) | LB no Início dá a volta até a Loja | |
| `con-seta-barra` | tela inicial | ArrowRight (D-pad direita) | a seta anda nos jogos e nunca para na aba; seção não muda só com a seta | Dono, 22/12/2026: aba só troca por LB/RB ou clique; a seta age sempre abaixo dela. |
| `con-baixo-conteudo` | tela inicial | ArrowDown (D-pad baixo) | foco no conteúdo; algum item focado | |
| `con-b-volta-barra` | tela inicial | Escape (B) | B no Início vai para os ícones do topo | |
| `con-d11-inicio-abre-perfil` | tela inicial | Enter (A) | A abre o perfil do jogo; continua no Início; estatísticas ficam dentro do perfil | D11: A no Início abre o perfil, não inicia o jogo. |
| `con-guia-abre` | tela inicial | h (Guia) | Guia aberto bloqueia a tela de baixo | O Guia é a janela home.html; com ele aberto as teclas chegam a ela pelo shelf:menuKey. |
| `con-busca` | tela inicial | y (Y) | Y no Início abre a Busca por cima da tela; a seção de baixo não muda | O ícone Buscar saiu da barra; a Busca é o Y. |
| `con-barra-direita-para-buscar` | Escape (B) | ArrowRight (D-pad direita) | nos ícones do topo a seta direita vai de Amigos para Notificações | A barra do Início só tem os ícones no caminho da seta: as abas ficaram de fora (dono, 22/12/2026). |
| `con-busca-a` | y (Y) | Escape (B) | B fecha só a Busca; continua no Início; o foco volta para a tela | |
| `con-inicio-sem-detalhes` | tela inicial | ArrowRight (D-pad direita) | detalhes pessoais do jogo só aparecem dentro do perfil; fileira de jogos continua navegável | Pedido do dono: remover horas, conquistas e demais detalhes do jogo da Home; abrir pelo card continua levando ao perfil. |

### Biblioteca

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-b-volta-inicio` | e (RB) | Escape (B) | B em outra seção volta ao Início | |
| `con-d11-biblioteca-abre-perfil` | e (RB), espera 500 ms | Enter (A) até chegar | A na Biblioteca chega ao perfil do jogo | D11. A primeira camada da Biblioteca são as plataformas: A entra na plataforma e o próximo A abre o perfil. |
| `con-tema-ida-volta` | e (RB) | preparo por API: `FORK_HUB.toggleTheme()`, preparo por API: `FORK_HUB.toggleTheme()` | volta ao Console; volta à seção de origem | Mesmo caminho da ação theme-toggle do Guia (app.js), sem reiniciar. |
| `con-biblioteca-rt-aba` | e (RB) | c (RT) | RT na Biblioteca troca para a aba Coleções | LT/RT percorrem Plataformas, Coleções, Favoritos e Todos os jogos na Biblioteca. |

### Perfil do jogo

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-perfil-b-fecha` | Enter (A) | Escape (B) | B fecha o perfil do jogo | |
| `con-perfil-editorial` | tela inicial | preparo por API: `(() => { for (const s of BS_FORK_BRIDGE.…` | título, sinopse e números no alto; foco em Jogar; abas e cartões abaixo do palco | Página do jogo de 21/12/2026: palco no alto; desde 23/12/2026, as abas embaixo e, na Visão geral, os cartões Conquistas, Atividade e Capturas. |

### Guia

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-guia-b-fecha` | h (Guia), espera 900 ms | Escape (B), espera 900 ms | B fecha o Guia | |

### Início com camada

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-modal-isola-seta` | preparo por API: `window.__e2eFoco = (document.querySelect…`, preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…` | ArrowRight (D-pad direita) | foco de baixo parado; camada continua aberta | |

### Duas camadas

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-b-fecha-so-topo` | preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…`, preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…` | Escape (B) | sobra a camada de baixo; seção de baixo intacta | |

### Perfil

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-view-perfil-rt` | tela inicial | m (Start), e (RB) | Start abre o Perfil; RB vai para a aba seguinte, Conquistas | |

### Loja

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-loja-rt-aba` | e (RB), e (RB), e (RB) | c (RT) | seção Loja nativa montada e RT troca para Lista de desejos | Seção Loja nativa no tema Console com quatro abas navegáveis por LT/RT. |

### Perfil › Capturas

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-capturas-visualizador-tela-cheia` | preparo por API: `FORK_CONSOLE.openProfile('captures')`, preparo por API: `document.querySelector('.fkcap-card').cl…` | nenhuma | o visualizador cobre a tela inteira (não fica sob a barra nem corta embaixo) | Camada nova dentro de .fkc precisa sair da regra position: relative de console.css (o visualizador ficou sob a barra e cortado, 28/11/2026). |

### Guia › Capturas

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-guia-capturas-abre-tela-console` | preparo por API: `FORK_HUB.openTool('captures')` | nenhuma | Capturas pelo Guia/menu rápido abre a tela do Console, não a janela antiga | Uma tela, um caminho por modo: no Console, openTool('captures') vai para Perfil › Capturas (antes abria "Capturas & Organizador"). |

## Contratos de input que não podem quebrar

1. **A camada do topo é dona do input.** Com qualquer `.fk-modal-backdrop` aberto, seta, A e B vão só para a camada de cima (`FORK_MODAL.top()`); a tela de baixo não mexe o foco. No Console, `consoleOwnsInput()` devolve falso enquanto existir camada e o roteamento cai no ramo de modal do `FORK_HUB.key`. Casos: `con-modal-isola-seta`, `pad-hub-modal-isola`, `pad-lateral-modal-isola`.
2. **B fecha só a camada do topo.** Com duas camadas, B deixa a de baixo aberta e a tela de baixo intacta. Casos: `con-b-fecha-so-topo`, `pad-hub-b-fecha-so-topo`, `pad-lateral-b-fecha-so-topo`, `pad-hub-b-fecha-seletor`.
3. **Jogar só no perfil do jogo, no Console (D11).** A num card do Início ou da Biblioteca abre o perfil (`.fkg`), nunca inicia o jogo. Casos: `con-d11-inicio-abre-perfil`, `con-d11-biblioteca-abre-perfil`; B fecha o perfil em `con-perfil-b-fecha`.
4. **Troca de tema sem reiniciar e voltando à origem.** `FORK_HUB.setTheme` desmonta uma casca e monta a outra na mesma janela; o Padrão volta ao mesmo layout com o hub aberto e o Console volta à mesma seção. Casos: `con-tema-ida-volta`, `pad-hub-tema-ida-volta`, `pad-lateral-tema-ida-volta`.
5. **Guia abre e fecha em qualquer tela.** Home (Padrão) ou H (Console) abre o Guia; com ele aberto a tela de baixo fica bloqueada (`BS_FORK_BRIDGE.isGuideBlocked()`) e as teclas seguem para o Guia pelo `shelf:menuKey`; B fecha. Casos: `pad-*-guia`, `pad-prateleira-guia`, `con-guia-abre`, `con-guia-b-fecha`.
6. **LB/RB trocam de seção e as setas só andam o foco.** No Console, seta na barra muda o foco sem trocar a seção; LB/RB dão a volta nas cinco seções; B no conteúdo volta à barra e B na barra de outra seção volta ao Início. Casos: `con-rb-proxima-secao`, `con-lb-ciclo`, `con-seta-barra`, `con-baixo-conteudo`, `con-b-volta-barra`, `con-b-volta-inicio`.

## Como rodar

```
cd C:\proj\producthub\produtos\meu-hub; node scripts/regressao/rodar.mjs --tema todos
```

- `--tema padrao|console|todos` (padrão: `todos`), `--caso <id>[,<id>...]` para um ou mais casos (rodam na ordem do mapa), `--diag` para imprimir o foco depois de cada tecla, `--telas <pasta>` para os prints (padrão: `%TEMP%\orbitals-regressao-telas`).
- O roteiro cria uma pasta isolada em `%TEMP%`, roda `scripts/dev-seed.js` nela, grava `ui.forkTheme` no `config.json` dessa pasta e sobe o Electron com `ORBITALS_DATA_DIR` apontando para ela. Nunca lê nem grava `data\` ou `dev-data\`. Sem o hook `ORBITALS_DATA_DIR` no `main.js`, aborta.
- CDP na porta 9334. As teclas vão por `Input.dispatchKeyEvent` (input real do Chromium). Passos marcados como "preparo por API" só montam o cenário (camada de teste, layout, troca de tema); a ação medida é sempre tecla.
- Entre casos o roteiro fecha as camadas, devolve o tema da rodada e, no Console, aperta B duas vezes e depois RB e LB para voltar ao Início com o foco na barra.
- Saída: tabela caso, resultado (passou, falhou, falha conhecida, falha nova) e motivo. Código 1 quando existe falha nova. Fecha só pela porta (`Browser.close`).
- Este arquivo sai de `scripts/regressao/gerar-doc.mjs` a partir do `mapa.json`, que é a fonte única: mudou o mapa, rode `node scripts/regressao/gerar-doc.mjs`. O `rodar.mjs` avisa quando o arquivo está desatualizado. O texto fixo (contratos, como rodar, sem cobertura) fica em `scripts/regressao/doc-fim.md`.
- Caso com `"conhecido": "falha"` e `motivoConhecido` no mapa conta como falha conhecida e não derruba a rodada.

## Sem cobertura neste roteiro

- Controle físico: o caminho `pad()` e `consolePad()` (bordas, repetição, cooldown) não passa pelo teclado.
- Navegação dentro do Guia até "Trocar tema": a troca é coberta pela mesma API que a ação `theme-toggle` chama, não pelo caminho de teclas dentro do `home.html`.
- Troca de tema por Configurações (controle "Tema", `ui.forkTheme` em `settings.js`) e a tela de Configurações em geral.
- Prateleira 3D além do Guia; foco espacial com setas dentro do Hub no topo e do Menu lateral (o caso de isolamento compara a seleção de baixo, `.selected` e `.active`, e só a aba do Início costuma estar marcada na abertura).
- Conquistas, Capturas, Atividade, Save Vault, Loja e Notícias além de entrar na seção; busca por texto.

## Mods na nuvem (roteiro próprio)

`scripts/regressao/mods-nuvem.mjs` roda fora do `mapa.json`, nos dois modos: precisa de dois aparelhos e do servidor de teste
(`ORBITALS_MODS_SERVIDOR_ARQUIVO`). Na aba Mods, o direcional chega à área "Na nuvem" e A aciona; durante a operação o foco fica em
Cancelar; a janela de conflito abre com o foco em Cancelar e B fecha só ela. O que cobre está em `scripts/regressao/COBERTURA.md`.

## Steam na conta do Orbitals (roteiro próprio)

`scripts/regressao/steam-conta.mjs` roda fora do `mapa.json`, nos dois modos: precisa de três aparelhos e do servidor de
mentira (`scripts/dev-steam-contas-hub.mjs`). Cobre a pergunta única, o interruptor, a chave recusada, o aviso do que falta
na Biblioteca, a Steam ausente e o aparelho novo que recebe tudo. Um só: `--so pc|ally|outros`.
