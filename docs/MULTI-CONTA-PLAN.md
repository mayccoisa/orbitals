# Multi conta · decisões e fatias

Iniciativa: duas pessoas da casa usam o mesmo Orbitals, cada uma com a sua conta. A **biblioteca de jogos é
compartilhada**; o que é pessoal fica separado: **perfil** (nome e avatar), **favoritos**, **sessões e horas
jogadas**, **capturas** e **saves**. Branch: `feat/multi-conta`.
Decisões fechadas com o dono em 30/11/2026, por grilling em duas rodadas.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Biblioteca única, com "esconder jogo" por conta.** Todos os jogos existem para todos; cada conta pode esconder da própria tela os jogos que não joga. Esconder não apaga nada e se desfaz no perfil do jogo. | Dono, 30/11 |
| D2 | **Saves separados de verdade.** Na troca de conta, o Orbitals guarda os saves de quem saiu e coloca os de quem entrou, para cada um continuar o próprio progresso. Vale para os jogos cujo local de save o Cofre conhece (manifesto do Ludusavi). Backup antes de qualquer troca; **se o backup falhar, a troca não acontece** (`safe-file-operations`). | Dono, 30/11 |
| D3 | **Tela "Quem vai jogar?" ao abrir** (estilo console), mais **Trocar conta no Guia**, sem reiniciar o app. | Dono, 30/11 |
| D4 | **Tudo que existe hoje vira a conta principal (do dono).** Horas, sessões, capturas, saves, favoritos e perfil atuais passam a ser da conta 1. A segunda conta começa limpa. | Dono, 30/11 |
| D5 | **Conquistas e contas de loja são da casa.** Steam, Xbox, RetroAchievements e Hub continuam sendo uma conta só do PC; as conquistas aparecem iguais nos dois perfis. | Dono, 30/11. Desde 26/12/2026 o RetroAchievements é por perfil (RETROACHIEVEMENTS-PLAN.md). |

### Decisões provisórias (o dono confirma no teste da fatia)

- **P1 · Quando os saves trocam.** D2 diz "ao trocar de conta". Para mexer em menos arquivos, a troca de fato acontece
  **na hora de abrir o jogo**: antes de iniciar o jogo X, o Orbitals confere de quem são os saves que estão na pasta
  dele e, se forem da outra conta, faz a troca. O efeito é o mesmo para quem joga, e uma troca de conta sem jogar não
  mexe em nenhum arquivo. Jogo aberto: nunca troca.
- **P2 · Steam Cloud.** Jogos com Steam Cloud podem acusar conflito depois de uma troca (a nuvem tem o save da outra
  pessoa). Primeira versão: o perfil do jogo avisa "este jogo usa Steam Cloud" e a troca continua; se o teste mostrar
  conflito frequente, esses jogos passam a ser excluídos da troca.
- **P3 · Sem senha.** Contas sem PIN (uso em casa). Um PIN opcional pode entrar depois.
- **P4 · Configurações da casa.** Tema, layout, controle, pastas, emuladores, notificações e o resto das Configurações
  são do PC, iguais para as duas contas. Só o que está na lista de D1–D2 e no topo deste plano é por conta.
  Exceção de 24/12/2026: a cor do seletor é de cada perfil (`docs/COR-DO-SELETOR-PLAN.md`, D4).
- **P5 · Notificações.** Avisos de jogo (sessão encerrada, conquista, captura) vão para a conta ativa; avisos do sistema
  (atualização, download, Hub) aparecem para as duas.

## Como funciona hoje (onde está cada dado pessoal)

| Dado | Onde fica hoje | Como passa a ser por conta |
| --- | --- | --- |
| Perfil (nome, avatar) | `config.json` → `ui.profileAvatar` e nome (renderer `console-profile.js`) | vai para a conta em `profiles.json` |
| Favoritos | `config.json` → `ui.favorites` (upstream) | ganchos `[FORK]` leem/gravam a lista da conta ativa |
| Jogos escondidos | não existe | novo, por conta |
| Sessões e horas | `activity-sessions.json` (`main/fork/activity.js`) | cada sessão ganha `profileId` (sem campo = conta 1) |
| Capturas | pastas da Steam/Game Bar/gravador (`main/fork/captures.js`, `captures-config.json`) | atribuídas pela **linha do tempo de contas** (quem estava ativo na hora do arquivo) |
| Saves | pasta do jogo + Cofre (`main/fork/savevault.js`, `save-vault/`) | cópia por conta em `save-vault/contas/<id>/`, troca conforme D2/P1 |
| Conquistas | `achievements.json` | não muda (D5) |
| Hub (nuvem) | `hub-sync.js` | não muda na 1ª versão; ver Fora do escopo |

A linha do tempo de contas é o registro "conta X ativa de tal hora a tal hora". Ela resolve as capturas de qualquer
origem (Steam, Game Bar, gravador do Orbitals) sem precisar mexer em quem gera o arquivo: um print das 21:10 é de quem
estava ativo às 21:10.

## Fatias

1. **Contas e troca.** `main/fork/profiles.js` (novo): `profiles.json` com a lista (id, nome, avatar, criada em) e a
   conta ativa; linha do tempo de trocas; evento `profile:changed` para as telas. Migração (D4): na primeira vez cria a
   conta 1 com o nome e o avatar atuais. Tela **Quem vai jogar?** no boot do tema Console e no modo Desktop (D3), com
   "Adicionar conta"; **Trocar conta** no Guia. Perfil do usuário mostra a conta ativa. Testes do módulo com pasta
   temporária.
2. **Favoritos, escondidos e perfil por conta.** Favoritos da conta ativa (gancho `[FORK]` onde o upstream lê
   `ui.favorites`), **Esconder desta conta** no perfil do jogo e filtro em Início, Biblioteca, Busca e coleções (D1),
   nome e avatar por conta. Trocar de conta redesenha a tela atual sem reiniciar.
3. **Sessões, horas e capturas por conta.** `activity.js` grava `profileId`; Atividade, horas do jogo, Início
   (jogados recentemente) e resumo de sessão filtram pela conta ativa. Capturas filtradas pela linha do tempo; a galeria
   do jogo e a do perfil mostram só as da conta.
4. **Saves por conta (D2, P1, P2).** Antes de abrir um jogo com local de save conhecido: se os saves na pasta são da
   outra conta, backup da pasta atual para a conta dona, restaura os da conta ativa (ou deixa a pasta vazia se a conta
   nunca jogou, depois do backup), registra o dono atual. Falha em qualquer passo: aborta, avisa e o jogo **não** abre
   com o save errado. Cofre de saves mostra só os backups da conta. Testes de falha (disco cheio, arquivo em uso,
   backup corrompido).
5. **Acabamento.** Modo Desktop completo, notificações por conta (P5), mapa de interações com os casos novos, revisão
   dos dois agentes revisores.

O dono testa a cada duas fatias (1+2, depois 3+4).

## Ambiente de teste

Nunca o `data\` real. Copiar `config.json`, `activity-sessions.json`, `captures-config.json`, `save-vault.json` e
`library-cache.json` para uma pasta isolada e subir com `ORBITALS_DATA_DIR`. Saves: um jogo de teste com pasta de
save em diretório temporário (o teste cria a pasta "do jogo", nunca usa a de um jogo real do dono). A fatia 4 só vai
para os saves reais depois de o dono aprovar no ambiente isolado.

## Riscos

- **Perder progresso (fatia 4)**: é o risco maior. Mitigação: backup verificado antes, nunca troca com jogo aberto,
  registro do dono de cada pasta de save, botão "desfazer última troca" no Cofre.
- **Performance**: o filtro por conta não pode varrer as sessões a cada tela; índice por conta montado uma vez e
  atualizado por evento (`electron-performance`). Troca de conta sem jogo aberto não toca o disco além de
  `profiles.json`.
- **Upstream**: favoritos e config são do upstream; só ganchos `[FORK]` de poucas linhas.

## Fora do escopo (por enquanto)

- Hub/nuvem por conta (cada conta sincronizando os próprios saves).
- Contas Steam diferentes por pessoa (D5).
- PIN e controle parental.

## Estado

30/11/2026: decisões fechadas, plano escrito.

**Fatia 1 pronta, sem commit** (branch `feat/multi-conta`, worktree `.claude/worktrees/multi-conta`):

- **Contas** (`main/fork/profiles.js`):
  - `<userData>/profiles.json` com a lista, a conta ativa e a linha do tempo de trocas;
  - `whoAt(ts)` responde de quem era um momento, para a fatia 3;
  - na primeira vez a conta 1 nasce com o nome e o avatar atuais (D4);
  - um arquivo ilegível vai para o lado (`profiles.json.ilegivel-<ts>`) e nunca é sobrescrito.
- **IPC:** `fork:profiles:list`, `add`, `update` e `switch`. A troca é recusada com jogo aberto.
- **Quem vai jogar?** (`renderer/fork/accounts/accounts-ui.js`):
  - carrega com o tema Console;
  - abre no início quando há duas contas ou mais;
  - "Adicionar conta" cria "Jogador N" e abre o perfil, onde o nome e o avatar já se editam.
- **Trocar conta no Guia** (`renderer/home.js`), só fora de jogo.
- **Personalizar perfil** grava o nome e o avatar na conta ativa. A troca de conta espelha o nome e o avatar em
  `ui.profileName` / `ui.profileAvatar`, que o resto do Console já lê.

Decisões provisórias desta fatia (o dono confirma no teste):

- **P6:** com uma conta só, o início não pergunta nada.
- **P7:** a conta nova é nomeada no Personalizar perfil, sem campo de texto na tela de contas.
- **P8:** só o tema Console (o que abre no início; o tema Padrão do upstream não é usado, dono, 30/11/2026).

Verificado:

- **Testes:** `tests/fork/profiles.test.js` (5) e os de fiação e tema atualizados.
- **No app isolado (tema Console):** a tela abre no início com duas contas e as setas movem o foco. Escolher troca o
  avatar da barra e o config. O Guia reabre com o foco na conta atual, e "Adicionar conta" cria a conta e vai para o
  perfil.
- **Régua:** `console.js` cresceu 0,5 KB (sob demanda, só no tema Console; o arquivo já estava acima da base na main).

Fatia 1 commitada (`9ccba59`) e publicada na 1.14.0.

**Teste do dono na 1.14 (30/11/2026)** e o que mudou (branch `feat/multi-conta-3`, sem commit):

- **"Quem vai jogar?" não apareceu.** O Orbitals já estava aberto: abrir de novo só trazia a janela. Agora pergunta
  também quando o app é aberto de novo (`second-instance`) e quando o PC volta da suspensão (`powerMonitor` `resume`),
  nunca com jogo aberto. Decisão do dono.
- **Horas iguais nas duas contas: fatia 3, adiantada a pedido do dono** (antes da 2):
  - `activity.js` grava `profileId` em cada sessão nova;
  - sessão sem carimbo é de quem estava ativo na hora (`whoAt`; antes das contas, da conta 1);
  - horas, sessões, Atividade, perfil do jogo e "Jogados recentemente" leem só as da conta ativa (`visible()`);
  - o importador do RecompLauncher olha todas as contas (`byGame(..., { all: true })`) para não importar duas vezes;
  - a data de "jogado por último" da própria Steam é da casa e só conta para a conta 1;
  - a galeria de capturas mostra só as tiradas enquanto a conta estava ativa (`isMine` pela hora do arquivo);
  - trocar de conta relê as horas na tela (`fork:activityChanged`).
- **Capas estranhas no início da Home:** em investigação.

Teste: `tests/fork/profiles-activity.test.js`.

Fora desta fatia: o envio de sessões para o site (`hub-sync`) ainda não sabe de contas; vai tudo para o site do dono.

- **Fileira vazia** (conta nova): o card "Seu histórico aparece aqui" fica ao lado do card da Biblioteca (dono).
- **Logo "Windows"** no lugar da loja: os jogos da Steam vêm sem `source` do upstream. O `platLogo` do Console usa a
  loja (Steam por padrão na prateleira PC; Xbox vira `xboxpc`).

**Fatia 2 pronta, sem commit** (mesma branch):

- Cada conta guarda em `profiles.json` as próprias listas de favoritos e de jogos escondidos.
- Na troca, a conta que sai guarda o que está em `ui.favorites` / `ui.hidden`, e as listas da que entra vão para o
  config. Todas as telas que já liam essas listas (Biblioteca › Favoritos, esconder do upstream) ficam por conta sem
  mudar.
- A biblioteca é refeita com os escondidos da conta (`reapplyLibrary`, sem varrer o disco de novo).
- **Esconder desta conta** no perfil do jogo, só com duas contas ou mais. Apertar de novo mostra de novo.
- Nome e avatar por conta já vinham da fatia 1.
- Verificado no app isolado: a conta 1 favorita e esconde; a conta 2 vê o jogo escondido e não tem favoritos; ao
  voltar, a conta 1 tem tudo de volta, inclusive no `config.json`.

Ainda não feito: a lista "Jogos escondidos" para reexibir fica em Configurações do upstream (em inglês).

**Próximo passo:** o dono testa as fatias 2 e 3; depois a fatia 4 (saves por conta, a de maior risco).
