# Abertura por plataforma · decisões e fatia 1

Iniciativa: a cena de abertura de jogo de emulador, com o console da plataforma e o jogo entrando na mídia dele.
Decisões fechadas com o dono em 10/12/2026 (grilling de uma rodada + o pedido do flag + o pedido de fidelidade).

## O ponto de partida (código, não opinião)

- `renderer/app.js:1618` chama `runInsert(s,g,null,false)` antes de `launchNow(g,true)` — mas só no tema **Padrão**.
  No tema **Console**, `FORK_HUB`/`console-game.js` chamam `bridge().launchGame(g,sh)` → `launchNow` direto, sem
  `runInsert`. Por isso a cena tem **dois ganchos** e palco próprio: ela não mora no `#insert` do upstream.
- `renderer/app.js:2083` — `INSERT_3D = false`: a animação antiga de caixa/disco está escrita e desligada.
- Tabela `MEDIA` (`app.js:2078`): mídia e drive por plataforma (PS2 `tray`/disco de 120 mm, GameCube `top`,
  Switch `slot`, PSP `hatch`, DOS `floppy`). É a fonte para o modelo de mídia de `PLATFORMS`.
- `renderer/fork/theme/console-launch.js` é a tela de carregamento do tema Console: o `begin(game, shelf, ctx)`
  roda antes do `launchNow`, e é o gancho do tema Console.
- Não existe modelo 3D de console no repositório: `themes/<sistema>/console.glb` só existe se o dono importar
  em Personalizar. O museu e o Inspect desenham **caixas**, não consoles. Logo, fidelidade aqui é desenho.
- Regra de orçamento: `renderer/fork/` carregado sob demanda, 60 KB por arquivo JS, e o que não é do modo ativo
  não pode custar nada na abertura (`orcamento-performance`).

## Decisões originais de 10/12

D2 e D4 registram a proposta inicial. A revisão de 15/12 abaixo descreve o comportamento implementado na PR #10.

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | Fatia 1 cobre **só o PS2**, desenhado com o painel frontal real. Plataforma sem modelo fiel **não** usa a cena: `play()` devolve `false` e o app mostra a abertura de sempre. | Dono, 10/12 (fidelidade antes de quantidade) |
| D2 | Console em **CSS 3D**, na pose da referência do dono (10/12): **PS2 em pé**, com a face grande e a marca azul, ranhuras no topo, base azul e a bandeja saindo pela espessura (a faixa estreita à direita). Sem WebGL; o `.glb` que o dono importou continua valendo para a estante e o museu. | Q2 + Dono, 10/12 |
| D3 | O disco leva **a capa real do jogo no rótulo**, com furo central e brilho; sem capa, cai num rótulo na cor da plataforma. | Q3 |
| D4 | Se o jogo ficar pronto antes, a cena **encurta e costura** (pula para o disco assentado e faz cross-fade). Mínimo de ~0,9 s; nunca segura o jogo. | Q4 |
| D5 | Som **sintetizado no próprio app** (cliques, motor do drive, assentamento) + vibração, respeitando volume, mudo e Reduce motion. | Q5 |
| D6 | A cena entra **no lugar da abertura de hoje, nos dois temas**, pelo mesmo ponto de chamada de cada tema. | Q6 |
| D7 | **Atrás de um flag, padrão desligado.** Com `ui.bootAnim: false` o app faz exatamente o que faz hoje. O dono liga em Configurações → Ao abrir o jogo. | Dono, 10/12 |
| D8 | **A mídia segue a plataforma** (DVD/CD, cartucho, UMD, disquete), e o modelo do console segue a mídia e o gesto do drive. `PLATFORMS` no módulo guarda `drive` e `media` por plataforma; uma plataforma só entra quando tem modelo desenhado. | Dono, 10/12 |

## Revisão de 15/12/2026

A cena continua desligada por padrão. A implementação da PR usa o Three.js do app em `renderer/fork/theme/console-boot-3d.js` com alternativa CSS quando WebGL está indisponível. Consulte a [skill de abertura por plataforma](../.claude/skills/abertura-console-3d/SKILL.md) para estender a cena a outro aparelho.

### PS2 Fat em pé

A carcaça tem volumes sobrepostos, aletas, grelha, portas, botões, inscrições e suporte vertical com duas abas azuis inclinadas. A caixa usa a arte do jogo na tampa e no encarte. O rótulo recorta a mesma imagem mantendo a proporção. O fundo estático combina torres, névoa e oito luzes.

| Instante em 3D | Ação |
| --- | --- |
| 0 ms | Console em espera, caixa fechada, disco no pino. |
| 320 ms | A bandeja abre 14,14 cm e a tampa gira pela dobradiça. |
| 900 ms | O disco sai da caixa e percorre uma curva contínua até as guias. |
| 1.880 ms | O disco assenta paralelo à bandeja, sem rotação residual. |
| 2.150 ms | A gaveta recolhe com o disco na mesma transformação. A caixa fecha. |
| 2.750 ms | A cena permanece parada enquanto o jogo carrega. |

### Integração

- `manager.js` carrega os módulos sob demanda quando `ui.bootAnim` está ligado. Plataformas sem modelo usam a abertura habitual.
- No Console, `console-launch.js` hospeda a cena e mantém a barra, as etapas com ícones e os comandos no rodapé. O Padrão usa `runInsert` com título, emulador e barra próprios.
- Os percentuais intermediários indicam fases estimadas. O sinal `run:ready` do app encerra a espera, inclusive se chegar antes do fim da animação. O evento não comprova que o primeiro quadro do jogo já apareceu.
- Movimento reduzido e perfis de baixo desempenho usam a pose final CSS. Fora das transições, o 3D só redesenha ao receber texturas ou mudar o tamanho. A cena libera os recursos ao sair.

### Prova real e limites

O roteiro `scripts/regressao/abertura-ps2.mjs` abre o Electron com dados isolados. Nos temas Console e Padrão, verifica as cinco poses, a barra no DOM, a reabertura sem capa, o corte, outra plataforma e movimento reduzido. No Console, simula a confirmação do app e verifica 100%. O modo de vídeo captura quadros em intervalos de 40 ms.

![DVD a caminho do PS2 no tema Console](evidencias/abertura-ps2/transferencia.png)

Faltam a captura contínua até o primeiro quadro do jogo no PCSX2, a avaliação do áudio e a leitura em TV física. A captura acima usa o jogo fictício Solstício.

### Portáteis · PSP e Nintendo Switch original

Os modelos ficam em `renderer/fork/theme/console-boot-portable.js`. O carregador, o renderer, o descarte e os eventos de lançamento são compartilhados com o PS2. Com movimento reduzido, perfil econômico ou sem WebGL, os portáteis exibem a caixa e a marca em pose estática.

| Plataforma | Escala e mecanismo | Sequência |
| --- | --- | --- |
| PSP 3000 | Corpo de 169,4 × 71,4 × 18,6 mm. Caixa de 99 × 168 mm e disco de 60 mm na cápsula de 64 × 65 mm. | A frente gira para revelar a tampa traseira. O UMD entra pela borda arredondada, acompanha a tampa e o aparelho volta a mostrar a tela. |
| Switch HAC-001 | Corpo de 239 × 102 × 13,9 mm com Joy-Con, LCD de 6,2 polegadas. Caixa de 104 × 170 mm e cartão de 21 × 31 × 3 mm. | A aba superior direita levanta. O cartão sai do suporte com rótulo para a tela e contatos no verso, alinha e desce pela fenda. A aba fecha. O Switch 2 mantém a abertura habitual. |

Referências de aparelho e mecanismo no [manual do PSP](https://www.playstation.com/content/dam/global_pdc/en/corporate/support/manuals/psp-docs/JA_PSP-3000-5.0_2_WEB.pdf#page=12), [tampa do PSP 3000](https://www.ifixit.com/products/sony-psp-3000-umd-door), [especificações do Switch](https://www.nintendo.com/en-gb/Hardware/Nintendo-Switch-Family/Nintendo-Switch/Nintendo-Switch-1148779.html) e [guia de inserção da Nintendo](https://en-americas-support.nintendo.com/app/answers/detail/a_id/22403/p/989/c/120). Caixas e mídias seguem o catálogo local de `renderer/inspect3d.js`. Raios da carcaça, profundidade das guias, curso das tampas e acabamentos são aproximações visuais.

No roteiro de abertura, use `--plataforma=psp` ou `--plataforma=sw` depois do nome do tema. Sem o argumento, o teste continua no PS2. A opção `--video` usa o relógio controlado do Playwright. PPSSPP e Ryujinx são nomes de exemplo da estante isolada. A validação com jogo real continua pendente.

### PlayStation original e Game Boy Advance

Os dois modelos reutilizam o palco, os materiais e o ciclo de vida dos portáteis. O roteiro aceita `--plataforma=psx` e `--plataforma=gba` nos temas Console e Padrão. A cena também reconhece a grafia `ps1`. As medidas de caixas e mídias vêm de `renderer/inspect3d.js`. Os perfis da carcaça, cores, dobradiças, altura das teclas e curso dos encaixes são aproximações visuais.

* **PS1**. O [manual da série SCPH-7500](https://www.playstation.com/content/dam/global_pdc/en/corporate/support/manuals/ps-docs/JA_SCPH-7500_WEB.pdf) orientou a escala de 270 × 60 × 188 mm e a disposição das portas. A tampa superior gira pela traseira. O CD de 120 mm sai do estojo de 142 × 125 mm e o furo central se alinha com o eixo antes da descida. A tampa fecha aos 3,11 s. O POWER começa a descer aos 3,28 s. Aos 3,46 s, a trava aciona o LED verde, o clique e um pulso de vibração. O botão volta parcialmente e a câmera retorna ao plano geral aos 4,20 s. O sinal de pronto pode interromper a sequência a qualquer momento.
* **Game Boy Advance**. O modelo horizontal índigo gira para mostrar a traseira. O cartucho de 57,5 × 35 × 9 mm sai do suporte na caixa de papel cartão e desce com o rótulo voltado para fora, conforme o [manual do GBA](https://www.nintendo.com/eu/media/downloads/support_1/game_boy_advance_4/GBA_Manual_UK_DE_FR.pdf). O aparelho volta a mostrar a tela aos 3,23 s.

O teste `tests/fork/abertura-portateis.test.js` mede continuidade, posição da mídia no quadro, alinhamento e encaixe. Na revisão visual, confira se o estojo deixa o leitor livre, se a caixa fechada cobre o suporte e se a tampa aberta fica dentro do quadro. As gravações com Solstício simulam a espera por DuckStation e mGBA. Falta validar a passagem para os emuladores reais.

#### Referências para a revisão visual

* A [vista frontal em perspectiva do PlayStation](https://commons.wikimedia.org/wiki/File:PSX-Console-wController.png) e a [vista do SCPH-1000](https://commons.wikimedia.org/wiki/File:PlayStation-SCPH-1000-with-Controller.jpg) orientaram o recorte dos painéis laterais em volta da tampa, a posição da marca, as aletas verticais e as portas frontais com três grupos de contatos. São revisões distintas do aparelho cinza. A cena mantém as inscrições POWER e OPEN e o LED estreito na borda.
* A [vista em perspectiva do GBA índigo](https://commons.wikimedia.org/wiki/File:Nintendo-Game-Boy-Advance-Purple-FL.jpg), a [frente](https://commons.wikimedia.org/wiki/File:Game_Boy_Advance_front.jpg) e o [verso](https://commons.wikimedia.org/wiki/File:Game_Boy_Advance_back.jpg) orientaram a curvatura da lente, os rebaixos de START e SELECT, a grade diagonal, o entalhe do leitor e a trava da tampa das pilhas. A etiqueta é ilustrativa, sem número de série real.
* A [vista vertical do PS2 Fat](https://commons.wikimedia.org/wiki/File:PS2-Fat-Console-Vert.jpg) orientou as duas faces inclinadas da base, a continuidade das aletas na bandeja e o recuo das teclas. A foto mostra outra configuração de portas. A cena conserva as duas USB e a i.LINK da revisão já representada. A inclinação da base e a altura das teclas são estimativas.
* A [frente do PSP 3000](https://commons.wikimedia.org/wiki/File:PSP-3000-Model.png) orientou os recortes junto aos gatilhos, os centros dos comandos, o analógico baixo com textura e a divisão das teclas de volume. A largura do aro da tampa e a posição dos componentes ópticos internos são aproximadas.
* A [vista do Switch original com Joy-Con neon](https://commons.wikimedia.org/wiki/File:Nintendo-Switch-wJoyCons-BlRd-Standing-FL.jpg) orientou os eixos dos comandos, o tamanho do HOME e a posição das saídas de som. A concavidade dos analógicos e os detalhes da aba do cartão foram estimados. O teste de folga verifica a área central da mídia assentada nos dois portáteis.

### Segunda rodada de consoles de mesa

Manter a escala de 100 mm por unidade e as caixas do Inspect. Usar a abertura existente em ambos os temas, com o mesmo rodapé e sinal de pronto. Conferir em perfil isolado com Solstício e o roteiro de regressão. As dimensões internas, cores, iluminação e cursos são estimativas visuais.

* [PS3 Fat](https://commons.wikimedia.org/wiki/File:PS3-Fat-Console-Set.jpg) horizontal com teto arqueado, friso cromado e fenda à direita. [PS4 original](https://commons.wikimedia.org/wiki/File:Sony-PlayStation-4-PS4-Console-FL.jpg) com dois níveis inclinados, junta iluminada e fenda à esquerda. Os dois recebem Blu-ray de 120 mm por tração.
* [Master System original](https://commons.wikimedia.org/wiki/File:Sega-Master-System-Console-FL.jpg) com painel vermelho, leitor frontal de cartão e entrada de cartucho no topo. A cena usa o cartucho. [Xbox clássico](https://commons.wikimedia.org/wiki/File:Xbox-Console-Front.jpg) com quatro entradas de controle, medalhão verde e DVD em bandeja motorizada. O catálogo Xbox PC conserva a abertura habitual.

O arquivo `renderer/fork/theme/console-boot-home.js` recebe as primitivas 3D e as texturas locais de `console-boot-portable.js`. Só é carregado com a opção de abertura habilitada. O aplicativo mantém a escolha de tema e o sinal de jogo pronto. A configuração do emulador continua sendo a da estante. Os nomes de emuladores nas capturas pertencem ao roteiro de demonstração.

| ID do roteiro | Movimento | Conferência |
| --- | --- | --- |
| `ps3` e `ps4` | O disco gira no ar. A partir de 61% da transferência, segue em linha reta no eixo da fenda. | O disco entra pelo lado correto sem encostar nas paredes. A faixa do PS4 passa de azul a branco. |
| `mastersystem` | O cartucho desce com o rótulo para a frente. A chave de energia entra após o encaixe. | A luz vermelha e o clique coincidem com o fim do curso. |
| `xbox` | A bandeja avança 141,4 mm, o DVD assenta e o conjunto recua. | A frente recolhida deve ficar alinhada ao gabinete. O disco acompanha a bandeja até o fim. |

O teste de geometria mede posição, rotação e distância até o encaixe e usa raios em seis pontos da seção da entrada. A amostra não verifica todas as superfícies do percurso. Para avaliar a animação completa, use o roteiro dos cinco modelos anteriores com o ID desta tabela.

### Revisão das quatro carcaças

Comparação com as fotos frontais acima e o quadro inicial de Solstício. Medidas aparentes em perspectiva, normalizadas pela largura da frente. Manter os eixos das mídias. Espessuras de bordas, profundidade de teclas e curvaturas são aproximações.

* [PS3 Fat](https://commons.wikimedia.org/wiki/File:Ps3-fat-console.png) com quatro USB. O friso precisa contornar a fenda, o painel tátil deve ficar recuado e a inscrição precisa acompanhar o arco sem facetas. A abertura ocupa cerca de 40% da frente.
* [PS4 original visto por trás](https://commons.wikimedia.org/wiki/File:Sony-PlayStation-4-PS4-Console-BL.jpg). Painel brilhante com cerca de 38% da largura, junta escura entre os dois andares e conectores recuados. A tampa brilhante da primeira série diferencia este modelo da revisão fosca.
* [Master System visto por trás](https://commons.wikimedia.org/wiki/File:Sega-Master-System-Console-BL.jpg). Laterais triangulares, mudança de inclinação junto ao leitor e recorte frontal de cartão com cerca de 15% da largura. Usar a frente do Power Base de exportação com RESET e PAUSE.
* [Xbox em perspectiva](https://commons.wikimedia.org/wiki/File:Xbox-Classic-Console-wBoth.jpg). Aletas verticais contínuas, recuo no centro frontal e medalhão encaixado com cerca de 20% da largura. Manter a bandeja à esquerda e o botão maior acima do menor.

### Terceira rodada de consoles de mesa

Manter o fluxo em cinco poses, as caixas do Inspect, a arte da biblioteca e a barra de cada tema. Usar o roteiro isolado com Solstício nos temas Console e Padrão. As dimensões de encaixe, espessuras e cursos dos comandos são estimativas em escala, com 100 mm por unidade.

* [Mega Drive Model 1 de exportação](https://commons.wikimedia.org/wiki/File:Sega-Mega-Drive-EU-Mk1-wController-FL.jpg). Disco elevado com leitor de cartucho, controle de volume à esquerda, chave de energia e saída de fone. Usar a inscrição Mega Drive e a marca SEGA do catálogo. O cartucho comum tem perfil baixo. A medida de 132 mm do catálogo é alta demais para esta referência.
* [Super Nintendo original](https://commons.wikimedia.org/wiki/File:Nintendo-Super-NES-Console-FL.jpg). Gabinete cinza em níveis, duas teclas roxas, EJECT central e controle com sete contatos. Cartucho de 136 × 88 × 20 mm, caixa horizontal de papel cartão.
* [Nintendo 64 grafite](https://commons.wikimedia.org/wiki/File:Nintendo-64-Console-FL.jpg) e [perfil](https://commons.wikimedia.org/wiki/File:Nintendo-64-Console-FR.jpg). Frente arqueada com quatro portas claras, tampa de expansão, duas abas na entrada. Cartucho com topo curvo de 116 × 75 × 18,5 mm.
* [Xbox 360 Pro branco](https://commons.wikimedia.org/wiki/File:Microsoft-Xbox-360-Pro-Console-FL.jpg) e [vista oposta](https://commons.wikimedia.org/wiki/File:Microsoft-Xbox-360-Pro-Console-FR.jpg). Aparelho horizontal com HD, laterais perfuradas, anel de quatro segmentos e DVD de 120 mm na bandeja cromada. Xbox PC segue sem cena.
