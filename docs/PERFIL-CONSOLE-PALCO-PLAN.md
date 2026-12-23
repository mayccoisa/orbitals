# Perfil do jogo no Console · Palco

Iniciativa: repaginar a página do jogo no tema Console. A Visão geral de hoje repete a mesma arte
duas vezes, mostra cada número em dois lugares, repete Y e X do rodapé em botões do topo e espalha
o foco em 14 paradas.
Decisões tomadas no artefato "Perfil do jogo no Console · três variantes"
(https://claude.ai/artifact/71n356ysixtBuzzLLiNjmA, privado), entre três variantes com benchmark de
PS5, Xbox, Steam Big Picture e Playnite. Protótipo de referência: `artefatos/orbitals-perfil-jogo/mock/perfil.html`
no Product Hub (`?v=1`, `data-capa=t`), prints em `img/v1t-1366.png` e `img/v1t-1920.png`.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | A página do jogo vira o **Palco** (Variante 1): arte do jogo em tela cheia com véu escuro à esquerda e embaixo; plataforma, gêneros e ano numa linha acima do título de 84 u; descrição em duas linhas; tempo jogado e última sessão numa linha. | Card v1-palco, escolhida |
| D2 | **Sem capa** na página do jogo. A arte aparece uma vez só. | Dono no chat, 21/12 |
| D3 | O **trailer** toca **sem som** numa janela 16:9 no canto direito (720 × 405 u, alinhada à margem e ao topo do bloco do título), com a pílula Sem som, o tempo e a barra de progresso. A arte do fundo fica parada. A janela não recebe foco. Jogo sem trailer mostra só a arte. | Card v1-trailer, aprovado 21/12 |
| D4 | Ações sob o título, nesta ordem: **Jogar** (foco inicial; Instalar quando não instalado), **Trailer** (tela cheia com som; some sem trailer), **Favoritar** e **Opções** como botões de ícone. Sem status vai para dentro de Opções. Nada no canto de cima. | Card v1-palco |
| D5 | O trilho **No jogo** segue o **formato A**: até três **painéis** largos, só quando há dado (Conquistas com x de y, porcentagem, barra e a última desbloqueada; Atividade com o total jogado, sessões, tempo da semana e a semana em barras com a inicial do dia, hoje destacado pela cor do texto; Capturas com a contagem, a data da última e até 2 miniaturas). Painel sem dado some; sem nenhum, a linha some. Embaixo, **atalhos** pequenos (ícone, nome e contagem curta quando houver) para Saves, Sobre o jogo, Manual e Mods, cada um só quando a seção existe (P1). LB e RB pulam entre painéis e atalhos, na ordem. A fileira de 7 cartões iguais foi reprovada. | Artefato, card v1-fileira, aprovado 21/12 |
| D6 | O cartão abre a seção, que continua a tela de hoje (Conquistas, Atividade, Capturas, Saves, Mods, Manual). **Sobre o jogo** é seção nova com a descrição inteira e a ficha. B na seção volta ao Palco com o foco no cartão de onde veio. | Card v1-palco, "não muda" |
| D7 | Foco em **três fileiras**: ações (até 4), painéis e atalhos. Para baixo do Jogar vai ao primeiro painel; para baixo dos painéis, aos atalhos. Com foco em painel ou atalho, o rodapé mostra A Abrir. | Card v1-fileira, 21/12 |
| P1 | Mods entra como cartão só quando a aba Mods aparece hoje (jogo instalado), depois de Saves. Jogo não instalado também perde o cartão Saves, como hoje. | Dono, 21/12 |
| P2 | O trailer começa sem som 3 s depois de a página abrir, para quando uma seção abre ou a página fecha e volta a tocar no retorno ao Palco. O botão Trailer só aparece com trailer local ou link do YouTube. | Dono, 21/12 |
| P3 | Dentro de uma seção, LB e RB continuam trocando de seção, como trocam de aba hoje. | Dono, 21/12 |
| D8 | Cartões Manual e Mods sem número nesta versão; a contagem fica para outra fatia. | Dono, 21/12 |
| D9 | Atualizar da recompilação, Esconder desta conta e a nota da loja moram em Sobre o jogo; o status fica em Opções (X). | Dono, 21/12 |
| D10 | Layout do Palco nas posições do mock v1t: plataforma ~131 px e trailer ~107 px em 1366×768, cartões de ~550 a ~683 px. | Dono, 21/12 |
| D11 | **Abas embaixo do Palco**, como na página do jogo do Desktop: Visão geral, Conquistas, Atividade, Capturas, Saves, Mods, Sobre o jogo e Manual, as mesmas em todo jogo, instalado ou não. Aba sem dado **fica à vista, marcada como vazia**, e os três cartões da Visão geral também. LB/RB (ou o clique) trocam de aba; a seta nunca para numa aba e, para baixo, entra no conteúdo, que sobe para o topo da tela. Substitui os atalhos e o "some sem dado" de D5, a volta ao cartão por LB/RB de D7, P1 e P3, e o "sem marca" de D8. | Dono, 23/12 (fotos do Ally) |
| D12 | **Atualizar** começa sozinho: na Steam o app manda validar por trás e continua na frente, com o andamento no próprio botão; jogo com mod no lugar de arquivo original abre a fila da Steam, porque validar desfaria o mod. Na recompilação a página confere na hora se o aviso ainda vale. | Dono, 23/12 |

## Fatias

1. **Palco e trilho.** Novo topo do Palco (D1, D2, D4), trilho de cartões que abre as seções atuais (D5, D6 sem os números ricos), Sobre o jogo, B volta ao cartão, foco em duas fileiras (D7). Arquivos: `renderer/fork/theme/console-game.js`, `console-game-overview.js`, `console-game-overview.css` e o CSS da página. Teste de unidade do HTML e do foco; caso Playwright da página do jogo atualizado.
2. **Trailer e números.** Janela do trailer (D3, P2) e os números de cada cartão (D5) com os dados que a Visão geral já carrega. Medição na `orcamento-performance` (o trailer não pode custar a abertura da página).

O dono testa as fatias 1 e 2 juntas, em 1366×768 e 1920×1080, no ambiente de teste (`dev-tema.bat` com `ORBITALS_DATA_DIR` separado e a semente de testes).

## Próximo passo

D11 e D12 implementadas em 23/12/2026 na branch `feat/pagina-jogo-abas` (em cima de `feat/lojas-pc`). Falta o dono ver no
ROG Ally e atualizar de verdade um jogo da Steam e uma recompilação pelo botão. A página do jogo do Desktop ainda esconde
Dados salvos e Mods no jogo não instalado: se ele quiser a mesma regra lá, é a linha do `rules.TABS.filter` em `desktop-game.js`.

### Histórico

Formato A do trilho implementado em 21/12 (sem commit). Fica de fora por falta de dado barato: número de páginas do Manual e de mods.

Fatias 1 e 2 implementadas em 20/12, sem commit, no worktree `feat/perfil-console-palco`. Testes de unidade em
`tests/fork/perfil-console-palco.test.js`; casos Playwright da página do jogo do Console atualizados para os cartões
(`fluxos-pagina.mjs`, `fluxos-input.mjs`, `fluxos-tema-raro-perfis.mjs`). Falta:

1. Conferência no app em 1366×768 e 1920×1080 (outro agente), com a semente de testes: Palco, trailer sem som depois
   de 3 s, Trailer em tela cheia com som e B saindo dele, cada cartão abrindo a seção e B voltando ao cartão.
2. Rodar os casos Playwright do Console (`fluxo-console-jogo-abas`, `fluxo-console-jogo-acoes`, `fluxo-console-nav-jogo-lb-rb`).
3. Medição na `orcamento-performance`: a abertura da página agora pede também a lista do Cofre (cartão Saves) e o
   trailer só é procurado 3 s depois, fora do caminho da abertura.
4. Confirmar com o dono P1 a P3 e as decisões tomadas na implementação: cartão Manual e Mods sem número (não há dado
   barato hoje); o botão Trailer só aparece quando há trailer local ou link do YouTube (a busca sob demanda da Visão
   geral antiga saiu); Atualizar da recompilação, Esconder desta conta e a nota da loja moram em Sobre o jogo; LB/RB
   dentro da seção trocam o cartão de volta, então B volta ao cartão da seção aberta por último.
