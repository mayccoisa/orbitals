# Changelog · Orbitals Game

Todas as novidades e melhorias das versões oficiais do **Orbitals Game** (`mayccoisa/orbitals`) são documentadas neste arquivo e exibidas automaticamente dentro do aplicativo quando uma nova versão está disponível.

## [1.44.0-nightling.8] - 2027-01-02

## Orbitals Game v1.44.0-nightling.8

### Novidades desta versão
- merge: correção genres/varredura Quiex Launcher
- fix(quiex): genres em string, registro na varredura e isolamento em testes
- merge: Quiex Launcher e carrossel tela cheia de janelas para nightling.8
- feat(guide): alternador de janelas em carrossel tela cheia com miniaturas reais
- feat(library): integra Quiex Launcher como biblioteca conhecida com abertura direta

## [1.44.0-nightling.7] - 2027-01-02

## Orbitals Game v1.44.0-nightling.7

### Novidades desta versão
- Merge branch 'fix/video-audio-e-seek' into nightling
- feat(quiver,guide): biblioteca e atualizações do Quiver Launcher + ícones reais nas janelas abertas

## [1.44.0-nightling.6] - 2026-12-31

## Orbitals Game v1.44.0-nightling.6

### Novidades desta versão
- Merge branch 'fix/video-audio-e-seek' into nightling
- ui(lib3d): palco full-bleed em tela inteira sem barras intermediárias no modo 3D
- feat(ai): memória pessoal local e novas ações do Orbitals (abrir jogo, volume, captura, conquistas, modo)

## [1.44.0-nightling.5] - 2026-12-31

## Orbitals Game v1.44.0-nightling.5

### Novidades desta versão
- Merge branch 'fix/video-audio-e-seek' into nightling
- feat(ai): voz (ditado + TTS), auto-start Ollama e ações Recomp via tool calling
- feat(achievements,ai): conquistas locais DRM-free e Assistente IA local com Ollama e guarda de VRAM
- ui(lib3d): arte de fundo do jogo, reflexo no piso, metadados e moldura por plataforma
- fix(desktop-apps): permite foco/teclado nativo e evita fechamento em apps web no Modo Desktop

## [1.44.0-nightling.4] - 2026-12-28

## Orbitals Game v1.44.0-nightling.4

### Novidades desta versão
- Merge branch 'fix/video-audio-e-seek' into nightling
- fix(i18n,css): traduz textos da modal de modo e respeita peso maximo 600
- Merge branch 'fix/video-audio-e-seek' into nightling
- ui(modo): refaz modal de troca de modo no padrao Obsidian e garante paridade Console/Desktop
- ui(overlay): mantem HUD sempre com fundo escuro padrao e remove toggle transparente
- ui(guide): remove contagem duplicada de conquistas na linha Ver conquistas
- ui(guide): card de jogo estilo midia, janelas em acao unica e HUD transparente

## [1.44.0-nightling.3] - 2026-12-28

## Orbitals Game v1.44.0-nightling.3

### Novidades desta versão
- Merge branch 'fix/video-audio-e-seek' into nightling
- feat: segura tela de abertura do Switch no Ryujinx até shaders e áudio ficarem prontos com feedback ao vivo
- feat: Bloco 1 e 2 (auto-cursor, volume do jogo, janelas abertas, energia em downloads, HUD transparente e Tela/Energia/Lossless)

## [1.44.0-nightling.2] - 2026-12-28

## Orbitals Game v1.44.0-nightling.2

### Novidades desta versão
- Merge branch 'fix/video-audio-e-seek' into nightling
- test: permite ORBITALS_MIN_SESSION_SEC=1 no runner E2E mantendo 5 min em produção
- Merge branch 'fix/video-audio-e-seek' into nightling
- feat: PiP melhorado no Guia, clipe automático, sessões >=5min, Bluetooth ativo e aba Controles

## [1.44.0-nightling.1] - 2026-12-27

## Orbitals Game v1.44.0-nightling.1

### Novidades desta versão
- fix(desktop-apps): preserva sub-tela em redesenho e usa filesPlaces
- feat: áudio no gravador/buffer, seek no player, som instantâneo, Apps no Desktop e Jogos Web na nuvem

## [1.43.1] - 2026-12-26

### Correções
- **Fim das travadinhas da Biblioteca:** o Orbitals confere a sua biblioteca de tempos em tempos, e a tela, o controle e o som engasgavam por um instante a cada conferência. Agora ela roda sem segurar nada, mesmo com centenas de jogos.
- **Avisos do tamanho certo:** os avisos de amigo jogando, sessão encerrada e jogos novos ficaram menores e da largura do que mostram. O de conquista continua como estava.
- **Aviso de sessão encerrada com os números:** ele mostrava códigos no lugar do tempo, das conquistas e das capturas.

## [1.43.0] - 2026-12-26

### Destaques
- **RetroAchievements por perfil e em todos os aparelhos:** cada perfil do Orbitals tem a sua conta e só vê as próprias conquistas. A conta vai para a nuvem e vale nos seus outros aparelhos, no perfil de mesmo nome, sem digitar a chave de novo. Se você já usava uma conta, ela fica com o perfil que abrir primeiro nesta versão.
- **Trazer do Playnite:** se a conta do RetroAchievements já está no Playnite deste PC, um toque em Configurações, Conquistas, conecta tudo.
- **Conquistas dos jogos retrô antes de jogar:** a página de um jogo de emulador já mostra a lista completa do RetroAchievements, mesmo sem nenhuma conquista ganha. As listas chegam aos poucos em segundo plano e esperam enquanto você joga.
- **Fan games no lugar deles:** o Orbitals reconhece fan games que já estão na sua biblioteca e sugere mover todos de uma vez para a plataforma Fan Games. Nada muda sem você confirmar.

### Melhorias
- **Atualização de fan games:** quando sai uma versão nova de um fan game com atualizador compatível, o Orbitals avisa, e o download aparece na aba Downloads junto com os da Steam e os das recompilações. Só atualiza quando você manda, e nunca com o jogo aberto.
- **Pasta de Fan Games:** escolha uma pasta nas Configurações e tudo o que aparecer nela já entra na plataforma.

### Correções
- **Conquistas de emulador na página do jogo:** abrir um jogo sem lista guardada agora busca as conquistas na hora.

## [1.42.2] - 2026-12-26

### Correções
- **Controle responde na hora no Stremio e no YouTube:** com um deles aberto, os botões podiam demorar até um segundo e o ponteiro do analógico não andava. Agora os dois funcionam como no resto do Orbitals.

## [1.42.1] - 2026-12-26

### Melhorias
- **Sincronizar conquistas ficou bem mais rápido:** com uma biblioteca grande, o que levava 14 segundos agora leva uns 3, e a tela não engasga enquanto isso.

### Correções
- **Stremio abre sem travar:** na primeira vez do dia, a tela podia parar por um ou dois segundos ao abrir o Stremio pelos Apps.
- **Um item aceso por vez nos Apps:** ao trocar o ponteiro pelo direcional, o item onde o ponteiro estava continuava destacado. Agora ele apaga.

## [1.42.0] - 2026-12-25

### Destaques
- **Controle como mouse nos Apps:** no YouTube, YouTube Music, Stremio e nos outros sites, o analógico esquerdo move o ponteiro, A clica e o direito rola a página. Já abre ligado, e L3 + R3 desliga ou liga de novo. O direcional continua andando de item em item. Vale também para os programas instalados que você abre pelos Apps.
- **Atualizações de recompilações na aba Downloads:** acompanhe na mesma lista os downloads da Steam e os das suas recompilações, com o andamento de cada um. Dá para atualizar uma, atualizar todas e cancelar só a que você quiser.

### Melhorias
- **Fila de atualizações:** pedir outra atualização enquanto uma está em andamento agora a coloca na fila, em vez de dar erro. Se você abrir um jogo, a que está em andamento termina e as próximas esperam o jogo fechar.
- **A aba Downloads funciona sem a Steam:** quem não tem a Steam no PC vê as recompilações do mesmo jeito.

### Correções
- **Controle parado dentro dos Apps:** enquanto uma página carregava, o controle deixava de responder, às vezes até o B. Agora ele responde assim que a página aparece.
- **Entrar na conta do Google no YouTube Music:** o Google recusava o login por não confiar no navegador. Agora ele aceita. Se você já usava o YouTube Music pelos Apps, entre na conta uma vez.

## [1.41.0] - 2026-12-25

### Destaques
- **Coleções em tela cheia no modo Console:** uma coleção por vez, com o fundo dos próprios jogos, partículas leves e as capas ao lado. Suba e desça para trocar. Em Biblioteca, Coleções.
- **Cada coleção com a sua cara:** luta, terror, corrida, RPG e as outras têm letra e ícone próprios.

### Melhorias
- **Troféus separados no cartão de Conquistas:** a página do jogo mostra o total e também quantos são de platina, ouro, prata e bronze.
- **Aviso de jogos novos abre a lista pronta:** antes a tela procurava tudo de novo. Agora os jogos já aparecem marcados e prontos para importar, e os botões ganharam espaço.
- **Saves de todos os emuladores do console:** ao fechar um jogo, o Memory Card copia também os saves do segundo emulador, como o Ryujinx ao lado do Eden.

### Correções
- **Ryujinx fechava ao abrir:** a tela de início aparecia e o Orbitals voltava para o menu. Agora o jogo abre.
- **Jogo pausado depois de fechar o Guia:** o Ryujinx podia continuar pausado, parecendo travado.
- **Conquistas com número diferente dentro e fora do jogo:** as duas telas mostram a mesma contagem, e a página aberta se atualiza quando uma conquista chega.
- **Menos travadas:** a leitura das conquistas de uma biblioteca grande parava o app por cerca de meio segundo. Para quem tem o Switch 2 configurado, some também a parada de 6 a 7 segundos logo depois de abrir.

## [1.40.0] - 2026-12-25

### Destaques
- **Jogos Web:** uma plataforma nova na Biblioteca para jogos que rodam no navegador. Basta o endereço: no modo Console, abra Biblioteca, Plataformas, Web e escolha Colar endereço copiado. O jogo abre em tela cheia, recebe o controle, conta horas e guarda o seu login, separado por perfil.
- **Apps no modo Console:** uma seção nova no topo, com YouTube de TV, YouTube Music, Stremio, Netflix, Prime Video, Disney+, Crunchyroll e um Navegador, tudo dentro do Orbitals e pelo controle.
- **Vídeo no canto durante o jogo:** com um vídeo do YouTube ou do Stremio aberto, inicie um jogo e ele continua num canto da tela, com volume próprio. No Guia dá para pausar, esconder, trocar de canto, mudar o tamanho ou voltar para a tela cheia. O botão Y também manda o vídeo para o canto.
- **Mais de um emulador por plataforma:** no Switch, por exemplo, deixe o Eden como padrão e o Ryujinx (Ryubing) ao lado. Jogar abre o padrão, e a setinha ao lado mostra os outros. Para adicionar e trocar o padrão, abra Configurações, Biblioteca.
- **Arquivos:** veja, copie, mova, renomeie e extraia arquivos pelo controle. O que você apaga vai para a Lixeira.
- **Cor do seletor:** onze tons para a borda que mostra onde você está, em Configurações, Aparência e som. Cada perfil tem a sua.

### Melhorias
- **Tempo de uso dos Apps:** Atividade mostra quanto tempo cada app ficou aberto, num bloco separado das horas de jogo.
- **Ícone de cada emulador:** as listas, as Configurações, a ficha do jogo e a tela de início mostram o ícone do programa ao lado do nome.
- **Saves do Ryujinx no Memory Card:** com o Eden e o Ryujinx no mesmo PC, os saves dos dois aparecem. O progresso não passa de um para o outro.
- **Mais jogos em Recompilações:** um jogo já montado no RecompLauncher podia ficar de fora. Agora ele aparece também em Recompilações, ao lado da versão original.

### Correções
- **Atualizar com o YouTube Music aberto:** a atualização falhava quando o YouTube Music tinha sido aberto pelo Orbitals. A partir desta versão, as próximas atualizações funcionam com ele aberto. **Para instalar esta, saia antes do YouTube Music**, pelo ícone perto do relógio. No ROG Ally em modo console, reinicie o aparelho e atualize antes de abrir música.
- **Fim das travadas ao abrir:** com um HD externo adormecido ou ocupado, a janela e o controle paravam por vários segundos. Agora essa leitura roda por trás.
- **Guia por cima do jogo aberto por fora:** o atalho trazia a janela do Orbitals para a frente. Agora o Guia abre por cima do jogo e, ao fechar, o jogo volta a receber o controle.
- **Plataforma certa no resumo da sessão:** no modo Console, jogos de emulador apareciam com o logo do Windows.
- **Jogar por Todos os jogos no modo Console:** o jogo podia não iniciar, com o aviso de que não estava numa pasta de jogos.
- **Perfil certo na tela:** o nome, o avatar e os favoritos podiam ser de outro perfil da casa.

## [1.40.0-nightling.3] - 2026-12-25

### Novidades
- **Mais de um emulador por plataforma:** no Switch, por exemplo, deixe o Eden como padrão e o Ryujinx (Ryubing) ao lado. Jogar abre o padrão, e a setinha ao lado mostra Jogar com cada um dos outros, nos dois modos. Para adicionar e trocar o padrão, abra Configurações, Biblioteca.
- **Ícone de cada emulador:** as listas, as Configurações, a ficha do jogo e a tela de início mostram o ícone do próprio programa ao lado do nome.
- **Saves do Ryujinx no Memory Card:** com o Eden e o Ryujinx no mesmo PC, os saves dos dois aparecem no Memory Card. O progresso não passa de um emulador para o outro.

### Melhorias e Correções
- **Guia por cima do jogo aberto por fora:** com um jogo ou emulador que não foi aberto pelo Orbitals, o atalho do Guia trazia a janela do Orbitals para a frente. Agora o Guia abre por cima do jogo e, ao fechar, o jogo volta a receber o controle, nos dois modos.
- **Jogar por Todos os jogos no modo Console:** o jogo podia não iniciar, com o aviso de que não estava numa pasta de jogos. Agora ele abre normalmente.
- **Plataforma certa no resumo da sessão:** no modo Console, jogos de emulador apareciam com o logo do Windows ao terminar a partida. Agora aparece o da plataforma, como Switch ou PS2.
- **Fim da travada depois de abrir:** com jogos ou emuladores num HD ocupado, a janela parava por vários segundos enquanto a Biblioteca era montada. Agora essa leitura roda por trás.
- **Mais jogos em Recompilações:** um jogo já montado no RecompLauncher podia ficar de fora, como o Super Mario Party Jamboree. Agora ele aparece também em Recompilações, ao lado da versão de Switch.
- **Perfil certo na tela:** o nome, o avatar e os favoritos podiam ser de outro perfil da casa. O Orbitals corrige isso ao abrir e mantém os favoritos de cada um.

## [1.40.0-nightling.2] - 2026-12-25

### Melhorias e Correções
- **Atualizar com o YouTube Music aberto:** a atualização falhava quando o YouTube Music tinha sido aberto pelo Orbitals. A partir desta versão, as próximas atualizações funcionam com ele aberto. Para instalar esta, saia antes do YouTube Music, pelo ícone perto do relógio.

## [1.40.0-nightling.1] - 2026-12-24

### Novidades
- **Apps no modo Console:** uma seção nova no topo, com YouTube de TV, YouTube Music, Stremio, Netflix, Prime Video, Disney+, Crunchyroll e um Navegador, tudo dentro do Orbitals e pelo controle. No YouTube, o login é pelo QR code.
- **Arquivos:** veja, copie, mova, renomeie e extraia arquivos pelo controle. O que você apaga vai para a Lixeira, e o Orbitals pergunta antes de substituir.
- **Cor do seletor:** escolha entre onze tons para a borda que mostra onde você está, em Configurações, Aparência e som, nos dois modos. Cada perfil tem a sua.

### Melhorias e Correções
- **Fim da travada ao abrir:** com um HD externo adormecido, a janela e o controle paravam de 3 a 9 segundos enquanto o Orbitals procurava jogos. Agora a procura roda por trás.

## [1.39.1] - 2026-12-24

### Destaques
- **Foto limpa da conquista:** a captura automática é tirada antes de o aviso aparecer, então mostra só o jogo.
- **Repacks, Carregar mais:** o botão agora traz os próximos lançamentos. A lista fica onde você estava, já no primeiro que chegou, e avisa ao lado do botão quando não há mais nada novo.

### Qualidade
- **Todas as ações conferidas a cada versão:** uma versão nova só sai depois que os testes passam por todos os pedidos que as telas fazem ao Orbitals.

## [1.39.0] - 2026-12-23

### Destaques
- **Recompilações sem o RecompLauncher:** quando sai versão nova, a página do jogo mostra Atualizar. O Orbitals baixa e recompila por trás, sem abrir outro programa, inclusive no Donkey Kong. Seus saves e configurações ficam.
- **Escolha jogo por jogo o que recompila:** marque quais jogos recompilam de novo assim que são atualizados, em Configurações, Biblioteca, Recompilações ou no menu do jogo. Lá também dá para atualizar todas de uma vez.
- **Contas da Epic Games e da GOG:** em Configurações, Biblioteca. A Biblioteca mostra também os jogos que você não instalou, e Instalar abre a loja certa. O login é na página da própria loja.
- **Um cartão por jogo:** o jogo que você tem em mais de uma loja aparece uma vez só. Ao instalar ou jogar, você escolhe a loja.
- **Escanear a biblioteca:** o Orbitals confere suas plataformas de tempos em tempos e diz quantos jogos entraram, quantos não encontrou e quantos são novos na Steam. Escaneie quando quiser e veja o histórico.
- **Tela Nuvem:** veja os mods e os saves guardados na sua conta, por jogo e por aparelho.
- **Conquistas com nível de caçador:** troféus refeitos, e cada conquista abre ao clicar, com raridade, data e a captura do momento. No jogo de PC, a lista aparece também no Guia rápido.

### Modo Console
- **Início novo para todos:** Start abre o Perfil e Select abre as Configurações. Em qualquer seção, B volta ao Início.
- **Abas só com LB/RB ou clique:** as setas não param mais nos botões de aba e caem direto no conteúdo.
- **Página do jogo com abas:** as mesmas em todo jogo, com o número de cada uma. A que não tem nada continua na tela, marcada como vazia.
- **Fundo do jogo ajustado à tela:** a imagem se adapta à resolução do aparelho, sem ficar gigante.
- **Configurações iguais às do modo Desktop:** mesmas categorias, nomes e ordem.
- **Página do jogo na Loja:** ofertas e lançamentos abrem em tela cheia, com as imagens para passar e ampliar.
- **Notícias, Coleções e Capturas mais limpas:** menos botões na tela, contorno inteiro no item escolhido e uma seta de cada lado da captura.
- **Menu de opções do jogo:** rola com o controle, e todas as opções aparecem na tela do ROG Ally.
- **Barra de volume:** quando o aparelho inicia direto no Orbitals, mudar o volume mostra o nível.

### ROG Ally
- **M1 e M2 não param mais:** o Orbitals regrava os dois botões quando um jogo abre ou fecha, na volta da suspensão e quando o Armoury Crate abre ou fecha. Vale para F13 e para Ctrl+Shift+G.
- **Volume no boot em modo Console:** os botões funcionam logo depois de atualizar e voltam sozinhos se pararem.
- **Modo dos analógicos pelo Guia:** a troca é sempre enviada ao controle, e de novo quando o Guia fecha ou um jogo abre.
- **Ícones da Atividade:** voltam ao tamanho certo.

### Modo Desktop
- **Busca em Plataformas e Coleções:** a busca da Biblioteca agora funciona nas duas.
- **Horas por plataforma:** a Steam não fica mais em 0 h.
- **Abrir pasta local do jogo:** volta a funcionar no clique direito e, se a pasta não abrir, um aviso diz por quê.

### Steam e jogos locais
- **Downloads da Steam ao vivo:** porcentagem, velocidade, tempo restante e espaço livre. O download pausado diz por que parou, e o PC não dorme enquanto baixa.
- **Atualizar e desinstalar pela página do jogo:** o botão Atualizar começa o download na hora. Arquivos do jogo que você trocou à mão voltam ao original; se o mod veio pelo Orbitals, ele abre a fila da Steam para não desfazer. Desinstalar mostra quanto espaço libera, e a Steam pede a confirmação final.
- **Fan Games:** nova prateleira para jogos feitos por fãs. No menu de opções de um jogo local, escolha Mover para Fan Games.
- **Atualizador por jogo:** em jogos locais e Fan Games, escolha o arquivo que atualiza o jogo.
- **Avisos de atualização juntos:** vários jogos com versão nova viram um aviso só.

### Melhorias e Correções
- **Som e aviso na hora do print:** com o jogo aberto, o print toca o som e mostra "Captura salva", mesmo feito por outro programa.
- **Janela de novidades mais limpa:** cada item mostra só o essencial, e "Ver detalhes" abre o texto inteiro.
- **Excluir mod ou save:** é um ícone, com uma janela que explica o que acontece antes de apagar.
- **Travada com HD parado:** com uma pasta de jogos num disco desligado ou em repouso, a tela congelava por vários segundos enquanto o Orbitals conferia a pasta. Corrigido.
- **Música:** o YouTube Music abre com a primeira música pausada, em vez de começar sozinho, e as recomendações voltam a aparecer.
- **Atualização do Orbitals:** o app não diz mais que a versão nova está sem pacote quando o pacote existe.

## [1.39.0-nightling.8] - 2026-12-23

### Novidades
- **Recompilações sem o RecompLauncher:** Atualizar e Recompilar rodam por trás, dentro do Orbitals, mesmo com o RecompLauncher aberto. Vale também para o Donkey Kong, que antes abria o programa na tela.
- **Escolha jogo por jogo:** marque quais jogos recompilam de novo assim que são atualizados, em Configurações, Biblioteca, Recompilações ou no menu do jogo, nos dois modos.
- **Recompilar agora:** o botão aparece quando o jogo foi construído por uma versão mais velha que a do pacote. Se faltar o arquivo do jogo original, o Orbitals pede ali mesmo.

### Melhorias e Correções
- **Saves protegidos ao recompilar:** no jogo que roda de uma pasta própria, os saves são copiados antes. Se a compilação falhar, a cópia boa fica guardada e o Orbitals mostra onde ela está.
- **Espaço em disco:** no Donkey Kong, o Orbitals confere o espaço livre antes de começar e diz quanto falta.
- **Jogo em uso:** o jogo não abre pelo Orbitals enquanto é atualizado ou recompilado, e a recompilação não começa com ele aberto.
- **Música ao iniciar:** o YouTube Music abre com a primeira música pausada, em vez de começar a tocar sozinho junto com o Orbitals.

## [1.39.0-nightling.7] - 2026-12-23

### Novidades
- **Página do jogo com abas no modo Console:** as mesmas abas aparecem em todo jogo, como no modo Desktop, com o número de cada uma. A que não tem nada continua na tela, marcada como vazia. LB e RB trocam de aba, e a seta para baixo entra no conteúdo.
- **Contas da Epic Games e da GOG:** em Configurações, Biblioteca, nos dois modos. Depois de entrar, a Biblioteca mostra também os jogos que você não instalou, e Instalar abre a loja certa. O login é na página da própria loja.
- **Um cartão por jogo:** o jogo que você tem em mais de uma loja aparece uma vez só. Ao instalar ou jogar, você escolhe a loja.

### Melhorias e Correções
- **Atualizar jogo da Steam:** o botão agora se chama só Atualizar e começa o download na hora, com o andamento nele mesmo. Se um mod instalado pelo Orbitals trocou arquivos do jogo, ele abre a fila da Steam para não desfazer o mod. Arquivos que você trocou à mão voltam ao original.
- **Aviso falso de atualização nas recompilações:** a página confere na hora se o RecompLauncher já atualizou o jogo, e o botão sai quando a versão nova já está instalada.
- **Recompilação com instalador próprio:** o botão Atualizar abre o RecompLauncher. Antes, ele dava erro.
- **Atualização do Orbitals:** checar as recompilações não gasta mais todas as consultas do GitHub. Isso fazia o app dizer que a versão nova não tinha pacote de atualização.

## [1.39.0-nightling.6] - 2026-12-23

### Novidades
- **Atualizar recompilações pelo Orbitals:** quando sai versão nova, a página do jogo mostra o botão Atualizar. O download roda em segundo plano, seus saves e configurações ficam, e a versão antiga volta se algo der errado.
- **Atualizar todas de uma vez:** em Configurações, Biblioteca, Recompilações, nos dois modos. Lá também dá para ligar ou desligar Compilar depois de atualizar.
- **Fan Games:** nova prateleira para jogos feitos por fãs. No menu de opções de um jogo local, escolha Mover para Fan Games.
- **Atualizador por jogo:** em jogos locais e Fan Games, escolha o arquivo que atualiza o jogo. O botão Atualizar aparece na página dele, com a data da última vez.
- **Avisos de atualização juntos:** vários jogos com versão nova viram um aviso só.
- **Downloads da Steam ao vivo:** a tela mostra porcentagem, velocidade, tempo restante e espaço livre no disco. Os jogos que terminaram ficam na lista com o botão Jogar.
- **Desinstalar jogo da Steam:** nas opções do jogo, nos dois modos. O Orbitals mostra quanto espaço libera, e a Steam pede a confirmação final.
- **PC acordado durante o download:** o PC não dorme enquanto a Steam baixa, e a tela pode apagar. Dá para desligar nas Configurações da tela de Downloads.

### Melhorias e Correções
- **Menu de opções do jogo no modo Console:** o menu rola com o controle, e todas as opções aparecem na tela do ROG Ally.
- **Escolher arquivo em Jogos Locais:** Adicionar .exe e apontar o novo executável de um jogo voltaram a abrir a janela de escolha.
- **Download pausado da Steam:** não aparece mais como baixando. A tela diz por que parou, como falta de espaço ou de internet, e mostra os jogos na fila.

## [1.39.0-nightling.5] - 2026-12-23

### Novidades
- **Configurações iguais nos dois modos:** o modo Console agora tem as mesmas categorias e opções do modo Desktop, com os mesmos nomes e na mesma ordem.
- **Janela de novidades mais limpa:** cada item mostra só o essencial. "Ver detalhes" abre o texto inteiro e, no controle, cima e baixo rolam as notas.
- **Som e aviso na hora do print:** com o jogo aberto, o print toca o som e mostra "Captura salva" no canto da tela, mesmo com Silenciar em jogo ligado. Vale também para prints feitos por outros programas, como a Barra de Jogos, nas pastas de origem das suas capturas. Se o print pelo atalho do Orbitals falhar, ele avisa.
- **Barra de volume no modo Console:** quando o aparelho inicia direto no Orbitals, mudar o volume mostra uma barra com o nível.

### Melhorias e Correções
- **Escanear no lugar de varrer:** o nome mudou em todas as telas.
- **Escanear agora nas Configurações:** a janela com o andamento abre na frente. Se você fechar, o andamento continua no canto e a janela volta com o resultado no fim.
- **Configurações no modo Console:** os avisos saíram do topo. Eles aparecem embaixo e somem sozinhos.
- **Capturas do jogo no modo Console:** a imagem abre com uma seta de cada lado, sem a fileira de botões embaixo.
- **Notícias no modo Console:** A entra na notícia e já para em Ler matéria completa. As setas para os lados só andam entre os botões, para cima e para baixo rolam o texto, e B volta à lista. O contorno da notícia escolhida aparece inteiro.
- **Coleções no modo Console:** o cabeçalho virou uma faixa fina, com metade da altura, sem o botão Voltar, com Editar e capa e Gerenciar jogos no canto do cartão. B volta às coleções.
- **Loja no modo Console:** o contorno do cartão escolhido aparece inteiro.
- **Página do jogo na Loja:** ofertas e lançamentos abrem em tela cheia, com as imagens da Steam para passar uma a uma e ampliar.

## [1.39.0-nightling.4] - 2026-12-23

### Melhorias e Correções
- **M1 e M2 no ROG Ally com Ctrl+Shift+G:** o Orbitals agora grava os botões no controle também para quem usa Ctrl+Shift+G em Botão do Guia. Antes, só valia para quem escolhia F13.
- **M1 e M2 no boot em modo Console:** o Orbitals grava os botões de novo cada vez que o Armoury Crate abre ou fecha durante o boot.
- **Modo dos analógicos pelo Guia:** escolher Controle, Desktop ou Automático sempre envia a troca ao controle, mesmo que o modo já apareça como ativo. O Orbitals envia de novo logo depois que o Guia fecha ou que um jogo abre.

## [1.39.0-nightling.3] - 2026-12-22

### Novidades
- **Início novo para todos no modo Console:** o Início antigo saiu, junto com a opção "Início novo (beta)" das Configurações. Start abre o Perfil e Select abre as Configurações.
- **Abas só com LB/RB ou clique:** as setas não param mais nos botões de aba. O foco cai direto no conteúdo, abaixo delas. Dentro de Biblioteca, Notícias, Loja e Atividade, LT/RT troca as abas internas.
- **B volta ao Início:** em qualquer seção, B volta ao Início. No Início, B leva aos ícones do topo (Amigos, Notificações, Configurações e Perfil).
- **Fundo do jogo ajustado à tela:** a imagem atrás do jogo se adapta à resolução do aparelho no Início e na página do jogo. Quando só existe a capa, ela aparece inteira à direita, sem ficar gigante.

### Melhorias e Correções
- **M1 e M2 no ROG Ally não param mais:** com "M1 e M2 do ROG Ally (F13)" escolhido em Botão do Guia, o Orbitals regrava os botões quando um jogo abre ou fecha, na volta da suspensão, ao abrir o Guia e ao voltar para o Orbitals. Se o controle demorar a aparecer no boot, ele tenta de novo.
- **Volume no ROG Ally vale na hora:** no boot no modo Console, os botões de volume funcionam logo depois de atualizar, sem esperar o próximo login, e voltam sozinhos se pararem.
- **Ícones da Atividade no modo Console:** voltam ao tamanho certo, na Visão geral, na Retrospectiva e nas Sessões recentes.
- **Barra de rolagem:** listas como a de Anotações usam a barra fina do Orbitals.
- **Biblioteca continua na mesma aba:** quando a varredura termina, a tela não volta mais sozinha para Plataformas.
- **Música:** as recomendações do YouTube Music e as músicas do Spotify voltam a aparecer.

## [1.39.0-nightling.2] - 2026-12-22

### Melhorias e Correções
- **Abrir pasta local do jogo:** volta a funcionar no clique direito. Jogo de console abre com o arquivo selecionado, e jogo da Steam abre a pasta de instalação.
- **Aviso quando a pasta não abre:** no modo Desktop, o erro agora aparece no canto da tela com o nome do jogo.

## [1.39.0-nightling.1] - 2026-12-22

### Novidades
- **Varredura da biblioteca:** o Orbitals confere suas plataformas de tempos em tempos e diz quantos jogos entraram, quantos não encontrou e quantos são novos na Steam sem instalar. Um aviso pequeno mostra o andamento; clique nele para ver plataforma por plataforma.
- **Varrer agora e histórico:** comece uma varredura quando quiser e veja o saldo de cada uma. A frequência é de cada conta, em Configurações, Biblioteca.
- **Tela Nuvem:** veja os mods e os saves guardados na sua conta, por jogo e por aparelho.
- **Troféus com nível de caçador:** Platina, Ouro, Prata e Bronze refeitos na tela de Conquistas.
- **Conquista abre ao clicar:** detalhe com ícone, raridade, data e a captura do momento.
- **Conquistas de jogo de PC no Guia rápido:** veja a lista sem sair do jogo.

### Melhorias e Correções
- **Busca na Biblioteca do Desktop:** funciona também em Plataformas e Coleções.
- **Horas por plataforma:** a Steam não fica mais em 0 h; a conta soma as sessões de cada jogo.
- **Ícones certos nas conquistas:** cada conquista mostra a própria imagem, e a plataforma aparece com o logo dela.
- **Excluir mod ou save:** agora é um ícone, com uma janela que explica o que acontece antes de apagar. O que está ativo aparece em verde.
- **Primeira abertura mais ligeira:** o download do gravador de vídeo ficou por último e não atrasa mais os ícones dos jogos locais.
- **Jogo novo nas pastas locais:** a varredura avisa e você escolhe o que entra na biblioteca.

## [1.38.0] - 2026-12-22

### Destaques
- **Conquista da Steam avisada na hora:** o aviso aparece assim que a Steam registra a conquista, com a imagem dela, o troféu e a raridade certos. Várias conquistas juntas saem em ordem, com a platina por último e um som só.
- **O portátil se instala sozinho:** ao abrir o portátil, o Orbitals se instala no Windows, leva seus dados e corrige os atalhos. Seu portátil e os dados dele continuam onde estão. Em pen drive e cartão SD, ele segue portátil como antes.
- **Perfil do jogo e do usuário novos no modo Console:** título, números e botões no alto, e o trailer toca sem som ao lado. O botão Trailer abre em tela cheia com som.
- **Biblioteca do modo Desktop refeita:** abas de Plataformas, Coleções, Favoritos, Todos os jogos, Downloads e Repacks, com visualização em Grade ou Vitrine e uma gaveta para filtrar e ordenar.
- **Anotações nos dois sentidos com o Orbitals Web:** o que você escreve no site aparece no app e no Guia, e o contrário também. A edição mais nova vence.
- **Gravação e clipe dos últimos 30 segundos:** atalhos próprios para gravar e salvar o clipe, funcionando também sem o Explorer. O Orbitals escolhe sozinho o melhor codificador da sua placa de vídeo.

### Modo Console
- **Início novo (beta):** ligue em Configurações, Início. O jogo em foco ganha destaque com tempo de jogo, sessões, save e conquistas.
- **Configurações repaginadas:** visual novo, seletor único de opções e rolagem sem tranco.
- **Direcional mais certeiro:** apertar para baixo leva ao item logo abaixo, mesmo quando ele é largo.
- **Botões do controle só no rodapé de dicas**, que ficou menor.
- **Abertura 3D por plataforma (vem desligada):** mais consoles, com a mídia entrando no aparelho antes do jogo. Ligue nas Configurações.

### Modo Desktop
- **Capas do mesmo tamanho em todas as telas**, ajustadas à largura da janela. Escolha Pequenas, Médias ou Grandes na Exibição da Biblioteca.

### Guia
- **Início do Guia mais compacto**, com as anotações do jogo e o botão Sincronizar agora.
- **Pausar congela só o jogo:** pela opção Pausar do Guia, alguns jogos de PC levavam junto os outros programas abertos no computador. Corrigido.
- **Segurar R3 vale nos dois modos**, e o som ao abrir e fechar ficou mais suave.
- **Som de câmera** em todo print salvo.

### ROG Ally e boot no modo Console
- **Modo dos analógicos no Orbitals:** escolha Controle, Desktop ou Automático pelo Guia ou pelas Configurações, sem depender do Armoury Crate.
- **Armoury Crate abre no boot e continua aberto.**
- **Botões de volume funcionam sem o Explorer.** Vale a partir do login seguinte à atualização.
- **M1 e M2 abrem o Guia sem o Armoury Crate:** escolha "M1 e M2 do ROG Ally (F13)" em Botão do Guia. O Orbitals grava os dois botões no próprio controle, então eles respondem também no boot no modo Console. Eles deixam de fazer o que faziam no Armoury Crate enquanto a opção estiver ligada, e com o Orbitals fechado só voltam ao normal quando o Armoury Crate os regrava.

### Jogos, saves e mods
- **Mods que você já tem:** o Orbitals importa os mods do r2modman, do Thunderstore Mod Manager, do Gale, do Vortex e os que já estão na pasta do jogo, sem mexer em nada disso.
- **Mods de um aparelho para o outro:** ao abrir a página do jogo, o Orbitals pergunta se você quer baixar os mods que enviou de outro aparelho. Por enquanto, só para a conta do dono.
- **Ativar mods ficou mais seguro:** se algo falhar no meio, os arquivos do jogo voltam ao que eram.
- **Memory Card na página do jogo (modo Desktop):** a aba lista as cópias guardadas e deixa restaurar.
- **Memory Card automático:** os saves encontrados são copiados de tempos em tempos quando mudam, e o backup espera você fechar o jogo. As cópias antigas não são apagadas sozinhas.
- **Fundo do jogo com uma imagem sua**, e busca automática no SteamGridDB quando a Steam não tem a arte.
- **Steam da sua conta em todos os aparelhos:** os amigos aparecem sem precisar de chave em cada um.
- **Horas de outro aparelho:** sessões que chegaram antes de o jogo estar na sua biblioteca agora entram no tempo dele.

### Abertura e atualização
- **Abertura mais leve:** várias telas só carregam quando você entra nelas, e o portátil mostra uma tela de carregamento enquanto se prepara.
- **Aberto pela área de trabalho, o Orbitals entra no modo Desktop.** O boot no modo Console continua em tela cheia, e só nele os apps de inicialização abrem junto.
- **Atualização direto pelo GitHub**, com o site como reserva.
- **Versão antiga não toma mais o boot:** os atalhos do portátil antigo passam para a versão atual.

## [1.38.0-nightling.21] - 2026-12-22

### Novidades
- **Conquista da Steam avisada na hora:** o aviso aparece logo que a Steam registra a conquista, sem esperar até 10 segundos.
- **Imagem, troféu e raridade certos no aviso:** o ícone da conquista desce para o disco quando o jogo abre, e a porcentagem de jogadores define ouro, prata ou bronze.

### Melhorias e Correções
- **Várias conquistas juntas:** saem na ordem do desbloqueio, com a platina por último e um som só, o da mais rara. O aviso agora sai de cena com animação.
- **Print e vibração com o aviso:** o print com o aviso e a vibração acontecem quando ele aparece na tela.
- **Nenhuma conquista perdida:** abrir a página do jogo durante a partida não engole mais o aviso, e um jogo aberto pela primeira vez também é acompanhado.
- **Botões de volume no boot console:** aumentar, diminuir e mudo funcionam sem o Explorer. Vale a partir do login seguinte à atualização.
- **Botão do Guia grava a escolha:** a tecla do M1, o botão do controle e a chave do R3 ficam salvos nas Configurações. No boot console sem o Explorer, o M1 e o M2 do ROG Ally ainda não respondem.
- **Versão antiga não toma mais o boot:** no app instalado em pasta, os atalhos do portátil antigo passam para a versão atual e ele vai para a Lixeira.

## [1.38.0-nightling.20] - 2026-12-21

### Novidades
- **Mods entre os seus aparelhos:** na aba Mods do jogo, **Enviar para a nuvem** guarda os mods na sua conta do Orbitals, e no outro aparelho **Baixar e ativar** traz tudo e já deixa ligado. Baixar nunca apaga um mod que só existe no aparelho, e o app avisa antes de trocar o que outro aparelho enviou. Vale no Console e no Desktop. Por enquanto, só para a conta do dono: até 2 GB por jogo e 8 GB no total.
- **Importar do gerenciador:** traz os mods do r2modman, do Thunderstore Mod Manager, do Gale e do Vortex (do Vortex, só os implantados). O Orbitals copia e não altera nada no gerenciador. Se ele usa outra pasta, escolha em **Escolher pasta**.

### Melhorias e Correções
- **Ativar mods ficou mais seguro:** se algo falhar no meio, os arquivos do jogo voltam ao que eram.
- **Ordem dos mods explicada certo:** quando dois mods mexem no mesmo arquivo, vence o de baixo da lista. O Desktop dizia o contrário.

## [1.38.0-nightling.19] - 2026-12-21

### Novidades
- **Perfil do jogo no modo Console, novo:** título, números e botões ficam no alto da tela, e o trailer toca sem som numa janela ao lado. O botão Trailer abre em tela cheia com som. Embaixo, painéis de Conquistas (com a última desbloqueada), Atividade (a semana dia a dia) e Capturas aparecem só quando o jogo tem dado, e atalhos levam a Saves, Mods, Sobre o jogo e Manual.
- **Sobre o jogo vira seção própria:** a ficha do jogo, Atualizar da recompilação, Esconder e a nota da loja ficam juntos ali.
- **Perfil do usuário no modo Console, novo:** vitrine com o avatar, o nível e os botões no topo, e as sessões em uma coluna só.
- **Modo dos analógicos do ROG Ally no Guia e nas Configurações:** escolha Controle, Desktop ou Automático pelo Guia ou pelas Configurações, nos dois modos. No Automático, ele fica em modo controle no Console e dentro dos jogos, e em modo desktop no Desktop do Orbitals e na área de trabalho, com um aviso discreto a cada troca.

### Melhorias e Correções
- **Armoury Crate continua aberto:** o boot no modo Console não encerra mais o Armoury Crate, então os botões M1 e M2 do ROG Ally voltam a funcionar, e o M1 pode abrir o Guia.
- **Direcional do Console mais certeiro:** apertar para baixo leva ao item logo abaixo mesmo quando ele é largo, sem pular para um botão pequeno mais longe.

## [1.38.0-nightling.18] - 2026-12-20

### Melhorias e Correções
- **Som novo ao abrir o Guia:** o Guia por cima do jogo abre com um sopro macio no lugar dos dois cliques secos, e fecha com o mesmo sopro descendo.
- **Som de confirmação do print:** todo print salvo (pelo atalho, pelo Guia, ao desbloquear conquista ou no intervalo automático) toca um obturador curto de câmera, para você saber na hora que deu certo. A notificação continua igual.

## [1.38.0-nightling.17] - 2026-12-20

### Novidades
- **ROG Ally direto no chip (PR 18):** o controle do Ally troca entre Controle, Desktop e Automático direto no hardware, sem depender do Armoury Crate nem do Explorer.
- **Fundos na ficha do jogo (modo Desktop):** agora dá para escolher uma imagem do computador para o fundo ou ícone do jogo, e a busca automática pelo SteamGridDB entra como alternativa quando a Steam não tem fundo (sem nunca substituir uma imagem escolhida manualmente).
- **Histórico de sessões em coluna:** na ficha do jogo (modo Desktop), as sessões recentes agora ficam uma embaixo da outra mostrando duração, conquistas desbloqueadas e prints tirados na sessão.

### Melhorias e Correções
- **Ficha do jogo (modo Desktop):** ações alinhadas ao lado da capa em qualquer largura, tamanho real de jogos locais no disco e dias sem atividade com altura zero no gráfico.
- **Abertura mais leve e navegação mais rápida:** Loja, Capturas, Jogos Locais e Atividade carregam sob demanda ao abrir pela primeira vez; removidas animações de `box-shadow`, `width` e `left` que forçavam pintura a cada quadro e cerca de 600 linhas de CSS sem uso.
- **Padrão visual e traduções:** pesos de fonte ajustados para 400, 500 e 600 e chaves de idioma em inglês atualizadas.

## [1.38.0-nightling.16] - 2026-12-16

### Novidades
- **Anotações no Guia:** com o jogo aberto, o Início do Guia mostra as anotações dele. Dá para ler cada uma e apertar **Sincronizar agora**, que traz o que você escreveu no Orbitals Web e envia as daqui.
- **Anotações nos dois sentidos com o Orbitals Web:** a edição mais nova vence, o que você apaga de um lado some do outro e as imagens do site aparecem no app.
- **Steam da sua conta em todos os aparelhos:** o app usa o Steam ID salvo no seu perfil do Orbitals. Os amigos aparecem sem precisar de chave da Web API em cada aparelho.
- **X no Início abre as notificações:** o A continua abrindo o jogo.

### Correções
- **Imagens da página do jogo:** a capa e os prints não ficam mais ampliados e cortados. A imagem aparece inteira com o fundo desfocado, e os prints de jogos retrô ficam com o pixel nítido.
- **Assistir trailer:** funcionava só com a Prévia de vídeo ligada nas Configurações (vem desligada). Agora o botão sempre procura o trailer. Vídeo baixado toca na própria página com som, e o do YouTube abre no player do Orbitals.
- **Configurações mais fluidas no controle:** descer pela lista não dá mais o tranco de quando a descrição da linha abria.
- **Memory Card na página do jogo (modo Desktop):** a aba dizia "Save ainda não vinculado" mesmo com cópias no Cofre. Agora lista as cópias e deixa restaurar.
- **Memory Card automático:** os saves encontrados são copiados de tempos em tempos quando mudam, e o backup espera você fechar o jogo. As cópias antigas não são apagadas sozinhas.
- **Anotações mais seguras na sincronização:** uma anotação criada ou apagada enquanto a sincronização rodava não se perde mais, e jogos diferentes com o mesmo nome (o mesmo título no NES e no Game Boy, por exemplo) mantêm cada um as suas.
- **Sair da conta** devolve o aparelho à Steam detectada nele.

### Conferir no Ally
- Entrar na conta por e-mail ou por código e conferir os amigos da Steam.
- Sincronizar agora no Guia com uma anotação feita no site.
- Descer pelas Configurações e abrir um trailer.

## [1.38.0-nightling.15] - 2026-12-16

Nova compilação de teste com o mesmo código da Nightling 14. Inclui o Guia compacto, os testes de controle e o Museu com iluminação e prateleiras adaptáveis.

### Cuidados nesta Nightling

- O backup automático do Memory Card pode ignorar alterações em pastas com mais de 251 arquivos ou em subpastas além do terceiro nível. Mantenha uma cópia independente dos saves antes de testar.
- A validação de telas ainda tem dez casos pendentes, incluindo Biblioteca, idioma, controles de navegação e saves.
- Os testes de desempenho identificaram lentidão na navegação e na abertura de telas. A versão estável continua disponível no canal padrão.

## [1.38.0-nightling.14] - 2026-12-16

## Orbitals Game v1.38.0-nightling.14

### Novidades desta versão
- Merge remote-tracking branch 'origin/feat/museu-galeria' into nightling
- feat(guia): compacta as sete abas e integra controles, conquistas e captura
- Merge pull request #16 from mayccoisa/nightling
- feat(nightling): ícones Console, Memory Card recorrente, bandeja, update silencioso, Atividade/Retrospectiva Web e Anotações Desktop
- feat(museu): refina iluminação, miniaturas e estantes adaptáveis do acervo

## [1.38.0-nightling.13] - 2026-12-16

## Orbitals Game v1.38.0-nightling.13

### Novidades desta versão
- chore(nightling): enquadra orcamento estatico em modulos satelites e i18n
- fix(desktop): isola Escape no dropdown de idioma em Configuracoes
- Merge branch 'pr-14' into feat/biblioteca-desktop-filtros
- feat(desktop): polimento Configuracoes, Noticias, Perfil, RECOMP nuvem, guias do jogo, Dados salvos e Tema Oculto
- feat(desktop): barra unica, gaveta Filtrar e ordenar, visualizacoes e FORK_VGRID na Biblioteca
- feat(orbitals): adota Eclipse e sua trilha como abertura padrão do aplicativo

## [1.38.0-nightling.12] - 2026-12-16

## Orbitals Game v1.38.0-nightling.12

### Novidades desta versão
- chore(nightling): enquadra orcamento estatico, i18n en e testes apos merge
- Merge branch 'feat/abertura-por-plataforma' into nightling
- fix(console): RB no 1o aperto, abertura 3D sem pular passos, UI de simbolos, Xenia/RPCS3, BIOS e novos sons
- feat(orbitals): adiciona Mega Drive, SNES, N64 e Xbox 360 na abertura 3D

## [1.38.0-nightling.11] - 2026-12-15

## Orbitals Game v1.38.0-nightling.11

### Novidades desta versão
- chore(nightling): enquadra orcamento estatico, i18n en e testes apos merge das PRs #10 e #12
- Merge remote-tracking branch 'origin/feat/console-settings-ps5' into nightling
- Merge remote-tracking branch 'origin/feat/abertura-por-plataforma' into nightling
- feat(console-settings): redesign estilo PS5 com seletor unificado e bandeiras SVG
- docs(orbitals): mostra carcaça, encaixe e comandos dos quatro consoles de mesa
- feat(orbitals): modela e refina a abertura do PS3, PS4, Master System e Xbox clássico
- docs(orbitals): atualiza capturas dos cinco aparelhos no Electron
- feat(orbitals): adiciona PS1 e GBA e refina a abertura dos cinco consoles
- docs(orbitals): registra a revisão de fidelidade visual na skill de abertura 3D
- feat(orbitals): anima a entrada do UMD no PSP e do cartucho no Switch original
- docs(orbitals): registra a skill de modelagem e animação de consoles
- feat(ps2): refina o modelo 3D, o encaixe do DVD e o progresso da abertura
- Abertura por plataforma: cena do PS2 com o disco entrando (atras de flag)

## [1.38.0-nightling.10] - 2026-12-15

## Orbitals Game v1.38.0-nightling.10

### Novidades desta versão
- fix(console): corrige navegação cima/baixo no Início, fundo em trilhos, barra na Vitrine e tamanho dos cards de Plataformas

## [1.38.0-nightling.9] - 2026-12-15

### Início novo mais leve, Biblioteca › Apps e notificação translúcida
- **Destaque do Início novo (`ui.homeFoco`) suavizado e em linha única:** tipografia mais leve (peso `600`/`500`, sem distorção horizontal), título travado em 1 linha com reticências para nunca empurrar a fileira para baixo, apenas a tag de plataforma no topo e barra translúcida única com divisores para **Tempo de jogo · Sessões · Última sessão · Conquistas** (com ícone de troféu), posicionada mais abaixo para valorizar a arte de fundo.
- **Seletor de abas sempre arredondado:** anel de foco concêntrico mais fino (`1,5 px`) acompanhando o formato pílula da barra superior sem cantos quadrados.
- **Música e Social dentro de Biblioteca › Apps:** YouTube Music, Spotify, Discord e Avançado movidos para a nova aba **Apps** na Biblioteca (Console e Desktop), removendo o ícone de Música do topo.
- **Notificações translúcidas com avatar do usuário:** liberados os domínios de avatar da Steam no CSP do toast (com fallback automático de iniciais em erro de rede) e atualizado o fundo para vidro fosco translúcido.

## [1.38.0-nightling.8] - 2026-12-15

## Orbitals Game v1.38.0-nightling.8

### Novidades desta versão
- merge: boot em estágios (3D depois da 1ª pintura, entrada com cache de compilação, gerenciadores sob demanda)
- perf(boot): 12 gerenciadores do fork nascem no primeiro uso
- perf(boot): entrada do main liga o cache de compilação do Node
- perf(boot): bloco 3D carrega depois da 1ª pintura
- docs(perf): análise do boot em estágios e ferramentas de diagnóstico do boot

## [1.38.0-nightling.7] - 2026-12-14

### Armoury Crate abre no boot console
- **Armoury Crate travado sem janela:** ativado logo depois do login, o Armoury Crate subia e travava sem nunca mostrar a janela. Agora o Orbitals espera a janela; se o processo ficar sem janela (ou o Windows devolver 0x80040900 ou 0x8027025A), encerra só o Armoury Crate, sem mexer nos serviços dele, e tenta de novo. São até 3 tentativas em cerca de 2 minutos, cada uma registrada no log.
- **Primeira tentativa mais tarde:** no boot console, os apps da Microsoft Store abrem 30 s depois da janela do Orbitals (`storeAppBootDelaySec` no `console-boot.json`). O Lossless Scaling e outros apps comuns continuam abrindo na hora.
- **Sem roubar o jogo:** se você já abriu um jogo enquanto isso, o Armoury Crate abre em segundo plano, sem vir para a frente.

### Abertura mais certa e mais rápida
- **Aberto pela área de trabalho, o Orbitals abre em Modo Desktop**, em janela. A escolha "Abrir o Orbitals em" agora vale só para essa abertura e vem em Desktop. O boot console do Windows continua entrando no Modo Console.
- **Armoury Crate, Lossless Scaling e os outros apps de inicialização só abrem no boot console.** Abrindo pela área de trabalho, o Orbitals não abre mais nenhum deles.
- **O Orbitals portátil mostra uma tela de carregamento** enquanto se prepara, em vez de passar vários segundos sem nada na tela.
- O registro de problemas passa a dizer qual etapa da abertura ficou lenta, para as próximas correções de velocidade.

### Início novo no Modo Console (beta)
- **Nova opção em Configurações, Início: "Início novo (beta)".** O jogo em foco ganha destaque com tempo de jogo, sessões, média por sessão, última sessão, save, conquistas e os últimos 14 dias. Só a fileira de jogados recentemente fica na primeira tela; notícias e o resto ficam logo abaixo.
- Com a opção ligada, o perfil fica à esquerda do topo e as seções no centro. **Start abre o Perfil e Select abre Configurações.** LB e RB trocam só entre Início, Biblioteca, Notícias e Loja; dentro do Perfil, trocam as abas dele.

### Modo Console mais limpo
- **Os botões do controle aparecem só no rodapé de dicas**, nunca mais no topo nem dentro das abas e botões das telas.
- O rodapé de dicas ficou menor.

## [1.38.0-nightling.6] - 2026-12-14

### Gravação nativa sem Explorer, GPU automática e modal de atualização mais limpo
- **Atalhos globais de gravação e clipe de 30s:** novos atalhos configuráveis nas Configurações de Capturas para gravar/parar (`Ctrl+Shift+F11`) e salvar os últimos 30 s (`Ctrl+Shift+F10`), com toast sobre o jogo em tela cheia, atualização ao vivo no Guia e organização automática do `.mp4` por jogo.
- **Detecção automática de codificador de GPU (`nvenc` → `amf` → `qsv` → `libx264`):** testa os codificadores disponíveis no FFmpeg uma única vez e guarda o escolhido em `video-recorder.json`, com perfil validado para `h264_amf` no ROG Ally X e fallback automático para o próximo codificador em caso de falha.
- **Captura via Desktop Duplication (`ddagrab`):** captura a tela a ~60 fps reais com `hwdownload,format=bgra` tanto na gravação contínua quanto no buffer de replay, caindo para `gdigrab` automaticamente se necessário.
- **Modal de atualização mais proporcional (Console e Desktop):** cabeçalho mais enxuto, marca e título na escala do app e botões do rodapé proporcionais.

## [1.38.0-nightling.5] - 2026-12-14

## Orbitals Game v1.38.0-nightling.5

### Novidades desta versão
- fix(console-boot): remove detached do PowerShell e adiciona --activate-app no guardião

## [1.38.0-nightling.4] - 2026-12-14

## Orbitals Game v1.38.0-nightling.4

### Novidades desta versão
- fix(console-boot): ativa apps UWP com AO_NOERRORUI, EnumWindows e trava de foco

## [1.38.0-nightling.3] - 2026-12-14

### Atualização direta pelo GitHub público
- **Atualizador direto sem token:** o Orbitals agora consulta a API pública do GitHub diretamente mesmo sem token configurado, mantendo o site apenas como fallback em caso de falha ou limite de requisições.

## [1.38.0-nightling.2] - 2026-12-14

### Correções da Nightling
- **Abertura no Modo Desktop pelo atalho do Windows:** removida a trava que forçava o Modo Console em toda abertura; agora o atalho da área de trabalho abre em Modo Desktop por padrão (respeitando *Configurações › Modo ao abrir*), enquanto o boot console (`--console-shell-boot`) continua abrindo direto no Modo Console em tela cheia.
- **Vitrine da Biblioteca suave e sem corte no topo (Console e Desktop):** substituída a animação de largura dos cards (que fazia toda a fileira pular ao navegar para esquerda/direita) por largura fixa + escala suave na GPU (`transform`) e rolagem horizontal limpa sem cortar o topo.
- **Armoury Crate SE e apps da Store no ROG Ally:** checagem de "já aberto" agora exige o executável exato com janela visível (incluindo `ApplicationFrameHost`, evitando falso positivo com `UserSessionHelper`/`Service` ou processo suspenso); ativação passa a usar `AO_NOERRORUI | AO_NOSPLASHSCREEN` (`0x6`) e registra `explorer`, `killed`, `code` e `stderr` no log.

## [1.38.0-nightling.1] - 2026-12-13

### Primeira versão Nightling
- **Biblioteca do Modo Desktop repaginada no padrão do Console:** novas abas *Plataformas*, *Coleções*, *Favoritos*, *Todos os jogos*, *Downloads* e *Repacks*; cards 1:1 de plataformas com arte desfocada, logo oficial colorido, total de horas no ano à esquerda e contador de jogos à direita; alternância entre *Grade* e *Vitrine*; e capas 3:4 limpas com conquistas e ações rápidas no hover (*Jogar* e *Favoritar*).
- **Abertura em constelação e novidades remodeladas:** nova animação de entrada do logo em constelação que se liga e forma o símbolo do Orbitals, e card de novidades redesenhado na mesma linguagem visual.
- **Lançamento no Desktop no modelo do Console + "Jogando agora":** abrir um jogo no Desktop agora usa a tela de carregamento limpa do Console, exibe o indicador *Jogando agora* no cartão e bloqueia duplicidade com *Já está em execução*.
- **Conquista sempre visível + Silenciar em jogo no Console:** avisos de conquista passam a aparecer mesmo com Não perturbe ativo (respeitando o interruptor próprio), e o Console ganha o ajuste *Silenciar em jogo* preservando o foco.
- **Guia segurando R3 nos dois modos:** o interruptor *Abrir o Guia segurando R3* agora vale tanto no Modo Console quanto no Modo Desktop.
- **Capa sem imagem com tamanho uniforme:** cartões sem arte na Home e na Biblioteca agora mantêm exatamente o mesmo tamanho das demais capas.

## [1.37.0] - 2026-12-13

### Versões Nightling (opcional)
- **Nova opção em Configurações, Atualizações: "Participar das versões Nightling".** Quem liga recebe as melhorias antes de todo mundo, em versões mais novas que podem ter mais falhas. Vem desligada: quem não liga continua só nas versões estáveis.
- Vale nos modos Desktop e Console. Desligar passa a valer a partir da próxima versão estável.

## [1.36.4] - 2026-12-12

### Home e Biblioteca do Desktop mais limpas
- **Em destaque agora tem o mesmo tamanho de capa da fileira Voltar a jogar**, com até 6 jogos, alinhados na mesma grade.
- **A plataforma aparece como ícone, não como tag de texto:** na Home e na Biblioteca (aba Todas), cada capa mostra o logo da plataforma (Switch, PS2, 3DS, Steam, Recomp...). O nome continua ao passar o mouse.

## [1.36.3] - 2026-12-10

### Guia (R3) sem travar jogos de PC e envio opcional de sessões curtas
- **Segurar R3 para abrir o Guia em jogos da Steam/PC não trava mais o console:** o Guia não congela mais jogos de PC automaticamente com `NtSuspendProcess` ao abrir (evitando o travamento em tela cheia no ROG Ally). Emuladores com tecla de pausa nativa continuam pausando normalmente, e a pausa manual pelo Guia agora tira o foco do jogo antes de suspender e garante a retomada ao fechar.
- **Sessões menores que 5 minutos na nuvem por escolha sua:** sessões curtas continuam apenas locais por padrão, mas agora você pode enviá-las para a sua conta clicando em **Enviar para a nuvem** no Resumo da Sessão (ao encerrar o jogo) ou em **Enviar à nuvem** direto na lista de Atividades, tanto no Modo Desktop quanto no Modo Console.

## [1.36.2] - 2026-12-10

### Armoury Crate abrindo de verdade no boot console
- **Armoury Crate (ROG Ally) abre junto com o Orbitals no modo console:** o app da Microsoft Store agora é aberto pelo ativador do próprio Windows, que funciona sem o Explorer. O Orbitals confere se ele ficou aberto e tenta mais uma vez se não ficou.

## [1.36.1] - 2026-12-09

### Ajustes para o ROG Ally e telas menores
- **Barra da Biblioteca em tela pequena:** no Ally (e em qualquer tela de ~1280 px) as abas não espremem mais nem quebram em várias linhas; Atualizar e Museu ficam só com o ícone.
- **Armoury Crate e Lossless Scaling abrem junto no boot console:** quando o Orbitals liga no lugar do Windows, ele encontra esses dois apps no PC e já os coloca ligados em *Apps que iniciam junto*, sem você selecionar nada. Se tirar um da lista, ele não volta.
- **Apps em pastas com espaço no nome** (como `C:\Program Files\...`) voltaram a abrir junto com o Orbitals e ao voltar para o Desktop.
- **Museu 3D com coleção grande não fica mais todo preto:** a estante se alarga para caber em proporção de tela, e a névoa e a câmera acompanham o tamanho dela.

## [1.36.0] - 2026-12-09

### Jogos Locais: biblioteca que se cuida sozinha
- **Tela de Jogos Locais repaginada em três abas:** *Biblioteca* (os seus jogos, com selo de quem sumiu ou mudou de lugar), *Pastas* (pastas monitoradas e opções) e *Logs da biblioteca*.
- **Achar jogo que mudou de pasta ou de HD:** se você renomeia a pasta ou move o jogo para outro disco, o Orbitals encontra o lugar novo e corrige o caminho mantendo o tempo jogado e a capa. Quando não tem certeza, mostra a sugestão para você confirmar no painel **Corrigir jogos**, ou você aponta o `.exe` na mão.
- **Desinstalado:** jogo que você removeu do PC pode ser marcado como *Desinstalado*. Ele fica acinzentado na biblioteca, sai da lista de problemas e guarda o tempo jogado e a capa para quando voltar.
- **Conferência semanal:** uma vez por semana, em segundo plano e nunca com jogo aberto, o Orbitals confere se os jogos continuam no lugar. O que tem certeza ele corrige sozinho; o resto vira o aviso *"X jogos locais precisam de atenção"*, com o atalho **Corrigir**.
- **Logs da biblioteca:** cada conferência fica registrada com o resultado de Jogos Locais, de cada emulador e da Steam (novos, que mudaram de lugar, corrigidos e que sumiram). Também está em *Configurações › Biblioteca*.
- **Jogo que mudou de lugar não aparece mais como "novo"** na busca de jogos.

## [1.35.1] - 2026-12-09

## Orbitals Game v1.35.1

### Melhorias e ajustes desta versão
- **Perfil ao iniciar (entrar direto ou perguntar toda vez):** nova opção **Perfil ao iniciar** nas Configurações do Modo Console (*Conta e nuvem*) e do Modo Desktop (*Perfis e conta*), permitindo escolher um perfil para entrar direto ao abrir o Orbitals ou manter a pergunta *Quem vai jogar?* toda vez.
- **Troca Console ↔ Desktop sem perguntar perfil novamente:** sair do Modo Console para o Desktop (ou vice-versa) mantém o perfil ativo sem reabrir *Quem vai jogar?* (mesmo quando o Explorer inicia no PC) e mantém a barra lateral do Desktop sincronizada com a conta atual.
- **Destaques do Início no Desktop em grade de 5 cards:** os 5 jogos ranqueados por atividade, favoritos e horas jogadas agora aparecem lado a lado na seção **Em destaque**, no mesmo formato limpo de cards da biblioteca.
- **Museu 3D muito mais leve e com melhor aproveitamento da estante:** pool de 3 SpotLights no Windows, culling de prateleiras/caixas/lacres distantes, geometria mais leve (`segments` 2/1), sombras só na prateleira ativa e escala nativa `1.0×` (~7–12 ms/frame). Consoles menores dividem até **2 compartimentos por prateleira** com divisória de madeira, e consoles gigantes se dividem automaticamente pela largura física real com navegação contínua entre fileiras.
- **Tela de Jogos Locais com barra lateral estilo Configurações de Console:** cabeçalho enxuto com botão único **`+ Adicionar`** (dropdown com **Adicionar executável (.exe)** e **Escanear pasta…**, atalho **`Y`** no controle e foco preso no menu) e navegação lateral estilo PS5 (*Jogos* + *Configurações*) com `↑`/`↓`, `←`/`→` e `LB`/`RB`.

## [1.35.0] - 2026-12-09

## Orbitals Game v1.35.0

### Novidades desta versão
- **Museu 3D resgatado no Console e no Desktop:** acesso direto ao Museu 3D pela barra da Biblioteca no Modo Console e pela barra lateral do Modo Desktop, entregando o foco ao Museu e voltando exatamente de onde você parou ao sair.
- **Nova categoria nativa "Som" nas Configurações do Console + áudio Xbox e música de fundo corrigidos:** configure efeitos sonoros, estilo dos sons (`Console (Xbox)` padrão, Aero, Instrumento, etc.), volume dos efeitos, música de fundo (`Drift`, `Night`, `Glow`, `Sua música`, `Desligada`), volume da música, som ambiente do Museu e dispositivo de saída ao vivo, sem sair do Modo Console.
- **Clique direito nos jogos do Modo Desktop + modal "Editar jogo" + Abrir pasta do jogo:** clique com o botão direito em qualquer cartão de jogo para jogar, favoritar, abrir a nova modal de edição rápida (nome, status, capa e visibilidade) ou abrir a pasta local do jogo — opção também adicionada dentro do Perfil do Jogo no Console e no Desktop (Local, Steam, Recomp e ROMs).
- **Consoles e emuladores agrupados em subtelas + Atualizar biblioteca:** cada console aparece como 1 linha navegável nas Configurações, abrindo sua subtela com seletor de emulador, pasta de jogos e botão **Atualizar pasta**; botões de **Atualizar biblioteca** (varrer tudo) e **Atualizar jogos** por plataforma disponíveis na Biblioteca do Console e do Desktop.
- **Tela de Jogos Locais redesenhada no padrão Orbitals:** removidos o banner redundante e a paleta verde-petróleo antiga; grade mais ampla com 7–9 colunas, capas padrão Orbitals sem ícone do `.exe` e selos de HD discretos.
- **Validador de emuladores refinado em hardware real:** `Project64.exe` (N64) não é mais confundido com RetroArch; `shadPS4QtLauncher.exe` (PS4) e `lichii.exe` (Switch 2) reconhecidos como válidos; detecção automática de versão pela pasta do emulador (`v2.4.0`, `v3.0`, etc.) e suporte a caminhos OneDrive/Documents na busca de hotkeys.

## [1.34.0] - 2026-12-08

## Orbitals Game v1.34.0

### Novidades desta versão
- **Combos de controle por perfil para emuladores (ex.: `LT + X` salvar, `LT + Y` carregar):** grave combinações de botões e gatilhos (`LT`/`RT`) direto pelo controle para cada perfil; durante o jogo, o Orbitals dispara automaticamente a tecla do emulador via XInput com pulso leve de vibração, sem precisar abrir o Guia nem tocar no teclado.
- **Sincronização real com os arquivos dos emuladores:** lê os atalhos já configurados e grava alterações de volta com backup seguro (`.orbitals.bak`) em RetroArch (`retroarch.cfg`), PCSX2 (`PCSX2.ini`), DuckStation (`settings.ini`), Dolphin (`Hotkeys.ini`), Azahar/Citra e Eden/Yuzu (`qt-config.ini`).
- **Nova tela de Atalhos do Emulador (1 por vez) + emblemas em todas as telas:** visual Obsidian limpo sem scroll em 720p, emblema oficial de cada console/emulador nas Configurações (Desktop e Console) e no Onboarding, keycaps e botões pílula.
- **Validador real de emulador e pasta de jogos:** mostra em tempo real se o executável e a pasta de ROMs são válidos, quantos jogos compatíveis foram encontrados ou se a pasta está vazia/ausente.
- **Versão instalada e atualização silenciosa de emuladores:** exibe a versão instalada de cada emulador e permite atualizar direto pela fonte oficial (com verificação SHA-256) preservando `bios/`, `memcards/`, `inis/`, `saves/` e configurações.
- **Botão "Atualizar jogos" dentro da plataforma:** reescaneie os jogos de qualquer emulador diretamente pelo cabeçalho da plataforma tanto no Modo Console quanto no Modo Desktop.

## [1.33.0] - 2026-12-08

## Orbitals Game v1.33.0

### Novidades desta versão
- **Vitrine de Plataformas redesenhada em tela única:** fita horizontal limpa com ícones de quantidade de jogos e tempo jogado, destaque para o jogo mais jogado da plataforma e mini-capas de últimos jogados.
- **Contador de FPS estilo ROG Ally com painel completo em 3 cards:** apertar o botão do contador no Guia alterna entre desligado, FPS simples, faixa compacta e painel vertical detalhado exibindo nome da GPU e CPU, uso, temperatura, clock, VRAM/RAM e gráfico de frametime.
- **Rota de escape de emergência para jogos travados (`LB + RB + View + Menu` por 3s):** detectado direto no XInput mesmo com o jogo congelado em tela cheia ou o Guia sem foco — vibra o controle, mata o processo na hora e devolve o foco ao Orbitals, além da opção **Forçar encerramento do jogo** no Guia.
- **Ações de emulador no Guia e remapeamento de atalhos:** salve/carregue estado, troque de slot e ative Acelerar direto pelo Guia em jogo, com remapeamento configurável por emulador nas Configurações (Console e Desktop).
- **Temas raros (Aureum Rift e Matrix Terminal) corrigidos no Modo Console:** especificidade e tokens reais corrigidos para transformar cores, fontes e foco de verdade ao ativar um evento de sorte.
- **Perfil mais limpo e aba Atividade corrigida no Console:** aba Atividade carrega corretamente com botão **Tentar novamente** em caso de erro; Hero do Perfil sem o bloco "Em destaque agora", com botão único **Editar perfil**, KPIs proporcionais e selo "Nuvem" ajustado.

## [1.32.0] - 2026-12-08

## Orbitals Game v1.32.0

### Novidades desta versão
- **Conquistas no Modo Guia (estilo console):** layout de 2 colunas em jogo com pílulas (`Todas`, `Conquistadas`, `Pendentes`), foco sólido de alto contraste no controle, raridade e troféus metálicos, botão **Buscar guia no navegador** para conquistas pendentes e prévia/lightbox do print salvo nas conquistas desbloqueadas.
- **Abertura instantânea com tela de carregamento:** ao clicar no atalho do Orbitals, uma tela de carregamento aparece na hora enquanto a biblioteca inicia, evitando cliques repetidos.
- **Modal de encerrar / Modo Desktop redesenhada:** novo visual Console Obsidian com opções verticais claras e contraste corrigido no foco do controle e do mouse.

## [1.31.1] - 2026-12-07

## Orbitals Game v1.31.1

### Novidades desta versão
- fix: updater mantém Modo Console (markUpdaterRestart), avatares Steam na CSP, Amigos responsivo, pílula discreta e toast de sync Steam

## [1.31.0] - 2026-12-07

## Orbitals Game v1.31.0

### Novidades desta versão
- feat: feedback de segundo plano, temas raros (Lucky Day), 3 modelos de perfil, animações e glifos em Aparência

## [1.30.1] · 2026-12-07

### Correções nas Configurações (Console e Desktop)
- **Feedback sempre visível nas Configurações do Console:** o aviso de andamento e conclusão agora fica fixo no topo da tela, em vez de escondido no fim da rolagem.
- **Procurar atualizações no Console:** quando encontra uma versão nova, já abre direto a tela de atualização (como no Desktop).
- **Atualizar jogos da Steam e Criar atalhos:** agora sempre executam e mostram retorno claro nos dois modos (inclusive com fallback direto quando o módulo de downloads não está carregado e aviso claro na versão portátil).
- **Botões sem ação silenciosa:** Downloads da Steam, Jogos Locais, Memory Card, Troca de perfil, Música, Registro de alterações e Sincronizar na nuvem só fecham Configurações quando o destino existe e sempre avisam em caso de indisponibilidade ou conta desconectada.

## [1.30.0] · 2026-12-07

### Novo onboarding completo e boas-vindas
- **Escolha como quer abrir o Orbitals:** logo no primeiro passo você escolhe entre **Modo Console** (tela cheia para TV e controle) ou **Modo Desktop** (janela para mouse e teclado), e o app abre no modo escolhido ao terminar.
- **Tudo configurado na entrada:** Jogos de PC (lojas, pastas de jogos locais e RecompLauncher), Consoles e emuladores, Contas e Nuvem (Orbitals Hub por código ou e-mail, Steam Web API e RetroAchievements) e Controle e Extras (desenho dos botões, estilo de aviso de conquista, pasta de capturas, automações e atalhos).
- **Conheça o Orbitals:** etapa visual com capturas reais explicando o que cada parte do produto faz, sempre acessível depois em Configurações.
- **Checklist pós-entrada e dicas rápidas:** instalações novas ganham um checklist discreto no Início para completar o que ficou opcional e dicas rápidas na primeira visita às 5 áreas principais (Guia, Biblioteca, Memory Card, Capturas e Conquistas).
- **Carregamento visível da biblioteca:** durante a montagem inicial da biblioteca, o assistente mostra spinner, barra de progresso e o que está sendo escaneado.

### Controle, som e usabilidade
- **Botão que abre o Guia configurável:** nova tela em Configurações → Controle (nos dois modos) e no onboarding para escolher qual botão do controle (R3, L3, View/Select, Start+View, LB+RB ou só o botão Guia/Xbox — com detecção ao vivo do controle) e qual tecla abrem o Menu do Guia.
- **Som de navegação do Xbox de verdade:** o perfil de som Xbox agora toca cliques curtos, secos e táteis próprios de console, em vez de cair no som genérico.
- **Botão de Favorito bem distinto:** jogos favoritados agora aparecem com estrela preenchida e destaque dourado nos modos Console e Desktop.
- **Fechar o Orbitals nas Configurações do Console:** nova opção em Sistema → Sair para encerrar o app direto pelas Configurações.
- **Instalador Windows (.exe):** além da versão portátil, o build passa a gerar um instalador onde você escolhe a pasta de instalação.

## [1.29.0] · 2026-12-07

### App instalado e atalhos
- **Criar atalhos:** em Configurações, Atualizações, nos dois modos, um botão cria o atalho do Orbitals na Área de Trabalho e no Menu Iniciar, mesmo que você tenha apagado o anterior.
- **App instalado em pasta:** o Orbitals pode ser instalado numa pasta própria, abre mais rápido e aparece com o nome e o ícone certos no Gerenciador de Tarefas. A atualização automática traz o pacote certo para esse formato.
- **Atalho na primeira abertura:** na versão portátil, o atalho da primeira abertura volta a ser criado.

### Correções
- **Console sem a estante antiga:** ao abrir o app, ao abrir um jogo e nas Configurações antigas, o fundo agora é sempre o do Orbitals.
- **Aviso quando o Console não carrega:** em vez da tela antiga, um aviso com Tentar de novo e Ir para o Desktop.
- **Trocar o idioma no Desktop** não leva mais para o Modo Console.

## [1.28.0] · 2026-12-06

### Português e inglês
- **Escolha o idioma:** o Orbitals agora funciona em português e em inglês, nos dois modos e no primeiro acesso. Na primeira abertura ele segue o idioma do Windows, e dá para trocar em Configurações.
- **Novidades nos dois idiomas:** as notas de cada versão aparecem no idioma que você escolheu.

### Correções
- **Som do Xbox de verdade:** o som do Xbox ao trocar de aba e selecionar agora toca. Antes a escolha ficava gravada, mas o app seguia tocando o Aero.
- **Boot de console sobrevive à atualização:** depois de atualizar, o Orbitals volta no modo otimizado, sem abrir o Explorer e o Gerenciador de Tarefas.
- **Reabrir com o jogo aberto:** abrir o Orbitals de novo durante um jogo abre o Guia.
- **Horas certas:** o tempo em que o jogo está atualizando ou carregando antes de abrir não conta mais como hora jogada, e jogar em janela antes de ir para tela cheia não perde tempo.
- **Configurações sem página em branco:** Nuvem, Conquistas, Memory Card e Modo Console abrem certos ao trocar entre eles e ao reabrir as Configurações.
- **Desfazer a atualização no Modo Console** espera a cópia terminar antes de abrir o app.
- **Botões do Console sem o símbolo do controle:** Jogar, Favorito, Opções e Testar no jogo ficam só com o texto. O símbolo aparece no rodapé.

### Modo Desktop
- **Sempre a página nova do jogo:** abrir um jogo pelo atalho do teclado, pelo controle, pela Prateleira 3D, pela Atividade ou pelos Jogos Locais agora leva à página nova do jogo, não mais à tela de detalhes antiga.
- **Buscar capa na web:** em Trocar capa, nos jogos de PC o Desktop agora busca capa, ícone e fundo na internet, com prévia e resolução, como o Modo Console, e a capa nova aparece na hora. O arquivo do PC continua como opção, e é o caminho nos jogos de emulador.

### Modo Console
- **Sugestões de coleção numa janela própria:** a aba Coleções mostra só as suas coleções, e o botão Sugestões abre as ideias com Aplicar e Ignorar.
- **Visão Vitrine nas plataformas:** além da grade, uma vitrine com a arte do último jogo, total de jogos, horas e última sessão. Troca pelo botão Visão ou pelo X.
- **Notícias sem o retângulo branco** de foco no texto da matéria.
- **Chave da Steam guardada:** a chave da Steam Web API não se perde mais enquanto a tela atualiza.
- **Capas dos Repacks** carregam do cache do PC.

### Mais leve
- **Abertura mais leve:** o Memory Card só carrega quando você abre a tela.

## [1.27.0] · 2026-12-06

### Jogos da Steam que você tem, mesmo sem instalar
- **Não instalados na Biblioteca:** os jogos da sua conta Steam que não estão neste PC entram na Biblioteca com a capa apagada e o selo "Não instalado", no Desktop e no Console.
- **Mostrar não instalados:** cada biblioteca tem o próprio controle, no cabeçalho perto da ordenação. Começa desligado e cada biblioteca lembra a sua escolha, por perfil.
- **Não instalados no Console:** dentro da biblioteca, o botão Menu ou a tecla M mostra e esconde os jogos não instalados.
- **Início só com o que dá para jogar:** Início e Continuar jogando seguem mostrando apenas os jogos instalados.
- **Quantos estão instalados:** o card de cada biblioteca mostra quantos jogos estão instalados, como "31 de 34 instalados", e quantos são novos.
- **Selo Novo:** jogo comprado, instalado pela primeira vez ou ROM nova ganha o selo Novo, que some ao abrir o jogo ou em 14 dias. A primeira importação de uma loja ou de um console não marca nada.
- **Instalar pela Steam:** a página de um jogo não instalado tem o botão Instalar, que abre a Steam direto na instalação.
- **Instalar no Console:** no Modo Console, a página do jogo não instalado também tem Instalar, e a dica do botão fica no rodapé.
- **Jogos não instalados nas Configurações:** em Configurações, Biblioteca, uma linha por biblioteca com a contagem e o mesmo interruptor de dentro da biblioteca.
- **A mesma escolha no Console:** a seção Jogos não instalados também está nas Configurações do Console, pelo controle.

## [1.26.0] · 2026-12-06

### Perfil e Configurações completas no Modo Desktop
- **Perfil no Desktop:** seu avatar e nome ficam no topo do menu e abrem a página do perfil, com horas, sessões, troféus, capturas, cofre e os jogos mais jogados.
- **Trocar de perfil:** quem vai jogar se escolhe na própria página do perfil, e dá para editar o nome e trocar o avatar.
- **Consoles e emuladores à vista:** em Configurações, Biblioteca mostra cada console com o emulador e a pasta de jogos, e cada um se troca na própria linha.
- **Emulador primeiro, jogos depois:** ao escolher o emulador de um console sem jogos, o Orbitals já pede a pasta de jogos e busca os jogos na hora, no Desktop e no Console.
- **Conquistas nas Configurações:** RetroAchievements, Steam, login nos emuladores e os avisos de conquista e de amigos numa seção só.
- **Controle, Saves e Perfis:** seções novas em português, sem passar pelo painel antigo.
- **Menu mais enxuto:** Plataformas virou Biblioteca e a seção Fixados saiu do menu.
- **Organizar capturas grava de novo:** no Desktop, a opção de organizar capturas voltou a salvar a escolha.
- **Atualização em qualquer aparelho:** aparelhos sem login no GitHub, como o ROG Ally, voltam a encontrar a versão nova.

### As mesmas Configurações no Modo Console
- **Consoles e lojas no Console:** pasta de ROMs, emulador de cada console e as lojas de PC agora se ajustam nas Configurações do Console, pelo controle.
- **Contas de conquistas pelo controle:** usuário e chave do RetroAchievements e da Steam se digitam no teclado na tela, e a chave aparece mascarada.
- **Recompilações no Console:** pastas e programa das recompilações ajustáveis sem sair do Modo Console.
- **Iniciar como console e Game Boost gravam:** as duas opções voltaram a salvar a escolha nos dois modos.
- **Capturas gravam no Console:** a pasta de destino e a organização das capturas voltaram a salvar.

## [1.25.0] · 2026-12-05

### Modo Desktop repaginado
- **Plataformas mais bonitas:** grade em três colunas com os logos das plataformas no mesmo tamanho, e Toda a Biblioteca em primeiro.
- **Voltar sem rodeio:** os botões de voltar mostram só a seta e Voltar, sem o nome da tela de destino.
- **Menu lateral e Início:** o item aberto fica em destaque claro e o Início abre com o jogo da vez em evidência.
- **Biblioteca mais limpa:** ordenação em botões lado a lado, filtros em chips e o nome curto da plataforma no canto da capa, sem cortar.
- **Notícias em destaque:** a notícia mais recente abre grande e as outras seguem em lista.
- **Página do jogo:** abas, números do jogo numa faixa só e Sua cópia com Tenho e Falta.
- **Configurações mais claras:** escolha entre Console e Desktop em botões lado a lado e um botão neutro para abrir o Modo Console.
- **Conquistas, Atividade e Capturas:** o mesmo cabeçalho do resto do Desktop, filtros em chips e capturas agrupadas por dia.
- **Loja:** conectar a Steam virou uma faixa com a ação e as abas mostram quantos itens cada uma tem.

## [1.24.0] · 2026-12-05

### Amigos da Steam no Modo Console
- **Amigos da Steam no topo:** um ícone ao lado do sino mostra quantos amigos estão online e abre a lista com quem joga o quê.
- **Amigos jogando no Guia:** até três amigos em jogo, com quem está no seu jogo primeiro.
- **Aviso quando um amigo entra:** um aviso aparece quando um amigo fica online ou começa a jogar, também por cima do jogo.
- **Avisos de amigos em Notificações:** cada aviso liga e desliga, e dá para avisar só dos amigos favoritos.
- **Chave da Steam em um passo:** sem a chave da Web API, o card da lista leva direto ao campo onde ela se digita.
- **Como funciona nas novidades:** ao abrir um tópico das novidades da versão, aparece um print mostrando a função.
- **Fechar Orbitals de verdade:** no Modo Console, fechar o Orbitals leva ao Windows e o app não abre sozinho de novo.
- **Só Orbitals na tela:** a abertura não pisca mais o nome antigo do app, e os textos que ainda o usavam agora dizem Orbitals Game.

## [1.23.0] · 2026-12-05

### Status igual ao da web, opções do jogo repaginadas, teclado novo e Configurações mais claras
- **Status do jogo igual ao da web:** oito status com ícone (Na fila, Jogando, Zerado, 100% e outros), sincronizados com o site.
- **Botão Status na página do jogo:** abre a lista e marca o status sem sair da tela.
- **Atalhos sempre visíveis:** X Opções e Y Favoritar aparecem no rodapé, com os botões coloridos do controle.
- **Opções do jogo em painel lateral:** Status, Renomear, Capa, Ícone e Imagem de fundo num lugar só.
- **Teclado novo:** cursor visível, LB e RB movem o cursor, LT liga as maiúsculas e o teclado do PC também funciona.
- **Sugestão de nome limpo:** "Jogo.Nome.Build.123" vira "Jogo Nome" com um botão.
- **Escolher imagem:** capa, ícone e fundo em abas, com grade grande e prévia.
- **Página do jogo sem repetição:** tempo e conquistas abaixo do trailer, ficha com desenvolvedora e distribuidora à direita.
- **Configurações reorganizadas:** seis categorias trocadas com LB e RB, com as opções direto na tela.
- **Guia mais útil:** relógio maior, tempo da sessão, próximas conquistas e as capturas da sessão e do jogo.
- **Avisos de conquista por troféu:** quatro estilos, posição central, até três ao mesmo tempo, som e vibração por troféu.
- **Tela Notificações de conquista:** todos esses ajustes num lugar só no Modo Console.
- **Capas 3D:** a caixa volta a girar e a abrir para mostrar o disco.
- **Novidades em tópicos:** esta tela agora mostra cada novidade como um tópico curto.
- **Som da interface:** o som padrão passa a ser o do Xbox.

## [1.22.0] · 2026-12-04

### Busca de capas pelo nome do jogo, capas padrão bonitas, opções do jogo no Console e notícias completas
- **Buscar capa, ícone e fundo pelo nome do jogo:** em **Opções do jogo**, escolha **Buscar capa**, **Buscar ícone** ou **Buscar fundo** e o Orbitals procura imagens na internet (Google, com DuckDuckGo de reserva), mostra uma grade com 20 resultados por vez e salva a que você escolher. Dá para editar o termo da busca antes. Nada é buscado sem você pedir.
- **Fim das capas feias:** jogo sem capa agora ganha uma de quatro capas padrão do Orbitals (Órbita, Horizonte, Constelação e Eclipse) com o nome do jogo, na grade, no perfil do jogo e na visualização 3D. O ícone do executável nunca mais vira capa.
- **Opções do jogo no Modo Console:** na página do jogo, o botão **Opções** (ou **X**) traz **Status**, **Renomear**, **Buscar capa**, **Trocar capa**, **Buscar ícone** e **Buscar fundo**. Na Biblioteca, o **A** agora diz **Ver detalhes**. A capa escolhida aparece sem precisar reabrir a tela.
- **Notícias só em português, inglês e espanhol:** notícias em russo e em outros idiomas deixam de aparecer na aba Notícias.
- **Ler a matéria completa:** notícias de sites ganharam o botão **Ler matéria completa**, que carrega o texto e as imagens da matéria dentro do Orbitals, só para aquela leitura. Se o site não deixar, aparece **Abrir no navegador**.
- **Visualização 3D sem borda branca:** a capa da frente na vista 3D da Biblioteca não tem mais o contorno branco em volta.
- **Entrar na conta:** o link mostrado na tela do **Código do aparelho** agora leva à página certa do site, e o login por **E-mail e senha** funciona sem configuração extra e já sugere o aparelho certo.

## [1.21.2] · 2026-12-04

### Favoritos no Console, Guia por Start+Select (3s), status de sincronização nas sessões e barra do topo mais limpa
- **Favoritar jogos no Modo Console:** novo botão **Favoritar / Favorito** ao lado de **Jogar** na página do jogo + atalho rápido no botão **Y** do controle, atualizando a aba **Favoritos** na hora.
- **Abrir o Guia segurando Start + Select por 3 segundos:** novo atalho universal (ideal para ROG Ally e portáteis) que funciona tanto **dentro de qualquer jogo** quanto na prateleira do Console/Desktop.
- **Status de sincronização na conta:** a **Modal de final de sessão** e o **Histórico de atividades** (página do jogo e Perfil) agora mostram se a sessão foi **Sincronizada na conta**, está **Aguardando sincronização** ou ficou **Apenas local (< 5 min)**.
- **Barra do topo do Modo Console mais limpa:** o botão de **Downloads** foi movido para dentro da **Biblioteca** (última aba, logo após **Repacks**), e a **Busca** agora abre direto pelo botão **Y** (ou `Ctrl+F` / `/`) sem ocupar ícone no topo.

## [1.21.1] · 2026-12-03

### Fechamento sem reabrir sozinho, escolha de modo inicial nas Configurações e Jogos Locais muito mais rápido no Console
- **Configurações do Modo Console com arquitetura estilo PlayStation 5:** nova tela nativa em 2 níveis (índice vertical limpo de categorias com resumo ao vivo → drill-down com cartão de contexto à direita), 100% navegável no controle e no padrão visual Orbitals, mantendo acesso às opções avançadas do sistema.
- **Fechar o Orbitals sem reabrir sozinho:** ao escolher **Fechar o Orbitals Game** no Modo Console, agora o app pergunta se você quer **Ir para o Modo Desktop** ou **Encerrar o Orbitals** por completo — e bloqueia a reabertura acidental pelo Startup do Windows logo depois de fechar.
- **Escolher em qual modo o Orbitals abre:** nova opção **Abrir o Orbitals em (Modo Console / Modo Desktop)** em **Configurações Gerais** (disponível tanto no Desktop quanto no Console).
- **Jogos Locais instantâneo após importar:** jogos recém-importados agora aparecem **na hora** na listagem de Jogos Locais e na Biblioteca sem travar esperando a varredura completa do PC (que agora roda em segundo plano buscando capas).
- **Gestão de Jogos Locais no padrão do Modo Console:** tela unificada ao visual escuro e creme do Orbitals, isolamento completo de input via `FORK_MODAL`, preservação do foco do controle ao marcar jogos, atalhos de controle (**LB/RB** abas, **X** buscar/importar, **Y** marcar novos) e barra de comandos no rodapé.

## [1.21.0] · 2026-12-03

### Entrar na conta pelo app, sincronização entre aparelhos, atalho na Área de Trabalho e correção das notificações
- **Entrar na conta sem colar chave:** em **Configurações → Nuvem (Hub Cloud)** agora existe o botão **Entrar na conta**, com login por **Código do aparelho** (padrão, ideal para controle/TV) e opção de **E-mail e senha** (a senha nunca é salva nem gravada em log).
- **Sincronização de sessões nos dois sentidos:** além de enviar suas jogatinas para a nuvem, o Orbitals agora também baixa automaticamente as sessões jogadas nos seus outros aparelhos (como PC e ROG Ally) na abertura, 15 segundos após fechar um jogo e pelo botão **Sincronizar Agora** — somando as horas sem nunca duplicar nem reenviar sessões de outro aparelho.
- **Notificações flutuantes com título e descrição reais:** corrigido o bug em que avisos do sistema apareciam na tela apenas como *"Orbitals · Notificação"* sem texto. Agora cada toast mostra o título e a mensagem completos.
- **Pacote oficial como OrbitalsGame:** o download portátil do Windows agora extrai a pasta **`OrbitalsGame/`** e o executável **`OrbitalsGame.exe`** (no lugar do nome antigo `MeuHub`).
- **Atalho automático na Área de Trabalho:** na primeira abertura da versão portátil no Windows, o Orbitals cria o atalho **Orbitals Game** na Área de Trabalho automaticamente (uma única vez — se você apagar depois, ele não recria).

## [1.20.1] · 2026-12-03

### Nova tela de Configurações no Desktop, Jogos Locais em tela inteira, modal de atualização renovada e correções de controle e música
- **Modal de atualização e barra de progresso de cara nova:** cabeçalho com gradiente Aurora e logo do Orbitals, notas mais legíveis, barra de atualização fixa no rodapé com botão **Atualizar agora** e barra de progresso contínua (e pill flutuante na base da tela quando ocultada durante o download ou extração).
- **Controle funcionando 100% na modal de novidades:** corrigido o bug em que o direcional, **A** e **LB/RB** eram engolidos na modal de atualização quando ela abria após o carregamento.
- **YouTube Music sem sair tocando sozinho:** clicar em **Abrir YouTube Music** (na página de Música ou no Guia) agora pausa automaticamente a reprodução inicial do Pear Desktop quando o app estava fechado.
- **Configurações nativas no Modo Desktop:** nova tela integrada de 2 colunas com 8 seções (*Geral*, *Jogos e pastas*, *Atualizações e downloads*, *Enquanto joga*, *Aparência*, *Contas e integrações*, *Registro de alterações* com acordeão de todas as versões e *Sobre*).
- **Gestão de Jogos Locais em tela inteira + importação estilo Playnite:** saiu a janelinha apertada e entrou uma tela cheia espaçosa e fácil de usar, já filtrando **Só novos** na busca, com botões **+ Adicionar .exe** e **Escanear pasta…** (com revisão de executáveis) e extração automática do ícone do `.exe` para montar cards bonitos com cor dominante quando o jogo não tiver capa.
- **Tela de bibliotecas mais limpa (Desktop e Console):** botões de **Atualizar**, **Downloads Steam**, **Adicionar .exe** e **Pastas** viraram ícones compactos sem excesso de texto; no Desktop, os filtros de outras bibliotecas agora aparecem apenas em **Todas**, e os cards de plataformas passaram a exibir os logos oficiais em proporção correta.

## [1.20.0] · 2026-12-03

### Pronto para portáteis: Guia pelo R3, atualização pelo site, Console no boot e Jogos Locais com pastas monitoradas
- **Guia sem botão Xbox (ROG Ally, Legion Go):** segure o analógico direito afundado para abrir o Guia: quase 1 segundo na prateleira e um pouco mais dentro do jogo, para não abrir por engano. L3+R3 continua fechando o jogo. Dá para desligar no próprio Guia, em **Abrir o Guia segurando R3**.
- **Atualização funcionando em qualquer máquina:** o Orbitals agora procura versão nova pelo site oficial, sem precisar de conta do GitHub. Antes, num portátil ou num PC novo, a tela dizia "Atualizado" mesmo com versão nova disponível; agora, se não der para verificar, ela avisa **Não deu para verificar**.
- **Iniciar como console de novo no boot:** no Orbitals baixado do site (exe portátil), ligar **Iniciar como console** fazia o Windows abrir normal no boot seguinte e a opção se desligava sozinha. Agora o Orbitals abre direto antes da área de trabalho.
- **Jogos Locais no Modo Console:** a plataforma **Jogos Locais** aparece em **No PC** mesmo antes de ter jogos, com **Pastas** e **Buscar novos jogos**. Ao adicionar uma pasta, o Orbitals já procura os jogos nela e mostra a lista para você escolher o que entra na biblioteca.
- **Pastas monitoradas:** jogo novo copiado ou instalado numa pasta monitorada vira uma notificação **Jogos novos nas suas pastas**, que abre a lista para importar. Nada entra sozinho, nada é procurado durante uma partida, e um HD desconectado volta a ser monitorado quando reaparece.
- **Jogos Locais mais certeiros:** o executável escolhido é o que tem o nome do jogo (não mais o launcher ou o maior arquivo), e jogos dentro de pastas chamadas "Tools", "Media" ou "Update" não somem mais. Um disco inteiro, o Windows ou Arquivos de Programas inteiro não podem ser monitorados, com o motivo na tela.

## [1.19.1] · 2026-12-02

### Visual renovado, modais corrigidas e fim dos cortes no Modo Desktop
- **Central de Notificações corrigida e de cara nova:** a barra de filtros (*Tudo*, *Jogos*, *Conquistas*, *Loja*, *Sistema*) não fica mais esmagada nem cortada quando há muitas notificações; o painel agora segue o visual escuro e creme do Orbitals, com rolagem discreta, caixas de seleção limpas e sem bolinha azul sobre os ícones.
- **Sino de notificações sem atropelar botões:** o sino agora fica integrado ao topo da barra lateral esquerda (ao lado da marca e versão), abrindo o painel ao lado dela sem ficar por cima de *Atualizar agora*, *Gerenciar Jogos Locais*, *Atualizar ofertas* ou das engrenagens.
- **Barra lateral pronta para janelas 720p:** em janelas `1280×720`, o menu lateral ficou mais compacto e com barra de rolagem discreta, mantendo **Configurações** visível sem precisar rolar.
- **Modais e telas internas unificadas:** cabeçalhos de modais não encolhem mais e a rolagem interna não vaza para a tela de trás; **Resumo da Sessão**, **Jogos Locais**, **Atualizador**, **Notícias**, **Loja**, **Capturas** e **Atividade** agora usam a mesma linguagem visual do Orbitals (sem botões azuis antigos nem brilho neon), e o rótulo de média no gráfico de **Atividade** foi movido para a legenda para não ficar ilegível por cima das barras.

## [1.19.0] · 2026-12-02

### Abertura mais rápida, navegação fluida no Console, Música estilo YouTube Music e ajustes no Perfil e Desktop
- **Abertura em estágios e controle pronto ao ligar:** o Orbitals agora abre primeiro o que importa na hora (janela, escolha de perfil e Início pelo cache) e deixa varreduras pesadas, capas, downloads e aplicativos de fundo para rodarem em fila só depois de o perfil estar escolhido e o app ficar 15 segundos parado — pausando automaticamente se você voltar a navegar ou abrir um jogo. Ao ligar o controle depois de o app já estar aberto, o foco volta sozinho para o Orbitals e o primeiro clique já funciona em **Quem vai jogar?**.
- **Uma interação por vez na abertura:** quando há atualização disponível ao iniciar o app, o aviso só aparece depois que você escolher o perfil e fechar qualquer outra janela aberta, evitando duas telas empilhadas.
- **Navegação bem mais fluida no tema Console:** a prateleira 3D escondida embaixo do Console agora fica totalmente pausada (sem animações de fundo nem reconstruções desnecessárias), o movimento do foco espacial ficou mais leve, o rodapé não redesenha a cada passo e segurar o direcional responde mais rápido.
- **Aba de Música no estilo YouTube Music:** nova organização em **Início**, **Biblioteca**, **Fila** e **Buscar**, com chips de humor (*Para jogar*, *Foco*, *Energia*, *Trilhas*, *Relax*), carrosséis de capas quadradas (**Ouvir de novo**, **Suas playlists e álbuns** e **Recomendados**), importação e salvamento de playlists por link ou pela busca, teclado virtual na busca para o controle e barra de player fixa na base.
- **Perfil no Console mais fácil de editar:** **Editar nome** agora abre uma tela própria com teclado virtual para o controle (além do teclado físico) e **Trocar avatar** abre uma galeria ampla com prévia grande em destaque e rolagem sem cortes para ver todos os avatares — incluindo **Donkey Kong** e **Gustave** (*Expedition 33*).
- **Notificações no canto superior direito do Modo Desktop e Onboarding centralizado:** o sino de notificações saiu da barra lateral esquerda no Desktop e agora fica fixo no canto superior direito; os textos da configuração inicial (Onboarding) agora ficam centralizados no meio da tela.

## [1.18.0] · 2026-12-02

### Logo novo, abertura fluida, página do jogo no Modo Desktop e Recompilações de cara nova
- **Logo novo do Orbitals:** o símbolo (os 4 botões, a órbita e o D-pad) foi redesenhado em vetor. Agora fica nítido em qualquer tamanho, do ícone da barra de tarefas à TV. O ícone do app, o atalho e a marca do topo usam o logo novo.
- **Abertura mais fluida:** em cerca de 3 segundos o próprio logo se monta. As estrelas se juntam, a órbita gira e encaixa, os botões entram pela órbita com efeito de mola, um brilho atravessa a marca e o nome aparece letra a letra. O movimento não engasga mesmo com o app carregando por trás. Qualquer tecla pula a abertura, e o som acompanha o encaixe dos botões.
- **Página do jogo no Modo Desktop:** clicar num jogo no Modo Desktop agora abre uma página inteira no lugar da janelinha antiga:
  - capa, arte de fundo, etiquetas de estado e o botão **Jogar** com Favorito e o menu **…**;
  - abas **Visão geral**, **Conquistas**, **Capturas**, **Dados salvos**, **Mods** e **Manual & encartes**;
  - na Visão geral, o seu tempo de jogo dos últimos 14 dias e os dados da sua cópia;
  - **Voltar**, **Esc**, o botão voltar do mouse ou **B** no controle levam de volta para a lista, no mesmo lugar.
- **Recompilações de cara nova:** o ícone e o card das Recompilações na Biblioteca trocaram o laranja por um cartucho de console que vira circuito, nas cores do Orbitals, sobre um fundo roxo-escuro.

## [1.17.1] · 2026-12-01

### Correção na abertura
- **Abertura direta no Console, sem mostrar a Prateleira 3D antes:** corrige o problema em que, ao abrir o Orbitals logo após uma atualização, a biblioteca em modo capa 3D aparecia por um instante antes de trocar para a tela do Console. Os arquivos do Console agora começam a carregar ainda durante a abertura e a tela já entra coberta no tema correto.

## [1.17.0] · 2026-12-01

### Manuais no perfil, aba privada Repacks, Mods para PC, Coleções inteligentes e fila da Steam
- **Coleções inteligentes e visual renovado:** a aba **Coleções** no Console passa a detectar automaticamente possíveis coleções na sua biblioteca por franquia (2+ jogos com o mesmo prefixo, como *Resident Evil* e *Final Fantasy*) e por gênero (3+ jogos), permitindo **Aplicar** em 1 clique ou **Ignorar**. As coleções ganham colagem estilizada em leque com as capas reais dos jogos, resumo panorâmico com horas totais jogadas e novas capas cinematográficas `1:1` para **Jogos de luta**, **RPGs** e **Ação e Aventura**.
- **Manual do jogo no perfil (Console e Padrão):** o perfil do jogo no Console ganha a aba **Manual**, com leitor em tela cheia pelo controle e teclado (página simples ou dupla no botão **X**, zoom com deslocamento no **Y**, continuação de onde você parou, importação de **PDF** ou pasta de imagens para qualquer jogo — inclusive de PC — e busca automática para ROMs compatíveis). No tema Padrão, o leitor passa a carregar os manuais importados e a lembrar a última página lida.
- **Aba privada Repacks na Biblioteca:** o catálogo de repacks saiu da Loja e agora fica em uma aba **Repacks** exclusiva da Biblioteca (acessível apenas na conta principal), com filtros por fonte, busca pelo teclado virtual, selo **Na biblioteca**, detalhes com capturas e envio para o qBittorrent. Você pode mostrar ou esconder a aba rapidamente pelo Guia ou em **Configurações › Biblioteca & Jogos**.
- **Gerenciador de Mods por jogo (PC):** nova aba **Mods** no perfil do jogo (Console e Padrão) para adicionar pacotes (`.zip`, `.7z`, `.rar`) ou pastas de mod, ativar, desativar, reordenar prioridades com detecção de conflitos e escolher a pasta do jogo ou a pasta de staging nas Configurações. Todo arquivo original do jogo que for substituído recebe backup obrigatório antes da ativação e é restaurado ao desativar ou remover o mod.
- **Fila de downloads da Steam sem iniciar o jogo sozinho:** clicar em **Atualizar** ou **Retomar** nos Downloads da Steam abre a fila de downloads na Steam sem iniciar o jogo automaticamente quando o download termina.

## [1.16.0] · 2026-12-01

### Capas 3D na Biblioteca, biblioteca grande sem travar e a primeira configuração completa
- **Capas 3D na Biblioteca:** no Console, o **Y** na Biblioteca troca a grade por uma fileira de caixas em 3D, com a do meio de frente. As barras de cima e de baixo continuam iguais. **Y** de novo volta para a grade, no mesmo jogo. Dá para desligar em **Configurações › Exibição › Capas 3D na Biblioteca**. A Prateleira 3D antiga saiu do Modo Desktop.
- **Biblioteca grande sem travar:** a grade de jogos agora desenha só o que está na tela. Com 3000 jogos, ela abre em cerca de 0,3 s (antes 1,3 s), e o controle anda sem engasgar. Vale também para uma coleção grande, para o Cofre de saves e para a lista de desejos da Loja, que agora mostra todos os jogos, e não só os primeiros 123.
- **Primeira configuração completa:**
  - **Emuladores:** o Orbitals baixa e configura os emuladores que faltam (PCSX2, RPCS3, shadPS4, PPSSPP, Cemu, Dolphin, xemu, Xenia, Azahar, Eden e RetroArch), sempre do site ou do GitHub oficial de cada um.
  - **Recompilações:** ajuda a achar ou baixar o RecompLauncher.
  - **Funcionalidades:** liga o backup automático de saves, as conquistas com aviso, a captura automática, o status no Discord e o desempenho durante o jogo.
  - **Iniciar como console:** oferece a opção, desligada, e pergunta antes de ligar.
  - **Refazer configuração inicial:** em Configurações, refaz tudo, com o que já estava preenchido.
- **Modo Desktop com confirmação:** escolher **Modo Desktop** no Guia agora pergunta antes. Ao confirmar, o Windows volta inteiro, com a Área de Trabalho e a barra de tarefas, mesmo se o PC abriu direto no Orbitals.
- **Guia mais limpo:** **Ver perfil** e **Trocar conta** saíram do Início do Guia e ficam numa aba **Perfil**, a última.

### Também nesta versão
- **Contorno de seleção só na capa:** navegando na Biblioteca, o contorno branco fica em volta da capa, e não mais do nome, das horas e das conquistas.
- **Conquistas de um jogo:** no Perfil, o detalhe de um jogo mostra **Mostrar mais** quando ele tem mais de 40 conquistas.
- **Perfil pelo controle:** a seta para baixo numa aba do Perfil (Conquistas, Capturas, Cofre…) agora entra no conteúdo da aba.
- **Galeria de capturas mais leve:** a pasta de prints é lida menos vezes enquanto você passa as páginas.

## [1.15.0] · 2026-11-30

### Cada conta com suas horas, Modo Desktop em janela e uma primeira configuração nova
- **Horas e histórico por conta (`activity.js`):** cada sessão de jogo passa a ser da conta que estava ativa quando o jogo abriu. Horas, sessões, Jogados recentemente e a Atividade do perfil mostram só o que é da conta atual. As sessões de antes das contas ficam com a primeira conta.
- **Favoritos, jogos escondidos e capturas por conta:** cada conta tem seus favoritos. Com duas contas ou mais, a página do jogo ganha **Esconder desta conta**, que esconde o jogo só para quem está jogando. As capturas também seguem a conta.
- **"Quem vai jogar?" na hora certa:** com duas contas ou mais, a pergunta aparece ao abrir o Orbitals, ao abrir de novo com ele já aberto e quando o PC volta da suspensão. Nunca no meio de um jogo.
- **Fileira de recentes vazia:** uma conta nova vê o card "Seu histórico aparece aqui", ao lado de toda a biblioteca, em vez de uma fileira vazia.
- **Logo da loja:** jogos de PC mostram o logo da loja de onde vieram (Steam, Epic, GOG, Xbox…), e não mais "Windows".
- **Modo Desktop em janela:** o Orbitals sempre abre no Console, em tela cheia. **Modo Desktop**, no Guia ou em Configurações › Modo, abre o menu lateral numa janela com a barra do Windows, do tamanho e no lugar em que você deixou da última vez. **Modo Console**, no menu lateral, volta para a tela cheia. O layout com o hub no topo saiu, e o app abre mais leve.
- **Primeira configuração nova (`onboarding.js`):** quem instala o Orbitals passa por um passo a passo em português, em janela, com mouse e teclado: seu nome e avatar, as outras contas da casa, os emuladores e pastas de jogos encontrados no PC (com botões para apontar o que faltar) e as lojas de PC. No fim, o Orbitals entra no Console. Quem já usa o Orbitals não vê essa tela.

### Também nesta versão
- **Cards de jogo maiores no Início:** os cards dos jogos ficaram do tamanho do card de novidade.

## [1.14.0] · 2026-11-30

### Cada aparelho com nome, horas por aparelho e contas da casa
- **Este aparelho (`device-identity.js`):** cada Orbitals (o PC, o ROG Ally X…) ganha uma identidade própria, e toda sessão de jogo passa a guardar em qual aparelho foi jogada. As sessões antigas contam como deste aparelho. O nome vem do seu cadastro no site e aparece em **Configurações → Hub Cloud** como "Este aparelho", com o tipo (PC, Notebook ou Portátil).
- **Horas por aparelho:** quando um jogo tem sessões de mais de um aparelho, a página do jogo mostra quanto foi em cada um (Visão geral e aba Atividade), o histórico mostra o aparelho de cada sessão, o resumo da sessão ganha o selo "Jogado em …" e a Atividade do Perfil ganha o card "Por aparelho". Com um aparelho só, nada muda na tela.
- **Envio à nuvem só do que é deste aparelho (`hub-sync.js`):** o Orbitals manda ao site apenas as sessões jogadas nele. É a base para, na próxima etapa, as sessões do Ally aparecerem no PC e vice-versa, sem nunca dobrar horas.
- **Contas da casa (`profiles.js`):** no Guia, **Trocar conta** (fora de jogo) abre a tela **"Quem vai jogar?"**, onde **Adicionar conta** cria a conta de outra pessoa da casa. Com duas contas ou mais, essa tela aparece ao abrir o Orbitals. Nome e avatar já são de cada conta; separar horas, favoritos, capturas e saves por conta vem nas próximas versões.

### Também nesta versão
- **Recompilações sem jogo repetido (`recomp-manual.js`):** um recomp que está na sua pasta e também no RecompLauncher aparece uma vez só na Biblioteca.
- **Verificação mais rápida antes de cada versão:** os testes do Orbitals rodam num comando só e dizem na hora o que falhou, para as próximas versões saírem mais depressa.

## [1.13.0] · 2026-11-30

### Recompilações: os jogos do RecompLauncher no Orbitals, aviso de versão nova e troca de versão nas suas pastas
- **Plataforma Recompilações (`recomp-launcher.js`):** os jogos que o RecompLauncher instalou aparecem numa plataforma própria na Biblioteca, com logo próprio, as capas oficiais do catálogo dele e as horas que você jogou por lá somadas às do Orbitals. O Orbitals só lê os arquivos do RecompLauncher; nunca muda nada neles.
- **Aviso de atualização (`recomp-remote.js`):** quando sai versão nova de um recomp, o card ganha o selo **Atualizar** e chega um aviso na central (um aviso só quando são várias de uma vez). Na página do jogo, **Atualizar para vX** abre o RecompLauncher, e a ficha mostra a versão instalada e a plataforma original. O Orbitals usa as versões que o RecompLauncher já guardou e só pergunta ao GitHub de 6 em 6 horas, nunca durante um jogo.
- **Suas pastas de recompilações (`recomp-manual.js`):** em **Configurações → Biblioteca & Jogos → Recompilações**, adicione as pastas onde você guarda recomps (cada jogo numa pasta ou num .zip com a versão no nome). Os jogos entram na mesma plataforma e, quando aparece um .zip mais novo (por exemplo, OrbitalsPCRecomp 0.1.6 ao lado da 0.1.5), o Orbitals avisa.
- **Extrair e trocar, e Desfazer:** a versão nova é extraída numa pasta nova ao lado, seus saves e configurações vão junto e a pasta antiga fica guardada, sem ser tocada. **Desfazer** volta para a versão anterior. Nada é apagado.

### Também nesta versão
- **Resumo da sessão de novo:** o resumo que aparece ao fechar um jogo pode ser reaberto pela central de notificações, pela tela de Atividades e pela página do jogo.
- **Rastreador de travadas (`freeze-tracker.js`):** o log passa a dizer qual parte do Orbitals segurou a tela quando ele trava, para as próximas correções de lentidão irem direto ao culpado.
- **Horas de jogo que mudou de pasta (`activity.js`):** sessões de um jogo cuja ROM foi movida (8 sessões do Mario Party Superstars) voltam a contar no jogo certo.

## [1.12.0] · 2026-11-28

### Tela vazia nova, capturas em tela cheia com duração dos vídeos, horas e prints do Playnite de volta
- **Tela vazia padrão no tema Console (`console.js` + `console.css`):** quando uma tela ou aba não tem nada para mostrar, aparece no meio da tela um controle em órbita com o ícone do assunto, um título curto e, quando faz sentido, o botão para resolver. Vale para a página do jogo, Biblioteca, Favoritos, Coleções, Busca, Notícias, Notificações, Perfil, Conquistas, Capturas, Loja e Downloads. Na aba Conquistas, "Sem conquistas nesta fonte" virou um ícone.
- **Capturas em tela cheia (`console-captures`):** abrir um print ou vídeo agora ocupa a tela inteira, sem cortar a imagem embaixo, com os comandos do controle no rodapé. A mesma correção vale para as janelas do Cofre de saves e para o detalhe de conquistas.
- **Duração dos vídeos:** os cartões de vídeo da tela Capturas mostram quanto tempo cada vídeo tem.
- **Capturas pelo Guia abrem a tela do Console:** no tema Console, Capturas, Atividade, Loja e Notícias pelo Guia ou pelo menu rápido abrem a tela do Console, e não mais as janelas antigas.
- **Horas do Playnite de volta (`activity.js`):** sessões importadas do Playnite antes de o jogo entrar na biblioteca voltam a contar no jogo certo (REANIMAL voltou a mostrar suas 6 horas).
- **Prints do jogo pelo nome (`captures.js`):** a página do jogo encontra os prints mesmo quando a pasta tem outro nome ou outra caixa (os do REANIMAL estavam em "Reanimal The Prisoner").
- **Downloads da Steam (`steam-downloads.js`):** uma atualização que a Steam só agendou aparece em "Atualizações pendentes", com o horário e o botão Atualizar, em vez de "Baixando 0%".
- **Atualização reabre o app:** depois de instalar uma versão, o Orbitals volta a abrir sozinho.

## [1.11.0] · 2026-11-28

### Capas automáticas para jogos de PC e Cofre de Saves reconhecendo os jogos da Steam
- **Capas automáticas para jogos de PC sem capa (`auto-art.js`):** com a sua chave do SteamGridDB, o Orbitals busca sozinho, em segundo plano, a capa dos jogos de PC que ficaram sem arte (Steam pelo id da loja; Jogos Locais, Epic, GOG, Ubisoft, EA e Xbox pelo nome exato). Ele só preenche o que está vazio, nunca troca uma capa que você escolheu, pausa enquanto você joga e avisa na central quantas capas novas chegaram.
- **Cofre de Saves reconhece os jogos da Steam (`ludusavi-manifest.js` + `savevault.js`):** os backups do SaveVault/Ludusavi de jogos da Steam agora aparecem como Steam mesmo quando o jogo não está instalado ou guarda o save fora da pasta da Steam. O Orbitals usa o id da Steam que o próprio Ludusavi já registra. Antes, a maioria desses backups aparecia como "PC".

## [1.10.0] · 2026-11-28

### Orbitals leve junto com os jogos, encerramento rastreável, música pausada ao abrir e Nuvem mais segura
- **Muito mais leve com a prateleira parada (`renderer/fork/util/idle-fx.js`):** depois de 20 s sem mexer no controle, o halo que "respira", o fundo animado do tema e o spinner escondido da tela de carregamento param de redesenhar a tela; o primeiro botão traz tudo de volta. Prateleira parada: de ~1,2 núcleo de CPU para ~6%.
- **Wii remote só quando existe (`wiimote-gate.js`):** o ajudante do Wii remote não fica mais procurando um controle a cada 2 s para sempre (~20% de um núcleo, inclusive durante os jogos). Ele só liga depois que o Windows já viu um Wii remote ou DolphinBar, e liga sozinho na primeira vez que um aparecer. Durante o jogo, o Orbitals agora gasta ~5% de um núcleo (antes, 13 a 27%).
- **YouTube Music pausado ao abrir (`companion-apps.js`):** quando o Orbitals abre o YouTube Music na bandeja, a última música fica carregada e pausada em vez de começar a tocar sozinha. Se você já tinha aberto o YouTube Music, nada muda.
- **Encerramento rastreável (`lifecycle-trace.js`):** "Fechar o Orbitals Game" grava no log quem pediu para sair, as janelas abertas, o tempo de cada etapa e os erros globais; se o app não terminar em 5 s, ele devolve a barra de tarefas e força a saída. Na abertura seguinte, o log diz como a sessão anterior terminou (normal, interrompida ou fechada à força).
- **Nuvem mais segura (`hub-sync.js`):** o envio de abertura espera a biblioteca carregar (antes, uma abertura em cada duas mandava "0 jogos" e a seguinte reenviava a biblioteca inteira), e os ambientes de teste nunca enviam nada à sua nuvem.
- **Medida de consumo parado (`scripts/perf/medir.mjs --so parado`):** a régua de performance passa a medir a CPU com a prateleira parada e durante o jogo, para nenhuma mudança futura voltar a pesar.

## [1.9.1] · 2026-11-27

### Replay 30s Automático, Conquistas Customizáveis estilo Playnite, Som Xbox, Guia Redesenhado, Música e Discord
- **FFmpeg automático e Buffer rotativo de 30s (`video-recorder.js`):** provisionamento silencioso do `ffmpeg.exe` em segundo plano (zero download manual no navegador) + gravação em anel dos últimos 30 segundos (`Buffer 30s` e `Salvar últimos 30s` em MP4 sem re-codificar no Guia).
- **Conquistas estilo Playnite + Toast sempre sobre jogos (`achievements.js` + `achievement-toast.js` + `toast.js`):** customização individual por raridade (`Comum`, `Incomum`, `Rara`, `Ultra Rara` e `Platina`) para cor, estilo (`Playnite`, `Xbox`, `Glass` Obsidian ou `Compacto`) e som próprio, pacote de som Xbox sintetizado, reforço `AlwaysOnTop` / `visibleOnFullScreen` sobre jogos em tela cheia e opções de **Print automático** / **Clipe de 30s ao desbloquear conquista** unificadas em **Configurações**.
- **Tema de som estilo Xbox (`sound.js` + `settings.js`):** nova voz de navegação **Console (Xbox)** disponível em **Configurações → Sons**.
- **YouTube Music / Pear Desktop integrado (`companion-apps.js` + `music-hub.js` + `home.js`):** instalador em 1 clique, inicialização automática em segundo plano (`--start-in-tray`), nova aba dedicada **Música** no Guia com **Fila**, **Recentes**, **Favoritas** e **Álbuns**, capa real do álbum no widget da aba **Início** e palco em 2 colunas no Hub.
- **Discord integrado (`discord-hub.js` + `home.js`):** logo oficial do Discord, controles rápidos no Guia (mic, volume/mute por app, status e abrir app) e acesso ao Discord Web embutido no Hub.
- **Guia do Sistema redesenhado (`home.js` + `home.css`):** barra com 6 abas em paleta Console Obsidian, controles de mídia exibidos somente em **Início** e **Música**, aba **Capturas e Vídeo** focada em ações rápidas e atalho **Alternar para Modo Janela / Tela Cheia** em **Configurações**.
- **Correções gerais e empacotamento (`perf-overlay.js`, `system-guide.js`, `steam-downloads.js`, `safe-path.js`, `fork-release.js`):** correções no Overlay FPS (incluindo `preload-perf-overlay.js` no pacote de release), Teclado Virtual Win11, isolamento do badge de Downloads da Steam, modal de Resumo Pós-Sessão e suporte a caminhos curtos 8.3 no Windows.

## [1.9.0] · 2026-11-26

### Overlay Nativo de Desempenho, YouTube Music Local, Discord Rich Presence, Gravação FFmpeg, Prints 4K e Guia Compacto
- **Overlay Nativo de Desempenho (`perf-overlay.js` + `renderer/fork/overlay/`):** HUD transparente, *click-through* e `alwaysOnTop` no Tema Console com 4 níveis (`Desligado` · `Só FPS` · `Compacto` · `Completo` com 1% Low e gráfico SVG de frametime) e 4 cantos configuráveis. Coleta NVIDIA GPU (`nvidia-smi -l 1`: uso %, temp, VRAM, clock, Watts), CPU %, RAM e FPS/Frametime/API gráfica via memória compartilhada `RTSSSharedMemoryV2` / `MAHMSharedMemory` sem injetar DLL nos jogos.
- **Prints em TV 4K corrigidos (`captures.js`):** captura de tela agora declara `SetProcessDpiAwarenessContext(PER_MONITOR_AWARE_V2)` antes de consultar `GetSystemMetrics`, capturando a tela inteira em `3840×2160` nativos em vez de 1/4 da tela em TVs com escala de 150%/200%/300%.
- **Captura Automática corrigida + Gravador de Vídeo nativo (`video-recorder.js`):** `onGameTrack` (jogos Steam/PC) agora inicia a captura automática corretamente e alternar a configuração durante a sessão rearma o timer ao vivo. Novo gravador de vídeo nativo baseado em **FFmpeg** (`h264_nvenc` 60fps com fallback `libx264`) acionado direto pelo Guia.
- **YouTube Music 100% nativo via API Local (`ytmusic-local.js` + `music-ui.js`):** substitui o webview/iframe por interface nativa no Tema Console conectada em `127.0.0.1` ao **Pear Desktop (`th-ch/youtube-music`, porta 26538)** ou **YTMDesktop v2 (porta 9863)** — usando sua conta já logada no PC, com busca direta, fila clicável e controles completos pelo controle.
- **Discord Rich Presence nativo (`discord-hub.js`):** conecta via IPC local (`\\.\pipe\discord-ipc-0..9`) ao Discord já aberto no PC (zero login no Orbitals), exibindo automaticamente o jogo atual, plataforma e tempo de sessão (ou *No Orbitals Game* no menu), com status e toggle rápido no Guia do Sistema.
- **Notificações de Conquistas da Steam em tempo real (`achievements.js`):** polling híbrido (a cada 10 s) combinando `UserGameStats_*.bin` local + fallback ao vivo via Steam Web API (`ISteamUserStats/GetPlayerAchievements/v1/`).
- **Teclado Virtual Windows 11 corrigido (`system-guide.js`):** acionamento via interface COM oficial `ITipInvocation.Toggle(GetDesktopWindow())` com fallback automático para `osk.exe`.
- **Guia do Sistema compacto estilo Armoury Crate SE (`home.js`):** abas **Capturas** e **Desempenho** otimizadas em grades compactas de 3 tiles (`Print`, `Gravar vídeo`, `Auto-print`, `Overlay FPS`, `Modo`, `Posição`), liberando espaço imediato para prévias e métricas.
- **Jogos Não Instalados e Novos da Steam (`steam-downloads.js` + `steam-downloads-ui.js`):** cache reduzido para 30 min, `include_free_sub=1`, filtros rápidos (`Todos` · `Novos` · `A–Z`) e badge `Novo · Nunca jogado` com instalação em 1 clique.
- **Camada de Logs de Eventos e Erros (`diagnostics.js`):** grava eventos estruturados e erros em JSONL rotativo em `<userData>/logs/orbitals-events.jsonl` e espelha em `<projeto>/logs/orbitals-events.jsonl` (com redação automática de segredos e atalho direto no Guia).

## [1.8.5] · 2026-11-26

### Release Consolidada (Executável Windows Atualizado + Lightbox Cinema com Ícones)
- **Executável portátil Windows (`MeuHub-1.8.5-windows.zip`) rebuildado do zero:** inclui 100% de todas as entregas acumuladas desde a `v1.7.0` até a `v1.8.4` (Controles de Mídia SMTC + Mixer WASAPI no Guia, Central de Downloads da Steam, Página nativa de Música com YouTube Music + Spotify, Conquistas *Heroic Frame*, Plataformas lado a lado + Ordenação na Biblioteca, 9 capas em *Mais jogados*, Capturas e Cofre de Saves Memory Card, e animações Constelação Aurora no boot/launch).
- **Lightbox de Capturas no Tema Console (`console-captures.js`):** atualizado para o modo cinema tela cheia sem moldura dupla, com ações do cabeçalho em botões circulares de ícone (**Abrir pasta**, **Excluir** com confirmação em 2 passos e **Fechar**) e contador integrado aos metadados.
- **Proteção no empacotador de releases (`scripts/fork-release.js`):** `findBuiltPortableExe(ver)` agora exige que o `.exe` em `dist/` corresponda à versão atual antes de empacotar `MeuHub-<ver>-windows.zip`, evitando o envio acidental de executáveis antigos.

## [1.8.4] · 2026-11-26

### Animações de Abertura (Constelação Aurora) e Carregamento de Jogo
- **Nova abertura do Orbitals (`intro.js` + `brand.css`):** coreografia vetorial e tátil em 3 atos dentro da janela de ~2 s — o D-Pad acende e dispara o anel orbital turquesa em arco, os 4 botões entram em trajetória curva com encaixe tátil e pulso orbital até a arte 3D, `Orbitals Game` revela por máscara limpa e entrega a tela inicial com transição espacial. Qualquer tecla ou clique pula a abertura instantaneamente.
- **Tela de carregamento de jogo animada e fluida (`console-launch.js` + `console-launch.css`):** refatorada para **DOM persistente** (atualizando apenas texto, etapas e barra sem reiniciar animações), barra de progresso via `transform: scaleX()` na GPU, micro-ícone orbital monocromático no status, *Ken Burns* lento no backdrop, *sheen* único na capa 3:4, entrada em cascata e saída "Portal para o Jogo" ao abrir a janela.
- **Sound Design sutil e desligável (`motion-sound.js`):** *chime* cristalino sintetizado via Web Audio API sincronizado no boot e *lock-in* suave no carregamento de jogo, respeitando o volume e o mute do aplicativo e liberando o dispositivo de áudio logo em seguida.
- **Performance e acessibilidade preservadas:** `perf-low`, `perf-handheld`, `reduce-motion` e `prefers-reduced-motion` desligam efeitos contínuos e mantêm transições curtas de 120 ms.
- **Inclui todas as novidades da v1.8.3:** novas telas de Capturas e Cofre de Saves (Memory Card), Downloads da Steam, Página nativa de Música (YouTube Music + Spotify) e Conquistas com *Heroic Frame*.

## [1.8.3] · 2026-11-26

### Novas Telas de Capturas e Cofre de Saves (Memory Card) no Modo Console
- **Tela dedicada de Capturas no Tema Console (`console-captures.js`):** substitui a galeria legada por um layout alinhado ao `guia.md` e à aba Conquistas, com faixa única de resumo (emblema, total de capturas, contador de jogos, pendentes e ações `Capturar`, `Organizar`, `Abrir pasta`, `Atualizar` e `Configurações`), filtros em uma linha (`Tudo`, `Prints`, `Vídeos`, busca inline, chip `Jogo` e `Ordenar`) e grade cinematográfica `16:9` (4 colunas em `1080p` / 3 em `768p`) com selo discreto de vídeo.
- **Lightbox e Configurações nativos de Capturas:** visualizador de fotos e vídeos com navegação `← / →` e `LB / RB`, filmstrip inferior, abertura de pasta e exclusão com confirmação em 2 passos, além de modal de configurações (`Regras e pastas` e `Histórico / Log`) isolado pelo motor de foco.
- **Cofre de Saves estilo Memory Card no Tema Console (`console-saves.js`):** cabeçalho em linha única com cartucho tátil de Memory Card (LED que pulsa durante gravação) e medidor segmentado de blocos, filtros por origem (`Todos`, `Consoles`, `Steam`, `Não-Steam e Locais`) e bandeja limpa em largura total com pedestais estilo PS2, tamanho/slots, **data do último backup** e slots livres pontilhados.
- **Detalhes e gravação sob demanda ao abrir o bloco:** clicar ou pressionar `Enter` em um bloco abre o modal dedicado com `Gravar bloco agora` (barra *"Gravando bloco no Memory Card… Não desligue o console"*), `Auto-Backup`, `Abrir pasta` e lista de slots gravados com `Restaurar` (backup prévio de segurança) e `Excluir` em 2 passos.
- **Inclui todas as novidades da v1.8.2:** Downloads da Steam, Página nativa de Música (YouTube Music + Spotify), Mixer por app no Guia, Plataformas lado a lado e ordenação na Biblioteca.

## [1.8.2] · 2026-11-26

### Correções em Downloads da Steam, Biblioteca e Navegação por Controle
- **Downloads concluídos saem imediatamente da fila:** jogos recém-finalizados (`StateFlags = 4` / 100%) não ficam mais presos em *Baixando agora* quando a Steam mantém a pasta residual `steamapps/downloading/<appid>`.
- **Capas sem imagem quebrada em Downloads e Notificações:** prioridade pela capa local no cache da Steam (`appcache/librarycache` via `bsfile://`), com fallback para `header.jpg` e placeholder vetorial limpo.
- **Biblioteca › Plataformas em grade única lado a lado:** todas as plataformas agora aparecem lado a lado em grade contínua, com **Todos os jogos** ao final (canto direito), e o contorno branco de foco envolve apenas a capa (`.fkl-plat-cover`), deixando nome e horas limpos abaixo.
- **Navegação `↑` sem pular prematuramente para o menu:** o motor de foco (`focus-engine.js`) agora prioriza vizinhos dentro da própria grade antes de subir para a barra superior — ao apertar `↑` em uma grade rolada, ele percorre todas as fileiras de jogos acima até o topo antes de ir ao menu.
- **Ordenação na grade da Biblioteca:** novo botão **Ordenar** no cabeçalho da plataforma (e atalho `X` no controle/teclado) alternando entre **Nome (A–Z)**, **Última vez jogado** e **Mais tempo jogado**.
- **Mais jogados no Perfil mais compacto:** a grade de *Mais jogados do ano* agora exibe **9 jogos lado a lado** (7 em telas menores) com capas menores e mais proporcionais.
- **Lightbox de Capturas redesenhado em tela cheia imersiva:** visual cinema coeso com o Tema Console (`#0d0e11`, `#f3efe8`, botões pílula limpos, palco 70vh, tira de miniaturas sem barra de rolagem e destaque creme oficial).

## [1.8.1] · 2026-11-26

### Entrega Consolidada · Nova Tela de Conquistas (Heroic Frame 100%) + Capas Unificadas
- **Nova tela dedicada de Conquistas no Modo Console (`console-achievements.js`):** layout centralizado sem sidebar duplicada, faixa de resumo unificada com emblema de troféu, 4 cards de raridade e ações só ícone (*Sincronizar* e *Configurações*), barra de filtros em 1 linha (`Todos os jogos`, `Em progresso`, `100% concluídos`, busca, *Plataforma* e *Ordenar*), linhas em 4 colunas com troféus centralizados e barra compacta com ícone de conquista.
- ***Heroic Frame* animado nos jogos 100% (Platina):** moldura metálica iridescente na capa com medalhão de estrela, brilho metálico no topo do card e selo `Platina · 100%` (respeitando `perf-low`, `perf-handheld` e `reduce-motion`).
- **Capas unificadas entre Biblioteca e Conquistas:** fallback por título normalizado (`normKey`), cascata completa de arte (`front → hero → manual → bg → shots → icon`) e leitura assíncrona do cache local do Steam (`appcache/librarycache`).
- **Inclui todas as novidades da v1.8.0:** Página nativa de Música (YouTube Music + Spotify PKCE), Mixer no Guia e Central de Downloads da Steam.

## [1.8.0] · 2026-11-26

### Página Nativa de Música (YouTube Music + Spotify)
- **YouTube Music integrado em segundo plano:** nova página dedicada **Música** (acessível pelo ícone na barra superior nos temas **Console** e **Padrão**, e pelo **System Guide**) com o player oficial do YouTube Music embutido em `WebContentsView` isolado (`persist:orbitals-ytmusic`, sem Widevine). Ao sair da tela ou abrir um jogo, a música continua tocando continuamente em segundo plano, com botão **Encerrar player** para liberar memória quando desejar.
- **Spotify 100% nativo no padrão `guia.md`:** conexão via **OAuth2 PKCE** (tokens criptografados via `safeStorage`), cartão *Tocando agora*, controles de reprodução, seletor de dispositivos **Spotify Connect**, busca rápida, grade de **Suas playlists** e lista de **Músicas curtidas** navegáveis pelo controle (`LT / RT` entre abas).
- **Atalho direto de Mixer no Guia:** quando há música tocando, a aba *Início* do Menu Guia agora exibe o atalho **Mixer de volume por app** logo abaixo de *Anterior / Pausar / Próxima*, permitindo equilibrar música e jogo em 1 toque sem trocar de aba.
- **Inclui todas as melhorias da v1.6.10:** nova tela dedicada de Conquistas no Tema Console com *Heroic Frame* animado nos jogos 100% e resolução unificada de capas.

## [1.7.1] · 2026-11-26

### Página Nativa de Downloads da Steam e Barra de Progresso Estável
- **De modal para página nativa:** **Downloads da Steam** agora abre como uma página completa integrada à casca do **Tema Console** (com navegação pelo motor de foco e troca de abas por `LT / RT`) e dentro do conteúdo principal no **Tema Padrão**.
- **Alinhamento ao padrão visual (`guia.md`):** aplicada a escala tipográfica `--fkc-*`, pesos até `600`, `tabular-nums`, paleta creme/escura oficial do Tema Console e remoção de estilos fora do padrão.
- **Barra de progresso contínua e sem sumir:** leitura resiliente de `appmanifest_*.acf` (protegida contra escritas atômicas temporariamente vazias da Steam), detecção da pasta `steamapps/downloading/<appid>`, poller de 1,5 s durante downloads ativos e atualização *in-place* da barra e velocidade sem reconstruir o DOM nem perder o foco.

## [1.7.0] · 2026-11-26

### Mídia Universal e Mixer por Aplicativo no System Guide
- **Controle universal de mídia (WinRT SMTC):** o System Guide agora detecta automaticamente músicas tocando em segundo plano (Spotify, YouTube Music, navegadores, etc.) e exibe o cartão **Tocando agora** na aba *Início* (tanto na Home quanto por cima de jogos em tela cheia), com botões **Anterior**, **Pausar/Tocar** e **Próxima** controláveis por controle, teclado ou mouse.
- **Mixer de volume individual por aplicativo (WASAPI):** nova subview **Mídia e Mixer** em *Configurações → Mídia e Mixer por app* que lista os aplicativos com áudio ativo no Windows e permite ajustar o volume individual (`← / →`) ou silenciar cada app separadamente (`A / Enter`) — ideal para equilibrar música e jogo sem sair da tela.

### Central de Downloads, Atualizações e Biblioteca Steam
- **Monitoramento em tempo real da Steam:** leitura assíncrona de `appmanifest_*.acf` e `logs/content_log.txt` com taxa em MB/s, barras de progresso de download/gravação, lista de pausados, atualizações pendentes e notificação nativa ao concluir.
- **Biblioteca completa da conta Steam (jogos não instalados):** nova aba **Não instalados** na modal *Downloads da Steam* (via Steam Web API Key opcional, guardada criptografada via `safeStorage`, usando o `SteamID64` detectado automaticamente) para filtrar e disparar instalação (`steam://install/<appid>`) sem sair do Orbitals.
- **Acesso nos dois temas, no Guide e nas capas:** botão com contador na barra superior nos temas **Console** e **Padrão**, atalho no **System Guide** e badges de progresso/atualização diretamente sobre as capas dos jogos na Biblioteca.

## [1.6.10] · 2026-11-26

### Nova Tela de Conquistas no Modo Console, Heroic Frame (100%) e Capas Unificadas
- **Tela dedicada de Conquistas no Tema Console (`console-achievements.js`):** layout centralizado e coeso sem barra lateral duplicada, com faixa de resumo unificada (emblema de troféu, total de conquistas, contador de jogos, 4 cards de raridade e botões só ícone de *Sincronizar* e *Configurações*) e barra de filtros em uma linha (`Todos os jogos`, `Em progresso`, `100% concluídos`, busca inline, *Plataforma* e *Ordenar*) 100% navegável por controle e mouse.
- **Lista enfileirada em 4 colunas + *Heroic Frame* animado nos jogos 100%:** cada linha exibe capa vertical `82×112`, título com logo oficial da plataforma e data da última conquista, painel central tabular de troféus (*Ouro*, *Prata*, *Bronze*) e barra de progresso compacta com ícone de conquista; jogos **100% concluídos** recebem moldura metálica iridescente animada com medalhão Platina e selo `Platina · 100%` (respeitando `perf-low`, `perf-handheld` e `reduce-motion`).
- **Abertura nativa na aba Conquistas:** selecionar um jogo da lista abre diretamente a aba **Conquistas** do perfil do jogo no Tema Console (ou um detalhe nativo para jogos de histórico fora da biblioteca).
- **Resolução unificada de capas no backend:** corrigido o desencontro em que capas visíveis na Biblioteca não apareciam em Conquistas, adicionando fallback por título normalizado (`normKey`), cascata completa de arte (`front → hero → manual → bg → shots → icon`) e leitura assíncrona do cache local do Steam (`appcache/librarycache`).

## [1.6.6] · 2026-11-25

### Ícones Dinâmicos por Dispositivo (Teclado vs Controle) e Barra Superior Limpa
- **Legenda e badges dinâmicos no Modo Console:** o rodapé de comandos e os indicadores de abas (`LT / RT` e `LB / RB` em Biblioteca, Loja, Notícias, Perfil, Notificações e Perfil do jogo) alternam automaticamente em tempo real conforme o último input do usuário — exibindo teclas estilo *keycap* (`Enter`, `Esc`, `Q / E`, `Z / C`, `V`, `Y`, `Alt+G`) no teclado ou os botões do controle conectado (**Xbox**, **PlayStation** `✕ ○ □ △ L1/R1 L2/R2` e **Nintendo** `B A Y X L/R ZL/ZR`).
- **Barra superior mais limpa:** removido o botão **Guia** duplicado do topo direito do Modo Console, deixando a indicação direta e sem cortes no rodapé (`Alt+G Guia` no teclado / ícone **Guia** no controle).

## [1.6.5] · 2026-11-24

### Preview de Capturas com Lightbox, `LT / RT` Universal e Atalho Global do Guia
- **Preview de prints e Lightbox no Perfil do jogo:** ao abrir qualquer jogo no Modo Console, as capturas do jogador e screenshots passam a aparecer em miniaturas `16:9` navegáveis abaixo da mídia principal (atualizando o palco ao focar) e podem ser abertas em **Lightbox em tela cheia** com contador, navegação `← / →` ou `LB / RB` e fechamento por `B` — tanto na **Visão geral** quanto na aba **Capturas**.
- **`LT / RT` em todas as telas com sub-abas:** `LT` e `RT` agora alternam imediatamente as sub-abas da **Biblioteca** (*Plataformas*, *Coleções*, *Favoritos*, *Todos os jogos*, inclusive quando dentro de uma plataforma ou coleção), **Notícias**, **Loja**, **Perfil do jogo** e **Menu Guia** (`z / c` no teclado).
- **Atalho global no Windows para abrir o Guia (`Alt+G`):** novo atalho global configurável (`Alt+G` por padrão, com presets `Ctrl+Shift+G`, `Ctrl+Alt+G`, `F9` ou desativado) que abre e fecha o Guia de qualquer tela do Windows ou de dentro dos jogos.
- **Visual e Tema na última aba do Guia fora de jogo:** **Trocar tema**, **Trocar Layout Visual**, alternância de **Tela Cheia / Modo Janela** e configuração do **Atalho do Guia no Windows** foram movidos da 1ª aba (*Início*) para a última aba dedicada **Visual e Tema** quando nenhum jogo está aberto.

## [1.6.4] · 2026-11-24

### Loja Nativa no Modo Console e Guia Oficial de Padrão Visual
- **Loja nativa para TV e controle (`LT / RT`):** 4 sub-abas dedicadas (**Promoções**, **Lista de desejos**, **Destaques** e **Em breve**), com **3 grandes promoções em destaque** na primeira linha seguidas pela grade completa em `R$` (`tabular-nums`), ordenação por `X` (*Maior desconto*, *Menor preço*, *A–Z*), integração com a Home e indicação de jogos já presentes na Biblioteca.
- **Modal de Detalhes da Oferta e vínculo Steam no controle:** apertar `A` em qualquer oferta abre modal centralizada com sinopse em PT-BR, até 4 capturas carregadas sob demanda via IPC seguro (`fork:store:detail`), compatibilidade com controle, Metacritic e botões explícitos **Abrir na Steam** e **Ver na Biblioteca**; inclui teclado virtual no Console para digitar o **SteamID64** ou detectar a conta instalada no PC (`Detectar deste PC`), além de filtro alfanumérico na tela.
- **Guia oficial de Tipografia e Ícones (`guia.md`):** documentação completa da escala modular `--fkc-*` (`×1,25`), regras de peso (`400`/`500`/`600`), glifos do controle e catálogo oficial dos 22 ícones vetoriais de `FORK_CONSOLE.ICONS`, referenciada em `AGENTS.md` e `padrao-visual/SKILL.md` para manter coesão entre diferentes assistentes de IA.

## [1.6.3] · 2026-11-24

### Modal Pós-Sessão Direta e Centralizada no Modo Console
- **Resumo pós-jogo no centro da tela com fundo destacado:** ao encerrar qualquer jogo no tema Console, abre uma modal direta e centralizada sobre fundo escurecido e desfocado (`#14161b` / `#f3efe8`), com foco imediato em **Continuar** (`A` / `B` para fechar) e atalho **Ver jogo** para abrir a ficha do título.
- **3 métricas diretas + Cofre de Saves e miniatura de captura:** exibe lado a lado **Tempo jogado**, **Conquistas** e **Capturas** (incluindo miniatura `16:9` da última captura registrada na sessão e detecção assíncrona de capturas externas recentes via `peekSessionCaptures`), além de selo discreto quando o auto-backup do **Cofre de Saves** é sincronizado.
- **Central de Notificações e tema Padrão:** sessões salvas no sino do Modo Console agora exibem chips compactos de métricas, `organizeNow` fixa o instante inicial da varredura (`scanStartedAt`) para preservar arquivos ainda em gravação mesmo em lotes grandes, e o estilo **Compacto** do toast no tema Padrão passa a manter visível a linha de métricas pós-sessão.

## [1.6.2] · 2026-11-24

### Coleções na Biblioteca e Capas Customizadas (`1:1`)
- **Nova aba Coleções em Biblioteca (`LT / RT`):** organize jogos por **Gênero**, **Franquia** ou **Personalizada**, com cards `1:1` exibindo tag, ícone representante de jogo e visão interna dedicada com acesso direto ao perfil de cada jogo.
- **4 Coleções e Capas Prontas na Primeira Abertura:** modelos prontos com artes `1:1` e sugestão automática de jogos da biblioteca para **Jogos de luta**, **RPGs**, **Corridas** e **Resident Evil** (coleção por franquia).
- **Criação, Edição e Capa Customizada:** modal completo para escolher modelos prontos, carregar capa customizada do PC (`Preencher` / `Ajustar`), gerenciar jogos da coleção e aplicar o padrão documentado na skill `.claude/skills/capas-colecoes/SKILL.md`.

### Tela de Carregamento e Inicialização do Jogo no Modo Console
- **Visual nativo para TV no tema Console:** ao iniciar qualquer jogo com o tema Console ativo, substitui a tela antiga de caixas 3D por um palco limpo com pôster plano `3:4`, arte hero desfocada, pílula com logo da plataforma, barra de progressão, trilha de 3 etapas e avisos traduzidos em PT-BR (mantendo compatibilidade integral com `watchCancel` e retorno ao hub).

### Busca Global, Tela de Perfil e Notícias Master-Detail
- **Busca Global (`Y`, Lupa, `/` ou `Ctrl+F`):** teclado virtual `6x6` e digitação direta isolada para localizar títulos em toda a biblioteca com sugestões de recentes e favoritos.
- **Tela dedicada de Perfil (`View` ou avatar):** nova 1ª aba *Perfil* antes de *Conquistas* com 4 KPIs (títulos com ícone no topo), nível do jogador, atalhos para as abas e faixa *Mais jogados*.
- **Notícias em Master-Detail e "Suas plataformas":** leitura imediata de matérias completas à direita na aba *Notícias* e cards hero na Home com leque de capas e logos reais abrindo a plataforma na Biblioteca.

### Ajustes Visuais, Botão Guia, Conquistas por Raridade e Notificações
- **Botão Guia visível no topo + atalhos (`Home` / `G` / `F1` / `H` / `P` / `Ctrl+G`)**, ícone de jogo em todos os contadores no lugar de "N jogos", gaveta de notificações sobreposta sem empurrar a grade nem exibir borda lateral esquerda, e **Conquistas por raridade** (*Platina*, *Ouro*, *Prata*, *Bronze* em lista vertical estilo Aniki ReMake) com sincronização automática Steam, RPCS3, Xenia e RetroAchievements.

## [1.6.1] · 2026-11-24

### Hierarquia Visual e Acabamento do Modo Console
- **Hierarquia clara em 4 níveis:** seções globais do topo com pílula translúcida suave (`Início`, `Biblioteca`, `Notícias`, `Loja`), sub-abas dedicadas em faixa sublinhada (`Visão geral`, `Conquistas`, `Capturas`, `Saves`, perfil e biblioteca) e botão **Jogar** exclusivo em creme sólido — separado das abas.
- **Ícones em todas as abas e detalhes de contexto:** ícones vetoriais em todas as seções e sub-abas, **logos oficiais de cada plataforma** nos cards/lombadas/cabeçalho/ficha técnica, **estrela** na avaliação e **ícone de calendário** em todas as datas (e relógio em duração de jogo).
- **Início limpo e aba Favoritos:** removido o selo "Fixado" dos cards iniciais (que passam a mostrar apenas os jogos recentes), e adicionada a sub-aba **Favoritos** dentro de **Biblioteca** (alternável por `LT / RT`).
- **Conquistas em lista vertical:** a aba de conquistas do jogo agora exibe uma conquista embaixo da outra (1 coluna) com raridade e data discreta, além de botão de trailer flutuando sobre a prévia de mídia e remoção de barras de rolagem nativas.
- **Correções e desempenho:** corrigida a camada de foco da gaveta de notificações no Console e otimizada a renderização da grade de 3.000+ jogos em lotes incrementais para eliminar travadas na abertura e ao limpar busca.

## [1.6.0] · 2026-11-23

### Central de Notificações e Resumo Pós-Sessão
- **Todos os modelos de uso (Desktop e Console):**
  - **Modo Desktop (`Hub no Topo`, `Menu Lateral` e `Prateleira 3D`):** ícone de sino com contador de não lidas em tempo real e popover com filtros (`Tudo`, `Jogos`, `Conquistas`, `Sistema`, `Loja`), toggle `Não perturbe` e `Silenciar em jogo`.
  - **Modo Tela Cheia (Console):** gaveta lateral dedicada aberta pelo sino da barra superior, integrada ao motor de foco com filtros por `LT/RT` e ações `A/X/Y/B`.
- **Resumo em tela ao encerrar sessão:** ao fechar qualquer jogo, exibe automaticamente um card na tela com **tempo jogado**, **conquistas ganhas** e **capturas feitas**, além de salvar o resumo na Central de Notificações.
- **Capas e ícones integrados:** notificações, toasts e resumos exibem a capa do jogo ou o ícone da conquista correspondente.

### Tema Console (Tela Cheia)
- Casca dedicada com barra superior, motor de foco único, Início compacto, Biblioteca com lombadas por plataforma e Perfil editorial do jogo.

## [1.5.0] · 2026-11-22

### Identidade Orbitals Game
- Nova marca Orbitals com identidade Constelação Aurora e abertura animada, sem exigir conta.
- Nome atualizado nas interfaces do aplicativo, com compatibilidade para instalações existentes.

### Conquistas com visual baseado no PlayStation
- Nova área de Conquistas e acesso às conquistas dentro do perfil do jogo.
- Composição centralizada com largura limitada, coluna lateral e filtros Todos os jogos, Em progresso e 100% concluídos.
- Capas do catálogo do Orbitals, lista vertical com progresso alinhado e selo discreto para jogos completos.
- Busca, filtros por plataforma, estado, categoria e raridade, ordenação e paginação.
- Configurações de conquistas secretas, destaque de conclusão e acompanhamento. Histórico opcional de outro launcher pode ser importado.
- Banco próprio de conquistas, consulta local da Steam e arquivos de som incluídos no Orbitals, sem exigir Playnite instalado para o funcionamento do produto.
- Prévia e ajustes de aparência, posição, tamanho, duração e volume das notificações de conquistas.

### Escopo desta versão e limites conhecidos
- A central de notificações, o resumo de sessão e os alertas de promoção da wishlist Steam continuam em desenvolvimento e não fazem parte desta entrega.
- A cobertura de acompanhamento durante partidas reais, Epic e emuladores continua em validação. Não há promessa de paridade entre fontes.
- Capas e ícones dependem de disponibilidade no catálogo e no cache. Fontes sem definição de conquistas não são tratadas como jogos concluídos.
- Interface conferida nos dois layouts do aplicativo. Controle físico e jogos em tela cheia não foram verificados nesta rodada.

## [1.4.2] - 2026-11-22

### Correção de Travamento na Inicialização (Startup Rápido)
- **Eliminado travamento na abertura em Tela Cheia (`main.js`):** removidos os timers extras de redimensionamento (`setBounds` / `setFullScreen` repetidos) no `ready-to-show` que disputavam com o carregamento da GPU/WebGL — agora o `BrowserWindow` abre diretamente em Fullscreen Big Picture de forma nativa e leve.
- **Corrigida recompilação síncrona indevida do `MeuHubShellHost.exe` no boot (`console-boot.js`):** o comparador de código C# não removia o BOM UTF-8 (`\ufeff`), fazendo o Meu Hub tentar recompilar o executável via `csc.exe` (bloqueando a thread principal por >2s) a cada inicialização.
- **Verificação instantânea do Explorer & tarefas adiadas:** substituída a checagem de Explorer via PowerShell/`Add-Type` (que compilava C# durante o carregamento da tela) por consulta nativa instantânea (`tasklist.exe`), e adiadas em 3s as checagens de serviços gamer/apps de fundo para liberar o primeiro frame imediatamente.

## [1.4.1] - 2026-11-22

### Tela Cheia Automática Estilo Big Picture
- **Abertura em Tela Cheia 100% (Big Picture):**
  - Ao iniciar pelo **Modo Console** (`--console-shell-boot`) ou em modo normal com tela cheia ativa, o **Meu Hub** agora abre imediatamente ocupando 100% da resolução do monitor escolhido (sem bordas, sem barra de título e sem barra de menu), com foco imediato para controle e teclado — mantendo o layout visual exatamente intacto.
  - Garantido ajuste de área inteira (`display.bounds`) no `ready-to-show` para evitar sobras de pixels ou janela flutuante após o login do Windows.

## [1.4.0] - 2026-11-21

### Novo Modo Console no Boot & Game Boost Automático (Inspirado no Playhub)
- **Modo Console Dedicado no Login do Windows (`Configurações → Modo Console & Boost`):**
  - Nova opção para iniciar o Windows **direto no Meu Hub (`HKCU\...\Winlogon\Shell`)** através do guardião nativo sem janela de console `MeuHubShellHost.exe`, pulando o carregamento da Área de Trabalho e dos programas pesados da bandeja para economizar RAM, CPU e disco logo ao ligar o PC.
  - **Proteção Tripla Anti-Travamento:** segurar **Shift** durante o login restaura o Desktop normal na hora; um *watchdog* nativo sobe o `explorer.exe` automaticamente caso o Meu Hub seja encerrado sem o Explorer; e a opção **Área de Trabalho** no Guia Rápido (`Home`) ou em Configurações inicia o `explorer.exe` + restaura seus apps adiados do Windows sob demanda.
- **Game Boost Automático em Partidas:**
  - **Fim do EcoQoS / Power Throttling em Jogos:** desativa o *Power Throttling* (`SetProcessInformation` no Windows 11) e eleva a prioridade do processo do jogo na tomada, impedindo migração indevida para núcleos lentos de eficiência.
  - **Plano de Energia Alto Desempenho / Ultimate:** alterna automaticamente para o perfil máximo de energia ao abrir qualquer jogo e restaura seu plano original assim que o jogo fecha.
  - **Serviços Gamer, Pausa Inteligente do qBittorrent & Zero GPU em Fundo:** verifica serviços críticos de controle, áudio (`MMCSS`) e Bluetooth, permite pausar torrents ativos no qBittorrent durante a jogatina e congela animações de fundo do Meu Hub enquanto você joga.
- **Lista de Apps do Modo Jogo & Auto-Ocultação do Cursor:** cadastre apenas os utilitários que realmente devem subir junto com o Meu Hub (ex.: *Lossless Scaling*, *Sunshine*, *DS4Windows*) e oculte automaticamente o ponteiro do mouse quando parado na TV/sofá.

## [1.3.3] - 2026-11-21

### Novo Perfil do Jogo — Layout Híbrido Console Deck
- **Tela Nativa de Perfil do Jogo Reformulada (Estilo Console Deck):**
  - Hero panorâmico com arte full-bleed ao fundo, barra superior com logo oficial da plataforma (`Steam`, `Switch`, `PS2`, `Jogos Locais`, etc.), indicador de unidade/tamanho no disco, botão de **Favoritar (`X`)** e gaveta rápida de **Opções** (renomear, trocar capa, Art Studio, abrir pasta no Explorer e emulador).
  - Destaque central com Clear-Logo / título, sinopse limpa, botão principal **Jogar Agora (`A`)**, pílulas interativas de **Tempo Total** e **Status (`Y`)**, além do pedestal lateral para virar **Capa Oficial**, **Contracapa** e **Mídia / Disco**.
  - **4 Painéis Inferiores Ao Vivo (Console Deck):** widgets interativos para **Memory Card** (exibindo blocos gravados, tamanho e `AUTO ON` em tempo real), **Manual & Encartes**, **Conquistas & Sessões** e **Suas Capturas & Ficha Técnica**, navegáveis por toque, mouse ou **LB / RB** e **B**.
- ** Conjunto Completo de Ícones Vetoriais Próprios do Meu Hub:** substituídos todos os ícones genéricos por SVGs geométricos exclusivos com traço padronizado de `2px`, logos oficiais de plataformas e glifos de controle (`A`, `B`, `X`, `Y`, `LB`, `RB`).

## [1.3.2] - 2026-11-21

### Correções de Navegação & Retenção de Layout
- **Retorno Fiel ao Layout Ativo ao Sair de Configurações (`Start` / `B` / `Esc` / `← Voltar`):**
  - Corrigido o fluxo de fechamento de **Configurações** (`settings.js`, `setup.js`, `app.js` e `manager.js`) para restaurar imediatamente a visualização ativa do **Meu Hub** (`Platform Hub` ou `Recomp Hub`) ao sair por **Start**, **B**, **Esc**, subpáginas (**Memory Card**, **Hub Cloud**, **Art Studio**) ou pelo novo botão **`← Voltar`** na barra lateral — sem nunca cair de volta na Prateleira 3D ou no layout anterior.
  - Sincronizada a persistência de `ui.layoutMode` ao salvar Configurações para impedir que uma leitura em trânsito sobrescreva o layout escolhido pelo usuário, além de escudo anti-repique para botões `Start`/`B` mantidos pressionados ao fechar o painel.
- **Isolamento Completo de Navegação no Recomp Hub (`Plataformas` & `Ver tudo`):**
  - Clicar em **Plataformas** ou **Ver tudo** dentro do **Recomp Hub** agora abre uma grade nativa de **Plataformas & Sistemas** e **Toda a Biblioteca** diretamente dentro do próprio **Recomp Hub** (com navegação de retorno por `B` / `Esc` / `← Plataformas`), mantendo o layout escolhido 100% intacto até que o usuário troque explicitamente em **Escolher Layout Visual**.

## [1.3.1] - 2026-11-21

### Melhorias & Correções
- **Memory Card com Detecção Completa de Jogos Steam, Não-Steam e SaveVault:**
  - Agora detecta automaticamente seus saves da **Steam** (`userdata/<uid>/<appId>`), **Jogos Não-Steam / Locais / Epic / GOG** (`Saved Games`, `My Games`, `AppData`, pastas portáteis) e todo o acervo do **SaveVault / Ludusavi** (`mapping.yaml`), além dos emuladores de console.
  - Adicionados filtros rápidos por categoria (**Todos**, **Steam**, **Não-Steam & Locais**, **Consoles**), busca instantânea, capas reais nos blocos 3D e tamanho ativo em disco.
- **Tela de Configurações no Estilo Steam Big Picture / SteamOS:** barra lateral escura com indicador azul luminoso, divisores limpos, categorias em português (com **Sistema** no topo) e cartões retangulares individuais por opção.
- **Início & Voltar a Jogar Sem Duplicatas nem Cliques Acidentais:**
  - Corrigida a duplicação de jogos com selo `TODOS` na faixa **Voltar a jogar**, **Favoritos** e **Destaques**.
  - Removido o disparo direto de jogo ao clicar nos cards de **Voltar a jogar** e movidas as ações de **Favoritar** e **Memory Card** exclusivamente para dentro do **Perfil do Jogo**, evitando aberturas por engano.

## [1.3.0] - 2026-11-21

### Destaques
- **Hub Cloud Nativo em Configurações (`Configurações → Hub Cloud`):** port completo da extensão *Playnite Hub (CrossActivity)* diretamente dentro do **Meu Hub**:
  - **Sincronização Incremental da Biblioteca & Sessões (`POST /api/device/push`):** envia jogos em lotes de 120 com autenticação `x-device-key`, filtro automático de sessões curtas (`< 5 min`), casamento multi-aparelho por nome normalizado (PC + ROG Ally), especificações reais de hardware (`CPU`, `GPU`, `RAM`, `SO`) e cache de impressões digitais (`hub-hashes.json`) para economizar a cota diária do banco.
  - **Espelho Aditivo do Cofre de Saves (`PUT /dav/...`):** sincroniza incrementalmente tanto as pastas do SaveVault/Ludusavi (`mapping.yaml`) quanto os blocos `.zip` do **Memory Card** do Meu Hub, usando `X-Cofre-Origem` e `X-OC-Mtime` sem nunca apagar arquivos na nuvem.
  - **Importação Automática do Playnite & Gatilhos Silenciosos:** importa seu vínculo (`HubUrl`, `HubKey`, hashes e estado do espelho) automaticamente na primeira abertura e sincroniza silenciosamente ao abrir o app e 15s após fechar qualquer jogo.
- **Repack Hub Integrado na Loja (`Loja → Repack Hub`):** port completo e sem dependências externas do *Repack Hub* dentro da seção **Loja**:
  - Vitrine unificada de lançamentos e atualizações do **FitGirl Repacks** e **SkidRow Reloaded** com cache instantâneo (*stale-while-revalidate*), carregamento extra (`+2 páginas`), filtros por fonte/torrent, ordenação por tamanho/data e modos **Grade** ou **Lista**.
  - **Resolução DNS-over-HTTPS (`1.1.1.1` / `8.8.8.8`)** integrada para contornar bloqueios de DNS da operadora.
  - **Detalhes sob Demanda & Integração com qBittorrent Web UI:** painel rico com tamanho original vs. repack, idiomas, estúdio, `BTIH InfoHash`, capturas do jogo e envio silencioso direto para a fila do **qBittorrent** (com fallback automático para o cliente magnet padrão do Windows).

## [1.2.0] - 2026-11-21

### Destaques
- **Memory Card (Inspirado no PS2) dentro de Configurações:** o antigo *Save Vault* agora é uma ferramenta interna chamada **Memory Card** em **Configurações → Memory Card**, com duas abas dedicadas:
  - **Jogos no Memory Card:** grade visual estilo blocos 3D do PS2 com indicador de uso, filtro rápido e inspetor lateral de slots para criar, restaurar ou apagar pontos de save na hora.
  - **Configurações:** vinculação de pastas de saves para qualquer jogo da biblioteca, detecção automática de emuladores e chave individual de **Auto-Backup ao fechar o jogo**.
- **Menu Principal Enxuto com Ícones e Textos Maiores:** removidos os itens redundantes *Biblioteca*, *Locais* e *Save Vault* da navegação principal, reduzindo o menu de 10 para **7 seções diretas** (`Início`, `Plataformas`, `Capturas`, `Atividade`, `Loja`, `Notícias` e `Configurações`) com ícones e tipografia ampliados para leitura confortável na TV/sofá.
- **Nova Plataforma "Toda a Biblioteca":** adicionada diretamente dentro de **Plataformas** reunindo todo o acervo de PC, lojas, jogos locais e consoles em um único lugar, com busca, filtros e ordenação.
- **Tela Nativa de Detalhes do Jogo no Hub:** visualizar os detalhes de qualquer jogo agora abre uma tela imersiva nativa dentro da própria visualização moderna do **Meu Hub** (sem voltar para a prateleira 3D legada), com abas **Visão Geral**, **Mídia & Encartes** (incluindo leitor de manual e galeria), **Conquistas & Sessões**, status, favoritos, renomeação e troca de capa.
- **Reabertura Inteligente Pós-Release com Proteção de Jogatina:** ao publicar uma nova versão, o publicador verifica automaticamente `active-session.json` e processos filhos/emuladores ativos — encerrando e reabrindo o **Meu Hub** na nova versão somente quando nenhum jogo está em aberto, preservando 100% do tracking das sessões.

## [1.1.2] - 2026-11-21

### Correções Críticas
- **Abertura de Jogos da Steam, Lojas, Locais e Emuladores Corrigida:** corrigida falha de geração de capa provisória (`hsla(NaN)` no Canvas) que impedia o início de jogos sem capa frontal local (como títulos da Steam e Jogos Locais) ao clicar em **Jogar** pelos novos layouts do Hub, além de hidratação imediata de jogos de PC/Locais logo após abrir o app e suporte automático a bootstrappers (`Launcher.exe` → `Shipping.exe`).
- **Menu Guia (`Home` / `Ctrl+G` / Botão Guia do Controle) Funcionando Dentro dos Jogos:**
  - Adicionada captura nativa da tecla `Home` e `Ctrl + G` durante qualquer jogo em execução (mesmo em tela cheia DirectX/Vulkan/OpenGL).
  - Removido o bloqueio de 1,5s na leitura do controle e corrigido o reconhecimento de janela ativa (`GameFront`) quando overlays do Windows/Steam (`Game Bar` / `GameOverlayUI`) ou processos filhos assumem o foco.
  - O **Meu Hub Guide** agora assume foco sobre jogos em tela cheia exclusiva, aceita navegação direta por teclado (`Setas`, `Enter`, `Esc`, `Home`, `Tab`) além do controle/mouse, e despausa o processo antes de devolver o foco ao jogo.
- **Suíte de Testes Automatizados Anti-Regressão (`launch-and-guide.test.js`):** 18 testes automatizados validando abertura/fechamento em todas as plataformas (Steam, Epic, GOG, Ubisoft, EA, Xbox, Quiver, Custom, Jogos Locais, Consoles e Mídia), processo real assistido com pausa `NtSuspendProcess` e o ciclo completo do Guia in-game.

## [1.1.1] - 2026-11-21

### Correções & Melhorias
- **Inicialização Automática com o Windows Corrigida:** o atalho de inicialização (`Startup\Meu Hub.lnk`) agora aponta diretamente para o executável nativo do **Meu Hub** (`electron.exe`) sem depender de `npm` global no `PATH` nem abrir janela de terminal minimizada.
- **Migração Automática de Atalho Legado:** instalações em pasta que possuíam o atalho antigo `Boxshelf.lnk` são migradas automaticamente na abertura para o novo `Meu Hub.lnk`.
- **Scripts de Inicialização Independentes:** os atalhos `.bat` do projeto agora iniciam o `electron.exe` diretamente quando `node_modules` já está presente, com suporte automático ao Node portátil.

## [1.1.0] - 2026-11-21

### Destaques
- **Auto-Atualizador Transparente 100% Próprio (`mayccoisa/meu-hub`):** verificação exclusiva nas nossas releases oficiais, com tela nativa de **"O que há de novo"**, opções **Atualizar agora** ou **Depois**, barra de progresso em tempo real e reinício automático transparente.
- **Indicador Rápido de Versão & Atualizações:** selo clicável de versão (`v1.1.0`) no topo do Hub e na barra lateral para consultar a versão atual e buscar novas atualizações a qualquer momento pelo mouse, teclado ou controle.
- **Novo Visual da Tela de Início (`6 por linha`):** fileiras horizontais de jogos redesenhadas com cards maiores em caixas escuras unificadas ao estilo das Notícias e novo ícone compacto de histórico (`↺`) no lugar do texto *"Última vez:"*.

### Melhorias & Correções
- **Isolamento Total de Comandos:** bloqueio em fase de captura entre o **Meu Hub Guide**, janelas modais e a interface/jogos ao fundo para impedir cliques ou botões duplicados por trás dos menus.
- **Central de Notícias Gamer em PT-BR:** decodificação completa de entidades HTML acentuadas (`ç`, `ã`, `é`, `ê`, `ó`, etc.) nos feeds RSS.
- **Segurança na Atualização:** validação criptográfica `SHA-256` dos pacotes, backup preventivo automático da pasta `data/` antes de aplicar qualquer atualização e preservação integral de bibliotecas, capas, saves e configurações.

## [1.0.0] - 2026-11-21

### Destaques
- Primeira versão oficial do **Meu Hub** com sistema próprio de Releases e Auto-Atualização transparente integrado ao nosso repositório (`mayccoisa/meu-hub`).
- **Meu Hub Guide (estilo Xbox Compact Guide):** overlay rápido pelo botão `Home / Guia` com pausa automática de jogos em tela cheia (`NtSuspendProcess`), Volume Master, troca de Saída de Áudio, Bluetooth, Rede, Modo Avião e atalho de FPS (`Ctrl + O`).
- **3 Layouts Visuais Instantâneos:** Hub no Topo (`platform-hub`), Menu Lateral (`recomp-hub`) e Prateleira 3D (`shelf3d`), com separação de lojas de PC (Steam, Epic, GOG, Ubisoft, EA, Xbox, Battle.net).

### Novidades
- **Biblioteca de Jogos Locais (`Locais`):** scanner inteligente com filtro de executáveis, tags automáticas por disco (`HD D:`, `HD F:`), checagem de integridade e relink de jogos movidos.
- **Capturas & Organizador Automático:** galeria paginada de alta performance com miniaturas de vídeo, lightbox com prévia inferior e organização automática por jogo e sessão.
- **Painel de Atividade, Loja & Save Vault:** mapa de calor de sessões, promoções e Wishlist da Steam, central de notícias gamer em PT-BR e backups versionados de saves em `.zip`.
- **Auto-Atualizador Transparente:** verificação automática de novas versões, tela de novidades no controle/teclado/mouse, download com validação `SHA-256`, backup automático de segurança e reinício transparente.
