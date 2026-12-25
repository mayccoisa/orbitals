# Plataforma Web · decisões e fatias

Pedido do dono em 25/12/2026: "ali na biblioteca vamos ter uma nova plataforma chamada web, que são jogos que jogamos direto
no navegador", para jogar no ROG Ally, com "todo o produto" suportando. Entra na 1.40.0-nightling.4.
Branch: `feat/plataforma-web`. Primeiro jogo: Rune Hunters (beta por convite). Segundo: Palworld pelo navegador.

O endereço de um convite é pessoal: ele fica só nos dados do usuário. Nunca em código, teste, documento, log ou commit.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | Sai na nightling.4, logo depois da nightling.3. | Dono, 25/12 |
| D2 | O controle vai **direto para o jogo**. Se o jogo não aceitar controle, o analógico vira mouse. No Ally isso já existe: a troca de modo do Guia (`ALLY-MODO-CONTROLE-PLAN.md`). | Dono, 25/12 |
| D3 | Serviço do Palworld (GeForce NOW, Xbox Cloud ou outro): **em aberto**, o dono passa depois. | Dono, 25/12 |
| D4 | Motor: **janela do próprio Orbitals**, como a dos Apps. O dono escolheu esta no lugar do Edge do Windows, que era a recomendação. | Dono, 25/12 |
| D5 | Adicionar pede **só o endereço**. Nome e capa são sugeridos e podem ser trocados. | Dono, 25/12 |
| D6 | O login fica salvo **por perfil do Orbitals** e vale para todos os jogos Web daquele perfil. | Dono, 25/12 |
| D7 | Os jogos Web **vão para os outros aparelhos** pela nuvem do Orbitals: nome, capa e endereço. O login não vai. **Pendente**: precisa de um lugar novo no servidor (o site), que está fora desta versão. | Dono, 25/12 |
| D8 | No controle, adicionar oferece **colar o endereço copiado** ou digitar. O texto copiado é lido no processo principal e a tela nunca o recebe. | Provisória |
| D9 | Remover apaga o endereço guardado; as horas jogadas e o login do site continuam. | Provisória |
| D10 | A estante Web aparece vazia na aba Plataformas, por último, como Jogos Locais: é a porta de entrada do primeiro jogo. | Provisória |

## O motor

A janela do jogo é **outro processo do próprio Orbitals**, aberto com `--web-game=<id>` (`main/fork/web-game-host.js`, chamado
pelo `entrada.js` antes do `main.js`). Para o resto do app ela é um jogo de PC comum: sessão, Guia, controle, tela de início e
volta para a Biblioteca já funcionam por processo, sem código novo. A página dos Apps (`web-page.js`) não serve: nela o foco
fica na tela do Orbitals e o `gamepad` é bloqueado de propósito.

- a página recebe foco, teclado, mouse e controle de verdade; não há Node nem ponte com o app;
- tela cheia, trava do mouse, som e tela sempre acesa são aceitos; câmera, microfone, localização, avisos e download, não;
- os dados do navegador ficam em `<dados>/fork-web/<perfil>`: o login de um perfil não aparece no outro;
- sem internet, mostra um aviso e tenta de novo a cada 5 s; a janela tem sempre o nome do jogo;
- o B é um botão do jogo: sair é pelo Guia ou pelo atalho.

Prova de 25/12/2026 com página local: carregou em 0,36 s, em tela cheia, com `getGamepads`, WebGL 2 e WebGPU, e o processo
saiu em 0,2 s ao fechar.

Riscos que só o dono prova, com a conta dele: login do Google, que costuma recusar navegador embutido, e GeForce NOW ou Xbox Cloud, que podem
aceitar só navegadores conhecidos.

Alternativa já provada em 25/12/2026, se um serviço recusar a janela do Orbitals: Edge 159 com `--app` e `--user-data-dir`
próprio. A página enxerga o controle e o processo sai em 0,5 s ao fechar a janela. Um perfil novo entra sozinho na conta do
Windows e abre uma tela de sincronização; não acontece com `signin.allowed: false` gravado em `Default/Preferences` antes da
primeira abertura e com `--disable-sync --disable-features=msImplicitSignin,msEdgeSyncFirstRun,msSyncConsent --no-first-run`.
Trocar de motor é decisão do dono.

## Segurança

- Só `https:`, sem usuário nem senha no endereço. O endereço é conferido no main, ao adicionar e ao abrir.
- A página não tem Node nem ponte com o app. Janela nova só abre para login, na mesma partição.
- A linha de comando leva só o id do jogo e o do perfil. O nome sugerido sai do nome do site: a página do convite não é
  consultada, porque abrir o convite pode gastá-lo.
- A tela pede para abrir pelo id do jogo, nunca por endereço ou caminho.
- O log registra o id do jogo, nunca o endereço.

## Fatias

1. **Base (feita)**: `main/fork/web-games.js` (lista, conferência do endereço, página de jogo), estante `web` na Biblioteca, sessão,
   resumo e Guia. Testes de unidade com endereços hostis.
2. **Adicionar, editar e remover (feita)** nos dois modos, com nome, capa e o emblema da plataforma. Prints para o dono.
3. **Resto do produto (feita)**: a página do jogo não mostra Saves, Mods, disco, Cofre nem Abrir pasta; o Memory Card pula jogos
   Web; a capa provisória diz WEB; textos em inglês. Os
   lugares que já tratam `fangames` são a lista de conferência (`activity`, `hub-sync`, `platform-meta`, `local-library`,
   `savevault`, `main.js` e os menus dos dois modos).
4. **Nuvem** (D7) e teste no Ally com o dono: Rune Hunters e depois Palworld.

Memory Card, conquistas, mods e atualização não valem para jogo Web: as ações não aparecem.

## Ambiente de teste

`ORBITALS_DATA_DIR` próprio e uma página de teste local servida pelo roteiro, com o endereço liberado só no teste. O convite
do dono não é aberto por nenhuma IA nem por teste: ele pode valer uma vez só.

## Próximo passo

Fatia 4. O app já troca listas com o servidor por conta (`hubSync.notasExchange`, `/api/device/notas`), mas nenhum lugar serve
para os endereços: pô-los nas anotações ou nos saves mostraria um convite pessoal em outra tela. Falta criar
`/api/device/web` no site, no molde das notas, e ligar aqui no molde de `gameNotes.syncWithCloud`. Até lá, no Ally o dono copia
o endereço e usa "Colar endereço copiado".
