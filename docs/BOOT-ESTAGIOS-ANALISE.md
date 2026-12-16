# Boot em estágios · análise

14/12/2026, branch `spike/rust-hibrido`, a partir da main v1.37.0. Máquina: i5-9300H, 16 GB, CPU abaixo de 20% antes de cada medida.

Pergunta do dono: dá para abrir mais rápido inicializando só o que a 1ª tela precisa e o resto em ondas, até tudo estar pronto?

Resposta: dá. O app já faz um pouco disso (vários `setTimeout` no fim do `startUp`, temas e telas do Console sob demanda, stub do Memory Card), mas os dois maiores custos ainda são carregados inteiros antes da 1ª tela: os 69 requires do `main.js` e os 73 scripts e 19 folhas de estilo do `index.html`, todos bloqueantes.

## Onde vai o tempo hoje

Régua oficial (`medir.mjs --so boot --rodadas 5`):

| Métrica | Base 06/12 | Main hoje | Teto |
|---|---|---|---|
| Navegação | 1303 ms | 742 ms | |
| 1ª pintura | 2919 ms | 2278 ms | 1900 |
| Carregamento do `main.js` | 435 ms | 352 ms | 400 |
| Chamadas síncronas a processo filho | 2 | 0 | 0 |
| Maior travada do main | 198 ms | 208 ms | 100 |
| Scripts do renderer | sem base | 91 ms | 150 |

Linha do tempo de um boot típico (sonda do main, mediana de 3):

| Momento | ms desde o início do processo |
|---|---|
| `main.js` carregado | 554 |
| `app.ready` | 602 |
| Janela do splash criada | 666 |
| Janela principal criada | 763 |
| Janela principal pronta (`did-finish-load`) | 1890 a 2300 |

Entre a criação da janela principal e o fim da carga, o main fica 1,1 s ocioso esperando o renderer. O gargalo da abertura é o renderer.

### Processo principal

- `main.js` leva 394 ms com tudo o que ele puxa. O próprio arquivo responde por 118 ms; `main/fork/index.js` por 136 ms (inclui `repack-hub` 13 ms, `auto-updater` 7 ms, `savevault`, `hub-sync`, `captures`...); `scanner.js` 30 ms; `x360.js` 9 ms. A maior parte desses módulos só é usada quando o usuário abre uma tela ou um jogo.
- Antes de criar a janela, o `startUp` inicializa cerca de 25 módulos (capas, SteamGridDB, ScreenScraper, comerciais, Stremio, ícones, PC, RetroAchievements, manuais...). Nenhum deles desenha a 1ª tela.
- Travadas do laço acima de 50 ms, por causa:

| Causa | Tempo | Onde |
|---|---|---|
| `spawn` do `powershell.exe` para listar controles | 185 ms | `main/padsense.js:39`, chamado de `main.js:1111` |
| Criar a janela do splash | 103 ms | `main/fork/splash.js:11` |
| `statSync` em laço (5 extensões por console) | 85 ms | `main/fork/platform-meta.js:340`, via `getAll` |
| `stat` em laço ao listar temas | 54 ms | `main/themes.js:20` |
| `spawn` do `reg query` | 9 ms | `main/fork/wiimote-gate.js:23` |

O `execFile` é assíncrono, mas no Windows a criação do processo (CreateProcess, antivírus) acontece dentro da chamada e segura o main.

### Renderer (do commit da navegação à 1ª pintura: 1000 a 1480 ms)

| Trabalho | ms por rodada |
|---|---|
| JS executando (todos os scripts) | cerca de 130 |
| Layout e estilo | cerca de 130 |
| Ler os 92 arquivos e esperar por eles | cerca de 300 (65 lendo, 233 com a thread parada) |
| Tarefa nativa sem JS no início (sandbox, contexto, preload) | cerca de 390 |
| HTML, pintura, fontes | cerca de 40 |

- O `sendSync('fork:idioma')` do preload foi medido: 0,5 ms. Não é ele.
- 19 folhas de estilo no `<head>` somam 646 KB e bloqueiam a 1ª pintura. Entre elas estão `setup.css` (93 KB, só no primeiro uso), `settings.css` (67 KB), `inspect.css`, `tour.css`, `details2.css`, música e downloads.
- Os 73 scripts do fim do `<body>` somam 4,2 MB, sem `defer`. Exemplos do que não é da 1ª tela: `vendor/three.bundle.js` (720 KB) com `consolefit`, `model`, `inspect3d` e `museum` (cerca de 500 KB), `settings.js` (461 KB), `setup.js` (148 KB), `mock.js` (101 KB, dado de demonstração que sai na primeira linha quando roda no Electron), `whatsnew.js`, e as telas de loja, capturas, biblioteca local, recompilações, música e downloads.

## Proposta: quatro estágios

| Estágio | Quando | O que entra |
|---|---|---|
| 0 · Janela | Do processo até a janela principal existir | Main: só `electron`, `paths`, `config`, `idioma`, splash. A janela é criada logo depois da configuração. |
| 1 · 1ª tela | Até a prateleira do Console pintada | Renderer: CSS base, `app.js`, plataforma, capas, i18n, `manager.js` e o tema ativo. Main: handlers IPC que a 1ª tela chama, com require preguiçoso. |
| 2 · Ocioso | Depois de `ready-to-show`, em `requestIdleCallback` no renderer e `setImmediate` em lotes no main | Sons e músicas, busca, notificações, conquistas, inicialização dos módulos de capas, manuais, PC, RetroAchievements, `fork.startup`. |
| 3 · Sob demanda | Na primeira vez que o usuário abre | Configurações, setup (só no primeiro uso), 3D, loja, capturas, biblioteca local, recompilações, downloads, novidades, nuvem. No mesmo molde do stub do Memory Card e do carregador do `manager.js`. |

Estimativa, ainda sem medida (a régua confirma em cada fatia):

| Métrica | Hoje | Depois dos estágios |
|---|---|---|
| `main.js` | 352 ms | 150 a 200 ms |
| Maior travada do main | 208 ms | abaixo de 100 ms, exceto o splash (103 ms, troca consciente: aparece algo na hora do clique) |
| Navegação à 1ª pintura | 1000 a 1480 ms | 600 a 900 ms |
| 1ª pintura total | 2278 ms | 1500 a 1800 ms, abaixo do teto de 1900 |

## Onde entra o Rust

Só no `padsense`. Listar controles com a API nativa do Windows (SetupAPI ou Raw Input, via `windows-rs` num addon `napi-rs`) troca 185 ms de travada no boot e 0,5 a 2 s por consulta por cerca de 1 ms. O mesmo addon pode ler o registro do `wiimote-gate`. O resto do ganho da abertura é JS e HTML.

## Fatias sugeridas

1. Renderer, risco baixo: tirar `mock.js` do Electron e mover o bloco 3D (`three.bundle`, `consolefit`, `model`, `inspect3d`, `museum`) para carregamento sob demanda. Medir.
2. Renderer: CSS de telas que não são a 1ª (`setup`, `settings`, `inspect`, `tour`, `details2`, música, downloads) carregado com a tela. Medir.
3. Main: requires preguiçosos e inicializações depois de `ready-to-show`. Medir.
4. Main: `platform-meta` e `themes` com um `readdir` em vez de `stat` por arquivo; `padsense` fora do caminho do boot. Medir.
5. Spike Rust: `padsense` nativo via `napi-rs`, com JS como reserva no Linux e se o `.node` não carregar.

Cada fatia passa pela régua (`orcamento-performance`) e pelo roteiro de não regressão nos dois temas. `index.html` e `main.js` são do upstream: as mudanças ficam em ganchos `[FORK]` mínimos, com a lógica em `renderer/fork/` e `main/fork/`.

## Riscos a checar antes de cada fatia

- Ordem de globais: um script adiado pode definir função que outro chama na carga. Cada item movido precisa de grep dos símbolos que ele expõe.
- Tema Padrão e modo Desktop carregam telas diferentes; o que é 1ª tela muda com o modo.
- Linux e o app Android usam o mesmo renderer.

## Resultado da fatia 1 (14/12/2026)

Bloco 3D (`three.bundle`, `consolefit`, `model`, `inspect3d`, `museum`, 1,2 MB) tirado do `index.html` e carregado por `renderer/fork/util/lazy-3d.js` depois da 1ª pintura. `mock.js` ficou de fora: o `android-app/copy-web.js` exige a tag dele e o custo não aparece no trace.

A/B intercalado, 4 pares de 3 boots, relógio do próprio renderer (desde a navegação):

| Medida | Main | Fatia 1 |
|---|---|---|
| 1ª pintura, mediana dos pares | 1744 ms | 1762 ms |
| `DOMContentLoaded` | 1718 ms | 1655 ms |
| Quadros de jogo na prateleira do Console | 6632 ms | 6647 ms |
| Peso de abertura (`abertura_kb`) | 4121 KB | 3094 KB |

Sem ganho mensurável. Com o 3D carregado no `DOMContentLoaded` (primeira versão), a 1ª pintura piorou cerca de 300 ms, porque a carga caía na janela antes da pintura. Depois da pintura, ficou empatada. O trace mostra por quê: os 1,2 MB custavam só uns 25 ms de execução, e o código de boot do `app.js` só passou a rodar antes da pintura; a pintura em si não andou.

Efeito colateral: o 3D chegou entre 1,6 e 3,9 s, e o aquecimento do museu (`warmLater` no `app.js`) desiste se não encontrar o `Museum` aos 2,5 s. A primeira abertura do museu no tema Padrão poderia engasgar.

Conclusão: o que segura a 1ª pintura não são os scripts do fim do `<body>`. Antes da próxima fatia, falta descobrir o que segura: a tarefa nativa de cerca de 390 ms no início do renderer, os 646 KB de CSS do `<head>` ou as fontes. Os quadros de jogo só aparecem uns 6,6 s depois da abertura, por causa da varredura com dados novos; com a biblioteca já em cache, esse número pode ser outro, e ainda não foi medido.

Mantida pelo dono (14/12/2026), com dois ajustes:

- O aquecimento do museu (`warmLater`) espera enquanto `FORK_3D.pendente()`; antes desistia se o 3D não tivesse chegado aos 2,5 s.
- Com "Abrir em: Museu" (`ui.openInto`), o `lazy-3d.js` carrega o 3D logo ao ler a configuração: a revelação do boot (`startIntoMuseum`) precisa do `Museum` pronto. Conferido num boot real: 3D pronto aos 1351 ms e o museu abriu sozinho.

Regressão nos dois temas: 95 casos, 89 passaram, 4 falhas conhecidas, nenhuma nova. Dois casos novos: `pad-3d-chega-depois-da-abertura` e `pad-prateleira-museu-abre`. "Abrir em: Museu" foi verificado à parte, porque o roteiro não reinicia o app por caso.

## O que segura a 1ª pintura

Trace com as categorias de GPU, IPC e agendador ligadas (`scripts/perf/diagnostico/`):

| Etapa (ms desde o início do processo) | Rodada A | Rodada B |
|---|---|---|
| Fim da inicialização do navegador (inclui o `main.js`) | 450 | 745 |
| Processo da GPU começa | 545 | 885 |
| `CollectBasicGraphicsInfo` (coleta de informações das placas de vídeo) | 823 ms | 448 ms |
| `eglInitialize` (ANGLE) | 279 ms | 603 ms |
| GPU pronta | 1671 | 1971 |
| Renderer do `index.html` parado esperando a GPU para criar o compositor | 1048 a 1683 | 1220 a 1988 |
| 1ª pintura | 2323 | 2927 |

A tarefa nativa de cerca de 390 ms vista antes era isso: o renderer esperando a GPU, sem JS e sem CSS. Nesta máquina (notebook com GPU Intel e NVIDIA), a GPU leva de 1,1 a 1,3 s para ficar pronta, e o tempo varia muito entre rodadas. Na TV do dono o número pode ser outro, e precisa ser medido lá.

Experimento: 300 ms de atraso artificial antes do `main.js` atrasaram o fim da inicialização do navegador, o lançamento da GPU (que sai uns 100 ms depois) e a 1ª pintura. **O `main.js` está no caminho crítico**: cada ms tirado dele antecipa a GPU e a pintura.

Caminho crítico até a 1ª pintura:

`main.js` (350 a 500 ms) → GPU lançada → GPU pronta (1,1 a 1,3 s aqui) → renderer cria o compositor → HTML, scripts e estilo (cerca de 600 ms) → 1ª pintura.

O splash também é uma janela HTML e também espera a GPU, então ele não aparece antes da prateleira estar pronta para pintar; o custo dele no main é de 103 ms.

## O que segura a prateleira

Mesmo com a biblioteca em cache (2º e 3º boot da mesma pasta), os quadros de jogo do Console aparecem uns 6,5 s depois da abertura, contra 1,7 s da 1ª pintura. A maior parte é proposital: a animação de abertura da marca (`renderer/fork/brand/intro.js`, LOGO-INTRO-PLAN) dura 3 s, e a prateleira só é revelada depois dela. Já existe a opção Configurações › Tela › abertura (`ui.bootIntro`: `ripple`, `fade`, `off`); com `off`, a prateleira entra assim que estiver montada.

## Próximas fatias, revistas

| Ordem | Fatia | Por quê |
|---|---|---|
| 1 | `main.js` com requires preguiçosos e inicializações depois da janela | Está provado no caminho crítico. Estimativa: de 394 para 150 a 200 ms, antecipando a GPU e a pintura na mesma medida. |
| 2 | Decisão de produto sobre a abertura da marca: duração, ou deixar a prateleira montar por baixo e cortar o logo assim que ela estiver pronta | É o maior tempo que a pessoa sente (3 s de 6,5 s). Não é engenharia, é escolha do dono. |
| 3 | Bandeiras do ANGLE e da GPU (`--use-angle`), medidas nesta máquina e na TV | A GPU leva mais de 1 s aqui; mexer nisso tem risco de compatibilidade e precisa da TV de verdade. |
| 4 | `padsense` nativo em Rust | Tira a travada de 185 ms do main depois do boot. Não muda a 1ª pintura. |
| 5 | CSS do `<head>` sob demanda | Depois do resultado da fatia 1, só com medida que mostre que o estilo está no caminho crítico. |

## Resultado da fatia 2: entrada do main (14/12/2026)

O `package.json` passou a apontar para `main/fork/entrada.js`, que liga o cache de compilação do Node (`module.enableCompileCache`, em `%TEMP%\orbitals-compile-cache`) e só então carrega o `main.js`. Ela faz duas coisas:

- Tira o `main.js` (356 KB) do carregador ESM do Electron, que analisava o arquivo inteiro para achar exportações (cerca de 35 ms de `cjs-module-lexer` e `get_format`).
- A partir da 2ª abertura, reaproveita o código compilado. Ganha pouco, uns 15 ms, porque o V8 só compila as funções quando elas são chamadas.

A/B pelo trace, sem sonda no main, 5 pares alternados:

| Mediana | `main.js` como entrada | Entrada nova |
|---|---|---|
| Fim da inicialização do navegador | 441 ms | 394 ms |
| GPU lançada | 536 ms | 492 ms |
| Commit do `index.html` | 790 ms | 733 ms |
| 1ª pintura | 2325 ms | 2234 ms |

Nos 5 pares, a entrada nova ficou à frente na inicialização do navegador.

Achados da medição:

- As duas sondas (`scripts/perf/sonda-main.cjs` da régua e `diagnostico/sonda-perfil.cjs`) resolvem cada `require` uma segunda vez para saber qual arquivo é. Isso infla o `main_js_ms` da régua e o custo por módulo. Os números absolutos das sondas servem para comparar, não como custo real.
- Cada `require` procura o `package.json` mais próximo, subindo pastas (`findParentPackageJSON`). No Windows isso pesa: são 129 módulos do repo no boot, 59 do fork.
- O processo da GPU gasta uns 810 ms, estável entre rodadas, em `CollectBasicGraphicsInfo` (a coleta de informações das placas de vídeo). É o maior bloco do caminho crítico nesta máquina.

Verificação: `checar.mjs` sem falha nova (738/740, as 2 conhecidas). Roteiro nos dois temas: 90 passaram, 4 falhas conhecidas e 1 nova, `console-museu-colecao-grande-visivel` (museu escuro na captura: luma média 11). Repetido sozinho duas vezes, passou nas duas. Fica sob observação, porque pode vir do 3D tardio da fatia 1.

Próximo passo do `main.js`: gerenciadores do fork criados sob demanda. O `init` do `main/fork/index.js` cria mais de 30 gerenciadores antes da janela. Exige reestruturar o `init` e os handlers que usam cada um. Estimativa: de 30 a 60 ms.

## Resultado da fatia 3: gerenciadores sob demanda (14/12/2026)

`main/fork/util/sob-demanda.js`: um substituto (Proxy) que carrega o módulo e cria o gerenciador no primeiro acesso. No `main/fork/index.js`, 12 gerenciadores passaram a nascer assim: `repack-hub`, `auto-updater`, `hub-sync`, `steam-downloads`, `steam-friends`, `music-hub`, `discord-hub`, `video-recorder`, `mods`, `store`, `recomp-manual` e `companion-apps`.

Cuidados:

- O rastreador de travadas (`trackManager`) enumerava os métodos no `init` e criava todos. Agora embrulha no momento da criação (`aoCriar`).
- O fechamento do app (`stop`, `dispose`) usa `vivo(x)` e não cria nada só para desligar.
- A leitura da config do updater (`checkOnStartup`) foi para dentro do estágio 3.
- O estágio 3 termina com `aquecer()`, que cria os que ninguém pediu, para que timers e vigias ligados no construtor não fiquem adiados para sempre.
- `ORB_SOB_DEMANDA_PILHA=1` grava no log quem pediu cada criação.

Num boot real, os 12 nasceram depois da janela: os primeiros aos 2,1 s, pedidos pelo renderer e pelo estágio 3, e o último aos 20 s.

A/B pelo trace, com a entrada da fatia 2 nos dois lados (4 pares completos): a inicialização do navegador terminou em 397, 388, 446 e 389 ms com o `index.js` original, contra 354, 358, 356 e 356 ms com a fatia. São uns 35 ms a menos, e a GPU sai antes na mesma medida. A 1ª pintura continua dominada pela GPU, que varia mais que isso.

Somadas, as fatias 2 e 3 tiram uns 80 ms do caminho até o lançamento da GPU (de cerca de 440 para 356 ms).

## Revisão das três fatias (14/12/2026)

O `fork-code-reviewer` não achou nada grave nas fatias 2 e 3. Ajustes feitos:

- **Museu pedido antes de o 3D chegar:** antes, o museu abria sozinho quando o 3D chegava. Isso podia montá-lo por cima do hub, que a ponte do fork já tinha restaurado. Agora o app avisa ("Carregando o museu, tente de novo em instantes") e não abre sozinho.
- **"Abrir em: Museu":** a revelação do boot espera o 3D, com teto de 3 s. Sem isso, num disco frio a revelação podia acontecer antes e o app abria na prateleira. No Android, onde `window.boxshelf` ainda não existe quando o `lazy-3d.js` roda, só essa espera vale.
- **Nova tentativa de carga do 3D:** reinsere só os scripts que falharam.
- **`sob-demanda.js`:**
  - A reentrada da fábrica dá erro claro, em vez de recursão.
  - A 1ª falha fica guardada e a fábrica não é refeita a cada acesso.
  - Ganhou testes em `tests/fork/sob-demanda.test.js`.
- **Cache de compilação:** o estado agora vai para o `boxshelf.log` (`[fork:entrada]`). Falta conferir no build empacotado se a pasta é preenchida.

## Ferramentas

As sondas usadas nesta análise ficam em `scripts/perf/diagnostico/` (veja o README de lá).
