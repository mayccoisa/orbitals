# Dispositivos · decisões e fatia 1

Iniciativa: cada aparelho onde o Orbitals roda (PC principal, ROG Ally X…) ganha identidade (nome e tipo), cada
sessão de jogo fica marcada com o aparelho onde foi jogada, e depois as sessões passam de um aparelho para o outro
pela nuvem, com o mínimo de dados lá. Branch: `feat/dispositivos` (worktree `.claude/worktrees/dispositivos`, a partir
da `main` na 1.13.0). Decisões fechadas com o dono em 30/11/2026, por grilling em três rodadas.

## O que já existe (levantado em 30/11/2026)

- **No site (repositório `F:\Projetos\playnite-hub`, Worker em `worker/src/`):** a página Dispositivos cria uma
  **chave por aparelho** (`pnh_…`, só o SHA-256 fica guardado, `dispositivos.js`), com **nome e tipo**. O envio
  `POST /api/device/push` se identifica por `x-device-key`; o Worker grava cada sessão em
  `users/{uid}/games/{jogo}/sessions/{id}` com `device` (nome) e `installId` (id do aparelho), e o total do jogo por
  aparelho em `secondsByDevice` (`push.js`). Regra do Worker: **cada aparelho é autoridade só sobre a própria
  parte**; a deduplicação é jogo + instante + duração. O fechamento (`final: true`) registra o aparelho e guarda o
  `tipoSugerido` medido, sem virar o tipo oficial.
- **Não existe caminho de leitura por chave de aparelho**: o aparelho só envia; nada devolve as sessões dos outros.
  O login do site é Firebase (Google e e-mail/senha), feito no navegador.
- **No Orbitals:** `main/fork/hub-sync.js` envia biblioteca + sessões (≥ 5 min) em lotes de 120, com cache de hashes
  por jogo (`hub-hashes.json`); guarda `hubKey` e `deviceName` em `hub-config.json`; o nome vem da resposta do
  Worker (`aparelho`) ou é importado do Playnite (`ExtensionsData\e2fa5575-…\devices.json`). `probeHardwareSpecs`
  mede CPU, GPU, RAM, modelo e sugere o tipo (`suggestDeviceKind`: ROG Ally/Steam Deck/Legion Go = `handheld`).
  O espelho de saves por WebDAV já existe e já sobe saves (aditivo, nunca apaga).
- `main/fork/activity.js` grava as sessões em `activity-sessions.json` como
  `{ id, systemId, title, startedAt, endedAt, durationSec, source, summary? }`: **nenhum campo de aparelho**.
  `mergeSessions` (importação do Playnite) deduplica por jogo + minuto.
- **Multi conta** (`docs/MULTI-CONTA-PLAN.md`, branch `feat/multi-conta`): cada sessão ganha `profileId`
  (sem campo = conta 1); o Hub não muda na 1ª versão de lá. Esta iniciativa usa o mesmo molde para o aparelho.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **A identidade oficial do aparelho é o cadastro do site** (nome e tipo de Dispositivos). O Orbitals guarda esse aparelho e carimba cada sessão nova com ele. Um cadastro só, igual ao Playnite. | Dono, 30/11 (R1) |
| D2 | **Sessões antigas viram do aparelho onde o Orbitals está.** Sessão sem campo de aparelho = este aparelho (lida assim, sem reescrever o arquivo). | Dono, 30/11 (R1) |
| D3 | **Sincronização nos dois sentidos.** Cada aparelho envia só as próprias sessões e baixa as dos outros; as baixadas ficam marcadas com o aparelho de origem e **nunca são reenviadas** como se fossem dele. | Dono, 30/11 (R1) |
| D4 | **Horas somam todos os aparelhos, com detalhe.** O total do jogo soma tudo; página do jogo e Atividades mostram quanto foi em cada aparelho (ex.: PC 12 h, ROG Ally X 3 h). | Dono, 30/11 (R1) |
| D5 | **Login dentro do Orbitals, opcional.** O usuário instala, entra (se quiser) e o sistema reconhece o aparelho ou cadastra um novo. Sem login o app funciona inteiro, só local. | Dono, 30/11 (R2) |
| D6 | **Entrar por código curto** (principal): o Orbitals mostra um código, a pessoa digita no site já logado (celular ou PC), confirma, e o aparelho recebe a chave dele. **E-mail e senha como segunda opção** dentro do app. Sem QR por ora. | Dono, 30/11 (R3) |
| D7 | **Aparelho antigo ou novo: o site sugere e a pessoa confirma.** A confirmação lista os aparelhos da conta e já marca o parecido (mesmo modelo/nome, ex.: ROG Ally X cadastrado pelo Playnite); a pessoa escolhe "é este" (mantém o histórico) ou "aparelho novo" com nome e tipo. | Dono, 30/11 (R3) |
| D8 | **A mudança no site é desta iniciativa**, numa branch própria do `playnite-hub`, com teste. Publicar no ar só com aval do dono. | Dono, 30/11 (R2) |
| D9 | **Quando sincroniza:** na abertura do app e logo depois de cada envio (15 s após fechar um jogo), mais um botão "Sincronizar agora". Nunca durante um jogo. | Dono, 30/11 (R2) |
| D10 | **Saves: o espelho atual fica como está** e fora desta iniciativa; troca de saves entre aparelhos é outra fase. **Capturas nunca vão para a nuvem.** | Dono, 30/11 (R2) e pedido |
| D11 | **Login do aparelho, por ora** (o do dono). Toda sessão grava `profileId` (Multi conta) e `deviceId`; por enquanto só a conta principal sincroniza. Login por pessoa fica para depois, sem refazer nada. | Dono, 30/11 (R3) |
| D12 | **Mínimo de dados na nuvem:** só sessões (jogo, início, duração, aparelho) e o que o envio já manda hoje. Nada de capturas, resumo de sessão com miniaturas ou caminhos locais. | Pedido do dono |
| D13 | **Fatia 1 = carimbo local**, sem mexer no site. Login e sincronização vêm nas fatias seguintes. | Dono, 30/11 (R3) |

## Como aparelho e conta convivem (D11 + Multi conta)

Duas dimensões independentes em cada sessão: **quem jogou** (`profileId`, conta da casa, Multi conta) e **onde
jogou** (`deviceId`, esta iniciativa). Sem campo = conta 1 e = este aparelho. Nos filtros: Atividade e horas filtram
pela conta ativa (Multi conta) e somam todos os aparelhos (D4). O login (D5/D6) é do **aparelho**: liga o aparelho à
conta do dono no site; as sessões das outras contas da casa ficam só locais até existir login por pessoa. O Worker não
precisa conhecer `profileId` nesta iniciativa.

## Fatia 1 · carimbo local (D1, D2, D13)

Entrega, só no Orbitals, sem nenhuma requisição nova à rede:

1. **Módulo novo `main/fork/device-identity.js`**, com `device.json` na pasta de dados:
   `{ deviceId, name, kind, siteDeviceId, createdAt }`.
   - `deviceId`: id local aleatório (`crypto.randomUUID()`), criado uma vez. É o que vai nas sessões; nunca muda,
     mesmo depois do login (o login só preenche `siteDeviceId`, D1).
   - `name`: o `deviceName` do `hub-config.json` (o nome do site, ex.: "PC") se houver; senão `os.hostname()`.
   - `kind`: `tipoSugerido` do `probeHardwareSpecs` (reaproveitar de `hub-sync.js`, exportando a função), medido
     **depois do boot, assíncrono**, uma vez, e guardado. Valores: `desktop`, `laptop`, `handheld`.
   - Leitura do `device.json` pequena na inicialização é a única exceção de I/O síncrono; a escrita é atômica e
     assíncrona.
2. **`activity.js`:** `onEnd` e `onStart` gravam `deviceId` na sessão; `normalizeSession` preserva `deviceId`
   (texto curto, até 64). Sessão sem `deviceId` = este aparelho (D2), resolvida na leitura, sem migrar o arquivo.
   `mergeSessions` (importação do Playnite) grava o aparelho local nas importadas.
3. **`hub-sync.js`:** `buildLibraryPayload` envia **só sessões deste aparelho** (sem `deviceId` ou com o `deviceId`
   local). Hoje não muda nada, mas protege D3 antes de existir sessão baixada.
4. **Tela, só no tema Console:** em Configurações, linha "Este aparelho": nome e tipo (ícone de PC, notebook ou
   portátil), só leitura nesta fatia, com o texto "Entre na sua conta para escolher o nome" quando não há chave.
5. **Testes** em `tests/fork/device-identity.test.js`: cria o id uma vez; reaproveita o nome do Hub; sessão nova leva
   `deviceId`; sessão antiga sem campo conta como local; o payload do Hub ignora sessão de outro aparelho; `device.json`
   corrompido não derruba o app (recria e loga).

Fora da fatia 1: login, código, mudança no site, baixar sessões, mostrar horas por aparelho.

## Ordem das fatias

1. **Carimbo local** (acima).
2. **Horas por aparelho na tela** (D4): página do jogo e Atividades mostram o detalhe por aparelho quando houver mais
   de um; resumo da sessão mostra "Jogado em: …". Com uma fatia 3-4 ainda por vir, testar com sessões de outro
   aparelho semeadas no ambiente de teste.
3. **Site · login por código** (D6, D7, D8), na branch `feat/login-por-codigo` do `playnite-hub`:
   - `POST /api/device/code` (sem login): o Orbitals manda modelo, nome da máquina e tipo sugerido; recebe um código
     curto (6 caracteres, sem letras confusas), um segredo de espera e a validade (10 min).
   - Página `/entrar` no site (logado): digita o código, vê os aparelhos da conta com o parecido marcado (D7),
     escolhe "é este" ou "novo" (nome + tipo) e confirma.
   - `POST /api/device/code/poll` (com o segredo de espera): devolve a chave do aparelho uma única vez, depois da
     confirmação. Reaproveita `criarChave`; "é este" gera chave nova para o aparelho existente e revoga a antiga só
     se o dono escolher.
   - Limite de tentativas por IP e por código; código usado ou vencido não serve mais.
4. **Orbitals · tela de entrar** (D5, D6): em Configurações do Console, "Entrar na conta" mostra o código grande e
   espera a confirmação; ao receber a chave, grava em `hub-config.json`, preenche `name`, `kind` e `siteDeviceId` em
   `device.json`. Opção "Entrar com e-mail e senha": o app troca e-mail/senha por um token no Firebase e pede a chave
   ao Worker (`POST /api/device/login`, a definir na fatia 3); **a senha nunca é gravada nem logada**. Sem login,
   nada muda. Inclui também a pessoa que já tem chave colada (o PC de hoje): continua funcionando.
5. **Site · baixar sessões dos outros aparelhos** (D3, D12): `POST /api/device/pull` com `x-device-key` e um cursor
   (`desde`), devolve só `{ jogo (nome normalizado + pid quando houver), inicio, segundos, aparelhoId, aparelhoNome,
   aparelhoTipo }` dos **outros** aparelhos da conta, paginado. Sem capturas, sem resumo.
6. **Orbitals · sincronizar** (D3, D9): na abertura e depois de cada envio, baixa pelo cursor e grava as sessões com
   `deviceId` de origem (o `installId` do site) num arquivo próprio ou no mesmo `activity-sessions.json` com
   `origin: 'cloud'`; casa o jogo com a biblioteca local pelo nome normalizado (o mesmo de `hub-sync.normalizeName`);
   jogo que não existe aqui aparece só nas horas, sem card. Botão "Sincronizar agora". Nunca durante jogo.
7. **Fechamento:** aviso quando um aparelho novo aparecer, revisão de privacidade (o que sobe e o que não sobe) e
   roteiro de teste nos dois aparelhos reais com o aval do dono.

Pares para o dono testar: 1+2, 3+4, 5+6, 7.

## Ambiente de teste

Nunca o `data\` real. Pasta própria com `ORBITALS_DATA_DIR` (com ela o `hub-sync` já fica `offline` e não importa a
chave do Playnite) e `updater-config.json` com `{"checkOnStartup": false}` na pasta de dados. Semear
`activity-sessions.json` com sessões antigas sem `deviceId` (D2) e, a partir da fatia 2, sessões com `deviceId` de um
"ROG Ally X" fictício. Fatias de site: testes do Worker (`worker/*.test.js`) com Firestore falso e o emulador; nada no
ar sem aval. Fatias 4 e 6: `httpClient` falso nos testes do Orbitals; o teste real entre o PC e o Ally só no
fechamento, com o dono.

## Riscos e pontos de atenção

- **Sessão baixada reenviada como local** dobraria horas no site se o Worker não deduplicasse; a trava é a fatia 1
  item 3 e o teste correspondente. A deduplicação do Worker (jogo + instante + duração) é a segunda trava.
- **Sessões importadas do Playnite no PC** podem incluir sessões jogadas no Ally (se o Playnite do PC recebeu as do
  Ally pela extensão). D2 marca todas como do PC; o Worker já deduplica pela mesma chave, então o site não dobra, mas
  a tela local pode atribuir ao PC algo jogado no Ally. Aceito por ora; rever na fatia 6.
- `activity.save()` hoje é síncrono (`writeFileSync` no fim do jogo). Pré-existente, fora desta iniciativa; não
  piorar (a fatia 6 grava em lote, uma vez por sincronização).
- `probeHardwareSpecs` abre um PowerShell (até 4,5 s): nunca no boot nem durante jogo.
- O nome "aparelho" vem do site; renomear lá precisa chegar aqui (a resposta do envio já traz `aparelho`: atualizar
  `device.json` a cada envio).

## Pendências que o dono precisa confirmar

- Nome do botão e do código: "Entrar na conta" e "Código do aparelho" (provisórios).
- Na fatia 3, quando a pessoa escolhe "é este" para um aparelho que já tem chave (o Ally pelo Playnite), a chave
  antiga continua valendo (Playnite e Orbitals enviando juntos) ou é revogada? Recomendação: continua, e o Orbitals
  avisa para desligar o envio do Playnite (D2 do `ORBITALS-CLOUD-PLAN.md`).

## Fatia 1 · feita (30/11/2026, sem commit)

- `main/fork/device-identity.js` (novo): `device.json`, `deviceId`, nome (Hub → nome da máquina), tipo medido uma vez
  25 s depois da abertura (nunca com jogo aberto), `isLocal`.
- `main/fork/activity.js`: `onStart`/`onEnd` gravam `deviceId`; `normalizeSession` preserva; `mergeSessions` carimba
  este aparelho nas importadas sem campo.
- `main/fork/hub-sync.js`: `isLocalSession` filtra o envio; `getDevice` entra no estado (`device`); `getDeviceName`
  leve (sem a varredura de saves do `getState`); `probeHardwareSpecs` exportada.
- `main/fork/index.js`: liga os três. `renderer/fork/cloud/cloud-ui.js`: linha "Este aparelho: nome · tipo" na página
  Hub Cloud das Configurações (é a mesma página nos dois temas; não existe Configurações própria do Console).
- Testes: `tests/fork/device-identity.test.js` (7). Checagem rápida: 260/262, 2 falhas conhecidas, 0 nova.
- Régua de boot (CPU 22%): igual à base 1.13 medida na mesma hora; as 2 chamadas síncronas a processo filho no boot já
  existem na base (não são desta fatia).
- Não testado: a linha na tela (sem print), o tipo medido num Ally real, roteiro de telas.

Commit da fatia 1: `5ceda81`.

## Fatia 2 · feita (30/11/2026, sem commit)

- `device-identity.js`: `describe(id)` (este aparelho, um conhecido do `known` do `device.json`, ou "Outro aparelho").
- `activity.js`: `byGame` traz `byDevice` e, com mais de um aparelho, `deviceName` em cada sessão; `richOverview` traz
  `devices`; `deviceNameFor(sessão)` só devolve nome quando o histórico tem mais de um aparelho.
- Tela (só aparece com mais de um aparelho): página do jogo, Visão geral (uma linha por aparelho) e aba Atividade
  (bloco "Por aparelho" e o aparelho em cada sessão); Perfil, últimas sessões; Atividade do Perfil (`dashboard.js`),
  card "Por aparelho"; resumo da sessão, chip "Jogado em …".
- Ambiente de teste: `dev-dispositivos.bat` (pasta `dev-dispositivos-data\`, só dados fictícios, Hub offline,
  `updater-config.json` com `checkOnStartup: false`) + `scripts/dev-seed-dispositivos.js` (12 sessões de um
  "ROG Ally X" fictício nos 3 jogos mais jogados).
- Verificado no app de teste por CDP, com prints: resumo, Visão geral e aba Atividade do jogo.
- Testes: 9 em `device-identity.test.js`; checagem rápida 262/264 (2 conhecidas). Régua estática: abertura 4158,8 KB
  (teto 4158,9; sobra 0,1 KB para a próxima frente); `console-b.css` 37,9 → 38,6 KB e `console-game.js` 36,3 →
  37,3 KB (sob demanda, já acima da base na `main`): **aceito pelo dono em 30/11/2026**.
- Não verificado: Perfil e Atividade do Perfil na tela (só os dados), controle físico, roteiro de telas.

## Fatias 4 e 6 · feitas no Orbitals (03/12/2026, sem commit)

Decisões confirmadas pelo dono em 03/12/2026:
- Botão **"Entrar na conta"** e rótulo **"Código do aparelho"** confirmados.
- Ao escolher "é este" para um aparelho que já tinha chave (Playnite), manter a chave antiga funcionando e exibir dica no Orbitals para desligar o envio do Playnite.

Implementado nesta worktree (`feat/dispositivos`, sincronizada com a `main` v1.20.1):
- `main/fork/device-identity.js`: `linkSiteDevice` (atualiza `siteDeviceId`/`name`/`kind` sem trocar o `deviceId` local), `updateFromHub`, `upsertKnown` (retorna aparelhos recém-descobertos), `isLocal` recusa `origin: 'cloud'`.
- `main/fork/activity.js`: `normalizeSession` preserva `origin: 'cloud'` e `remoteId`; `mergeCloudSessions` grava sessões de outros aparelhos em lote com deduplicação por `remoteId`, janela de 1 min e `titleKey` (nunca aceita sessão sem `deviceId` ou do próprio aparelho).
- `main/fork/hub-sync.js`:
  - Fatia 4: `requestLoginCode`, `pollLoginCode` (`/api/device/code` e `/api/device/code/poll`), `startEmailLogin`, `confirmEmailLogin`, `cancelPendingLogin` (Firebase Auth REST + `/api/device/login`; senha nunca salva nem logada; token só em memória por 10 min); validação HTTPS (`assertAllowedHubUrl`).
  - Fatia 6: `pullNow` (`/api/device/pull` paginado com cursor, casa jogos pela biblioteca via `titleKey`, jogos ausentes entram como `cloud:<chave>` só nas horas, ignora próprio aparelho, notifica novos aparelhos), `syncNow` (push + pull), gatilhos automáticos na abertura e 15 s após fechar jogo (nunca durante jogo).
- `main/fork/index.js` e `preload.js`: novos canais IPC (`fork:hub:pull`, `fork:hub:sync`, `fork:hub:loginCodeStart`, `fork:hub:loginCodePoll`, `fork:hub:loginEmailStart`, `fork:hub:loginEmailConfirm`, `fork:hub:loginCancel`) + notificação de novo aparelho conectado.
- `renderer/fork/cloud/cloud-login.js` (novo, carregado sob demanda — 0 KB na abertura) e `renderer/fork/cloud/cloud-ui.js`: modal "Entrar na conta" via `FORK_MODAL.open` com abas "Código do aparelho" e "E-mail e senha", mais resumo de sessões recebidas e botão "Sincronizar Agora" executando envio + recebimento.
- Testes: 14 testes em `tests/fork/device-identity.test.js` + `tests/fork/wiring.test.js` passando; `scripts/checar.mjs` sintaxe 113/113 OK, régua estática OK (`abertura_kb` 4115.4 KB / teto 4158.9 KB; `cloud-login.js` 14.2 KB / teto 60 KB), unidade 365/367 (2 falhas conhecidas de suspensão de processo).

## Próximo passo

1. Confirmar com o dono para fazer o commit das fatias 4 e 6 na branch `feat/dispositivos`.
2. Executar as fatias 3 e 5 no repositório `playnite-hub` usando `docs/DISPOSITIVOS-SITE-PROMPT.md` (se ainda não estiverem no ar).
3. Fatia 7 (fechamento): teste ponta a ponta entre o PC e o ROG Ally X reais, com o aval do dono.
