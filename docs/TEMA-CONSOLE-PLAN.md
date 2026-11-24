# Tema Console · decisões e fatia 1

Iniciativa: visual e navegação de console do Orbitals Game.
Protótipo de referência: https://claude.ai/artifact/D4riGw6nxbgAwtySPTNrT4 (versão 5, privado).
Decisões fechadas com o dono em 22/11/2026, por grilling em duas rodadas.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | O visual de console entra como **tema** selecionável. O tema **Padrão** é o Orbitals de hoje, com os três layouts (Hub no topo, Menu lateral, Prateleira 3D) intactos. | Q1 e pedido do dono |
| D2 | O tema se escolhe em **Configurações** (item Tema: Padrão ou Console) e por um **atalho no Guia**. Instalação nova e atualização começam no **Padrão**. | Q5 |
| D3 | O **motor de foco único** (um só leitor de controle, foco espacial, camadas) vale **só no tema Console**. O Padrão mantém a leitura de controle atual. | Q6 |
| D4 | Fileira do Início: os **10 jogados mais recentemente**, com os **fixados** pelo usuário sempre no começo. | Q2 |
| D5 | Escolha de plataforma em lombadas: **Todos os jogos** primeiro, depois por **horas jogadas nos últimos 30 dias**, mantendo os grupos No PC e Emuladores. | Q3 |
| D6 | Leitor de notícias mostra o **resumo** em letra grande e o botão **Matéria completa** abre a página no navegador interno. A coleta não muda. | Q7 |
| D7 | Aprovados no protótipo sem ajuste: Guia, Busca com teclado na tela, Perfil do jogo, Início com rolagem e trilhos, seção Notícias, Biblioteca abrindo obrigatoriamente na escolha de plataforma. | Revisão do dono |
| D8 | A barra fica com **quatro seções**: Início, Biblioteca, Notícias e Loja. Conquistas, Capturas, Atividade e Cofre de saves vão para o **Perfil do usuário**, como nos consoles. O perfil do jogo mantém Conquistas, Capturas e Saves daquele jogo. | Dono, 23/11 |
| D9 | O Perfil tem **três acessos**: última parada de LB/RB (o avatar na ponta direita da barra), entrada **Ver perfil** no topo do Guia e o botão **View** como atalho de qualquer tela. O Guia também ganha **Ver capturas** ao lado de Capturar. | Dono, 23/11 |
| D11 | **Jogar só existe dentro do perfil do jogo.** No Início, na Biblioteca, na Busca e no menu de Opções, A em um jogo abre o perfil dele; nenhuma tela fora do perfil inicia o jogo. Evita abrir um jogo por clique sem querer. | Dono, 23/11 |
| D10 | Regra de botões: LB/RB troca de **seção** (o Perfil é uma seção, então dentro dele as abas trocam por **LT/RT**). Numa tela aberta por A, como o perfil do jogo, LB/RB troca de **aba**. | Consequência de D8 e D9 |

## Fatia 1 (Q8)

Entrega, só dentro do tema Console:

1. Configuração `theme` (`padrao` | `console`) persistida no config do Orbitals, com o item em Configurações e o atalho no Guia. Trocar de tema não reinicia o app e não perde a tela de origem.
2. Motor de foco: um leitor de gamepad e teclado, foco espacial por geometria, memória de foco por grupo e por tela, pilha de camadas (a camada do topo é dona do input, conforme `modal-input-isolation`).
3. Barra superior com quatro seções (Início, Biblioteca, Notícias, Loja) e o avatar do Perfil como quinta parada, trocadas por LB/RB; ícones de busca, notificações e configurações, controle, relógio.
4. Perfil do usuário com abas Conquistas, Capturas, Atividade e Cofre de saves (LT/RT), acessível também pelo botão View e por Ver perfil no Guia.
5. Rodapé de comandos fixo, alimentado pelo contexto do foco.
6. As seções e as abas do Perfil abrem as telas de hoje dentro da casca nova, até cada uma ser refeita nas fatias seguintes.

Fora da fatia 1: Início novo, lombadas, perfil, busca com teclado na tela, leitor de notícias, restyle de Conquistas e Capturas.

## Ambiente de teste

O dono valida cada par de fatias num ambiente de teste que não toca a instalação real: um atalho (`dev-tema.bat`) que abre o Orbitals em janela, já no tema Console, com uma pasta de dados própria e separada do `data\` real (config, caches e saves de teste). Fechar o ambiente não altera nada da instalação do dia a dia.

Na primeira execução o atalho copia de `data\` os `.json` e as pastas de estado pequenas (sem caches do Chromium) e roda `scripts/dev-seed.js`, que grava uma biblioteca fictícia pelo caminho normal do app: 24 jogos inventados em PS2, PSP, Switch e 3DS (arquivos vazios em `dev-data\semente-jogos\`), 12 jogados com 134 sessões em `history.json` e `activity-sessions.json`, 3 favoritos, e a busca automática de capas e manuais desligada. `dev-tema.bat limpar` refaz tudo do zero. Para o agente ver as telas: abrir com `--remote-debugging-port` e capturar por CDP.

## Ordem das fatias (todas as telas, das mais usadas para as outras)

| Fatia | Telas no tema Console | Par de teste |
| --- | --- | --- |
| 1 | Seletor de tema, motor de foco, barra com o Perfil, rodapé, ambiente de teste | A |
| 2 | Início novo: fileira de jogos (D4), jogo em foco sem Jogar (D11), cartões e trilhos abaixo | A |
| 3 | Biblioteca: lombadas (D5) e grade de jogos da plataforma | B |
| 4 | Perfil do jogo com Jogar, abas Visão geral, Conquistas, Capturas e Saves | B |
| 5 | Guia (Home) com Ver perfil, Ver capturas e Tema; Busca com teclado na tela; menu de Opções (X) | C |
| 6 | Perfil do usuário: Conquistas, Capturas, Atividade e Cofre de saves no visual novo | C |
| 7 | Notícias com leitor (D6) e Loja | D |
| 8 | Configurações em lista e detalhe, Prateleira 3D como modo da Biblioteca, telas restantes (Art Studio, Memory Card, Locais, Repack) | D |

## Fatos levantados no código

- O input do fork já passa por um roteador só: `app.js` lê teclado e gamepad e entrega a `FORK_HUB.key/pad` em `renderer/fork/layouts/manager.js`, que decide pela camada do topo (`.claude/skills/modal-input-isolation`). `navigator.getGamepads` ainda aparece em `picker.js`, `settings.js` e em módulos do fork; a fatia 1 confere cada uso e garante que, no tema Console, nada além do motor reage ao controle.
- `main/fork/news.js` guarda só `summary` com até 420 caracteres por matéria.
- O layout padrão de instalação nova hoje é `shelf3d` (`manager.js`, `activeMode`).

## Pendências

| Ramo | Quem decide |
| --- | --- |
| Pílula de versão sai da barra e vai para Configurações? | Dono |
| Configurações no visual de console (lista e detalhe) entra em qual fatia? | Dono |
| Conquistas e Capturas no visual novo: restyle ou só a casca? | Dono |
| O hub recusa o produto Orbitals para o token de agente (403 `forbidden_product_scope`): este plano não foi publicado no hub. | Dono, liberando o escopo do token |

## Ambiente de teste (fatia 1)

Rode `dev-tema.bat` na raiz: o Orbitals abre em janela (`npm run windowed`), já no tema Console, com config, caches e saves em `dev-data\` (variável `ORBITALS_DATA_DIR`, gancho `// [FORK]` em `main.js`). O `data\` real não é lido nem gravado. `dev-tema.bat limpar` recomeça do zero. Teclado no tema Console: setas, Enter (A), Esc (B), Q/E (LB/RB), Z/C (LT/RT), V (View, Perfil), H (Home, Guia).

## Fatia 2 · Início (feito, sem commit)

- Módulo `renderer/fork/theme/console-home.js`, montado pela casca na seção Início; carregado pelo mesmo carregador sob demanda do tema (`manager.js`).
- **Fixados (D4)**: o fork não tem conceito próprio de "fixado"; a fileira usa os **favoritos** (`config.ui.favorites`), na ordem em que foram marcados. Se o dono quiser fixar separado de favoritar, é campo novo no config.
- Dados: horas e última sessão de `getGameStats` (cache do manager); cartões por jogo em foco via `achievementsGame`, `activityByGame` (sessões dos últimos 7 dias), `capturesGallery({ gameId })` e `saveVaultList` (última cópia no Cofre); trilhos via `newsGet`, `achievementsList({ status: 'progress' })`, `capturesGallery`, estantes + `getPlatformStats`, `storeGet().wishlistDeals`. Nenhum IPC novo.
- X (Opções) ainda abre o perfil do jogo: o menu de Opções é da fatia 5.

## Ajuste de tipografia e ambiente fictício · 23/11

- Escala única em `console.css`: base `clamp(14px, calc(15 * var(--fkc-u)), 20px)`, caption dividido por 1,25 e degraus corpo, rótulo, h3, h2 e display multiplicados por 1,25. Barra, abas e comandos usam o mesmo rótulo. Fonte configurável em `--fkc-font`, padrão Segoe UI Variable com o nome local Segoe UI Variable Text.
- Pedido do dono durante a implementação: remover o botão Abrir jogo e a linha de ações do Início. O próprio card abre o perfil por clique, Enter ou A; Jogar permanece no perfil, conforme D11. Cards de informação sem altura mínima artificial.
- `dev-seed.js` chama `dev-seed-assets.js`: substitui o catálogo por 24 jogos fictícios, 480 conquistas com PNGs locais, 60 capturas e 24 entradas de saves com cópias ZIP válidas. Execução repetida mantém IDs e nomes de arquivos. Não depende de URL externa para esses recursos.
- Capturas usam a pasta com o título do jogo e o filtro `game` da API. No processo isolado definido por `ORBITALS_DATA_DIR`, somente a raiz exata `semente-capturas` recebe exceção à proteção de pastas do app. No ambiente normal, a proteção continua.
- Bench local: `dev-data/bench-fontes/index.html`, gerado por `scripts/console-font-bench.mjs`, com sete fontes, Início, perfil do jogo e Conquistas, em 1522×856 e 1920×1080. As quatro fontes adicionais ficam apenas no bench. A página permite abrir cada captura no tamanho original.
- Evidências e pendências detalhadas na seção Atualização da retomada `retomadas/orbitals-tema-console-2026-11-23.md` do workspace.

## Ajuste do Início e benchmark do perfil · 23/11

- O dono retirou da Home a apresentação dos detalhes do jogo selecionado: título expandido, horas, última sessão, conquistas, capturas e saves. O card continua sendo o acesso ao perfil por clique, Enter ou A. O trilho Perto de 100% também sai da Home, pois exibia progresso dos jogos. Esta decisão substitui a composição dos cartões da fatia 2.
- Removidos o HTML, o CSS e as consultas de dados do resumo por jogo na Home. O perfil continua apresentando as informações. Novo caso `con-inicio-sem-detalhes` no mapa de regressão, e a abertura do perfil verifica que as estatísticas estão dentro dele.
- Antes de remodelar o perfil, o dono pediu benchmark de temas e extensões do Playnite com foco em descrição, tags, trailer e outros conteúdos do jogo. Comparador local: `dev-data/benchmark-playnite/index.html`, com capturas oficiais, atribuição e fontes.
- Recomendação da pesquisa, ainda sem implantação: composição de Aniki Lite e XFSE Compact com a riqueza editorial do Helium. Priorizar descrição, gêneros e tags, ficha e trailer; progresso pessoal fica no perfil. Preservar a escala compacta e D10/D11.
- Achado de integração: o perfil Console procura descrição em `description/summary/desc`, enquanto a apresentação existente usa `info.overview`. A tela anterior já lê gêneros, desenvolvedor, editora, lançamento e mídia. A remodelação deve reaproveitar esses contratos e tratar dados ausentes.

### Ajuste de seleção dos cards do Início · 23/11/2026

Todos os cards mantêm o tamanho de 232 unidades, antes exclusivo do foco. Selecionar altera apenas o contorno, sem redimensionamento ou redução ao pressionar. Contorno comum de 2 pixels CSS e afastamento de 3 pixels. Validado no Electron em 1522 e 1920, com 25 testes do tema passando.

### Perfil editorial XFSE Compact e Helium · 23/11/2026

Implementado para revisão: capa, título, gêneros e Jogar à direita; descrição e ficha à esquerda, mídia à direita; progresso pessoal abaixo. Conquistas, Capturas e Saves preservadas em abas. Vídeo local sob pedido, pausado e liberado ao sair. Tags só aparecem quando fornecidas pelos metadados. Semente com 24 fichas e trailers fictícios. Página de revisão das quatro abas, nas larguras 1522 e 1920: dev-data/revisao-perfil/index.html. O benchmark de fontes ainda contém o perfil anterior.

Arquitetura: camada e abas em console-game.js; conteúdo editorial e reprodução em console-game-overview.js e CSS correspondente, todos sob demanda no Console. Sem mudança de comportamento no Padrão. Validação e limites registrados na retomada. Controle físico, trailer remoto e medição dinâmica completa seguem pendentes.

Validação final desta revisão: 34/34 casos de navegação nos dois temas e 27 testes do tema passaram. Página HTML validada com seus quatro seletores e imagens. Pendência identificada: partida direta no Console com pasta temporária nova pode mostrar biblioteca vazia, antes do perfil. Resolver e comprovar na inicialização fria antes de validar com dados reais. Reprodução remota usa o player existente apenas para URLs canônicas do YouTube validadas; vídeo remoto real e controle físico ainda não verificados.

## Versão mínima para o PC da sala · em execução

Escopo confirmado pelo dono: versão mínima Console para PC, sem trabalho mobile. Prioridades desta entrega: (1) corrigir e provar a partida fria e a escolha explícita de tema; (2) validar em cópia dos dados reais e medir interação; (3) preparar pacote local de teste com instruções de ida e volta ao Padrão. Publicação, commit e push continuam fora do escopo. Controle físico no PC da sala depende de prova nessa máquina e será identificado no roteiro.

Andamento: reproduzindo a partida direta no Console em dev-data/minimo-partida, porta 9335, com a semente completa. Dados reais originais não foram modificados.
