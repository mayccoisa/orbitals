# Mega atualização · idioma, telemetria e feedback · decisões e fatias

Iniciativa: três frentes que saem juntas numa versão grande do Orbitals.

1. **Idioma:** seletor português e inglês, pronto para outros idiomas no futuro.
2. **Telemetria:** dados de uso enviados uma vez por dia ao nosso servidor, ligada por padrão, com opção de desligar.
3. **Feedback:** pedir melhoria ou reportar bug pelo app e pela LP, enviado e acompanhado pelas Solicitações do Product Hub. Só para quem tem conta.

Decisões com o dono em 06/12/2026, depois da 1.27.0 (grelha de 3 rodadas). O mapa do hub e o Livro de Decisões não estão acessíveis para este produto (403), então a árvore nasceu do código.

## Como é hoje

- **Idioma:** o app não tem i18n. Os textos estão em português direto no código: 81 arquivos de `renderer/` têm texto com acento. O site (`produtos/playnite-hub`) já tem `src/lib/i18n/pt.ts` e `en.ts`, com seletor.
- **Telemetria:** não existe. O que sai do PC é a sincronização da conta Orbitals Cloud (`main/fork/hub-sync.js`: biblioteca, horas, sessões e hardware para o Worker `playnite-hub.mayconvsrocha.workers.dev`, que grava no Firestore). Localmente há `activity-sessions.json` e `profiles.json`.
- **Privacidade:** não há política de privacidade nem termo no app ou no site.
- **Conta:** perfis locais sem senha (`profiles.js`) e a conta Orbitals Cloud, com e-mail e senha no Firebase Auth ou código de aparelho confirmado no site. A conta é criada no site; o app só faz login.
- **LP:** é a rota `/` do site (`playnite-hub/src/routes/LandingPage.tsx`). Não existe LP dentro do app.
- **Solicitações do hub** (`hub/docs/plans/chamados-internos-spec.md`):
  - A entrada é um formulário público por token (`submitTicket`, onCall sem login), e o solicitante é anônimo.
  - Os tipos são `bug` e `solicitacao`; o status vai de novo a resolvido.
  - Feito: F1 (formulários) e F2 (envio público).
  - Falta: F3 (fila interna) e F4 (página de acompanhamento).
  - Não há entrada autenticada para outro produto enviar em nome de uma conta.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| M1 | **Feedback no app e na LP do site**, para quem está logado na conta Orbitals. No app, em Ajuda, nos dois modos. | Dono |
| M2 | **Telemetria anônima de uso do app:** id aleatório da instalação, versão, Windows, modo Desktop ou Console, telas e recursos usados, número de jogos por loja e horas totais. Sem nome de jogo, sem e-mail, sem caminho de pasta. Separada da sincronização da conta Cloud. | Dono |
| M3 | **Aviso no onboarding e nas Configurações:** uma linha no onboarding com o interruptor já ligado e o link da política, depois em Configurações nos dois modos. Política de privacidade nova no site. Quem já usa vê o aviso uma vez ao atualizar. | Dono |
| M4 | **Idioma inicial segue o Windows:** Windows em português abre em português; qualquer outro, em inglês. Troca no onboarding e em Configurações, nos dois modos. | Dono |
| M5 | **Minhas solicitações no app e no site:** lista com protocolo e status, pela conta Orbitals. O servidor do Orbitals envia ao hub com a conta identificada e lê o status de volta. | Dono |
| M6 | **O envio leva texto, print e diagnóstico:** tipo (bug ou melhoria), título e descrição; print opcional (no app, um botão tira da tela atual); diagnóstico automático com versão, modo, Windows e tela de origem, mostrado antes de enviar. | Dono |
| M7 | **Telemetria vai para o Worker do Orbitals** (o mesmo da sincronização, Cloudflare e Firestore) num endpoint diário. O dono lê os números no Uso do produto do hub. Nada passa pelo Google. | Dono |
| M8 | **Inglês no app inteiro e nas Novidades daqui para frente:** todas as telas dos dois modos, onboarding e mensagens; changelog e Como funciona nos dois idiomas a partir desta versão. Versões antigas ficam em português. Notícias seguem a língua da fonte. | Dono |
| M9 | **Uma versão só, idioma primeiro.** Fatias testadas e commitadas, publicadas juntas. Idioma vem antes para todo texto novo já nascer nos dois idiomas. | Dono |
| M10 | **A parte do hub entra nesta iniciativa, numa sessão própria** no repositório do hub, com deploy pela rotina de lá e aval do dono. O Orbitals consome quando ela estiver no ar. | Dono |
| M11 | **Sem conta, o botão aparece e leva a entrar:** explica que precisa de conta e oferece Entrar ou Criar conta; depois do login volta ao formulário. | Dono |
| M12 | **Desligar a telemetria só para de enviar.** O que já foi enviado é anônimo e fica; se religar, a instalação ganha um id novo. | Dono |
| M13 | **Armoury Crate abre junto no boot de console.** No ROG Ally, o boot direto no Orbitals não inicia o Explorer nem o Armoury Crate, e sem ele o botão do Ally não troca o controle entre Gamepad e mouse. O Orbitals detecta o Armoury Crate e o coloca ligado em "Apps que abrem junto", que passa a existir nas Configurações dos dois modos (hoje a lista `customStartupApps` de `main/fork/console-boot.js` só aparece em `renderer/fork/consoleboot/console-boot-ui.js`). A pessoa adiciona ou tira outros apps. | Dono, 06/12/2026 |
| M14 | **Notificações do Modo Console:** o nome do jogo ocupa uma linha só, com reticências, para a notificação não crescer. Só isso; o resto do padrão fica como está. | Dono, 06/12/2026 |
| M15 | **M13 e M14 entram na versão grande**, já nos dois idiomas. | Dono, 06/12/2026 |
| M16 | **A notificação do Console escala pela tela**, com a mesma conta do resto do Console (proporcional a 1920x1080), piso para seguir legível em 1366x768 e teto no 4K. Hoje ela tem largura fixa (640 px, 460 na compacta, `renderer/fork/achievements/toast.css`). | Dono, 06/12/2026 |

Regra que vale em toda fatia: cada configuração existe nativa nos dois modos (regra 11 da `modos-de-interface`, `tests/fork/settings-paridade.test.js`).

## Pendências (decide o dono)

O dono preferiu deixar abertas. Ao lado, a proposta que fica até a decisão.

| Pendência | Proposta |
| --- | --- |
| Retenção da telemetria no servidor | 13 meses |
| Número da versão grande | 2.0.0 |
| Texto da política de privacidade | Claude escreve, o dono revisa antes de publicar |
| Aviso quando o status de uma solicitação muda | Só dentro de Minhas solicitações, sem e-mail |

## Fatias

Cada fatia fecha sozinha, com teste e verificação no app nos dois modos. A publicação é uma só, no fim (M9).

1. **Base de idioma.**
   - Dicionários `pt` e `en` por arquivo de tela, função de tradução e idioma do Windows na primeira abertura (M4).
   - Seletor no onboarding e em Configurações, nos dois modos.
   - Teste que acusa chave faltando em qualquer idioma, para entrar um terceiro idioma sem caçar texto.
   - A régua de abertura está no teto (4158.9 KB): o dicionário da abertura precisa sair do que já carrega ou ir sob demanda.
2. **Tradução das telas**, em lotes que fecham sozinhos:
   - (a) Desktop;
   - (b) Console;
   - (c) onboarding, mensagens e avisos do main;
   - (d) Novidades da versão bilíngues (M8). Formato: notas em inglês no `CHANGELOG.en.md` (mesmo formato do `CHANGELOG.md`; o release leva as duas partes separadas por `<!-- en -->`) e bloco `"en": { "topicos": {...} }` no `como-funciona/<versão>.json`; sem inglês, a versão aparece em pt. Leitor documentado em `renderer/fork/updater/release-notes.js`.
3. **Telemetria.**
   - Endpoint diário no Worker (`produtos/playnite-hub/worker`).
   - Coleta e envio uma vez por dia no app, com o id aleatório (M2, M7).
   - Interruptor no onboarding e em Configurações nos dois modos, e aviso único para quem atualiza (M3, M12).
   - Política de privacidade no site.
   - Leitura no Uso do produto do hub.
4. **Hub (sessão própria, M10).**
   - Entrada autenticada servidor a servidor para o Orbitals, com a conta identificada.
   - Fila de Solicitações (F3).
   - Leitura do status por conta, para Minhas solicitações.
5. **Feedback no app e na LP.**
   - Formulário com print e diagnóstico (M6) e entrada pela conta, com o caminho Entrar ou Criar conta (M11).
   - Envio pelo Worker ao hub e Minhas solicitações nos dois modos e no site (M1, M5).
   - Depende da fatia 4 no ar.
6. **Ally e notificações (M13, M14, M16).** Detecção do Armoury Crate e "Apps que abrem junto" nas Configurações dos dois modos; nome do jogo em uma linha e tamanho pela tela nas notificações do Console. Começa depois dos lotes de tradução, que hoje mexem nos mesmos arquivos.
7. **Versão grande.** Changelog e Como funciona nos dois idiomas, com prints, checagem completa e publicação. Passa pelo "Portão da versão" da `revisao-de-versao`.

## Pedidos do dono

Cada pedido entra aqui na hora em que é feito, com a prova de que funciona no app (trava 5 do Portão da versão). Sem prova, a versão não sai.

| Data | Pedido | Prova | Situação |
| --- | --- | --- | --- |
| 05/12 | Som do Xbox ao trocar de aba e selecionar | `tests/fork/sound-voices.test.js` (motor toca a voz Xbox); ouvir no app na conferência | Corrigido em `f656638`; no app a voz ativa é `xbox` (conferência B, 06/12); som audível falta no PC real |
| 06/12 | Sem glifo do controle dentro de botão no Console | Conferência em Sonnet, DOM e print `conf-console-jogo.png` | Feito |
| 06/12 | Reabrir o Orbitals com jogo rodando abre o Guia | `tests/fork/reopen-during-game.test.js` | Feito, falta no PC real |
| 06/12 | Atualização do jogo não conta hora | `tests/fork/playtime-fullscreen-late.test.js` (teclado e mouse em janela contam desde `d60f860`) | Feito, falta no PC real |
| 06/12 | Boot de console sobrevive à atualização | `tests/fork/console-update-relaunch.test.js`, `update-result-stale.test.js` | Feito, falta no PC real |
| 06/12 | Sincronizar duas vezes não dobra horas | Roteiro da versão; revisão de código confirmou que a sincronização não mudou | Falta no PC real (perfil de teste sem conta) |
| 06/12 | Sem glifo em nenhum botão do Console (sobra: Testar no jogo) | `tests/fork/console-sem-glifo-em-botao.test.js` | Corrigido em `536d58c` |
| 06/12 | Armoury Crate abre junto no boot de console (M13) | Fatia 6 | A fazer |
| 06/12 | Notificação do Console com nome em uma linha e escala pela tela (M14, M16) | Fatia 6 | A fazer |
| 06/12 | Telemetria diária com opção de desligar, lado do app | Fatia 3 | A fazer |
| 06/12 | Feedback de melhoria ou bug pela conta, no app e na LP | Fatia 5 | A fazer |
| 03/12 e 06/12 | Buscar atualização no Ally encontra a versão nova | Roteiro da versão, no Ally | Falta no aparelho |
| 05/12 | Fechar o Orbitals no Console não reabre no Desktop | `tests/fork/quit-desktop.test.js`; roteiro (fechar) | Falta no app |
| 06/12 | Por emulador: pasta do emulador e depois pasta dos jogos | Conferência no app | Falta no app |
| 05/12 | Página do jogo no Desktop: tempo jogado abaixo do trailer, editora à direita | Conferência no app | Falta no app |

| 06/12 | Busca de capa, ícone e fundo na web também no Modo Desktop (hoje só no Console) | Teste do menu do Desktop e print do app aplicando capa | Feito: `183f72b`, `2dd5af7`, `bc55758`; prints `capa-corrigida-*.png`. Jogo de emulador usa o arquivo do PC, como o Console |
| 06/12 | Desktop abre sempre a página nova do jogo, nunca a tela antiga de detalhes | Teste da ponte e prints do app por 6 entradas ou mais | Feito: `6830564`, `3698053`; 10 entradas provadas no app. Find (`/`) do Desktop não abre o jogo escolhido: depois da 1.28.0 |
| 06/12 | PR #1 (console UX) entra nesta versão | Suíte depois da mescla `c96ef16` e conferência no app | Feito: conferência C em 06/12, prints `C-*.png` |
| 06/12 | Traduzir também o texto do upstream (barra das Configurações completas, avisos do main) pelo `t()` | Régua de chaves (`tests/fork/i18n.test.js`) e conferência no app em inglês | Feito nas telas do fork (conferência B). "Ajustes avançados" do upstream segue em inglês desde antes: depois da 1.28.0 |

Auditoria dos pedidos de 25/11 a 06/12 feita em 06/12: os demais pedidos estão no código e ligados.

## Riscos

- **Tradução de 81 arquivos** é o maior volume da iniciativa. Texto montado por concatenação e plural precisam de regra própria no dicionário, senão o inglês sai quebrado.
- **Peso de abertura sem folga:** qualquer dicionário carregado na abertura estoura o teto sem compensação.
- **Telemetria ligada por padrão** pede aviso claro e política publicada antes da versão sair; sem a política, a fatia 3 não fecha.
- **Entrada do hub:** a spec do hub chama a checagem de origem do formulário público de fraca. A entrada nova precisa de chave de servidor guardada só no Worker, nunca no app.
