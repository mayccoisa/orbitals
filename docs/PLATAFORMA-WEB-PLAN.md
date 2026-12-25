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
| D4 | Motor: o **Edge do Windows** em janela de app e tela cheia, com um perfil só do Orbitals. | Recomendado, a confirmar |
| D5 | Adicionar pede **só o endereço**. Nome e capa são sugeridos e podem ser trocados. | Recomendado, a confirmar |
| D6 | O login fica salvo em **um perfil do navegador por conta do Orbitals**, dividido entre os jogos Web dela. | Recomendado, a confirmar |
| D7 | Os jogos Web **vão para os outros aparelhos** pela nuvem do Orbitals (nome, capa e endereço). O login não vai. | Recomendado, a confirmar |

## Por que o Edge, e não a janela dos Apps

Os Apps (YouTube, Netflix) rodam dentro da janela do Orbitals, que fica com o foco e traduz o controle em setas: bom para
vídeo, ruim para jogo. O jogo precisa do foco, do controle, do teclado e do mouse de verdade.

Prova de 25/12/2026, com o Edge 159 neste PC e uma página vazia:

- a página enxerga a API de controle e o WebGL 2;
- com `--user-data-dir` próprio, o processo aberto fica vivo enquanto a janela existe e sai em 0,5 s quando ela fecha. A sessão
  pode ser contada como a de um jogo de PC, e o Guia abre por cima do mesmo jeito;
- **armadilha:** um perfil novo entra sozinho na conta do Windows e abre uma tela de sincronização por cima. Não acontece com
  `signin.allowed: false` gravado em `Default/Preferences` antes da primeira abertura e com
  `--disable-sync --disable-features=msImplicitSignin,msEdgeSyncFirstRun,msSyncConsent --no-first-run`.

Ainda sem prova: controle físico, login do Google e o próprio jogo.

## Segurança

- Só `https:`, sem usuário nem senha no endereço. O endereço é conferido no main, ao adicionar e ao abrir.
- O endereço vai como um argumento só (`--app=<url normalizada>`), por `spawn` sem shell.
- A tela pede para abrir pelo id do jogo, nunca por endereço ou caminho.
- O log registra o id do jogo, nunca o endereço.

## Fatias

1. **Base**: `main/fork/web-games.js` (lista, conferência do endereço, abertura no Edge), estante `web` na Biblioteca, sessão,
   resumo e Guia. Testes de unidade com endereços hostis.
2. **Adicionar, editar e remover** nos dois modos, com nome, capa e o emblema da plataforma. Prints para o dono.
3. **Resto do produto**: filtros e busca, Atividades, coleções, favoritos, página do jogo, notas da plataforma, inglês. Os
   lugares que já tratam `fangames` são a lista de conferência (`activity`, `hub-sync`, `platform-meta`, `local-library`,
   `savevault`, `main.js` e os menus dos dois modos).
4. **Nuvem** (D7) e teste no Ally com o dono: Rune Hunters e depois Palworld.

Memory Card, conquistas, mods e atualização não valem para jogo Web: as ações não aparecem.

## Ambiente de teste

`ORBITALS_DATA_DIR` próprio e uma página de teste local servida pelo roteiro, com o endereço liberado só no teste. O convite
do dono não é aberto por nenhuma IA nem por teste: ele pode valer uma vez só.

## Próximo passo

Confirmar D4 a D7 com o dono e começar a fatia 1.
