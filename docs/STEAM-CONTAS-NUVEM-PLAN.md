# Contas da Steam na nuvem · decisões e fatias

Iniciativa: o SteamID64 e a chave da Web API da Steam acompanham a conta do Orbitals. Um aparelho novo, com a mesma conta,
lista os jogos não instalados sem ninguém digitar nada.

Decisões com o dono em 24/12/2026, em três rodadas.

## A causa da falha

Relato do dono: no ROG Ally, os jogos não instalados não aparecem sem a chave.

O código confirma, em simulação com o módulo real e resposta falsa da Steam (24/12/2026):

| Aparelho | Lista da conta | Não instalados | "Mostrar não instalados" |
| --- | --- | --- | --- |
| Sem nada | `missing_api_key` | 0 | Some das Configurações |
| Só com SteamID | `missing_api_key` | 0 | Some das Configurações |
| Com SteamID e chave | Vem inteira | Todos | Aparece |

- **O SteamID já viaja** pela rota `/api/device/steam` (`lerSteamIdDaConta`, em `main/fork/index.js`), mas só do site para
  o aparelho. O que é digitado no app não sobe.
- **A chave não viaja.** Ela é cifrada pelo Windows do aparelho (`safeStorage`), então copiar o arquivo também não serve.
- **Chegar a chave não basta.** "Mostrar não instalados" é uma preferência local e começa desligada, e nada busca a lista
  quando a chave muda.

**Outro problema, que a chave não resolve:** instalar é um pedido `steam://install` ao programa da Steam. Sem a Steam no
aparelho, o pedido falha e o Orbitals não avisa nada; a Epic e a GOG já avisam (`sem-app`). Com a Steam aberta em outra
conta, quem recusa é ela.

**Não confirmado sem o Ally:** se a Steam está instalada nele, com qual conta, e se a instalação começa.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **A chave viaja cifrada na conta.** Fica no cofre de credenciais do servidor (AES-GCM, o mesmo do RetroAchievements), volta só para aparelho ligado à conta e é cifrada de novo pelo Windows dele. O servidor consegue abrir a chave. | Dono |
| D2 | **Quem já tem chave responde a uma pergunta única antes do primeiro envio.** Depois fica um interruptor em Contas. Desligar também apaga a chave da nuvem. | Dono |
| D3 | **Vale a última salva**, em qualquer aparelho ou no site. A chave só sobe depois de testada na Steam. | Dono |
| D4 | **Os dados da nuvem são do primeiro perfil**, igual à D7 do `STEAM-QR-PLAN.md` (branch `feat/steam-qr`). Até o QR sair, os outros perfis continuam vendo a lista como hoje; a separação entra junto com ele. | Dono |
| D5 | **"Mostrar não instalados" da Steam liga sozinha** quando a chave chega pela nuvem, só no primeiro perfil e só se ninguém mexeu nela naquele aparelho. | Dono |
| D6 | **Sair da conta tira do aparelho o que veio da nuvem.** O que foi digitado nele fica. | Dono |
| D7 | **Parte da `main`, em módulo próprio**, para poder sair antes do login por QR. | Dono |
| D8 | **Sem a Steam no aparelho, Instalar avisa e oferece baixar**, abrindo a página oficial. | Dono |
| D9 | **Desligar o envio não apaga a chave dos outros aparelhos.** A tela diz isso. | Dono |

### Propostas a confirmar

| # | Proposta | Motivo |
| --- | --- | --- |
| P1 | **O SteamID salvo no app também passa a valer no site.** | Sem isso a D3 só funciona num sentido |
| P3 | **O SteamID que ninguém digitou, só detectado na Steam do aparelho, sobe apenas com o "sim" da D2.** | Sem ele a chave não serve para o outro aparelho, mas a pessoa não o digitou |
| P4 | **Desligar vale para a conta.** Os outros aparelhos ficam com a chave deles (D9), mas nenhum a manda de volta sozinho. Um "desligar" feito sem internet não apaga uma chave que outro aparelho salvou depois. | A pessoa pediu para apagar; não pode reaparecer |
| P5 | **Remover a chave num aparelho vale só para ele**, até digitar outra, ligar o interruptor ou entrar de novo na conta. | Remover aqui não é o mesmo que desligar |
| P6 | **Chave recusada pela Steam fica só no aparelho em que foi digitada**, com aviso, e a da conta não passa por cima. | Quem digitou precisa ver o erro |
| P2 | **Salvou sem internet:** o envio fica pendente. Se o SteamID da conta mudou nesse meio-tempo, fica o da conta. Na chave, vale a mais nova pela data. | O SteamID do site não tem data; não dá para comparar horários |

### Escolhas da fatia 2, a confirmar

| # | Escolha | Motivo |
| --- | --- | --- |
| T1 | **A pergunta abre logo depois de salvar a chave**, se a Steam aceitar. Fechar sem escolher não é resposta: nada sobe. | É quando a pessoa está pensando nisso |
| T2 | **Quem já tinha chave recebe um aviso na central, uma vez por conta**, em vez de uma janela na abertura do app. | Janela que abre sozinha atrapalha quem vai jogar |
| T3 | **O interruptor fica em Conquistas, Steam, junto da chave**, e em Downloads, Configurações. A D2 dizia "em Contas". | É onde a chave é digitada |
| T4 | **"Sim" com chave errada vale para a próxima:** a certa sobe sem perguntar de novo. | A pessoa já respondeu |
| T5 | **O que falta aparece na página da Steam, na Biblioteca.** Aparelho sem nenhum jogo da Steam não tem essa página; ali o aviso fica em Configurações e em Downloads. | A plataforma só existe quando há jogo |
| T6 | **Steam ausente só é detectada no Windows**, pelo registro do `steam://`. | No Linux o sistema não responde isso com segurança |

## Segurança

1. A chave só existe aberta no processo principal. A tela recebe "salva" ou "não salva" e a origem.
2. **Sem cifra no Windows, a chave que veio da nuvem não vai para o disco:** vale até fechar o app. O plano B atual, em
   texto puro (`encryptKey`), não vale para ela.
3. Nenhum log, erro, diagnóstico ou resposta leva a chave nem o endereço da Steam com ela. A mensagem do `fetch` pode citar
   o endereço, então registrar só a rota e o código.
4. Respostas com `Cache-Control: no-store` e sem CORS. Pedido com `Origin` (página de navegador) recebe 403.
5. **Quem tem a chave do aparelho passa a alcançar a chave da Steam.** Hoje a chave do aparelho fica em texto puro em
   `hub-config.json`. Revogar o aparelho no site corta o acesso. Cifrar esse arquivo é proposta para depois.
6. O acesso do login por QR continua fora da nuvem.
7. Nos testes, só chave inventada. O repositório é público.
8. **Risco aceito até o dono decidir:** quem conseguisse rodar código na tela do app poderia trocar o vínculo da conta
   (`fork:hub:saveConfig`) e ligar o interruptor, mandando a chave digitada para outra conta. Não há caminho conhecido para
   isso (a CSP barra script de fora). Proposta: uma confirmação nativa do Windows quando o vínculo muda sem login.

## Contrato do servidor

Repositório `orbitals-hub`, branch própria. Quem chama se identifica por `x-device-key`; o usuário sai dela, nunca do corpo.

| Rota | Resposta |
| --- | --- |
| `POST /api/device/steam` | Como hoje. Versões antigas do app continuam funcionando |
| `GET /api/device/steam/conta` | `{ steamId, chave, chaveEm }`; `chave` vazia quando não há |
| `PUT /api/device/steam/conta` | Recebe `steamId`, `chave` ou os dois. Devolve `chaveEm`, a versão da chave gravada. Testa a chave na Steam antes de gravar: 422 se recusada, 503 se a Steam não respondeu. Com `base` diferente do SteamID atual, 409 com o valor da conta (P2) |
| `DELETE /api/device/steam/conta/chave` | Apaga só a chave |

A chave fica em `users/{uid}/secrets`, negado a todos pelas regras do Firestore. Servidor sem a rota (404) ou servidor próprio da pessoa: a
chave não sai do aparelho e o SteamID segue pela rota de antes.

## Fatias

1. **Receber e enviar.** Rotas no servidor. Módulo `main/fork/steam-conta-nuvem.js`: busca no login por código, no login por
   e-mail e na abertura; guarda a origem de cada valor; sair da conta limpa (D6); conflito (D3, P1, P2). Quando a chave
   chega, busca a lista e liga "Mostrar não instalados" (D5). Enquanto a pergunta da D2 não tem tela, nenhuma chave sobe.
2. **Telas.** Pergunta única e interruptor (D2, D9) nos modos Console e Desktop, com a origem do valor ("Veio da sua conta").
   Sem os dados, a Biblioteca e Downloads dizem o que falta e levam ao lugar certo. Aviso de Steam ausente (D8).

O dono testa ao fim das duas. O servidor precisa estar publicado antes do teste no Ally, e publicar só com pedido dele.

## Cuidados no código

- `main/fork/index.js` e `main/fork/steam-downloads.js` também mudam na `feat/steam-qr`. Aqui, só ganchos curtos.
- `profiles.js` precisa distinguir "nunca mexeu" de "desligou" em `showNotInstalled`; hoje os dois podem virar vazio.
- Nada no boot: a busca continua 12 s depois da abertura e nunca com jogo aberto.

## Como o módulo evita que um aparelho desfaça o outro

- Uma conversa com o servidor por vez, em fila. O que a pessoa salva não espera a fila.
- Quem está na fila confere, logo antes de gravar, se o aparelho ou o vínculo mudou no meio. Se mudou, recomeça.
- O estado (`steam-conta.json`) é gravado antes da chave: se o app cair no meio, já se sabe que ela é da conta.
- Todo pedido confere o vínculo no instante em que sai e no que volta: chave de uma conta não vai para outra.
- Os testes repetem salvar, desligar e trocar de conta em cada milissegundo de uma busca.

## Testes que não podem faltar

- Aparelho novo recebe SteamID e chave e lista os jogos, sem digitar nada.
- Sem resposta sobre o envio, ou com o interruptor desligado, nenhum pedido leva a chave.
- Chave recusada pela Steam não sobe e não troca a dos outros aparelhos.
- Dois aparelhos com valores diferentes: vale o último. Salvou sem internet: P2.
- Sair da conta tira o que veio da nuvem e mantém o digitado.
- Quem desligou "Mostrar não instalados" continua com ela desligada.
- Sem cifra: nada em disco. Nenhuma chave em log, erro ou resposta para a tela.
- Servidor antigo (404), chave do aparelho revogada (401) e rede fora: a última lista boa fica.
- Interruptor e pergunta por controle e por mouse, com prova no DOM e print (regra 10 do `AGENTS.md`).

## Fora do escopo

- Trocar a conta aberta na Steam do aparelho.
- Levar o acesso do QR, da Epic ou da GOG para a nuvem.
- Uma Steam por perfil na nuvem.

## Branch e ambiente de teste

- App: `feat/steam-contas-nuvem`, em worktree própria, a partir de `origin/main` (`a340abb`).
- Servidor: `feat/steam-conta-do-aparelho` no `orbitals-hub`, também em worktree própria.
- `dev-steam-contas.bat` abre o "aparelho 1" e, quando ele fecha, o "aparelho 2" vazio, com um servidor de mentira na memória
  (`ORBITALS_TEST_HUB`). Dados em `dev-steam-contas-data\`, apagados no início e no fim.

## Situação

24/12/2026: decisões D1 a D9 tomadas. Fatia 1 liberada pelo dono, no app e no servidor, sem commit, push nem publicação.

24/12/2026: fatia 1 escrita. A revisão de código e a de segurança acharam falhas de sequência entre aparelhos (chave sem
SteamID, chave antiga por cima da nova, salvar desfeito por uma busca); o miolo do módulo foi refeito e cada sequência
virou teste. Nada foi testado no Ally nem com o servidor publicado.

Hoje o app não tem botão de sair da conta do Orbitals: a limpeza da D6 acontece ao trocar a chave do aparelho.

24/12/2026: fatia 2 escrita, nos dois modos. O roteiro no app achou o que os testes de unidade não viam: no Console a lista
que chegava com a Biblioteca aberta não aparecia, e no Desktop a dica estava num cabeçalho que não existe mais. As revisões
acharam a pergunta aberta atrás do onboarding, a chave salva em Configurações que não atualizava a tela e a chave certa que
não subia depois de uma recusada. Tudo corrigido e com teste. Nada foi testado no Ally, com a Steam nem com o servidor de
verdade.

**Próximo passo:** o dono testa com `dev-steam-contas.bat` e confirma P1 a P6, T1 a T6 e o item 8 da Segurança. A PR do app vai
para a `nightling`. Antes de gerar uma versão com ela, publicar o servidor (`feat/steam-conta-do-aparelho`, no
`orbitals-hub`) e testar no Ally. Depois, a iniciativa da cor do seletor.
