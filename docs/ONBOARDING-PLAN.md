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
| Switch | Eden | fonte oficial a confirmar na fatia 3 |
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

## Próximo passo

Fatia 3: download dos emuladores. Antes, conferir as fontes da tabela.
