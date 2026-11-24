# Mapa de interações do Orbitals Game

Versão legível de `scripts/regressao/mapa.json`. Cada linha é um caso do roteiro de regressão (`scripts/regressao/rodar.mjs`); o id liga a linha ao caso e ao print `<id>.png` da rodada. Este arquivo é gerado: edite o `mapa.json` e rode `node scripts/regressao/gerar-doc.mjs`.

## Teclas

| Tema | Teclado e botão do controle |
|---|---|
| Padrão | setas, Enter=A, Esc=B, PageUp/PageDown=LB/RB, Home=Guia, L=seletor de layout, S=Configurações |
| Console | setas, Enter=A, Esc=B, Q/E=LB/RB, Z/C=LT/RT, V=View, H=Guia |

## Tema Padrão

### Hub no topo · Hub

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-hub-abre` | preparo por API: `FORK_HUB.setLayout('platform-hub')` | nenhuma | layout ativo; hub aberto | |
| `pad-hub-guia` | preparo por API: `FORK_HUB.setLayout('platform-hub')` | Home (Guia) | Guia aberto | |
| `pad-hub-tema-ida-volta` | preparo por API: `FORK_HUB.setLayout('platform-hub')` | preparo por API: `FORK_HUB.toggleTheme()`, preparo por API: `FORK_HUB.toggleTheme()` | volta ao Padrão; mesmo layout; hub reaberto | Mesmo caminho da ação theme-toggle do Guia (app.js), sem reiniciar. |
| `pad-hub-l-seletor` | preparo por API: `FORK_HUB.setLayout('platform-hub')` | l (L (teclado)) | seletor de layout aberto | |

### Hub no topo · Hub com camada

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-hub-modal-isola` | preparo por API: `FORK_HUB.setLayout('platform-hub')`, preparo por API: `window.__foco=[...document.querySelector…`, preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…` | ArrowRight (D-pad direita), ArrowDown (D-pad baixo) | havia foco de pad antes da camada; foco de baixo parado; camada aberta | O foco do pad no Padrão é a classe selected (card, item) e active (aba); a asserção exige que exista antes da camada, senão compara vazio com vazio. Os pontos do carrossel de destaque ([data-hdot]) giram sozinhos e ficam fora da comparação. |

### Hub no topo · Duas camadas

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-hub-b-fecha-so-topo` | preparo por API: `FORK_HUB.setLayout('platform-hub')`, preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…`, preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…` | Escape (B) | sobra uma camada; hub segue aberto | |

### Menu lateral · Hub

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-lateral-abre` | preparo por API: `FORK_HUB.setLayout('recomp-hub')` | nenhuma | layout ativo; hub aberto | |
| `pad-lateral-guia` | preparo por API: `FORK_HUB.setLayout('recomp-hub')` | Home (Guia) | Guia aberto | |
| `pad-lateral-tema-ida-volta` | preparo por API: `FORK_HUB.setLayout('recomp-hub')` | preparo por API: `FORK_HUB.toggleTheme()`, preparo por API: `FORK_HUB.toggleTheme()` | volta ao Padrão; mesmo layout; hub reaberto | Mesmo caminho da ação theme-toggle do Guia (app.js), sem reiniciar. |

### Menu lateral · Hub com camada

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-lateral-modal-isola` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `window.__foco=[...document.querySelector…`, preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…` | ArrowRight (D-pad direita), ArrowDown (D-pad baixo) | havia foco de pad antes da camada; foco de baixo parado; camada aberta | O foco do pad no Padrão é a classe selected (card, item) e active (aba); a asserção exige que exista antes da camada, senão compara vazio com vazio. Os pontos do carrossel de destaque ([data-hdot]) giram sozinhos e ficam fora da comparação. |

### Menu lateral · Duas camadas

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-lateral-b-fecha-so-topo` | preparo por API: `FORK_HUB.setLayout('recomp-hub')`, preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…`, preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…` | Escape (B) | sobra uma camada; hub segue aberto | |

### Hub no topo · Seletor de layout

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-hub-b-fecha-seletor` | preparo por API: `FORK_HUB.setLayout('platform-hub')`, l (L (teclado)) | Escape (B) | B fecha o seletor; hub continua aberto | |

### Prateleira 3D · Prateleira 3D

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-prateleira-guia` | preparo por API: `FORK_HUB.setLayout('shelf3d')` | Home (Guia) | Guia aberto | |

### Hub no topo · Troca de tema

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `pad-tema-corrida` | preparo por API: `FORK_HUB.setLayout('platform-hub')` | preparo por API: `(FORK_HUB.setTheme('console', false), FO…` | vale o último tema pedido (Padrão); casca do Console desmontada | Dois pedidos de tema em sequência, como um duplo toque no atalho de tema ou o FORK_HUB.init (tema da config) seguido de uma troca. Falha conhecida: setTheme('console') só troca activeTheme dentro do then de loadConsole (renderer/fork/layouts/manager.js:1180); o setTheme('padrao') seguinte acha activeTheme ainda 'padrao' e sai cedo (manager.js:1169), e o then monta a casca do Console por cima do Padrão. Foi o que zerou a grade do roteiro de performance. |

## Tema Console

### Início

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-rb-proxima-secao` | tela inicial | e (RB) | RB vai para a Biblioteca; foco na aba da seção | LB/RB percorrem home, library, news, store, profile. |
| `con-lb-ciclo` | tela inicial | q (LB) | LB no Início dá a volta até o Perfil | |
| `con-seta-barra` | tela inicial | ArrowRight (D-pad direita) | foco anda na barra; seção não muda só com a seta | |
| `con-baixo-conteudo` | tela inicial | ArrowDown (D-pad baixo) | foco sai da barra; algum item focado | |
| `con-b-volta-barra` | tela inicial | ArrowDown (D-pad baixo), Escape (B) | B devolve o foco à barra | |
| `con-d11-inicio-abre-perfil` | ArrowDown (D-pad baixo) | Enter (A) | A abre o perfil do jogo; continua no Início | D11: A no Início abre o perfil, não inicia o jogo. |
| `con-guia-abre` | tela inicial | h (Guia) | Guia aberto bloqueia a tela de baixo | O Guia é a janela home.html; com ele aberto as teclas chegam a ela pelo shelf:menuKey. |
| `con-busca` | ArrowRight (D-pad direita), ArrowRight (D-pad direita), ArrowRight (D-pad direita), ArrowRight (D-pad direita) | Enter (A) | foco estava em Buscar e A leva à Biblioteca | Na barra a seta direita passa de Loja para Buscar, Avisos, Configurações e Perfil. Falha conhecida: da última seção (Loja) a seta direita sai da barra para uma linha de jogo do Início em vez de ir para Buscar: o foco espacial (renderer/fork/theme/focus-engine.js:18-26, pickSpatial) não prefere o grupo atual e a linha do conteúdo pontua menos que o ícone no canto direito da barra (renderer/fork/theme/console.js:86). Reproduz em con-barra-direita-para-buscar. |
| `con-barra-direita-para-buscar` | ArrowRight (D-pad direita) até chegar | ArrowRight (D-pad direita) | da Loja a seta direita fica na barra e chega em Buscar | Reprodução do defeito que derruba con-busca. Começa na Loja (ateQue) para não depender de quantas seções vêm antes. Falha conhecida: o foco sai da barra para uma linha de jogo (row-...) do Início; pickSpatial em renderer/fork/theme/focus-engine.js:18-26 escolhe só pela distância, sem preferir o grupo bar de renderer/fork/theme/console.js:81-88. |
| `con-busca-a` | q (LB), ArrowLeft (D-pad esquerda) até chegar | Enter (A) | A em Buscar leva à Biblioteca | Cobre a ação de Buscar enquanto con-busca está em falha conhecida: LB leva ao Perfil (canto direito) e a seta esquerda anda pelos ícones até Buscar. |

### Biblioteca

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-b-volta-inicio` | e (RB) | Escape (B) | B na barra de outra seção volta ao Início | |
| `con-d11-biblioteca-abre-perfil` | e (RB), ArrowDown (D-pad baixo) | Enter (A) até chegar | A na Biblioteca chega ao perfil do jogo | D11. A primeira camada da Biblioteca são as plataformas: A entra na plataforma e o próximo A abre o perfil. |
| `con-tema-ida-volta` | e (RB) | preparo por API: `FORK_HUB.toggleTheme()`, preparo por API: `FORK_HUB.toggleTheme()` | volta ao Console; volta à seção de origem | Mesmo caminho da ação theme-toggle do Guia (app.js), sem reiniciar. |

### Perfil do jogo

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-perfil-b-fecha` | ArrowDown (D-pad baixo), Enter (A) | Escape (B) | B fecha o perfil do jogo | |

### Guia

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-guia-b-fecha` | h (Guia), espera 900 ms | Escape (B), espera 900 ms | B fecha o Guia | |

### Início com camada

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-modal-isola-seta` | preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…` | ArrowRight (D-pad direita) | foco de baixo parado; camada continua aberta | |

### Duas camadas

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-b-fecha-so-topo` | preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…`, preparo por API: `FORK_MODAL.open({html:'<div class="fk-mo…` | Escape (B) | sobra a camada de baixo; seção de baixo intacta | |

### Perfil

| Caso | Preparo | Tecla (botão) | O que acontece | Observação |
|---|---|---|---|---|
| `con-view-perfil-rt` | tela inicial | v (View), c (RT) | View abre o Perfil; RT troca a aba | |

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
