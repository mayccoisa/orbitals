# Onboarding v2 · decisões e fatias

Iniciativa: revisar e completar o fluxo de onboarding do **Orbitals Game** (Desktop e Console) para cobrir tudo o que entrou no produto até a v1.29.0, garantindo que quem instala o app saia com tudo o que é possível configurado e entendendo o que cada parte do Orbitals faz.

Branch sugerida: `feat/onboarding-v2` (não commitar na branch de outra frente).
Decisões fechadas com o dono em 07/12/2026, por grilling em duas rodadas.
Substitui/evolui `docs/ONBOARDING-PLAN.md` (30/11/2026).

---

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Escopo desta iniciativa:** somente o **Orbitals Game** (app Windows: Modo Console + Modo Desktop). O Orbitals Hub (`playnite-hub`) fica para outra frente. | Dono (07/12) |
| D2 | **Equilíbrio entre profundidade e fluidez:** assistente inicial enxuto com etapas opcionais puláveis em 1 clique + **checklist pós-entrada** ("Complete sua configuração") + **dicas rápidas na primeira visita** às áreas-chave. | Dono (07/12) |
| D3 | **Escolha de modo na entrada (atualiza D2 de 30/11):** o assistente pergunta se a pessoa prefere usar o Orbitals em **Modo Console** (TV/controle, tela cheia) ou **Modo Desktop** (mouse/teclado, janela), grava `ui.startMode` e, ao concluir, abre no modo escolhido. | Dono (07/12) |
| D4 | **Estrutura consolidada em 8 etapas:** (1) Boas-vindas e Modo, (2) Você e a casa, (3) Jogos de PC, (4) Consoles e emuladores, (5) Contas e Nuvem, (6) Controle e Extras, (7) Conheça o Orbitals, (8) Pronto. | Dono (07/12) |
| D5 | **Jogos de PC num lugar só:** Lojas de PC (Steam, Epic, GOG, Xbox, EA, Ubisoft), **Pastas de Jogos Locais** (jogos fora de loja) e **RecompLauncher** (recompilações) passam a morar juntos na etapa 3. | Dono (07/12) |
| D6 | **Contas e Nuvem (etapa 5, opcional e pulável):** permite vincular a conta do **Orbitals Hub / Nuvem** (reaproveitando o modal `cloud-login.js` por código de 6 caracteres ou e-mail), configurar **Steam** (SteamID64 + Steam Web API Key — explicando que destrava jogos não instalados, amigos e conquistas) e **RetroAchievements** (usuário + Web API Key + botão Testar). | Dono (07/12) |
| D7 | **Controle e Extras (etapa 6):** reúne desenho dos botões (`ui.buttons`: Auto/Xbox/PS/Nintendo), atalho do Guia (`guide.holdR3ToOpen`), automações (Backup de saves, Conquistas com aviso + estilo, Captura automática + pasta de destino, Discord, Game Boost), **Iniciar como console** (desligado por padrão, com confirmação) e **Atalhos no Windows** (Área de Trabalho e Menu Iniciar, quando for app instalado). | Dono (07/12) |
| D8 | **Etapa visual "Conheça o Orbitals" (etapa 7):** cards com prints reais (reaproveitando `renderer/fork/updater/como-funciona/`) explicando o que cada parte faz: Guia in-game, Biblioteca/Coleções/Não instalados, Memory Card, Capturas, Conquistas e Amigos, e alternância Console ↔ Desktop. Também pode ser reaberta depois em Configurações. | Dono (07/12) |
| D9 | **Checklist pós-entrada ("Complete sua configuração"):** card discreto e dispensável no **Início** (Desktop e Console) que só aparece enquanto houver pendências reais (ex.: Nuvem, Steam Web API, RetroAchievements, Jogos Locais, console ligado sem pasta de ROMs, pasta de capturas) e some sozinho ao concluir ou clicar em Dispensar. Continua acessível em Configurações. | Dono (07/12) |
| D10 | **Dicas rápidas na primeira visita (5 áreas):** faixa/card contextual dispensável em 1 clique/botão na primeira vez que a pessoa entra em **Guia in-game**, **Biblioteca**, **Memory Card**, **Capturas** e **Conquistas/Amigos**. | Dono (07/12) |
| D11 | **Quem vê:** somente **instalações novas** veem o assistente, o checklist automático no Início e as dicas de primeira visita. Quem já usa o Orbitals não é interrompido ao atualizar, mas ganha acesso a **"Refazer a configuração inicial"** e **"Conheça o Orbitals"** em Configurações (Desktop e Console). | Dono (07/12) |
| D12 | **Idioma e regras do fork:** todas as telas, checklist e dicas nascem bilíngues (**PT-BR e EN** via `FORK_I18N`), carregadas sob demanda (**0 KB extras na abertura**), com input isolado via `FORK_MODAL.open` e sem I/O síncrono no processo principal. | Regra do fork (`AGENTS.md`) |

---

## Detalhamento das 8 etapas do assistente

O estado do assistente segue salvo em `onboarding.json` (`main/fork/onboarding.js`):
`STEPS = ['welcome', 'you', 'pc', 'consoles', 'accounts', 'extras', 'tour', 'done']`
*(Migração compatível: se um `onboarding.json` antigo tiver `games`, cai em `consoles`; `stores`/`recomp` cai em `pc`; `features` cai em `extras`.)*

### 1. Boas-vindas e Modo (`welcome`)
- Seletor de **Idioma** (PT-BR / EN, já com o detectado do Windows).
- Escolha do **Modo de abertura** (`ui.startMode`):
  - **Modo Console** — tela cheia para TV e controle (padrão).
  - **Modo Desktop** — janela para mouse e teclado.
- Nota curta: *"Recomendamos mouse e teclado durante esta configuração. No fim, o Orbitals abre no modo que você escolheu."*
- Lista resumida do que será configurado (4 pontos).

### 2. Você e a casa (`you`)
- **Seu perfil:** nome + grade de avatares (`profilesUpdate` + `ui.profileName`/`ui.profileAvatar`).
- **Mais alguém joga aqui? (opcional, colapsável/abaixo na mesma tela):** mostra as contas já criadas e permite adicionar até 8 contas locais (nome + botão Adicionar), sem obrigar uma etapa separada para quem joga sozinho.

### 3. Jogos de PC (`pc`)
- **Lojas de PC:** switches para Steam (mostra caminho detectado), Epic, GOG, Xbox (PC), EA app e Ubisoft Connect.
- **Jogos Locais (fora de loja):** mostra pastas já monitoradas + botão **+ Adicionar pasta** (`fork.localAddFolder`) e nota explicando que jogos copiados ali entram sozinhos na biblioteca.
- **Recompilações (RecompLauncher):** mostra status detectado ("Encontrado · N jogos" ou "Ainda não está neste PC"), botões **Baixar** (GitHub oficial) e **Já tenho** (`recompPickLauncher`).
- Ao continuar: grava `steam`, `pc`, `ui.autoCovers = true`, `setupDone = true` e remonta a biblioteca (`Shelf.refresh(true)`).

### 4. Consoles e emuladores (`consoles`)
- Mantém o que já funciona em `onboarding-ui.js`: detecção automática (`detect()`), painel **Baixar para mim** (fontes oficiais + `emuDlChooseRoot`), lista por console com toggle, **Baixar \<emulador\>**, **Já tenho**, **Pasta de jogos**, **Mostrar todos os consoles**, **Procurar de novo**, aviso de BIOS/firmware (PS2, PS3, Switch), download de núcleos RetroArch e `emuSetupAuto()`.
- Melhoria de UX: quando a pessoa escolhe um emulador para um console ainda sem pasta de jogos, destacar suavemente o botão **Pasta de jogos** para não esquecer.

### 5. Contas e Nuvem (`accounts` — opcional)
Três cartões objetivos, cada um com estado ao vivo ("Conectado" / "Não configurado") e botão de ação; o rodapé oferece **Pular por enquanto** quando nada foi preenchido (ou **Continuar**):
1. **Orbitals Hub (Nuvem)** — sincroniza sessões, horas e progresso entre seus aparelhos. Botão **Entrar na conta** abre o `FORK_HUB_LOGIN.open({ onLinked })` já existente (código de 6 dígitos ou e-mail) por cima, e atualiza o selo para "Conectado" ao voltar.
2. **Conta Steam (Web API)** — explica em 1 frase o que libera (*jogos não instalados, amigos online no Guia e conquistas*). Campos: `SteamID64` (já preenchido se detectado) + `Chave da Web API` (mascarada) + botões **Salvar** e **Testar conexão**.
3. **RetroAchievements** — conquistas de emuladores. Campos: `Usuário` + `Chave da Web API` (mascarada) + botões **Salvar** e **Testar conexão**, com aviso curto de que o aviso durante o jogo depende do login dentro de cada emulador.

### 6. Controle e Extras (`extras`)
Dividido em 3 blocos claros:
- **Seu controle:**
  - Desenho dos botões (`ui.buttons`: Do meu controle / Xbox / PlayStation / Nintendo).
  - Abrir o Guia segurando R3 (`guide.holdR3ToOpen`, ligado por padrão — útil em portáteis).
- **Enquanto você joga** (vêm ligados na instalação nova; no "Refazer" refletem o estado atual):
  - Backup automático de saves (Memory Card).
  - Conquistas com aviso (liga tracking + toast + seletor rápido de estilo: Cartão / Xbox / Vidro / Compacto).
  - Captura automática a cada 30 min + linha compacta mostrando a **Pasta das capturas** com botão **Alterar** (`capturesPickFolder`).
  - Status no Discord.
  - Game Boost (plano de energia de alto desempenho durante o jogo).
- **Sistema e Windows:**
  - **Iniciar como console** (desligado por padrão, com confirmação inline antes de ligar, respeitando a proteção de `ORBITALS_DATA_DIR`).
  - **Atalhos do Orbitals** (aparece apenas quando `shortcutsState().available === true`): botão **Criar atalhos** na Área de Trabalho e Menu Iniciar.

### 7. Conheça o Orbitals (`tour`)
Grade / carrossel visual com **6 cartões** usando prints reais já embarcados no app (`renderer/fork/updater/como-funciona/`):
1. **Guia durante o jogo** (`1.24.0/amigos-no-guia.webp`) — aperte `Home`, segure `R3` ou pressione `G`: pause, salve/carregue, tire prints ou replay de 30s, ajuste volume por app, veja FPS, amigos e conquistas próximas ou saia com segurança.
2. **Biblioteca, Coleções e Não instalados** (`1.25.0/biblioteca.webp` / `1.27.0/console-mostrar-nao-instalados.webp`) — filtros por plataforma, status do jogo (Jogando, Zerado, 100%...), sugestões de coleção e jogos da Steam não instalados com botão Instalar.
3. **Memory Card (Cofre de Saves)** (`1.26.0/perfil.webp`) — histórico automático de versões de cada save ao fechar o jogo, com restauração em 1 clique.
4. **Capturas e Replay** (`1.23.0/opcoes-do-jogo.webp` ou print dedicado de Capturas) — galeria organizada por jogo e por dia, com prints automáticos e manuais.
5. **Conquistas e Amigos** (`1.25.0/conquistas.webp`) — progresso unificado de Steam e RetroAchievements, avisos personalizáveis por raridade e amigos da Steam jogando.
6. **Modo Console e Modo Desktop** (`1.25.0/inicio.webp` / `1.28.0/visao-vitrine.webp`) — alterne quando quiser pelo Guia ou em Configurações; tudo o que você configura vale nos dois modos.

*(Pode ser aberto a qualquer momento em Configurações → "Conheça o Orbitals", sem refazer o assistente inteiro.)*

### 8. Pronto (`done`)
- Resumo visual: **Contas**, **Consoles prontos**, **Jogos encontrados**, **Contas conectadas** (Nuvem / Steam API / RA).
- Se algum item opcional ficou pendente, nota curta: *"Faltou alguma coisa? Um checklist rápido fica no Início para você completar quando quiser."*
- Botão principal adaptado à escolha da etapa 1:
  - Se `startMode === 'console'`: **Ir para o Console** (ativa tema Console + tela cheia).
  - Se `startMode === 'desktop'`: **Ir para o Desktop** (ativa tema/modo Desktop em janela maximizada).

---

## Checklist pós-entrada ("Complete sua configuração")

- **Estado persistido em `onboarding.json`:**
  - `checklistEligible: true` (marcado automaticamente ao concluir o onboarding numa instalação nova; ausente em instalações antigas → D11).
  - `checklistDismissed: boolean` (quando o usuário clica em "Dispensar").
- **Itens verificados dinamicamente a partir do estado real do app** (se o usuário configurar por fora, marca sozinho):
  1. **Conectar Orbitals Hub (Nuvem)** — concluído quando `hubState().hasKey === true`. Ação: abre `FORK_HUB_LOGIN.open()`.
  2. **Conectar Steam Web API** — concluído quando `steamDownloadsState().config.hasApiKey === true`. Ação: leva direto para Configurações → Conquistas (Steam).
  3. **Conectar RetroAchievements** — concluído quando `cfg.ra.user && cfg.ra.key` (só aparece se houver algum console/emulador ligado). Ação: leva direto para Configurações → Conquistas (RA).
  4. **Apontar pastas de ROMs pendentes** — só aparece se existir console ligado com emulador mas `romDirs.length === 0`. Ação: leva para Configurações → Biblioteca.
  5. **Adicionar pasta de Jogos Locais** — opcional, concluído quando `localState().pastas.length > 0` (pode marcar como "Não uso").
  6. **Definir pasta de Capturas** — concluído quando `capturesGetConfig().destinationFolder` estiver preenchido. Ação: abre seletor ou Configurações → Saves e capturas.
- **Onde aparece:**
  - **Início do Desktop** e **Início do Console**: faixa/card discreto com progresso (`2 de 5 concluídos`), expansível ou com acesso direto ao próximo passo, e botão **Dispensar**. Some automaticamente quando 100% concluído ou dispensado.
  - **Configurações (Geral / Sistema):** botão para reabrir o checklist / "Conheça o Orbitals" / "Refazer configuração inicial".

---

## Dicas rápidas na primeira visita (5 áreas)

- **Estado persistido em `onboarding.json`:**
  - `tipsEligible: true` (apenas instalações novas, ou quando a pessoa escolher "Rever dicas" em Configurações).
  - `tipsSeen: { guide?: true, library?: true, memorycard?: true, captures?: true, achievements?: true }`.
- **Formato:** banner/popover compacto e não-bloqueante no topo da área (ou cartão com foco limpo no Console), com **1 frase curta + 2–3 bullets objetivos + botão "Entendi"** (dispensável com clique ou `A`/`Enter`). Nunca abre modal que trava jogo ou rouba input de partida.
- **As 5 áreas:**
  1. **Guia in-game (`guide`)**: como abrir (`Home`, segurar `R3` ou `G`), capturas/replay, volume por app e sair com segurança.
  2. **Biblioteca (`library`)**: filtros, status do jogo, sugestões de coleção e botão "Mostrar não instalados".
  3. **Memory Card (`memorycard`)**: backups automáticos ao fechar o jogo e como restaurar uma versão anterior.
  4. **Capturas (`captures`)**: galeria por jogo/dia, organização automática e onde mudar a pasta.
  5. **Conquistas e Amigos (`achievements`)**: progresso unificado (Steam + RA), prévia dos avisos e amigos online no Guia.

---

## Regras técnicas e orçamento de performance

- **0 KB na abertura:** `onboarding-ui.js`, `onboarding-checklist.js` e `onboarding-tips.js` são carregados sob demanda (o checklist e as dicas só carregam quando `onboardingStatus()` indicar `checklistEligible && !checklistDismissed` ou `tipsEligible` com dicas pendentes).
- **Modularização:** manter `onboarding-ui.js` abaixo do teto de 60 KB — extrair o conteúdo da etapa "Conheça o Orbitals" (cards + textos) para `renderer/fork/onboarding/onboarding-tour.js` (que também é reutilizado quando a pessoa abre "Conheça o Orbitals" por Configurações).
- **Sem I/O síncrono:** `main/fork/onboarding.js` continua 100% assíncrono via `fsx`.
- **Isolamento de input:** qualquer modal aberto a partir do onboarding (como `FORK_HUB_LOGIN`) usa `FORK_MODAL.open`, preservando a pilha de camadas e devolvendo o foco ao assistente ao fechar.
- **Proteção de ambiente de teste:** `ORBITALS_DATA_DIR` continua isolando `onboarding.json` e mantendo `shellBootEnabled` em memória.

---

## Ordem das fatias

| Fatia | Entrega | Par de teste |
| --- | --- | --- |
| **1** | **Estrutura e fluxo base (etapas 1, 2, 3 e 8):** atualizar `main/fork/onboarding.js` (novas etapas + migração + flags `checklistEligible`/`tipsEligible`/`tipsSeen`), etapa 1 com escolha de modo (`Console`/`Desktop`), etapa 2 (Você + Outras contas juntas), etapa 3 consolidada (Lojas + Jogos Locais + RecompLauncher) e etapa 8 abrindo no modo escolhido. | A |
| **2** | **Contas, Nuvem, Controle e Extras (etapas 4, 5 e 6):** ajuste na etapa 4 (destaque de pasta de jogos), nova etapa 5 (Orbitals Hub via `cloud-login.js`, Steam Web API + testar, RetroAchievements + testar), nova etapa 6 (botões do controle, R3 Guia, estilo de aviso de conquista, pasta de capturas, automações, Iniciar como console, Atalhos do Windows). | A |
| **3** | **Conheça o Orbitals (etapa 7 + acesso em Configurações):** módulo reutilizável `onboarding-tour.js` com os 6 cards ilustrados (prints de `como-funciona/`), integrado como etapa 7 do assistente e como botão "Conheça o Orbitals" em Configurações (Desktop e Console). | B |
| **4** | **Checklist pós-entrada ("Complete sua configuração"):** módulo `onboarding-checklist.js` com detecção automática do que falta, card discreto e dispensável no Início (Desktop e Console) + reabertura em Configurações. | B |
| **5** | **Dicas rápidas nas 5 áreas + i18n completo (PT/EN) + testes:** módulo `onboarding-tips.js` nas 5 áreas (Guia, Biblioteca, Memory Card, Capturas, Conquistas/Amigos), tradução completa em `renderer/fork/i18n/en/onboarding.js`, testes unitários (`tests/fork/onboarding.test.js`) e casos na suíte Playwright (`scripts/regressao/`). | C |

---

## Ambiente de teste

- Dados isolados via `ORBITALS_DATA_DIR` em pasta temporária (sem `config.json` nem `onboarding.json`) para simular instalação nova, e outra pasta com `setupDone: true` sem `onboarding.json` para provar que instalações existentes não são interrompidas. Nunca usar `data\` real.
- Verificação rápida por fatia: `node --test tests/fork/onboarding.test.js` e `node scripts/checar.mjs`.
- Conferência visual e de não-regressão nos dois temas (Desktop e Console): suíte Playwright (`scripts/regressao/rodar.mjs`).
