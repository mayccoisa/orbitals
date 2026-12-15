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
