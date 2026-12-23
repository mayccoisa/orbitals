# Steam por QR e jogos da família · decisões e fatias

Iniciativa: a pessoa entra na Steam escaneando um QR com o celular, sem colar chave, e a Biblioteca passa a mostrar os
jogos dela e os da família.

Decisões com o dono em 22/12/2026, em duas rodadas.

## O que já está provado

Prova de 22/12/2026 com a conta do dono, direto na API da Steam, tipo de acesso `WebBrowser`:

- Um escaneamento libera a lista da conta e a da família.
- O acesso guardado vale ~212 dias. Cada renovação dá um acesso de 1 dia, sem escanear de novo.
- Revogar funciona: a renovação seguinte é recusada.
- As rotas de amigos e conquistas que usamos hoje exigem a chave e não aceitam esse login.

## Como é hoje

- A conta da Steam é **uma só por PC**: Steam ID e chave em `steam-downloads.json`, lista em `steam-owned-cache.json`
  (`main/fork/steam-downloads.js`). O Steam ID da conta do Orbitals passa na frente do detectado (`main/fork/index.js`).
- "Mostrar não instalados" e o selo Novo já são **por perfil** (`main/fork/profiles.js`).
- A Biblioteca recebe os não instalados por `mergeNotInstalled` (`renderer/fork/util/lojas-rules.js`), nos dois modos.
- A varredura conta os jogos novos da conta em `diffAccount` (`main/fork/library-checks.js`).
- No onboarding, o passo "Contas e Nuvem" pede Steam ID e chave.
- O desenho do QR já existe no processo principal (`main/companion.js`, `qrSvg`).

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Login direto na API da Steam**, sem o Aurelia nem outro programa, com o acesso `WebBrowser`, o mais fraco que funcionou. | Prova, dono |
| D2 | **Uma conta da Steam por perfil do Orbitals.** Perfil sem login vê só os instalados. Substitui a D5 do `MULTI-CONTA-PLAN.md` para a lista de jogos e a família; confirma a D11 do `IMPORTAR-LOJAS-PLAN.md`. As conquistas continuam da casa. | Dono |
| D3 | **QR na frente, chave em Avançado.** O QR é o caminho principal no onboarding e nas Configurações. A chave continua opcional, para amigos e conquistas. | Dono |
| D4 | **Interruptor próprio, "Mostrar jogos da família", desligado de início** e salvo no perfil. Separado de "Mostrar não instalados". | Dono |
| D5 | **A família aparece dentro da Steam e em Toda a Biblioteca**, com o selo "Família". Cada uma tem o seu interruptor. | Dono |
| D6 | **Jogo novo na família ganha selo "Novo" e entra no aviso da varredura.** | Dono |
| D7 | **O que já está salvo hoje fica com o primeiro perfil.** Os outros veem só os instalados até escanearem o QR deles. | Dono |
| D8 | **Um aviso, uma vez só**, para quem já usa o Orbitals, levando ao QR. Dispensou, não volta. | Dono |
| D9 | **Passa na frente das fatias 2 a 5 do `IMPORTAR-LOJAS-PLAN.md`.** A janela de conexão, o aviso de sessão vencida e o Desconectar servem de base para as outras lojas. | Dono |
| D10 | O QR é uma **exceção à D4 do `IMPORTAR-LOJAS-PLAN.md`** (janela oficial da loja): a senha também não passa pelo Orbitals. | Consequência de D1 |

### Decisões P1 a P6

Propostas de quem escreveu o plano, aceitas pelo dono em 22/12/2026.

| # | Decisão | Motivo |
| --- | --- | --- |
| P1 | **O aviso de jogo novo da família só sai com algum dos dois interruptores da família ligado.** | Avisar de um jogo que está escondido levaria a uma tela onde ele não aparece |
| P2 | **A primeira lista da família não gera selo nem aviso.** Vários jogos de uma vez viram um aviso só, com a quantidade. | Sem isso, o primeiro login marcaria a família inteira como nova |
| P3 | **Jogo que a conta também tem conta como da conta**, sem o selo "Família". | A Steam devolveu 60 repetidos |
| P4 | **O card conta a família à parte**, e só com o interruptor ligado: "64 de 200 instalados · 900 da família". | Somar tudo faria o total perder o sentido |
| P5 | **Conta do perfil diferente da aberta na Steam do PC:** a página do jogo avisa antes de Instalar ou Jogar. O Orbitals não troca a conta da Steam. | Quem libera a licença é a conta aberta na Steam |
| P6 | **Não mostramos de quem é o jogo da família.** | A lista traz só o número da conta; o nome depende de uma rota não provada |

## Segurança do acesso

O acesso guardado abre a conta da pessoa por meses. Vale como senha.

1. Fica só no processo principal. A tela recebe o desenho do QR, o estado, a conta conectada e as contagens; nunca o token.
2. É gravado cifrado com `safeStorage`, por perfil. **Sem cifra disponível, não grava**: vale só até fechar o app, e a tela
   diz isso. Não copiar o plano B da chave, que hoje cai para texto puro (`encryptKey`, em `steam-downloads.js`).
3. O token vai na URL, porque a Steam recusou no cabeçalho. Nenhum log, erro ou diagnóstico pode levar a URL: registrar
   só a rota e o código de resposta.
4. Rede só para `api.steampowered.com`, `login.steampowered.com` e `store.steampowered.com`, em https e sem seguir
   redirecionamento.
5. O token não vai para a nuvem do Orbitals nem para o pacote de diagnóstico.
6. Desconectar revoga na Steam e apaga daqui. Sem rede, apaga daqui e orienta a remover o acesso pelo app da Steam.
7. Fechar a janela do QR cancela a espera. Só existe uma espera por vez.

## Fatias

Cada fatia fecha com teste, verificação nos dois modos e print. A nº 1 pede um escaneamento do dono.

1. **Entrar pela Steam.** Módulo novo `main/fork/steam-login.js` (QR, espera, renovação, revogação) e o arquivo de contas
   por perfil, com a passagem do que existe para o primeiro perfil (D7). Janela do QR nos dois modos, aberta por
   Configurações › Contas. A lista de jogos passa a usar o login do perfil, e a chave só quando não há login. Trocar de
   perfil troca a lista. Nesta fatia também se testa, com o login real, as rotas de amigos e conquistas que pedem login.
2. **Ciclo da conta.** Linha da Steam com a conta conectada, Atualizar e Desconectar; sessão vencida com "Entrar de novo",
   mantendo a última lista (D12 e D13 do `IMPORTAR-LOJAS-PLAN.md`); chave em Avançado (D3); QR no onboarding; aviso único
   (D8).
3. **Família na Biblioteca.** Lista da família com cache por perfil, sem repetidos (P3), selo "Família", os dois
   interruptores (D4, D5), contagem (P4), Instalar e Jogar pela Steam, aviso de conta diferente (P5).
4. **Novidades da família.** Selo Novo e aviso da varredura (D6, P1, P2).
5. **Amigos e conquistas pelo login**, só se o teste da fatia 1 passar. Se não passar, a chave continua e a fatia sai do
   plano.

## Cuidados no código

- **Não juntar a família em `notInstalled`.** O `refresh` do `steam-downloads.js` manda esse estado inteiro para a tela a
  cada mudança de download. Com quase 2 mil jogos a mais, isso pesaria a cada avanço da barra. A família vai por um canal
  próprio, só quando a lista muda.
- **O selo Novo guarda no máximo 5.000 jogos por perfil** (`MAX_IDS`, em `profiles.js`). Família mais uma coleção grande de
  ROMs passa disso, e o jogo cortado voltaria como "Novo". Resolver antes da fatia 4.
- **A família precisa de linha de base própria** em `recordSeen` e em `diffAccount`, separada dos jogos da conta (P2).
- **Jogo da família instalado já está na estante.** O selo entra nele também, sem criar um segundo card.
- **`accountStores` só reconhece a Steam com chave.** Precisa aceitar o login por QR, senão "Mostrar não instalados" some
  das Configurações de quem entrou sem chave.
- **O Steam ID da conta do Orbitals** hoje vale para o PC inteiro. Passa a valer só para o primeiro perfil, e o login por
  QR vence.
- **Grade com mais de 2 mil jogos:** skill `listas-grandes`, régua de 3.000 jogos, capas só do que está na tela.
- **Nada disso no boot.** O módulo carrega no primeiro uso, e a lista atualiza em segundo plano, sem jogo aberto.
- **Falha não apaga lista.** Rede fora, resposta vazia ou erro da Steam mantêm a última lista boa.

## Testes que não podem faltar

- Login: aprovado, recusado, QR trocado no meio, QR vencido, janela fechada, rede caindo durante a espera.
- Sem cifra no Windows: nada gravado em disco.
- Nenhum token em log, erro, retorno para a tela ou arquivo sem cifra.
- Renovação recusada: vira "Entrar de novo", e a lista continua.
- Dois perfis: a lista de um nunca aparece no outro, inclusive trocando de perfil no meio de uma busca.
- Atualização de quem já usa: chave e Steam ID chegam ao primeiro perfil, e uma falha no meio não perde o arquivo antigo.
- Conta sem família, família com repetidos, membro que sai, primeira lista com 2 mil jogos sem nenhum "Novo".

## Fora do escopo

- Baixar ou instalar jogo pelo próprio Orbitals. Quem instala é a Steam.
- Trocar a conta aberta na Steam do PC.
- Mostrar de quem é cada jogo da família (P6).
- Epic, GOG, Xbox e o card único por jogo.

## Riscos

- **A API do QR e a da família não têm documentação oficial para terceiros** e podem mudar sem aviso. Se quebrar, a
  Biblioteca segue com a última lista, e a chave continua como caminho reserva para os jogos da conta.
- **O vencimento de ~212 dias não foi vivido**, só lido no acesso. O teste usa resposta simulada.
- **A capa pelo endereço padrão da Steam pode faltar** em alguns jogos. A lista da família traz o nome do arquivo da capa;
  conferir na fatia 3.

## Branch e ambiente de teste

- Branch `feat/steam-qr`, em worktree própria, partindo da `nightling`: a varredura (`main/fork/library-scan.js`) ainda não
  está na `main`.
- Dados separados do `data\` real (`ORBITALS_DATA_DIR`), com um atalho `dev-steam-qr.bat` no molde do `dev-tema.bat`.
- Roteiro com respostas simuladas da Steam; conta real só no teste do dono.

## Situação

22/12/2026: P1 a P6 aceitas e fatia 1 liberada pelo dono. Fatia 1 escrita na branch `feat/steam-qr`.

- **Pronto na fatia 1:** `main/fork/steam-login.js`, a lista por perfil em `steam-downloads.js`, a janela
  `renderer/fork/accounts/steam-qr.js` nos dois modos e o Desconectar, adiantado da fatia 2 para o teste poder ser desfeito.
- **D7 sem mover arquivo:** `steam-owned-cache.json`, o Steam ID e a chave continuam onde estavam e valem só para o
  primeiro perfil. Os outros usam `steam-owned-cache.<perfil>.json`.
- **Ficou para a fatia 2:** chave em Avançado (D3), QR no onboarding, aviso único (D8) e botão Atualizar.
- **Login real provado em 23/12/2026:** o dono entrou pelo app de teste e a lista da conta dele veio inteira.
- **Amigos pelo login: funciona.** `IFriendsListService/GetFriendsList` devolveu a lista de amigos, e
  `ISteamUserOAuth/GetUserSummaries` devolveu nome e estado de todos. Ninguém jogava na hora, então o "jogando agora" não
  foi visto. `GetPlayerLinkDetails` não serve: quase nenhum veio com estado.
- **Conquistas pelo login: funciona sem a data.** Nos jogos mais jogados, `GetTopAchievementsForGames` devolveu tantas
  desbloqueadas quantas `GetAchievementsProgress` somou, com nome, descrição e ícone, mas sem data de desbloqueio.
- **A rota de hoje (`GetPlayerAchievements`) exige a chave** e recusa o login (HTTP 400 e 403). Quem quiser a data
  continua precisando da chave. Isso decide o desenho da fatia 5.

- **Selo Novo:** a base passou a ser por conta da Steam (`lista.conta`, uma marca sem o Steam ID). Conta que entra não
  marca a coleção inteira como nova.
- **Testar conexão testa a chave**, mesmo quando a lista do perfil vem do QR.

Defeitos antigos do Console vistos no caminho, fora desta fatia:
- Com Configurações aberto, "Entrar na conta" (nuvem) e "Histórico de varreduras" abrem atrás dela e não aparecem.
- Com Downloads aberto na Biblioteca, uma varredura que termina volta a tela para Plataformas (`isDeep` em
  `console-library.js` não conta Downloads nem Apps).

**Próximo passo:** o dono revisa a PR da fatia 1. As fatias 2 a 5 saem em PRs próprias, cada uma liberada por ele.
