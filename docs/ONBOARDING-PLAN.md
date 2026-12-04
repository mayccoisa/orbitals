# Onboarding · decisões e fatias

Iniciativa: uma primeira configuração caprichada. Quem instala o Orbitals sai dela com:

- nome, avatar e contas da casa;
- jogos e emuladores prontos, com download dos emuladores;
- RecompLauncher encontrado;
- as funcionalidades que quer ligadas.

Branch: `feat/onboarding`. Decisões com o dono em 30/11/2026.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **O onboarding é feito no modo Desktop**, em janela, com mouse e teclado, porque escolher pasta é mais rápido assim. A primeira tela avisa: "Recomendamos mouse e teclado. É rapidinho e logo tudo fica pronto para o controle." O controle também funciona. | Dono |
| D2 | **Ao terminar, o app entra no Console em tela cheia.** Daí em diante vale o D1 do Modo Desktop: o app sempre abre no Console. | Dono |
| D3 | **Ordem: Pessoa → Jogos → Extras** (etapas abaixo). | Dono |
| D4 | **O padrão é o Orbitals baixar os emuladores.** A pessoa escolhe uma pasta, e o Orbitals baixa, extrai e já aponta cada emulador. Apontar um emulador que a pessoa já tem é a segunda opção. | Dono (corrigido em 30/11) |
| D5 | **O download vem só da fonte oficial.** Uma lista fixa no app diz, para cada emulador, o repositório oficial no GitHub (Releases) ou o site oficial. Nada vem de espelho ou de terceiros. | Dono |
| D6 | **RecompLauncher:** um botão abre a página oficial de download. Se a pessoa já tem o programa, aponta a pasta, e o app passa a procurar lá também. | Dono |
| D7 | **Quem vê o onboarding:** só instalação nova, quando não existe configuração. Quem já usa não é interrompido. Em Configurações fica "Refazer configuração inicial", que não apaga nada e vem com tudo preenchido. | Dono |
| D8 | **Vêm ligadas:** backup automático de saves, conquistas com o aviso, captura automática e status no Discord. A pessoa pode desligar cada uma ali mesmo. | Dono |
| D9 | **"Iniciar como console"** fica na última etapa, desligado. Explica o que muda e como voltar; se a pessoa ligar, pede a confirmação do Windows. | Dono |
| D10 | **O assistente novo é do fork** (`renderer/fork/onboarding/`, `main/fork/onboarding.js`, `main/fork/emu-download.js`). No lugar do `setup.js` do upstream, só um gancho `// [FORK]`; o arquivo do upstream não é apagado. | Provisória (regra do fork) |

## Etapas

1. **Boas-vindas:** o aviso do D1 e o botão "Começar".
2. **Você:** nome e avatar. Viram a conta 1 em `profiles.json`.
3. **Outras contas (opcional):** adicionar quem mais joga (nome e avatar), até 8 contas. Pular é normal.
4. **Jogos e emuladores:**
   - a pessoa marca os consoles que quer;
   - **Baixar para mim (padrão):** a pessoa escolhe uma pasta (sugestão: `<Documentos>\Orbitals\Emuladores`); cada emulador mostra o progresso, e as falhas aparecem uma a uma com "Tentar de novo";
   - **Já tenho:** a pessoa aponta o executável, como hoje;
   - pasta das ROMs para cada console, ou uma pasta raiz;
   - "Configurar para mim" (`main/emusetup.js`) roda nos emuladores baixados;
   - BIOS: avisa quem precisa (PS2, PS3, Switch). O app **não baixa BIOS nem firmware**.
5. **Lojas de PC:** Steam, Epic, GOG, Xbox e Playnite. Mostra o que foi encontrado, e a pessoa só confirma.
6. **RecompLauncher:** o D6.
7. **Funcionalidades:** as chaves do D8, cada uma com uma frase que diz o que faz e quanto ocupa. Entram também a otimização de jogo (plano de energia) e o Hub de músicas, desligado.
8. **Iniciar como console:** o D9.
9. **Pronto:** resumo do que ficou configurado, depois o botão "Ir para o Console" (D2).

O passo atual fica salvo em `onboarding.json`. Se o app fechar no meio, volta para a mesma etapa.

## Emuladores baixados (lista inicial, para conferir na fatia 3)

| Console | Emulador | Fonte oficial |
| --- | --- | --- |
| PS2 | PCSX2 | GitHub `PCSX2/pcsx2` Releases |
| PS3 | RPCS3 | GitHub `RPCS3/rpcs3-binaries-win` Releases |
| PS4 | shadPS4 | GitHub `shadps4-emu/shadPS4` Releases |
| PSP | PPSSPP | GitHub `hrydgard/ppsspp` Releases ou ppsspp.org |
| Wii U | Cemu | GitHub `cemu-project/Cemu` Releases |
| GameCube / Wii | Dolphin | dolphin-emu.org (download oficial) |
| Xbox | xemu | GitHub `xemu-project/xemu` Releases |
| Xbox 360 | Xenia Canary | GitHub `xenia-canary/xenia-canary-releases` Releases |
| 3DS | Azahar | GitHub `azahar-emu/azahar` Releases |
| Switch | Eden | git.eden-emu.dev (API Forgejo), arquivos em stable.eden-emu.dev |
| Retrô (vários) | RetroArch + núcleos | buildbot.libretro.com (oficial) |

Os endereços e o nome de cada arquivo são conferidos na fatia 3, antes de entrarem no código. Emulador sem fonte oficial estável (Kyty, Eglantine) fica de fora e só aceita "Já tenho".

## Regras técnicas

- **Download:**
  - no processo principal, `https` com redirecionamento limitado;
  - o endereço precisa estar na lista fixa (allowlist de host);
  - grava num arquivo temporário e confere tamanho e SHA-256 quando a Release publica;
  - extrai numa pasta nova dentro da pasta escolhida, com `isInside()` em cada arquivo do zip;
  - nunca sobrescreve uma pasta que já existe.
- **Sem I/O síncrono** nos handlers e o progresso vai por evento, para a janela nunca travar.
- **Licenças:** os emuladores são baixados do autor no momento da instalação. Não vão dentro do Orbitals.
- **Seleção de pastas:** `dialog.showOpenDialog` no processo principal. O caminho devolvido é validado antes de virar configuração.
- **O que ainda não existe e o plano cria:**
  - a gravação inicial das chaves de funcionalidade (`captures-config.json` `autoCaptureEnabled`, `achievements-settings.json`, `discord-hub.json`, padrão de `autoBackup` no Cofre);
  - o caminho extra do RecompLauncher em `findLauncher`.

## Fatias

1. **Esqueleto e Pessoa:**
   - quando o onboarding abre (sem configuração, ou por "Refazer");
   - janela no Desktop e aviso;
   - etapas 1, 2, 3 e 9;
   - ao terminar, entra no Console;
   - `onboarding.json` retoma a etapa.
2. **Jogos (sem download):** etapa 4 no modo "Já tenho" e pastas de ROMs, mais a etapa 5 (lojas).
3. **Download de emuladores:**
   - conferir as fontes da tabela;
   - `emu-download.js` com allowlist, progresso, checagem e extração segura;
   - modo "Baixar para mim" como padrão, e "Configurar para mim" no fim.
4. **Extras:** etapas 6, 7 e 8, com a gravação das chaves de funcionalidade.
5. **Acabamento:**
   - "Refazer configuração inicial" em Configurações;
   - textos;
   - testes de ponta a ponta;
   - ROG Ally.

O dono testa a cada duas fatias.

## Ambiente de teste

- Dados isolados com `--user-data-dir` numa pasta temporária, sem configuração, para simular a instalação nova. Nunca o `data\` real.
- O download real só roda numa pasta temporária. Nos testes automáticos, as Releases vêm de um servidor local falso, sem rede.
- O check rápido é `scripts/checar.mjs`. A verificação completa fica só no fim, quando o dono pedir.

## Fatia 1 · feita, sem commit (30/11/2026)

**O que mudou:**

- **`main/fork/onboarding.js`** (novo):
  - guarda a etapa em `onboarding.json`;
  - `status` diz se o onboarding aparece: na instalação nova, ou quando um começou e não terminou;
  - `setStep` e `finish`.
- **`main/fork/index.js`:** IPC `fork:onboarding:status`, `:step` e `:finish`.
- **`preload.js`:** `onboardingStatus`, `onboardingStep` e `onboardingFinish`.
- **`renderer/fork/layouts/manager.js`:** `FORK_HUB.startOnboarding()` carrega a tela só quando ela precisa aparecer.
- **`renderer/app.js`:** gancho `// [FORK]` antes do assistente antigo. O antigo continua como reserva.
- **`renderer/fork/onboarding/onboarding-ui.js`** (novo): as etapas Boas-vindas, Você (nome e avatar), Outras contas, Jogos e Pronto.
  - **Jogos:** por enquanto abre o assistente clássico e, quando ele fecha, volta no Pronto.
  - **Pronto:** grava `finish`, põe o tema Console e liga a tela cheia (`app:winMode`).
  - **Janela do início:** `app:winMode('max')`, já existente.
- **`renderer/fork/accounts/accounts-ui.js`:** quem acabou de configurar não vê "Quem vai jogar?" nessa mesma execução.
- **`tests/fork/onboarding.test.js`** (novo).

**Verificado:**

- No app isolado sem configuração:
  - abre maximizado (1920×1032) no Boas-vindas;
  - nome vazio é recusado;
  - nome e avatar vão para a conta e para o `ui`;
  - "Mariana" é adicionada e o nome duplicado é recusado;
  - Esc volta uma etapa;
  - fechar o app no meio e abrir de novo volta em Jogos;
  - o assistente clássico abre e, ao fechar, volta no Pronto;
  - "Ir para o Console" termina em tela cheia (1920×1080), no tema Console, sem nada aberto por cima.
- `checar.mjs`:
  - sintaxe ok;
  - testes de unidade com 271 de 273 passando (as 2 falhas já são conhecidas);
  - **régua estática: `abertura_kb` subiu 1 KB** (4158,9 → 4159,9; o teto é 3960,9 e a main já estoura). A saída de `platform-hub.js` no Modo Desktop tira 60 KB.

**Pendências para o dono:**

- O texto do Pronto cita "Modo Desktop no Guia", que só existe na branch `feat/modo-desktop`. As duas precisam entrar juntas.
- O anel de foco do botão principal vem verde-água, do estilo do controle do manager, e não branco.
- Não testado: controle de verdade, ROG Ally e janela em 1280×720.

## Fatia 2 · feita, sem commit (30/11/2026)

O assistente clássico saiu do caminho. O onboarding faz tudo, e o clássico só abre se o onboarding falhar ao carregar.

**Jogos e emuladores** (em `onboarding-ui.js`):

- usa o mesmo `api.detect()` do assistente antigo;
- mostra os consoles encontrados, ligados;
- "Mostrar todos os consoles" lista os outros;
- cada console tem:
  - chave para ligar ou desligar;
  - "Apontar emulador" / "Trocar emulador" (`dialog:pick` arquivo);
  - "Pasta de jogos" (`dialog:pick` pasta);
- "Procurar de novo";
- ao continuar, grava `systems.<id>.enabled`, `emulator` e `romDirs`.

**Lojas de PC:**

- uma chave para cada loja: Steam (mostra onde foi encontrada), Epic, GOG, Xbox, EA e Ubisoft;
- ao continuar, grava:
  - `steam.enabled` e `steam.path`;
  - `pc.<loja>`;
  - os apps de mídia encontrados;
  - `ui.autoCovers = true` (provisória: o assistente antigo perguntava);
  - `setupDone = true`;
- remonta a biblioteca com "Montando sua biblioteca…" (uns 6 s com 22 consoles retrô).

**Outras mudanças:**

- **`main/fork/onboarding.js`:** etapa nova `stores`.
- **Abrir de novo com `setupDone` já salvo:** vai direto para o Pronto.

**Verificado no app isolado sem configuração:**

- a busca encontrou 23 consoles neste PC (RetroArch e Eglantine);
- desligar um console é salvo (`sw2` ficou `false`);
- Ubisoft desligada é salva;
- o caminho da Steam é salvo;
- `setupDone` e capas ligados;
- termina no Console em tela cheia, sem nada aberto por cima.

`checar.mjs`: sintaxe ok e testes 271 de 273 (as 2 falhas são conhecidas). Na régua, só o mesmo +1 KB da fatia 1.

**Não testado:**

- as janelas nativas de escolher arquivo e pasta (o roteiro não consegue clicar nelas);
- controle de verdade;
- PC sem nenhum emulador;
- "Pasta raiz das ROMs" ainda não existe: por enquanto, uma pasta por console.

## Fatia 3 · feita, sem commit (01/12/2026)

**Fontes conferidas em 01/12/2026**, todas com arquivo para Windows:

- PCSX2, RPCS3, shadPS4, PPSSPP, Cemu, xemu, Xenia Canary e Azahar: GitHub Releases (`/releases/latest`). A maioria publica o SHA-256 (`digest`), e o app confere. O Xenia às vezes chama o arquivo `xenia_canary_windows_.zip`.
- Dolphin: `dolphin-emu.org/update/latest/beta` (a API do próprio updater do Dolphin). O arquivo é `dl.dolphin-emu.org/.../dolphin-<versão>-x64.7z`.
- Eden: API do Forgejo em `git.eden-emu.dev`, arquivo `Eden-Windows-v<versão>-amd64-msvc-standard.zip` em `stable.eden-emu.dev`.
- RetroArch: a versão estável mais nova em `buildbot.libretro.com/stable/`, arquivo `windows/x86_64/RetroArch.7z` (cerca de 200 MB). Os núcleos vêm depois, pelo `racore:get` que já existe.

**O que mudou:**

- **`main/fork/emu-download.js`** (novo):
  - lista fixa de fontes, com hosts permitidos por fonte; no github.com, só o repositório daquele emulador;
  - redirecionamentos seguidos à mão (no máximo 5), com cada salto checado;
  - confere tamanho e SHA-256 quando a fonte publica;
  - `.zip` pelo `extractZipSafe` do updater; `.7z` pelo `tar.exe` do Windows, com os nomes checados antes de extrair;
  - extrai numa pasta temporária, recusa atalhos e move para uma pasta nova (`Dolphin`, `Dolphin (2)`…). Nunca sobrescreve;
  - acha o programa pelos nomes que `main/systems.js` já conhece;
  - a pasta padrão é `<Documentos>\Orbitals\Emuladores`, com "Trocar pasta" pelo diálogo do próprio main. A pasta passa por `dangerousRootReason`, resolvida pelo pai que já existe (nomes 8.3);
  - quando o GitHub limita as consultas (60 por hora por IP), avisa quantos minutos esperar.
- **`main/fork/index.js`:** IPC `fork:emudl:list`, `:chooseRoot` e `:get`, e o evento `fork:emudl:progress`. O módulo só carrega no primeiro uso. `ORBITALS_EMU_DOCS` troca a pasta de Documentos nos testes.
- **`main/fork/auto-updater.js`:** exporta `safeRelParts`.
- **`preload.js`:** `emuDlList`, `emuDlChooseRoot`, `emuDlGet` e `onEmuDlProgress`.
- **`renderer/fork/onboarding/onboarding-ui.js`**, etapa Jogos:
  - painel "Baixar para mim" com a pasta, "Trocar pasta" e "Baixar N emuladores" (os consoles ligados que não têm emulador);
  - cada console sem emulador ganha "Baixar <emulador>" e "Já tenho";
  - os consoles com emulador próprio para baixar aparecem sempre; os retrô ficam em "Mostrar todos";
  - um download por vez, com o progresso na linha. A falha aparece na linha, com "Tentar de novo";
  - o Dolphin serve GameCube e Wii, e o RetroArch serve os retrô ligados;
  - "Continuar" espera os downloads. Depois baixa os núcleos do RetroArch e roda "Configurar para mim" (`emusetup:auto`: um emulador recém-baixado é configurado na primeira vez que abre);
  - aviso de BIOS e firmware (PS2, PS3, Switch).
- **`tests/fork/emu-download.test.js`** (novo, 7 testes, sem rede).

**Verificado:**

- Download real numa pasta temporária: PCSX2, RPCS3, shadPS4, PPSSPP, Cemu, Dolphin, xemu, Eden e RetroArch. Cada um foi baixado, extraído, e o programa foi achado (de 1 a 7 s cada; o RetroArch levou 23 s).
- Azahar e Xenia: não foram baixados de verdade, porque o GitHub limitou as consultas desta máquina. O nome do arquivo foi conferido pela API.
- No app isolado:
  - "Baixar Dolphin" mostrou "Procurando…", "Baixando · 41%" e "Extraindo…";
  - GameCube e Wii ficaram apontados, e só o GameCube foi ligado;
  - o PSP mostrou "O GitHub limitou as consultas deste PC. Tente de novo em 44 min." com "Tentar de novo";
  - a config gravou o caminho do Dolphin.
- `checar.mjs`: sintaxe ok; testes 278 de 280 (as 2 falhas são conhecidas); régua estática sem nada novo. `onboarding-ui.js` tem 39 KB, abaixo do teto de 60 KB.

**Não testado:**

- controle de verdade. Quando um download termina, a tela redesenha e o foco do controle volta ao botão padrão;
- os núcleos do RetroArch pelo onboarding, porque o PC de teste já tinha RetroArch;
- um PC sem nenhum emulador;
- "Trocar pasta", porque o roteiro não clica no diálogo nativo.

**Decisões provisórias:**

- Dolphin pela trilha `beta`, que hoje entrega as versões numeradas (2609b).
- Os emuladores não ficam em modo portátil: cada um usa a pasta de configuração padrão dele. Se já existe uma configuração, o "Configurar para mim" não mexe nela.

## Fatias 4 e 5 · feitas, sem commit (01/12/2026)

**Conferência que faltava da fatia 3:** Azahar e Xenia Canary. A API sem login do GitHub estava limitada, então os arquivos oficiais vieram pelo `gh`. O módulo conferiu o SHA-256 (Azahar), extraiu e achou o programa (`azahar.exe`, `xenia_canary.exe`). Os 11 emuladores da lista estão conferidos.

**Etapas novas:** Recompilações e Funcionalidades, entre Lojas de PC e Pronto. "Iniciar como console" ficou dentro de Funcionalidades, e não numa etapa própria (provisório).

**`main/fork/onboarding.js`:**
- etapas `recomp` e `features`;
- `restart()` para "Refazer configuração inicial": `redo: true`, nada é apagado, e `finish` tira o `redo`.

**`main/fork/index.js`:**
- `fork:onboarding:restart`;
- `fork:recomp:downloadPage` abre a página oficial, endereço fixo: `github.com/elripalda/RecompLauncher/releases/latest`;
- `fork:recomp:pickLauncher` aceita só `recomplauncher.exe` e grava `recomp-launcher-path.json`, que o `findLauncher` procura primeiro;
- `fork:savevault:autoAllDetected`;
- **proteção:** com `ORBITALS_DATA_DIR` (dados de teste), o "Iniciar como console" fica só na memória e nunca lê nem grava o registro real.

**Outros arquivos:**
- **`main/fork/recomp-launcher.js`:** `extraExe` entra na lista de lugares do `findLauncher`.
- **`main/fork/savevault.js`:** `enableAutoForDetected` liga o backup automático em todo jogo com saves encontrados, numa gravação só. Jogo já configurado fica como está.
- **`preload.js`:** `onboardingRestart`, `recompDownloadPage`, `recompPickLauncher` e `saveVaultAutoAllDetected`.
- **`renderer/settings.js`:** "Refazer configuração inicial" na seção da prateleira (`// [FORK]`).

**`renderer/fork/onboarding/onboarding-ui.js`:**
- **Recompilações:** "Encontrado neste PC · N jogos", ou "Baixar" (página oficial) e "Já tenho".
- **Funcionalidades:** cinco chaves, cada uma com o que faz e quanto ocupa.
  - Numa instalação nova, todas vêm ligadas (D8). No "Refazer", partem de como está hoje.
  - As cinco: backup de saves, conquistas com aviso, captura automática a cada 30 min, Discord e desempenho durante o jogo.
- **Iniciar como console:** pergunta antes de ligar ("Ligar o PC direto no Orbitals?", com "Sim, ligar" e "Agora não"). Desligar é na hora. Só uma mudança de verdade é gravada.
- **Retomada:** um reinício depois de Lojas de PC volta em Recompilações. "Refazer" passa por todas as etapas, preenchidas.

**Verificado no app isolado:**
- a etapa Recompilações apareceu;
- fechar e abrir de novo voltou em Recompilações;
- as chaves vieram ligadas e o "Iniciar como console" desligado;
- a pergunta apareceu; "Agora não" manteve desligado e "Sim, ligar" ligou (no registro de memória);
- foi gravado: captura `true`, Discord `false` (desligado no teste), conquistas `true/true`, desempenho `true/true`;
- terminou no Console;
- "Refazer" abriu em Boas-vindas com o nome preenchido.

**Testes:** `checar.mjs` passou em 280 de 282 (2 falhas conhecidas), sem nada novo na régua.

**Incidente (01/12/2026):**
- O primeiro teste da fatia 4 rodou antes da proteção acima. O app isolado leu o "Iniciar como console" real deste PC, que estava ligado.
- O roteiro clicou na chave e desligou o registro real: o valor `Shell` de `HKCU\...\Winlogon` foi apagado.
- O `data\console-boot.json` do dono continua com `shellBootEnabled: true`.
- **Ação do dono:** religar em Configurações → Iniciar como console, ou deixar o Orbitals do dono corrigir (ele sincroniza com o registro e vai mostrar desligado).

**Não testado:**
- o `autoAllDetected` com jogos de verdade, porque o roteiro não conferiu o `save-vault.json`;
- "Já tenho" do RecompLauncher, porque o roteiro não clica no diálogo nativo;
- controle de verdade;
- ROG Ally;
- PC sem nenhum emulador.

**Ficou de fora:** o Hub de músicas não tem chave de ligar ou desligar. Ele só funciona quando é usado, então não entrou na lista.

## Próximo passo

O onboarding está completo nas cinco fatias. Falta o dono testar (fatias 3, 4 e 5) e dar o aval para o commit. Depois, só o ROG Ally e o controle de verdade.
