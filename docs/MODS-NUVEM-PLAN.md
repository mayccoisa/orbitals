# Mods na nuvem · decisões e fatias

Iniciativa: levar os mods de um jogo de um aparelho para outro pela conta do Orbitals. Caso do dono: os mods do
Hollow Knight: Silksong que estão no PC principal dele chegam ao ROG Ally. Branches `feat/mods-nuvem` neste
repositório (base `nightling`, v1.38.0-nightling.19) e no `orbitals-hub` (base `main`).

Levantamento de 21/12/2026: não havia plano, branch nem código anterior de mods na nuvem. O que existia era só o
gerenciador local (`docs/MODS-PLAN.md`, `main/fork/mods.js`). O cofre de saves (`/dav`) não serve: cada chave só
enxerga a pasta do próprio aparelho. O PC de desenvolvimento não tem o Silksong; a prova usa dois aparelhos simulados.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Envio por botão, por jogo:** "Enviar para a nuvem" na aba Mods. Nada sobe sozinho. | Dono, 21/12 |
| D2 | **Recebimento:** a aba mostra o que há na nuvem; um botão baixa tudo e já deixa ativo, na mesma ordem e com o mesmo ligado ou desligado do aparelho de origem, com o backup obrigatório de sempre. | Dono, 21/12 |
| D3 | Os mods do dono vieram de **um gerenciador**. O Orbitals importa perfis de r2modman, Thunderstore Mod Manager, Gale e a pasta de mods do Vortex, sem alterar nada na origem (só copia). | Dono, 21/12 |
| D4 | **Só a conta do dono** nesta versão, com trava no servidor. Limites: 100 MB por pedaço, 2 GB por jogo, 8 GB no total. | Dono, 21/12 |
| D5 | **Pergunta ao abrir a página do jogo:** se outro aparelho enviou mods que este ainda não recebeu, uma janela pergunta se quer baixar. Nada baixa sozinho. "Agora não" vale até um envio novo; a aba Mods continua oferecendo. | Dono, 22/12 |
| D6 | O dono instala à mão e pelo Vortex: além dos gerenciadores, o Orbitals importa **os mods que já estão na pasta do jogo** (perfil "Mods na pasta do jogo", sempre o último). Os arquivos do jogo não são tocados: o Orbitals só passa a conhecê-los (`method: 'adopted'`). | Pedido do dono de testar com Silksong e Dressmaker, 22/12 |
| P1 | O jogo é reconhecido entre aparelhos pelo nome (`titleKey`), porque o id muda entre lojas. | Provisória |
| P2 | Baixar nunca apaga mod que só existe no aparelho: ele fica depois dos da nuvem na ordem. | Confirmada pelo dono em 21/12/2026 |
| P3 | Enviar troca a lista da nuvem daquele jogo pela deste aparelho. Se outro aparelho enviou depois da última vez que este sincronizou, o app avisa e pede confirmação. | Provisória |
| P4 | Uma área só no alto da aba Mods, com no máximo uma ação principal. Baixar é a principal quando a novidade veio de outro aparelho; senão, Enviar. | Provisória |
| P5 | Sem saber se é igual, a tela diz só o que cada lado tem e oferece Enviar e Baixar. Não afirma diferença. | Provisória |
| P6 | Enquanto há operação, os botões da lista param. Ela continua fora da aba; se terminar com a pessoa em outra tela, sai um aviso do sistema de avisos do app. | Provisória |
| P7 | A pasta do gerenciador escolhida à mão vale só para aquele jogo, fica em `mods-import.json` e é aceita mesmo que o nome da pasta não bata com o do jogo. | Provisória |
| P8 | A contagem da nuvem inclui o BepInEx e as configurações, porque cada um é um item da lista. A janela de importar conta só os mods. | Provisória |

Ordem: em `computeDeploymentPlan` a maior ordem vence, ou seja, o mod **de baixo** da lista. O Desktop dizia o contrário.
Em 21/12/2026 o dono decidiu corrigir o texto e os rótulos ("Mover para cima", "Mover para baixo"), sem mudar o motor.

## Contrato do servidor (`/api/device/mods`)

Autenticação: cabeçalho `x-device-key` (`resolverChave`), uid sempre da chave. Conta que não é a do dono: 403.
Balde `SAVES`, prefixo próprio `mods/{uid}/{jogo}/`. `jogo`: `^[a-z0-9]{1,96}$`. Erros em JSON `{ erro }`.

| Rota | O que faz |
| --- | --- |
| `GET /api/device/mods` | `{ jogos: [{ jogo, titulo, revisao, enviadoEm, aparelhoId, aparelhoNome, mods, bytes }], usados, limiteTotal, limiteJogo }` |
| `GET /api/device/mods/{jogo}` | Manifesto inteiro; 404 se não há |
| `PUT /api/device/mods/{jogo}/pecas/{sha256}` | Grava um pedaço, até 100 MB. O servidor confere o SHA-256 do corpo (400 se não bate) e a cota (413). Já existe: 200 sem regravar; novo: 201 |
| `HEAD` e `GET .../pecas/{sha256}` | Existência e conteúdo |
| `PUT /api/device/mods/{jogo}` | Grava o manifesto por último. `revisaoBase` diferente da atual: 409 com `{ erro, revisao, aparelhoNome, enviadoEm }`. Peça ausente: 422. Depois apaga peça órfã com mais de 24 h |
| `DELETE /api/device/mods/{jogo}` | Tira os mods do jogo da nuvem |

Manifesto enviado: `{ versao: 1, titulo, revisaoBase, mods: [{ id, nome, ativo, ordem, bytes, arquivos: [{ caminho,
tamanho, sha256 }], pecas: [{ sha256, tamanho }] }] }`. O servidor acrescenta `jogo`, `revisao`, `enviadoEm`,
`aparelhoId`, `aparelhoNome`. `revisaoBase` vazio quando nunca houve envio. Teto do manifesto: 8 MB. `id` é o SHA-256
da lista ordenada de `caminho:sha256`, então o mesmo conteúdo tem o mesmo id em qualquer aparelho.

Pacote do mod: os arquivos concatenados na ordem de `arquivos`, comprimidos em gzip e cortados em pedaços de 32 MB.
Quem baixa confere o SHA-256 de cada pedaço e de cada arquivo antes de mexer no jogo.

## Fatias

| Fatia | Escopo | Status |
| --- | --- | --- |
| 1 | Servidor: rotas acima e testes (`orbitals-hub`) | No ar desde 21/12/2026 |
| 2 | Motor no app: `main/fork/mods-cloud.js`, IPC, preload, testes | Pronto, sai na 1.38.0-nightling.20 |
| 3 | Importar de gerenciadores: `main/fork/mods-import.js`, testes | Pronto, sai na 1.38.0-nightling.20 |
| 4 | Telas Console e Desktop, idioma, regressão e prints | Pronto, sai na 1.38.0-nightling.20; `scripts/regressao/mods-nuvem.mjs` passa nos dois modos |
| 5 | Prova com dois aparelhos simulados contra o servidor local | Conferida em 21/12/2026 por quem não implementou; falta o uso real (gerenciador, Silksong e ROG Ally de verdade) |
| 6 | Mods já instalados (D6): perfil "Mods na pasta do jogo"; registro do Vortex também lido da pasta do jogo | Pronto em 22/12/2026 |
| 7 | Pergunta na página do jogo (D5), nos dois modos: `offerView` e `offer`; nome do jogo lido da biblioteca guardada (`mods-titulo.js`), porque logo depois de abrir o app a consulta esperava a varredura por mais de 12 s | Pronto em 22/12/2026; coberta por `mods-nuvem.mjs` |

Fora do que a importação leva: arquivos do próprio jogo que um mod trocou (uma tradução que substitui arquivos em
`<Jogo>_Data`, por exemplo), caches, logs e os registros do Vortex.

Regras da adoção (revisão de 22/12/2026): a pasta do jogo se importa sozinha, sem outro perfil junto; o que mudou no jogo
volta para a cópia do Orbitals antes de o arquivo sair; remover um adotado manda a cópia para a Lixeira; link só vale se
apontar para o jogo ou para a pasta do Vortex. Limites conhecidos: importar pelo perfil do Vortex guarda o próprio mod como
original, então desligar não o tira do jogo (prefira "Mods na pasta do jogo"); e um mod local de mesmo nome que nunca foi
sincronizado continua vencendo o da nuvem (P2). O mesmo vale para um mod que já estava no Orbitals, desligado, e também
está na pasta do jogo: importar ativa pelo caminho comum, com backup.

O Worker sempre sai antes do app.

## Ambiente de teste

Pastas temporárias e `ORBITALS_DATA_DIR`; a nuvem de teste é um servidor local em `127.0.0.1` que roda a rota real do
Worker sobre um balde em memória. Nunca a conta real. Os `node_modules` dos worktrees são junctions: remover a junction
antes de `git worktree remove`.
