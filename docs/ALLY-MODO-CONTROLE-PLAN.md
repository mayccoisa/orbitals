# Modo do controle do ROG Ally · decisões e fatias

Iniciativa: o Orbitals troca o modo dos analógicos do ROG Ally (Controle, Desktop e Automático) direto no chip,
sem depender do Armoury Crate nem do Explorer.
Branch: `feat/ally-modo-controle` (a partir de `nightling`, v1.38.0-nightling.16).
Decisões fechadas com o dono em 20/12/2026, por grilling em duas rodadas.

## Por que

No boot console o Orbitals substitui o Explorer. Sem o Explorer, o Windows não deixa o Armoury Crate nem o Command
Center ficarem de pé (ativação devolve `0x80040900`; pelo atalho `ArmouryCrate.exe` o app morre em ~45 s). Com isso,
o botão do Ally que troca o analógico entre modo desktop e modo controle não faz nada, e o dono não consegue jogar
quando o Ally liga em modo desktop. Teste de 20/12 no Ally X: o Explorer de pé resolve, mas a troca direta no chip
também funciona e não precisa de nenhum dos dois.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | Três escolhas: **Controle**, **Desktop** e **Automático**. No Automático: modo controle no **Orbitals Console** e **dentro de qualquer jogo**; modo desktop no **Orbitals Desktop** e quando o dono vai para a **área de trabalho do Windows**. | Rodada 1, Q1 |
| D2 | Ao ligar, o Orbitals põe o Ally **sempre em modo Controle**. O Automático só vale se o dono ligar. | Rodada 1, Q2 |
| D3 | A escolha fica em **dois lugares**: botão rápido no **Guia** (troca na hora, inclusive com jogo aberto) e a mesma opção em **Configurações → Controle**, nos modos Console e Desktop. | Rodada 1, Q3 |
| D4 | O botão M1 como botão Guia (gravado no chip) fica **para depois** desta iniciativa. O Guia continua abrindo segurando o R3 e pelo atalho de teclado. | Dono, 20/12 |
| D5 | Ao religar: liga em Controle (D2), mas **lembra o Automático**. Se a escolha era Automático, ele continua ligado e assume dali em diante; Desktop escolhido na mão não volta. | Rodada 2, Q1 |
| D6 | **Aviso discreto a cada troca** de modo (ex.: "Analógico: modo controle"), inclusive as do Automático, pelo módulo central de notificações. | Rodada 2, Q2 |
| D7 | Com o Armoury Crate rodando, **o Orbitals manda sempre**; se o Armoury Crate trocar depois, vale a última troca. | Rodada 2, Q3 |
| D8 | Aparece no **Ally e no Ally X**. No Ally comum (`1ABE`), com a marca **"em teste"** até alguém confirmar. | Rodada 2, Q4 |

## Fatos levantados

- **Protocolo (confirmado no Ally X, 20/12/2026).** Interface HID do fabricante: VID `0B05`, PID `1B4C` (Ally X;
  `1ABE` é o Ally, ainda não testado), página `FF31`, uso `0076`, relatório de recurso de 64 bytes. É a única das
  três interfaces `FF31` que responde ao relatório `0x5A`. Comando: `5A D1 01 01 <modo>` preenchido com zeros até
  64 bytes, enviado com `HidD_SetFeature`. Modos: `01` controle, `03` desktop (mouse). Fonte: Handheld Companion
  (`ROGAlly.cs`, `modeGame`/`modeMouse`) e patch `hid-asus-ally` do Linux.
- **Prova do teste:** no modo desktop o XInput ficou em 0 e o cursor andou pela tela; no modo controle o XInput
  registrou os analógicos e o cursor ficou parado. Nenhum comando extra de "aplicar" foi preciso.
- **Não há comando para ler o modo.** Dá para inferir quando o dono mexe o analógico: XInput com movimento = controle;
  cursor andando com XInput parado = desktop.
- Script de teste fora do app: `allymode.ps1` (list/game/desktop) e `allypanel.ps1` (painel com o modo e a prova ao
  vivo), no scratchpad da sessão de 20/12. Servem de referência para o módulo, não entram no repositório.
- Já existe ponte nativa persistente: `main/fork/system-guide.js` compila um DLL C# 5 uma vez e o usa num PowerShell
  que fica vivo. O comando HID pode entrar nessa ponte (sem processo novo a cada troca) ou num helper próprio.
- Ganchos já existentes para o Automático: `fork.onGameStart/End` (jogo abre e fecha), troca de tema
  Console/Desktop (`forkTheme`/`layoutMode`) e `enterDesktopMode` (ir para a área de trabalho).
- O atalho do Guia sem jogo e com o Orbitals em segundo plano só traz o Orbitals para a frente (`main.js`,
  `openShelfMenu` e `seamless.backFromDesktop`). É do upstream e fica fora desta iniciativa.

## Fatias

| Fatia | Entrega | Par de teste |
| --- | --- | --- |
| 1 | Módulo `main/fork/ally-controller.js`: detecta o Ally (VID/PID e a interface `FF31/0076` que responde a `0x5A`), envia o modo com log `[fork:ally]`, config `allyControllerMode` (`controle` \| `desktop` \| `auto`) validada, modo Controle no boot (D2). IPC no `registerIpc()` do `index.js`. Testes com adaptador HID falso. Nada aparece em aparelho que não seja Ally. | A |
| 2 | Automático (D1): regras nos ganchos de jogo, tema Console/Desktop e área de trabalho, sem reenviar o mesmo modo à toa. Testes da tabela de regras. | A |
| 3 | Botão no Guia (Console e Desktop) e item em Configurações → Controle (D3), com o modo atual e o aviso de troca. Segue `modal-input-isolation`, `padrao-visual`, `nao-regressao` e as Travas de Prova Real (Playwright e print). | B |
| 4 | Indicador "confirmado": usa a inferência por XInput/cursor quando o dono mexe o analógico. | B |

## Ambiente de teste

O comando vai para o chip de verdade, então o teste é no Ally. Dados do Orbitals separados com `dev-tema.bat`
(`ORBITALS_DATA_DIR`), para não mexer no `data\` real. O fim de cada teste deixa o Ally em modo Controle.

## Pendências

| Ramo | Quem decide |
| --- | --- |
| Cada troca leva ~1,8 s (PowerShell de um disparo + procura do HID). Serve para o boot e o Automático; se o botão do Guia parecer lento na fatia 3, guardar o caminho do aparelho ou usar ajudante que fica vivo. | Técnico, fatia 3 |

## Fatia 1 · feita, sem commit (20/12/2026)

- `main/fork/ally-controller.js`: ajudante próprio (não o daemon do `system-guide`, para não acoplar). PowerShell de um
  disparo com `execFile` assíncrono; o C# vai compilado uma vez para `<dados>\ally\ally-<hash>.dll`. A procura escolhe
  só VID `0B05`, PID `1B4C`/`1ABE`, página `FF31`, relatório de 64 bytes, e só a interface que responde a `0x5A`.
- Config `<dados>\ally-config.json` (`mode`: `controle` | `desktop` | `auto`). `startup()` aplica D2/D5 e tenta de novo
  uma vez após 5 s se o chip recusar. O Automático, por ora, aplica modo controle (as regras são da fatia 2).
- Ganchos em `main/fork/index.js`: criação junto do Guia; `ally.startup()` no `startup()` **fora** da fila do estágio 3
  (que espera 15 s parado, e em modo desktop o analógico não navega). IPC `fork:ally:getState` e `fork:ally:setMode`;
  `preload.js` expõe `allyGetState`/`allySetMode` para a tela da fatia 3.
- Revisões (código e segurança, Sonnet): corrigidos falha do ajudante virando "sem Ally" até reiniciar (agora tenta
  de novo), DLL truncado (cópia atômica e recompilação se ilegível), `powershell.exe` por caminho absoluto, repique do
  botão (só o último modo pedido vai ao chip), limpeza só de `ally-*`, JSON por `ConvertTo-Json` e aviso do ajudante no
  log. **Risco aceito:** o DLL em cache não tem conferência de hash, igual ao do `system-guide`; só importa se a pasta de
  dados for gravável por outro usuário. A tela da fatia 3 precisa mostrar `mode` (escolha salva) separado de `applied`
  (o que o chip aceitou).
- Ainda não feito: tabela antes e depois da `orcamento-performance` (o boot ganhou um PowerShell de ~2 s em paralelo,
  ~4 s na primeira vez, que compila o C#).
- Testes: `tests/fork/ally-controller.test.js` (13 casos com chip falso, mais o script do ajudante analisado pelo
  PowerShell). No chip real do Ally X: achou o aparelho em
  2,3 s e trocou controle → desktop → controle, ~1,8 s cada.

Fatia 1 commitada (`8ce9f19`) e instalada no Ally em 20/12: no boot o log mostrou "modo controle aplicado (ao
ligar) em 2428 ms" e o dono confirmou que o analógico navegou no Orbitals.

## Fatia 2 · Automático (feita, sem commit, 20/12/2026)

- `ally-controller.js`: `setContext({ theme, inGame, onDesktop })` e `autoTarget()` com a regra D1 (jogo aberto →
  controle; área de trabalho do Windows → desktop; senão Console → controle e Desktop → desktop). Só manda ao chip
  quando a escolha é Automático e o boot já passou; o pedido igual ao último não é reenviado. Depois do modo controle
  do boot, se o Orbitals abriu no Modo Desktop, o Automático passa para desktop (D5). `getState` traz `autoTarget`.
- `index.js` avisa o contexto: `onGameStart`/`onGameTrack` (jogo), `onGameUndo`/`onGameEnd` (fim), `fork:mode:window`
  (troca Console/Desktop), eventos `minimize`/`restore`/`focus` da janela principal (área de trabalho e volta) e o
  tema no `startup`.
- Revisão de código (Sonnet) aplicada: "área de trabalho" passou a vir da **janela** (minimizar = área de trabalho,
  incluindo Win+D e barra de tarefas; restaurar ou foco = de volta) e não mais do pedido "Ir para a área de trabalho",
  que deixava o analógico como mouse dentro do Console se a ida falhasse; pausa de 60 s depois de uma falha (foco e
  jogo não abrem PowerShell atrás de PowerShell); pedido repetido não é reenviado, comparando com o último modo
  **pedido** (não o aplicado, que perdia a volta durante uma troca em andamento); `allyCtx` com try/catch nos ganchos
  de jogo; `setMode` põe o pedido na fila antes de gravar e as gravações vão uma por vez.
- Aceitos e registrados: se o Armoury Crate ou o botão do Ally trocarem o modo por fora, o Orbitals só manda de novo
  na próxima mudança de contexto (vale a última troca, D7). O "Tentar de novo" do Console que falhou ao carregar
  (`manager.js` `setTheme('console', false)`) não avisa o tema: o Ally pode ficar em desktop até a próxima troca.
- Testes: 8 casos novos (19 no arquivo, estáveis em 6 rodadas). Suíte `tests/fork`: só as falhas antigas de ambiente.
- Sem tela ainda: para testar no Ally, o `ally-config.json` precisa de `"mode": "auto"` (a escolha na tela é a fatia 3).

## Próximo passo

Fatia 3 testada no Ally em 21/12/2026 e commitada:
- Guia (`renderer/home.js`): atalho "Analógicos" na aba Início (fora e dentro do jogo) e na aba Controles; sub-tela
  `ally` com Controle, Desktop e Automático (selo "Ativo"; no Automático, "agora: controle/desktop"). Ponte em
  `preload-home.js` (`allyGetState`, `allySetMode`); o estado vem junto no `guide:state` (`ally`).
- Configurações → Controle: Console (`console-settings.js`, linha `allyMode` tipo select) e Desktop
  (`desktop-settings-native.js`, `ally.mode`). Só aparecem com Ally detectado.
- D6: `onModeChanged` no controlador; `index.js` manda aviso pela central (`notifications.push`, categoria system,
  já lido, dedupe 3 s), menos no controle do boot. Escolha do usuário fura o "Não perturbe" (`forceToast`).
- Testes: 21 em `tests/fork/ally-controller.test.js`; caso Playwright `scripts/regressao/guia-ally.cjs` (com prints).

- Atalho do Guia como bloco na fileira de blocos do Início (estilo Command Center do Ally), fora e dentro do jogo.
- Modo Desktop (decisão do dono, 21/12): só avisar. No Desktop o chip manda LB como Tab, RB e R3 como clique, A/B
  como Enter/Esc, direcional como setas e M1/M2 nada (medido no Ally X); o Guia não abre pelo controle. A linha do
  Desktop e uma dica no Guia dizem isso e mandam voltar antes de fechar o Guia; o toast da escolha manual também.
  Remapear o chip no Desktop ficou de fora (protocolo não público).

Testado no Ally X: troca Controle/Desktop/Automático pelo Guia (~2 s), aviso na central, LB/RB lidos certos no
Controle (gravação pelo CDP), boot em Controle. Falta: revisores do fork e tabela da `orcamento-performance`.
Fora desta iniciativa: o boot de console sem Explorer não roda o Armoury Crate, então M1/M2 não abrem o Guia (PR #19
trata o Armoury Crate; ler os botões direto do chip é ideia não testada).

## Botões do Ally no boot console · achados de 21/12/2026 (nightling.20)

- **Volume (feito, sem commit, branch `fix/volume-sem-explorer`).** Quem transforma as teclas de volume em mudança de
  volume é o Explorer, que não existe no boot console. O guardião (`SHELL_HOST_CS` em `main/fork/console-boot.js`)
  passa a atender aumentar, diminuir e mudo desde o login, antes da janela do Orbitals, e solta as teclas ao sair,
  quando o Explorer sobe. Passo de 2, como no Windows. Não mostra barra de volume na tela. O guardião novo só vale no
  login seguinte à atualização.
- Prova: teclas injetadas no Ally com o código do guardião, 20 → 22 → 24 → 22, mudo liga e desliga. Falta apertar os
  botões físicos num boot console.
- **M1/M2: a correção da nightling.19 (PR #19) não resolve sem o Explorer.** No boot de 23:13 o Armoury Crate subiu, foi
  dado como "left in background" aos 46 s (`return true`) e no mesmo segundo o Windows recusou a ativação
  (`0x80040900`, evento 5961 do TWinUI). O processo de pé hoje nasceu às 23:27:17, 3 s depois do Explorer. As macros do
  M1/M2 são executadas por esse app, então ficam mudas até o Explorer subir. O vigia registra sucesso falso.
- **A tela "Botão do Guia" não gravava nada (consertado, 22/12/2026):** ela chama `guideSetConfig`, que nunca existiu no
  `preload.js`. A tecla do M1 (F13), o botão do controle e a chave do R3 eram escolhidos e perdidos. Agora chegam ao
  `guide:setConfig`.
- **Testes do M1/M2:** `guide-m1-hotkey.test.js` e os casos `fluxo-console-m1-guia` e `fluxo-desk-m1-guia` cobrem da tecla
  em diante. O sucesso falso do vigia está em `console-boot.test.js` como `todo`: tire a marca junto com o conserto.
- **M1/M2 gravados no chip (22/12/2026, dono, revê a D4).** Com a tecla do Guia em F13, `ally-controller.js` manda
  `5A D1 02 08 2C 02 00 <M2>` com o M1 no byte 29: F17 (`28`) no M2 e F18 (`30`) no M1, o bloco do Handheld Companion
  (`M1F18M2F17`). Vai depois de cada troca de modo, na volta da suspensão e depois que o Armoury Crate assenta no boot.
  Sem F13, os botões não são tocados; desligou, voltam ao padrão (`8E`/`8F`). O Guia ignora a repetição de segurar.
  **Falta conferir no aparelho:** apertar M1 e M2 num boot console, no modo Desktop e depois de suspender.
- **Vigia do Armoury Crate:** espera mais 15 s com o processo de pé antes de registrar sucesso; se o Windows o encerra, tenta de novo.

## M1, M2 e volume não param entre versões (22/12/2026, dono, depois da nightling.2)

Causas achadas no código, cada uma com teste em `tests/fork/ally-botoes-contrato.test.js`:
- Controle ausente na primeira procura do boot virava "não tem Ally" até reabrir o app. Agora o aparelho visto uma vez
  fica lembrado (`seen` no `ally-config.json`) e a gravação é tentada por cerca de 2 min.
- Tecla ainda presa pela versão antiga no reinício da atualização não era tentada de novo. Agora é, até soltar.
- Nada regravava o M1/M2 quando o Armoury Crate aplicava o perfil do jogo. Agora: 5, 20 e 60 s depois de o jogo abrir,
  3 s depois de fechar, ao abrir o Guia e ao voltar ao Orbitals (no máximo uma vez por minuto). Só as teclas, sem o modo.
- O volume dependia do guardião do login, que depois de atualizar ainda é o da versão antiga. Agora o Orbitals aberto
  sobe o próprio vigia (`MeuHubShellHost.exe --volume-keys <pid>`), que solta as teclas com o Explorer de pé e fecha junto.
- `guide-config.json` cortado voltava calado para Alt+G. Agora a gravação é atômica e há uma cópia `.bak`.

(Superado em parte pela seção seguinte: tudo isto só ligava com a tecla do Guia em F13.)

Trava: `scripts/portao-ally.mjs` roda antes da Nightling e da estável; teste pulado também barra.
**Falta conferir no aparelho:** o motivo exato de cada parada que o dono viu (o log do Ally não foi lido), e se regravar as
teclas com o jogo aberto passa despercebido. Durante o jogo, depois do primeiro minuto, uma troca feita pelo Armoury Crate
só é desfeita ao abrir o Guia pelo R3, voltar ao Orbitals ou fechar o jogo.

## M1/M2 mudo na nightling.3 e troca de modo pelo Guia (22/12/2026, noite, branch `fix/ally-m1-m2-boot`)

Lido no log do Ally, com a nightling.3 instalada:
- **M1/M2:** a abertura de 23:15 não tem nenhuma linha `M1/M2`. A gravação só ligava com `guideHotkey` em F13, e o Ally do
  dono usa Ctrl+Shift+G (o atalho que o Armoury Crate manda pelo M1). Agora as duas teclas ligam (`usaBotoesDoAlly`), a
  ligação mora em `ally-guide.js` e o log sempre diz se gravou ou por que não.
- **Armoury Crate no boot console:** sobe e morre até três vezes em ~2,5 min, e as teclas só voltavam no fim. Agora voltam a
  cada subida e queda (3 e 10 s depois).
- **Modo pelo Guia:** 23:23:48 o chip aceitou "controle"; 23:23:51 o Guia fechou e o serviço da ASUS registrou
  `update_status`; 23:24:01 o dono trocou no Command Center. Dois consertos: escolher o modo já marcado vai ao chip (antes era
  ignorado na tela e no controlador), e a escolha é confirmada 1 e 4 s depois de o Guia fechar ou o jogo abrir.
  **Hipótese, não prova:** que foi o programa da ASUS que desfez o modo. O chip não informa o modo atual.

**Falta conferir no Ally:** a lista "Conferência no Ally" da skill `ally-botoes`.
**Decisão do dono pendente:** com a escolha em Controle, mandar o modo controle em toda abertura de jogo, mesmo sem escolha
recente. Hoje não manda, para não brigar com o que foi trocado no Command Center (D7).

**Camadas de teste (dono, 22/12/2026):** matriz, maratona sorteada, caminho com cercas e sabotagem do código, todas no portão. Ao
nascer, elas acharam mais quatro defeitos, já consertados: erro lançado pelo ajudante matava o boot; erro do Windows ao
registrar F17/F18 não era tentado de novo; em instalação nova, controle atrasado mais de ~40 s, ou suspensões seguidas,
viravam "não tem Ally" até reabrir.
**Chip real (22/12/2026, 23:50, Ally X):** gravar as teclas, regravar só elas, repetir o modo e devolver ao padrão
responderam ok. Isto prova que o chip aceita o pedido, não que o botão abre o Guia: falta o dedo.

## Barra de volume no boot de console (23/12/2026)

Pedido do dono: ver o nível ao mexer no volume, como o Command Center mostra. A barra do Windows é desenhada pelo Explorer, que não
existe no boot de console. O vigia das teclas (`--volume-keys`) lê o nível **numa linha à parte**, só sem o Explorer, e escreve
`volume <nível> <mudo>` na saída; `main/fork/volume-osd.js` desenha uma janela que não pega o foco e some em 1,6 s.
- As teclas não dependem disso: leitura que falha é tentada de novo, e erro da barra só vai para o log.
- No limite (0 ou 100), apertar mostra a barra mesmo sem mudança. O volume mexido no Guia não abre esta barra.
- Testes: `volume-barra.test.js` (no portão, com 7 sabotagens) e o caso `fluxo-console-barra-volume`.

**Falta conferir no Ally:** apertar volume dentro de um jogo em tela cheia, no boot de console.
